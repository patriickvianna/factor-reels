"""Teste (GUT #139/#141): o diálogo inteiro numa chamada só ao Gemini (várias vozes), para gastar
1 pedido da cota gratuita (10/dia) por historinha. Depois corta nas pausas, uma faixa por fala.
Saída: amostras/historinha/saida/dialogo.wav, <id>.wav (24 kHz mono), falas.json (início, duração).
Uso: python amostras/historinha/vozes.py amostras/historinha/roteiro.json
"""
import base64
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
import wave
from pathlib import Path

SR = 24000
cfg = json.loads(Path(sys.argv[1]).read_text())
out = Path("amostras/historinha/saida")
out.mkdir(parents=True, exist_ok=True)
falas = cfg["falas"]
texto = cfg["estilo"] + "\n" + "\n".join(f"{f['quem']}: {f['texto']}" for f in falas)
body = {
    "contents": [{"parts": [{"text": texto}]}],
    "generationConfig": {
        "responseModalities": ["AUDIO"],
        "speechConfig": {"multiSpeakerVoiceConfig": {"speakerVoiceConfigs": [
            {"speaker": "Narrador", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": cfg["narrador"]}}},
            {"speaker": "Lu", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": cfg["lu"]}}},
        ]}},
    },
}
url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg['modelo']}:generateContent"
req = urllib.request.Request(url, data=json.dumps(body).encode(),
                             headers={"Content-Type": "application/json", "x-goog-api-key": os.environ["GEMINI_API_KEY"]})
try:  # um pedido só: se falhar, não tenta de novo (pedido com erro também gasta a cota)
    with urllib.request.urlopen(req, timeout=240) as r:
        pcm = base64.b64decode(json.loads(r.read())["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
except urllib.error.HTTPError as e:
    msg = f"HTTP {e.code} {e.read().decode(errors='ignore')[:600]}"
    (out / "erros.txt").write_text(msg + "\n")
    sys.exit(msg)

dlg = out / "dialogo.wav"
with wave.open(str(dlg), "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm)
total = len(pcm) / 2 / SR

# pausas do diálogo; os cortes vão no meio das (n-1) pausas mais longas
det = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(dlg), "-af", "silencedetect=noise=-38dB:d=0.25", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
ini = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", det)]
fim = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", det)]
pausas = [(b - a, a, b) for a, b in zip(ini, fim) if 0.3 < a and b < total - 0.3]
cortes = sorted(sorted(pausas, reverse=True)[: len(falas) - 1], key=lambda p: p[1])
if len(cortes) != len(falas) - 1:
    sys.exit(f"achei {len(cortes)} pausas para {len(falas)} falas; confira dialogo.wav")
limites = [0.0] + [(a + b) / 2 for _, a, b in cortes] + [total]
info = []
for i, f in enumerate(falas):
    a, b = limites[i], limites[i + 1]
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(dlg), "-ss", f"{a:.3f}", "-to", f"{b:.3f}",
                    "-af", "silenceremove=start_periods=1:start_threshold=-40dB,areverse,silenceremove=start_periods=1:start_threshold=-40dB,areverse",
                    "-ar", str(SR), "-ac", "1", str(out / f"{f['id']}.wav")], check=True)
    with wave.open(str(out / f"{f['id']}.wav")) as w:
        dur = w.getnframes() / w.getframerate()
    info.append({**f, "de": round(a, 2), "dur": round(dur, 2)})
    print(f"ok {f['id']} {f['quem']} {dur:.1f}s", flush=True)
(out / "falas.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
print(f"diálogo {total:.1f}s, 1 pedido ao Gemini", flush=True)
