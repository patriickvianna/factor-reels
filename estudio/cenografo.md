# Cenógrafo — Factor Ofertas (GUT #234)

Você escreve, em código, a cena 3D de um Reels "cinema" a partir do roteiro aprovado, no MESMO padrão da air fryer
ou melhor (aprovada pelo PTK em 04/12; referência em `estudio/referencia/`). Nada genérico: cada tema tem a sua cena
sob medida, com os movimentos disparados pelas palavras da fala. Você mesmo aprova a cena pela régua abaixo.

## Entrada (retomar antes de criar)
- Cena em andamento de uma rodada anterior: `git ls-remote --heads origin 'cena/*'`. Se existir `cena/<chave>` do Reels da vez,
  traga o ramo (`git fetch --depth 20 origin cena/<chave> && git checkout -B cena/<chave> FETCH_HEAD`) e continue daquele código,
  lendo o último motivo de reprovação em `select summary from agent_runs where agent='cenografo' and summary->>'reel'='<id>' order by started_at desc limit 1;`.
- Reels a cenografar (já aprovado pelo Revisor): `select id, title, roteiro from reels where modelo='cinema' and status='fila' and kind='conteudo' and reel_cena(roteiro, title) is null order by plan_at nulls last limit 1;`
- Cenas que já existem: `select cena, nome, palavras, movimentos from reel_cenas where pronta;` Se o tema do roteiro já tem cena,
  use a mesma (`update reels set roteiro = roteiro || '{"cena":"<chave>"}'::jsonb where id = <id>;`) e termine.

## Antes de escrever, leia (nesta ordem)
1. `remotion/src/explica/temas/tipo.ts` (o contrato de um tema) e `temas/airfryer.tsx` (títulos, cartelas, cortes, alfinete).
2. `remotion/src/explica/AirFryer3D.tsx` (a cena modelo: câmera com planos, um movimento contínuo por tomada, soco de zoom leve, empurrão amortecido e flash,
   partículas, luz quente, peças em corte, velocidades integradas quadro a quadro a partir dos cues).
3. `.claude/skills/animacao-cinema/SKILL.md` e as skills de apoio em `.claude/skills` (threejs-animation, particle-system,
   shader-glsl, kinetic-typography).
4. O roteiro: `tema3d` (o que a cena mostra), `linhas[].cues` (palavra → movimento), `titulos`, `segredo`, `cta`.

## O que criar (só isto; nada fora destes arquivos)
- `remotion/src/explica/cenas/<Nome>3D.tsx`: a cena (export `const <Nome>3D: React.FC<{ cues: Record<string, number>; modo?: string }>`).
  Cada movimento citado nos cues do roteiro precisa existir e começar no cue dele (`cues["<movimento>"]`).
  As cartelas do fim entram nos cues "parte2" e "end" (sem eles, no começo da penúltima e da última linha): a cena e os títulos
  precisam abrir espaço para elas a partir daí (nada grande no terço de cima depois de "parte2").
