# Estúdio Factor — uma rodada por dia (GUT #234, decisão do PTK em 13/12)

Uma tarefa agendada só faz, em sequência: (segunda) Analista → Roteirista → Revisor → Cenógrafo.
Cada etapa grava o que terminou no banco; se a rodada cair no meio, a do dia seguinte continua de onde parou.

**Rodada extra das 14h41 (PTK, 16/12): só quando há prazo.** Uma segunda tarefa agendada roda às 14h41 e faz SÓ o Cenógrafo
(e nada mais), e só se existir Reels aprovado sem vídeo que vai ao ar em menos de 36 h:
`select id, title, plan_at from reels where status in ('fila','rascunho') and video_url is null and review_status = 'aprovado' and plan_at < now() + interval '36 hours' order by plan_at;`
Sem nenhuma linha → responde "Rodada extra: nada com prazo." e termina na hora (para não gastar o uso do plano).

## Passo 0 (sempre)
`select public.production_paused() as p, public.tool_gate('agentes', 1) as limite_ok, public.tool_gate('banco', 0) as banco_ok;`
- p = true → "Produção pausada: nada feito." e termine (a não ser que a tarefa diga MODO TESTE).
- A PUBLICAÇÃO pausada (`operation_paused()`) NÃO para o Estúdio (PTK, 14/12): com ela pausada, o Estúdio continua produzindo e
  o conteúdo fica na fila, pronto, até a publicação voltar. Nunca publique nem agende nada por conta própria.
- limite_ok ou banco_ok = false → "Limite de uso perto do teto (Gestão → Limites): nada feito." e termine.

## Passo 0b (sempre): o mapa do processo
`select public.agent_guidelines_get('processo') as processo, public.agent_guidelines_get('reels') as padrao;`
- Leia o MAPA DO PROCESSO antes de qualquer etapa: ele diz de onde vem o que cada papel recebe e para onde vai o que entrega,
  em que status, e o que fazer quando algo muda. Ele vale sobre este arquivo e sobre os manuais de cada papel; se encontrar
  diferença, siga o mapa e abra o alerta 'processo:<papel>' pedindo a correção do manual.
- Grave no summary do agent_runs de cada papel: "processo_versao" e "padrao_versao" lidos.

## Passo 0c (sempre): as lições aprendidas (ALTO APRENDIZADO, PTK 15/12)
Antes de cada papel trabalhar: `select public.aprendizados_get('<papel>');` (roteirista, revisor, cenografo ou analista; já vêm junto as
lições 'geral'). Cada lição tem a REGRA para não repetir um erro que já aconteceu: siga todas. As de maior "vezes" são as que mais
se repetiram: atenção redobrada nelas. Grave no summary do agent_runs: "licoes_lidas": N.
- **Aprender com o que deu certo (PTK 16/12):** o Roteirista lê também `select public.melhores_posts(60, 3);` antes de escrever e
  copia o padrão do post que mais performou: formato/tema, gancho, estrutura e estilo da legenda, hashtags, dia e horário
  (as lições tipo "acerto" já trazem esse padrão resumido). Toda segunda, o Analista compara a semana com o recordista; se um post
  novo o superar, registra o novo padrão com `aprendizado_registrar('roteirista', 'Escrever um Reels (padrão do post que mais performou)', '—', '<números do post>', '<o padrão a copiar>', 'métricas')`
  e depois `update aprendizados set tipo = 'acerto' where papel = 'roteirista' and situacao = 'Escrever um Reels (padrão do post que mais performou)';`.

## Etapas
1. **Analista** (só às segundas-feiras, horário de Brasília): siga `estudio/analista.md`. O relatório da semana NÃO vai no fim
   desta rodada: o bot do Telegram manda ao PTK toda segunda às 8h02, lendo o registro `analista-semanal` em agent_runs.
2. **Roteirista**: siga `estudio/roteirista.md`.
3. **Revisor**: rode como um AJUDANTE SEPARADO (ferramenta Agent), que recebe só o texto de `estudio/revisor.md` e acesso ao Supabase,
   sem o raciocínio do Roteirista. Quem escreve não aprova o próprio texto. Se a ferramenta Agent não existir, faça a revisão você
   mesmo relendo tudo do banco, como se fosse a primeira vez.
