"""Teste (GUT #138): quadros da Personagem 01 (ficha do PTK) gerados no Gemini com a ficha como referência.

Descobre sozinho qual modelo de imagem a chave gratuita aceita, gera 1 imagem por cena e para no
primeiro erro de cota (sem insistir). Saída: amostras/personagens/saida/*.png + relatorio.txt
Uso: python amostras/personagens/cenas_personagem.py amostras/personagens/cenas.json
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

API = "https://generativelanguage.googleapis.com/v1beta"
KEY = os.environ["GEMINI_API_KEY"]
log = []


def diz(msg: str) -> None:
    print(msg, flush=True)
    log.append(msg)


def chama(url: str, body: dict | None = None) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None,
                                 headers={"Content-Type": "application/json", "x-goog-api-key": KEY})
    with urllib.request.urlopen(req, timeout=240) as r:
        return json.loads(r.read())


def modelos_de_imagem() -> list[str]:
    nomes, token = [], ""
    while True:
        d = chama(f"{API}/models?pageSize=200" + (f"&pageToken={token}" if token else ""))
        for m in d.get("models", []):
            n = m["name"].split("/", 1)[1]
            if "image" in n and "generateContent" in m.get("supportedGenerationMethods", []):
                nomes.append(n)
        token = d.get("nextPageToken", "")
        if not token:
            break
    # os "flash" primeiro (são os que costumam ter cota gratuita)
    return sorted(set(nomes), key=lambda n: (("flash" not in n), n))


def gera(modelo: str, ficha_b64: str, texto: str, proporcao: str) -> bytes:
    body = {
        "contents": [{"parts": [{"inlineData": {"mimeType": "image/jpeg", "data": ficha_b64}}, {"text": texto}]}],
        "generationConfig": {"responseModalities": ["TEXT", "IMAGE"], "imageConfig": {"aspectRatio": proporcao}},
    }
    d = chama(f"{API}/models/{modelo}:generateContent", body)
    for p in d["candidates"][0]["content"]["parts"]:
        if "inlineData" in p:
            return base64.b64decode(p["inlineData"]["data"])
    raise RuntimeError("resposta sem imagem: " + json.dumps(d)[:300])


def main() -> None:
    cfg = json.loads(Path(sys.argv[1]).read_text())
    out = Path("amostras/personagens/saida")
    out.mkdir(parents=True, exist_ok=True)
    ficha = base64.b64encode(Path(cfg["ficha"]).read_bytes()).decode()
    candidatos = modelos_de_imagem()
    diz("modelos de imagem disponíveis: " + ", ".join(candidatos))
    modelo = None
    feitas = 0
    for cena in cfg["cenas"]:
        texto = cfg["base"] + "\n\nShot: " + cena["texto"]
        tentar = [modelo] if modelo else candidatos
        for m in tentar:
            try:
                img = gera(m, ficha, texto, cfg["proporcao"])
            except urllib.error.HTTPError as e:
                corpo = e.read().decode(errors="ignore")
                diz(f"{cena['nome']} / {m}: HTTP {e.code} {corpo[:400]}")
                continue
            except Exception as e:
                diz(f"{cena['nome']} / {m}: {e}")
                continue
            (out / f"{cena['nome']}.png").write_bytes(img)
            modelo = m
            feitas += 1
            diz(f"ok {cena['nome']} com {m} ({len(img) // 1024} KB)")
            break
        if not modelo:
            break   # nenhum modelo aceitou: para aqui, sem gastar mais pedidos
    diz(f"feitas {feitas} de {len(cfg['cenas'])}")
    (out / "relatorio.txt").write_text("\n".join(log) + "\n")
    if not feitas:
        sys.exit(1)


if __name__ == "__main__":
    main()
