"""Prévia de um Reels cinema SEM voz (GUT #234): props com tempos estimados, para fotografar quadros.

Usado pelo Cenógrafo (e por quem mexer numa cena) para conferir a cena 3D, os títulos e as cartelas antes do
vídeo de verdade. A voz real (Gemini) e os tempos exatos (Whisper) só existem no robô cinema.yml.

  python render/previa.py roteiro.json saida/props.json [--tema airfryer]

O roteiro é o JSON do banco (formato cinema: titulo, linhas[{legenda, fala?, cues{palavra: movimento}}], cena).
Ritmo estimado: ~3,4 palavras por segundo, pausa de 0,22 s em vírgula e 0,42 s em ponto (o #94 real teve 123 palavras em 38 s).
"""
from __future__ import annotations

import json
import re
import sys
import unicodedata
from pathlib import Path

WPS = 3.4
LEAD_IN = 0.25
TAIL = 1.6


def norm(w: str) -> str:
    w = unicodedata.normalize("NFD", w.lower())
    w = "".join(c for c in w if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", w)


def props_de(roteiro: dict, tema: str | None = None, handle: str = "@factorofertas") -> dict:
    t = LEAD_IN
    lines, cues = [], {}
    for ln in roteiro["linhas"]:
        palavras = ln["legenda"].split()
        gatilhos = {norm(k): v for k, v in (ln.get("cues") or {}).items()}
        words = []
        start = t
        for w in palavras:
            dur = max(0.16, 0.08 + len(norm(w)) * 0.042)
            words.append({"text": w, "start": round(t, 3), "end": round(t + dur, 3)})
            k = norm(w)
            if k in gatilhos and gatilhos[k] not in cues:
                cues[gatilhos[k]] = round(t, 3)
            t += dur + (0.42 if w.endswith((".", "?", "!")) else 0.22 if w.endswith((",", ":", ";")) else 0.03)
        lines.append({"text": ln["legenda"], "start": round(start, 3), "end": round(words[-1]["end"], 3), "words": words})
        faltando = set(gatilhos.values()) - set(cues)
        if faltando:
            raise SystemExit(f"cue sem palavra na linha: {ln['legenda']!r} → {sorted(faltando)}")
    titulo = str(roteiro.get("titulo", "")).split(":", 1)[-1].strip()
    return {"tema": tema or roteiro.get("cena"), "titulo": titulo, "lines": lines, "cues": cues, "audio": "",
            "duration": round(t + TAIL, 2), "handle": handle, "estilo": "cinema"}


if __name__ == "__main__":
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    tema = sys.argv[sys.argv.index("--tema") + 1] if "--tema" in sys.argv else None
    p = props_de(json.loads(src.read_text()), tema)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(p, ensure_ascii=False, indent=1))
    print(json.dumps({"tema": p["tema"], "duracao": p["duration"], "cues": p["cues"]}, ensure_ascii=False))
