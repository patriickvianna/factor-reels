"""Teste (GUT #139): uma faixa de voz por fala do roteiro (Gemini TTS, chave gratuita).
Saída: amostras/historinha/saida/<id>.wav (24 kHz mono) + falas.json com as durações.
Uso: python amostras/historinha/vozes.py amostras/historinha/roteiro.json
"""
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

cfg = json.loads(Path(sys.argv[1]).read_text())
out = Path("amostras/historinha/saida")
out.mkdir(parents=True, exist_ok=True)
key = os.environ["GEMINI_API_KEY"]
url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg['modelo']}:generateContent"
info = []
for f in cfg["falas"]:
    texto = f"{cfg['estilo']} Fale como {f['como']}: {f['texto']}"
    body = {"contents": [{"parts": [{"text": texto}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": f["voz"]}}}}}
    pcm = b""
    for t in range(3):
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "x-goog-api-key": key})
            with urllib.request.urlopen(req, timeout=180) as r:
                pcm = base64.b64decode(json.loads(r.read())["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
            break
        except urllib.error.HTTPError as e:
            msg = f"{f['id']}: HTTP {e.code} {e.read().decode(errors='ignore')[:600]}"
            print(msg, flush=True)
            with open(out / "erros.txt", "a") as fe:
                fe.write(msg + "\n")
            if e.code in (500, 503) and t < 2:
                time.sleep(20)
                continue
            raise
    with wave.open(str(out / f"{f['id']}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(24000)
        w.writeframes(pcm)
    dur = len(pcm) / 2 / 24000
    info.append({**f, "dur": round(dur, 2)})
    print(f"ok {f['id']} {dur:.1f}s", flush=True)
(out / "falas.json").write_text(json.dumps(info, ensure_ascii=False, indent=1))
