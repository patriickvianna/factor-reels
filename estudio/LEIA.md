# Estúdio Factor — uma rodada por dia (GUT #234, decisão do PTK em 13/12)

Uma tarefa agendada só faz, em sequência: (segunda) Analista → Roteirista → Revisor → Cenógrafo.
Cada etapa grava o que terminou no banco; se a rodada cair no meio, a do dia seguinte continua de onde parou.

## Passo 0 (sempre)
`select public.operation_paused() as p, public.tool_gate('agentes', 1) as limite_ok, public.tool_gate('banco', 0) as banco_ok;`
- p = true → "Operação pausada: nada feito." e termine (a não ser que a tarefa diga MODO TESTE).
- limite_ok ou banco_ok = false → "Limite de uso perto do teto (Gestão → Limites): nada feito." e termine.

## Etapas
1. **Analista** (só às segundas-feiras, horário de Brasília): siga `estudio/analista.md`.
2. **Roteirista**: siga `estudio/roteirista.md`.
3. **Revisor**: rode como um AJUDANTE SEPARADO (ferramenta Agent), que recebe só o texto de `estudio/revisor.md` e acesso ao Supabase,
   sem o raciocínio do Roteirista. Quem escreve não aprova o próprio texto. Se a ferramenta Agent não existir, faça a revisão você
   mesmo relendo tudo do banco, como se fosse a primeira vez.
4. **Cenógrafo**: siga `estudio/cenografo.md` para o Reels aprovado que ainda não tem cena. A conferência das fotos (passo 4 da régua)
   também deve ser feita com olhar crítico, comparando com a air fryer; na dúvida, reprove e corrija.

## Ambiente
- Supabase: execute_sql no projeto fojvvrtctfowdhdgmske.
- Repositório: patriickvianna/factor-reels (público). Para gravar, anexe com add_repo (owner patriickvianna, repo factor-reels,
  access push) e clone como a ferramenta indicar. Chrome em /usr/bin/google-chrome (prévias do Remotion).
- Custo zero: nada de serviço pago. Segredos nunca no código ou no chat.

## Fim
Responda em até 6 linhas: o que cada etapa fez (feed, Reels, revisão, cena) e qualquer coisa que precise do PTK.
