"""Teste (GUT #121 e #122): voz do Gemini-TTS em pt-BR e clipes reais da Pixabay para o gancho.

Só gera arquivos de teste para o PTK ouvir e ver; não mexe no robô nem publica nada.
Chaves (segredos do GitHub): GEMINI_API_KEY (Google AI Studio, nível grátis) e PIXABAY_API_KEY.
Uso: python render/teste_gemini_pixabay.py out/teste
"""
from __future__ import annotations

import base64
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).parent))
from explica_amostra import TEMAS  # noqa: E402

MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
# vozes prontas do Gemini; o estilo vai na instrução (tom de conversa, volume normal, sem gritar)
VOZES = {"achird": "Achird", "charon": "Charon", "aoede": "Aoede"}
ESTILO = (
    "Leia em português do Brasil, com sotaque brasileiro neutro, como um criador de conteúdo explicando uma curiosidade "
    "para um amigo: tom de conversa, volume normal, ritmo ágil e fluido, sem gritar, sem exagero e sem pausas longas "
    "entre as frases. Texto:\n"
)
PIXABAY_BUSCAS = ["french fries", "air fryer", "frying potatoes"]


def _post(url: str, body: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def voz(out: Path) -> list[str]:
    key = os.environ["GEMINI_API_KEY"]
    texto = " ".join(say or cap for cap, say, _ in TEMAS["airfryer"]["linhas"])
    feitos = []
    for nome, voice in VOZES.items():
        body = {
            "contents": [{"parts": [{"text": ESTILO + texto}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}}},
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}"
        for tentativa in range(3):
            try:
                r = _post(url, body)
                pcm = base64.b64decode(r["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
                a = np.frombuffer(pcm, dtype=np.int16)
                sf.write(out / f"voz-gemini-{nome}.wav", a, 24000)
                feitos.append(nome)
                print(f"voz {nome}: {len(a) / 24000:.1f} s", flush=True)
                break
            except urllib.error.HTTPError as e:
                msg = e.read().decode()[:300]
                print(f"voz {nome}: HTTP {e.code} {msg}", flush=True)
                if e.code == 429 and tentativa < 2:
                    time.sleep(40)
                    continue
                break
        time.sleep(8)  # respeita o limite por minuto do nível grátis
    return feitos


UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) FactorOfertas/1.0"}


def _get(url: str, timeout: int = 60) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def clipes(out: Path) -> list[str]:
    key = os.environ["PIXABAY_API_KEY"].strip()
    feitos = []
    for termo in PIXABAY_BUSCAS:
        q = urllib.parse.urlencode({"key": key, "q": termo, "video_type": "film", "per_page": 5, "safesearch": "true"})
        try:
            hits = json.loads(_get(f"https://pixabay.com/api/videos/?{q}")).get("hits", [])
        except urllib.error.HTTPError as e:
            print(f"pixabay {termo}: HTTP {e.code} {e.read().decode(errors='ignore')[:200]}", flush=True)
            continue
        for h in hits[:2]:
            v = h["videos"].get("medium") or h["videos"].get("small")
            if not v or not v.get("url"):
                continue
            nome = f"clipe-{termo.replace(' ', '-')}-{h['id']}.mp4"
            (out / nome).write_bytes(_get(v["url"], 120))
            feitos.append(nome)
            print(f"clipe {termo}: id {h['id']}, {h.get('duration')} s, tags: {h.get('tags')}", flush=True)
    return feitos


if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "out/teste")
    out.mkdir(parents=True, exist_ok=True)
    v = [] if os.environ.get("PULAR_VOZ") else voz(out)
    c = clipes(out)
    print(json.dumps({"vozes": v, "clipes": c}))
    if not v and not c:
        sys.exit(1)
