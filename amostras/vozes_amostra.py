"""Amostras de voz para as historinhas 3D (GUT #136).

Gera uma faixa por voz feminina candidata, sempre com a Achird narrando, num pedido só
ao Gemini (duas vozes no mesmo pedido). Saída: amostras/saida/voz-<Nome>.mp3 (-14 LUFS).
Uso: python amostras/vozes_amostra.py amostras/vozes.json
"""
import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

SR = 24000


def gerar(cfg: dict, voz_lu: str) -> bytes:
    key = os.environ["GEMINI_API_KEY"]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{cfg['modelo']}:generateContent"
    texto = cfg["estilo"] + "\n" + "\n".join(f"{quem}: {fala}" for quem, fala in cfg["falas"])
    body = {
        "contents": [{"parts": [{"text": texto}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"multiSpeakerVoiceConfig": {"speakerVoiceConfigs": [
                {"speaker": "Narrador", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": cfg["narrador"]}}},
                {"speaker": "Lu", "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voz_lu}}},
            ]}},
        },
    }
    for tentativa in range(3):
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "x-goog-api-key": key})
            with urllib.request.urlopen(req, timeout=180) as r:
                data = json.loads(r.read())
            return base64.b64decode(data["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
        except urllib.error.HTTPError as e:
            print(f"gemini {voz_lu}: HTTP {e.code} {e.read().decode(errors='ignore')[:300]}", flush=True)
            if e.code in (500, 503) and tentativa < 2:
                time.sleep(30)
                continue
            raise
    raise RuntimeError("gemini: sem resposta")


def main() -> None:
    cfg = json.loads(Path(sys.argv[1]).read_text())
    out = Path("amostras/saida")
    out.mkdir(parents=True, exist_ok=True)
    feitas = []
    for voz in cfg["vozes_lu"]:
        try:
            pcm = gerar(cfg, voz)
        except Exception as e:  # uma voz que falha não derruba as outras
            print(f"falhou {voz}: {e}", flush=True)
            continue
        wav = out / f"voz-{voz}.wav"
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm)
        mp3 = out / f"voz-{voz}.mp3"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-af", "loudnorm=I=-14:TP=-1",
                        "-ar", "44100", "-b:a", "160k", str(mp3)], check=True)
        print(f"ok {voz}: {len(pcm) / 2 / SR:.1f} s", flush=True)
        feitas.append(voz)
    (out / "pedidos.txt").write_text(f"{len(cfg['vozes_lu'])} pedidos ao Gemini; prontas: {', '.join(feitas)}\n")
    if not feitas:
        sys.exit(1)


if __name__ == "__main__":
    main()
