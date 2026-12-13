"""Mosaico de conferência do Cenógrafo (GUT #234): quadros do tema novo em cima, air fryer (referência) embaixo.

  python render/mosaico.py /tmp/previa/quadro saida.jpg
(lê /tmp/previa/quadro_<t>.jpg para cada instante, em ordem numérica, e monta com estudio/referencia/airfryer_*.jpg)
"""
from __future__ import annotations

import glob
import re
import sys
from pathlib import Path

from PIL import Image

W, H = 270, 480
REF = Path(__file__).resolve().parent.parent / "estudio" / "referencia"


def _ordem(p: str) -> float:
    m = re.search(r"_([\d.]+)\.jpg$", p)
    return float(m.group(1)) if m else 0.0


def linha(arquivos: list[str]) -> Image.Image:
    im = Image.new("RGB", (W * max(1, len(arquivos)), H), (20, 18, 15))
    for i, f in enumerate(arquivos):
        im.paste(Image.open(f).convert("RGB").resize((W, H)), (i * W, 0))
    return im


if __name__ == "__main__":
    prefixo, saida = sys.argv[1], sys.argv[2]
    novos = sorted(glob.glob(prefixo + "_*.jpg"), key=_ordem)
    ref = sorted(glob.glob(str(REF / "airfryer_[0-9]*.jpg")), key=_ordem)
    if not novos:
        raise SystemExit("nenhum quadro encontrado em " + prefixo + "_*.jpg")
    a, b = linha(novos), linha(ref)
    m = Image.new("RGB", (max(a.width, b.width), H * 2 + 12), (0, 0, 0))
    m.paste(a, (0, 0))
    m.paste(b, (0, H + 12))
    m.save(saida, quality=85)
    print(saida, len(novos), "quadros novos x", len(ref), "da referência")