4. **Cenógrafo**: siga `estudio/cenografo.md` para o Reels aprovado que ainda não tem cena. A conferência das fotos (passo 4 da régua)
   também deve ser feita com olhar crítico, comparando com a air fryer; na dúvida, reprove e corrija.

## Autocorreção (vale para todos os papéis; PTK, 13/12)
1. **Nunca começar do zero:** antes de cada etapa, veja o que ficou da rodada anterior e continue dali
   (roteiros e revisões já estão no banco; cenas em andamento ficam no ramo `cena/<chave>` do repositório).
2. **Mais tentativas, sem baixar a régua:** cada papel tenta até 5 vezes resolver um problema dentro do próprio trabalho
   (corrigir o roteiro recusado pelo banco). O Cenógrafo é exceção: continua até a cena passar, parando só se travar
   (3 tentativas sem consertar nada) ou após 2 horas (ver `estudio/cenografo.md`). A qualidade nunca é rebaixada para passar.
3. **Problema fora do seu papel** (falha no kit, no robô, numa função do banco, permissão, ferramenta fora do ar):
   não contorne nem mexa no que não é seu. Abra um pedido de correção e siga com o resto da rodada:
   - `insert into system_alerts (check_key, severity, message) values ('estudio:<papel>:<id>', 'atencao', '<o que falhou, onde (arquivo/função), o erro exato e a correção sugerida>') on conflict do nothing;`
   - UMA tarefa só no GUT por problema (o sino mostra alerta e tarefa; repetidos viram ruído). Antes, confira:
     `select id from priorities where status in ('aberta','fazendo') and notes like '%[chave: estudio:<papel>:<id>]%';`
     Se não existir: `insert into priorities (title, area, g, u, t, status, source, notes) values ('Estúdio: corrigir <resumo curto, até 80 letras>', 'Processos', 4, 4, 3, 'aberta', 'robo', '<dd/mm> <papel>: <detalhe e correção sugerida> [chave: estudio:<papel>:<id>]');`
     Nunca crie tarefa copiando a mensagem inteira do alerta no título ("Falha do robô: ...").
   - Trabalho que só ainda não terminou (ex.: cena que parou pelo limite de 2 horas e continua amanhã) NÃO é falha:
     registre em "pendente" no agent_runs e siga amanhã. Cena que TRAVOU vira alerta na hora (ver cenografo.md).
   - Na rodada seguinte, se o alerta estiver resolvido (`resolved_at` preenchido), tente de novo; se não, continue esperando sem repetir o pedido.
4. **Registre o que ficou pendente** no `summary` do agent_runs de cada papel (`"pendente": "<o quê>"`), para a próxima rodada saber.
5. **Aprenda com cada correção (ALTO APRENDIZADO):** sempre que algo seu sair errado e for corrigido — o banco recusou o roteiro,
   o Revisor devolveu, a régua reprovou e você consertou, um alerta seu foi resolvido, o PTK corrigiu algo — registre a lição:
   `select public.aprendizado_registrar('<papel>', '<quando acontece, curto>', '<o que deu errado>', '<o que foi feito>', '<REGRA para não repetir, direta>', '<origem: alerta/GUT/PTK>');`
   - Use a MESMA "situação" quando for o mesmo tipo de erro: a função soma "vezes" em vez de criar outra.
   - O **Revisor** registra a lição para o papel de quem errou (ex.: 'roteirista') toda vez que devolver um texto por um motivo
     que pode se repetir; assim o Roteirista para de cometer o mesmo erro.
   - Lição é regra para o futuro, não relato: escreva o que fazer, não só o que aconteceu.
   - Alerta que chega como "REINCIDENTE" quer dizer que a correção anterior não segurou: corrija a causa e atualize a lição.

## Ambiente
- Supabase: execute_sql no projeto fojvvrtctfowdhdgmske.
- Repositório: patriickvianna/factor-reels (público). Para gravar, anexe com add_repo (owner patriickvianna, repo factor-reels,
  access push) e clone como a ferramenta indicar. Chrome em /usr/bin/google-chrome (prévias do Remotion).
- Custo zero: nada de serviço pago. Segredos nunca no código ou no chat.

## Fim
Responda em até 6 linhas: o que cada etapa fez (feed, Reels, revisão, cena) e qualquer coisa que precise do PTK.
Na segunda, o Analista entra com uma linha só (o resumo da semana é do bot do Telegram, não desta resposta).