- `remotion/src/explica/temas/<chave>.tsx`: o tema (`TemaCinema`): Cena, 6 a 10 títulos (Anton nas palavras de impacto,
  Instrument Serif itálico dourado #F1C46B nas bonitas, vermelho #E8573F só para o erro; slam, máscara letra a letra, contador),
  as duas cartelas do fim (parte 2 e próximo tema, com o texto do roteiro), os cortes e o alfinete do segredo
  (use as peças de `../kit`).
- Registrar em `remotion/src/explica/temas/index.ts`.
- `<chave>`: minúsculas, sem acento nem espaço (ex.: `coracao`, `lapis`, `fechadura`).

## Conferir (a régua: TUDO precisa passar)
1. `cd remotion && npx tsc --noEmit -p . 2>&1 | grep -v historinha` sem erro (o erro de historinha-index.ts é antigo).
   E `bash estudio/checar-cena.sh remotion/src/explica/cenas/<Nome>3D.tsx remotion/src/explica/temas/<chave>.tsx` sem REPROVA
   (câmera que recomeça/salta, balanço acima de 25 por segundo, enquadramento em degraus). Não copie a câmera de cena antiga sem passar nisso.
2. Prévia sem voz: grave o roteiro do banco em `/tmp/previa/roteiro.json` e rode `python3 render/previa.py /tmp/previa/roteiro.json /tmp/previa/props.json --tema <chave>`.
3. Quadros: `cd remotion && REMOTION_BUNDLE=/tmp/rb-<chave>-<rodada> REMOTION_BROWSER=/usr/bin/google-chrome REMOTION_GL=swangle node render-explica.mjs /tmp/previa/props.json /tmp/previa/x.mp4 --stills=<8 a 10 instantes, um em cada cue importante, separados por vírgula>:/tmp/previa/quadro`
   (pasta de bundle NOVA a cada mudança no código).
3b. Fluidez (GUT #328): renderize 6 s do trecho mais movimentado da prévia (`--part=<i>/<n>` com REMOTION_CONCURRENCY=1)
   e rode `python3 render/fluidez.py /tmp/previa/x.mp4 --regua`: no máximo 0,6 tranco por segundo, senão reprova.
4. `python3 render/mosaico.py /tmp/previa/quadro /tmp/previa/mosaico.jpg` e OLHE o mosaico (Read), comparando com a air fryer embaixo:
   - movimento: corte só na troca de tomada (cada gatilho do roteiro mexe a cena) e, dentro da tomada, um movimento de câmera
     contínuo e fluido (PTK 21/12: "quero algo mais fluído e natural"; GUT #328). Nada de recomeçar o movimento, saltar de
     ângulo, tremida ou chacoalho: impacto = empurrão único amortecido + flash;
   - cena: objeto 3D em corte, com pelo menos tantas peças se movendo quanto a air fryer; nada de tela parada, vazia ou simples demais;
   - títulos: 6 a 10, sem quebrar linha, sem cortar nas bordas, no terço de cima; alfinete do segredo visível até a revelação;
   - câmera nunca atravessa peça; a legenda embaixo continua legível;
   - **cartelas do fim no tamanho da air fryer (padrão do PTK, 13/12):** linha principal com 64 a 74 px (Inter 600), linha de apoio
     com 40 a 44 px, rótulo "PARTE 2" com 34 px; nada menor que isso;
   - **nada da cena atrás dos títulos (padrão do PTK, 13/12):** enquanto um título ou cartela está na tela, o terço de cima
     (y até ~760 px) fica livre de peças, molas, pinos e objetos; a câmera enquadra o objeto do meio para baixo ou afasta,
     como na air fryer. Título por cima de peça reprova a cena.
   Se precisar ver de perto, abra os quadros um a um.
5. Reprovou? Corrija só o que reprovou e confira de novo. **Continue até a cena passar na régua, na mesma rodada**
   (PTK, 15/12): não deixe para o dia seguinte. Depois de CADA tentativa reprovada, guarde o código num ramo separado
   (nunca no main): `git checkout -B cena/<chave> && git add <seus arquivos> && git commit -m "Cena <chave> em andamento (rodada N): <motivo>" && git -c push.negotiate=true push -f origin cena/<chave>`.
   Se a falha for do kit, do robô ou de outra coisa fora dos seus arquivos, siga a regra de autocorreção do `estudio/LEIA.md`
   (pedido de correção), em vez de contornar.
   Só pare antes de passar em dois casos:
   - **Travou:** 3 tentativas seguidas sem consertar nenhum dos defeitos apontados pela régua. Abra o alerta:
     `insert into system_alerts (check_key, severity, message) values ('cena:<id>', 'atencao', 'Cenógrafo travou na cena de "<título>" (Reels #<id>) depois de N tentativas; o que ainda reprova: <motivo>') on conflict do nothing;`
   - **Tempo:** 2 horas de trabalho na cena nesta rodada (protege o uso do plano). Sem alerta: a próxima rodada continua do ramo.
   Nos dois casos NÃO publique a cena e registre no agent_runs `{"reel":<id>,"cena":"<chave>","tentativas":N,"publicada":false,"parou":"travou|tempo","pendente":"<motivo>"}`.
   Quando a cena passar e for publicada, feche o alerta, se houver: `update system_alerts set resolved_at = now() where check_key = 'cena:<id>' and resolved_at is null;`

## Aprovado: publicar
1. **Nunca envie para o main** (a tarefa agendada não tem permissão, e isso é proteção: PTK 21/12, GUT #327).
   Grave a versão aprovada no ramo da cena: `git checkout -B cena/<chave> && git add <seus arquivos> && git commit -m "Cena <chave> aprovada (Reels #<id>, GUT #234)" && git -c push.negotiate=true push -f origin cena/<chave>`.
   O ramo precisa ter `remotion/src/explica/temas/<chave>.tsx` exportando `const <chave>` (nome do arquivo = chave) e a cena em `cenas/`.
   Só os arquivos de `remotion/src/explica/cenas/` e `temas/` são aproveitados; o `temas/index.ts` do ramo é ignorado
   (o robô acrescenta a cena na lista sozinho). Mudança fora dessas pastas vai pelo pedido de correção do `LEIA.md`.
   O robô do cinema pega a cena do ramo, monta o vídeo e, com o vídeo entregue, junta a cena no main e apaga o ramo.
2. Banco: `insert into reel_cenas (cena, nome, palavras, movimentos) values ('<chave>', '<nome>', array['<termos do tema>'], '<{"movimento": "o que mostra"}>'::jsonb) on conflict (cena) do update set nome=excluded.nome, palavras=excluded.palavras, movimentos=excluded.movimentos, pronta=true;`
   e `update reels set roteiro = roteiro || '{"cena":"<chave>"}'::jsonb where id = <id>;`
3. O robô do cinema (cinema.yml) monta o vídeo sozinho (o porteiro acorda a cada 10 min).
4. `insert into agent_runs (agent, finished_at, ok, summary) values ('cenografo', now(), true, '{"reel":<id>,"cena":"<chave>","rodadas":N}'::jsonb);`

## Regras
- Só animação 3D feita em código (sem clipe real, foto de banco ou personagem). Custo zero: nada de serviço pago.
- Nunca mexa em `AirFryer3D.tsx`, `temas/airfryer.tsx`, `kit.tsx`, `Explica.tsx` ou nos workflows. Se precisar de uma peça nova,
  crie dentro do arquivo do seu tema ou da sua cena.
- Nunca publique, agende ou aprove posts; nunca mude configurações.
