---
name: animacao-cinema
description: Produz Reels explicativos 100% 3D no padrão "animação cinema" da Factor Ofertas (roteiro, voz Achird, legenda v3, cortes, títulos animados). Use quando o PTK pedir "animação cinema" ou um Reels explicativo 3D.
---

# Animação cinema (padrão aprovado pelo PTK em 04/12/2026)

Referência aprovada: Release `explica-airfryer-cinema-20261204-2003`. A receita completa, com as aulas do Reel de referência, está no doc do projeto `claude/padrao-reels-v3.md`.

## Etapas
1. **GUT primeiro.** Registre a tarefa na tabela `priorities`, sem preencher a coluna `total`. Custo zero, imagem só 3D. Mostre o roteiro e espere o OK.
2. **Roteiro v2.** Em `render/explica_amostra.py` → `TEMAS`, siga esta ordem:
   - gancho que contraria o senso comum;
   - "tem um erro… já já eu te mostro";
   - 4 a 5 passos, com números verdadeiros;
   - a revelação do erro;
   - a pergunta da parte 2;
   - "qual aparelho no próximo?".

   A legenda e a fala precisam ter o mesmo número de palavras ("200"/"duzentos"). As palavras-gatilho são os cues.
3. **Voz** `gm_achird` (Gemini-TTS, texto numa chamada só). O Whisper confere a fala (máximo 15%) e dá o instante de cada palavra. Teste rápido: `so_voz=true`.
4. **Legenda v3** (`Captions`):
   - uma palavra por vez, numa linha só, em y≈1360;
   - palavras de até 2 letras grudam na seguinte;
   - ponto e vírgula ficam ocultos; o ponto segura a palavra durante a pausa;
   - "?" e "!" animados; o tamanho segue a `forca` da voz.
5. **Edição cinema** (`estilo=cinema`):
   - corte seco a cada ≤2,8 s, com movimento próprio em cada plano e soco de zoom (+9%, 0,28 s);
   - tremida e flash nos impactos;
   - o gancho já abre por dentro e em movimento.
6. **Títulos** (`titulosCinema`, no terço de cima, com véu escuro):
   - Anton nas palavras de impacto, Instrument Serif itálico dourado (#F1C46B) nas palavras bonitas, vermelho (#E8573F) só para o erro;
   - entradas: slam, máscara letra a letra e contador numérico;
   - de 6 a 10 títulos, sem quebrar linha.
7. **Laço aberto:** alfinete "O ERRO: ???" do momento da promessa até a revelação. No fim, as cartelas da parte 2 e do próximo tema, com fundo translúcido.
8. **Cena 3D** feita em código (Three.js via @remotion/three). Os movimentos seguem os cues e as velocidades são integradas quadro a quadro. Modelo: `AirFryer3D.tsx`. Skills de apoio em `.claude/skills`: threejs-animation, particle-system, shader-glsl e kinetic-typography.
9. **Render:**
   - prévia: `render-explica.mjs … --stills=…` (com `swangle`, um bundle novo a cada mudança e no máximo 2 de concorrência);
   - final: `explica3d.yml` com `estilo=cinema` e 6 partes, pela REST do GitHub.
10. **Conferir** um mosaico de quadros: gancho legível, títulos sem quebrar linha, close sem atravessar peça, cartelas legíveis. Depois mande ao PTK.

## Regra de evolução
Um modelo novo aprovado só vira skill depois que o PTK validar e autorizar explicitamente. Ao chegar à versão final, ofereça e espere a autorização; nunca crie sozinho.
