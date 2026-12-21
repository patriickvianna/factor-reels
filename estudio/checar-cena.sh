#!/usr/bin/env bash
# Régua automática de fluidez do código das cenas (GUT #328, PTK 21/12: "quero algo mais fluído e natural").
# Uso: bash estudio/checar-cena.sh [arquivos...]   (sem argumentos: todas as cenas e temas)
# Reprova o que fazia os Reels saírem tremidos:
#  1) câmera que recomeça o movimento no meio da tomada (partes de 2,8 s) ou salta de ângulo (sub % 2);
#  2) balanço/tremor no tempo acima de 25 por segundo (a 30 quadros/s vira chacoalho aleatório);
#  3) auto-enquadramento em degraus grossos (0.01 * dist por quadro).
set -uo pipefail
cd "$(dirname "$0")/.."
B=remotion/src/explica
if [ "$#" -gt 0 ]; then ARQ=("$@"); else ARQ=($B/cenas/*.tsx $B/temas/*.tsx $B/AirFryer3D.tsx); fi
erro=0
for f in "${ARQ[@]}"; do
  [ -f "$f" ] || continue
  while IFS= read -r l; do echo "REPROVA $f:$l  -> câmera recomeça/salta no meio da tomada; use um movimento contínuo por tomada"; erro=1; done \
    < <(grep -nE 'sub % 2 === 1|Math\.ceil\(span / 2\.8\)' "$f" | cut -c1-140)
  while IFS= read -r l; do echo "REPROVA $f:$l  -> balanço rápido demais (máx. 25 por segundo); use empurrão amortecido"; erro=1; done \
    < <(grep -noE 'Math\.(sin|cos)\((t|tr|tt|d|dt|time|seg) \* (2[6-9]|[3-9][0-9]|[1-9][0-9]{2,})' "$f")
  while IFS= read -r l; do echo "REPROVA $f:$l  -> enquadramento em degraus grossos; use 0.002 * dist"; erro=1; done \
    < <(grep -nE 'sobe [+-]= 0\.01 \* dist|dist \*= 1\.04;' "$f" | cut -c1-140)
done
[ "$erro" = 0 ] && echo "fluidez do código: ok (${#ARQ[@]} arquivos)"
exit $erro
