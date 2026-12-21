#!/usr/bin/env bash
# Cena nova vinda do ramo cena/<chave> (GUT #327, PTK 21/12). Usado pelo cinema.yml.
#   trazer: se a cena ainda não está no main, copia do ramo só os arquivos de cenas/ e temas/ (para renderizar).
#   juntar: depois do vídeo entregue, grava esses arquivos no main e apaga o ramo.
# Nunca traz nada fora de remotion/src/explica/cenas e temas. O temas/index.ts NÃO é copiado do ramo
# (poderia apagar outra cena publicada no meio-tempo): só acrescenta o tema novo na lista do main.
set -euo pipefail
modo="${1:?trazer|juntar}"
CENA="$(printf '%s' "${CENA:-}" | tr -cd 'a-z0-9_')"
[ -n "$CENA" ] || { echo "sem cena no pedido"; exit 0; }
RAMO="cena/$CENA"
IDX=remotion/src/explica/temas/index.ts
if ! git ls-remote --exit-code --heads origin "$RAMO" >/dev/null 2>&1; then
  echo "sem ramo $RAMO: a cena já está no main"; exit 0
fi

aplicar() {
  git fetch -q --depth 1 origin "$RAMO"
  mapfile -t ARQ < <(git ls-tree -r --name-only FETCH_HEAD -- remotion/src/explica/cenas remotion/src/explica/temas \
    | grep -E '^remotion/src/explica/(cenas|temas)/[A-Za-z0-9_./-]+\.tsx?$' | grep -v "^$IDX$")
  [ "${#ARQ[@]}" -gt 0 ] || { echo "ramo $RAMO sem arquivos de cena"; exit 1; }
  git checkout FETCH_HEAD -- "${ARQ[@]}"
  [ -f "remotion/src/explica/temas/$CENA.tsx" ] || { echo "falta temas/$CENA.tsx no ramo"; exit 1; }
  if ! grep -q "from \"./$CENA\"" "$IDX"; then
    sed -i "0,/^import type { TemaCinema }/s//import { $CENA } from \".\/$CENA\";\n&/" "$IDX"
    sed -i "s/^export const TEMAS: Record<string, TemaCinema> = { \(.*\) };/export const TEMAS: Record<string, TemaCinema> = { \1, $CENA };/" "$IDX"
    grep -q "$CENA };" "$IDX" || { echo "não consegui pôr $CENA em temas/index.ts"; exit 1; }
  fi
  git add -- "${ARQ[@]}" "$IDX"
  git diff --cached --stat | tail -6
}

if [ "$modo" = "trazer" ]; then aplicar; echo "cena $CENA trazida do ramo para renderizar"; exit 0; fi

# juntar: sempre a partir do main mais novo; até 3 tentativas se outro envio chegar antes
for i in 1 2 3; do
  git fetch -q --depth 1 origin main
  git checkout -q -B juntar FETCH_HEAD
  aplicar
  git -c user.name="Robo cinema" -c user.email="noreply@github.com" commit -q -m "Cena $CENA (video entregue pelo robo cinema, GUT #327)" || { echo "nada a juntar"; break; }
  if git push -q origin HEAD:main; then break; fi
  [ "$i" = 3 ] && { echo "não consegui juntar no main"; exit 1; }
  sleep 5
done
git push -q origin ":refs/heads/$RAMO" && echo "cena $CENA no main; ramo $RAMO apagado"
