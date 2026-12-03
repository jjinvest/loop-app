# LOOP 3.0 / AKITEMM — instrução permanente de execução

**Ordem obrigatória do proprietário: CRIAR → TESTAR → CORRIGIR → TESTAR NOVAMENTE → APROVAÇÃO EXPLÍCITA → PUBLICAR NO REAL → CONFERIR NO DOMÍNIO REAL.**

**Antes de qualquer mudança funcional:** ler [docs/LEIA_PRIMEIRO_ESSENCIA_UNICA_LOOP_AKITEMM_21NOV2026.md](docs/LEIA_PRIMEIRO_ESSENCIA_UNICA_LOOP_AKITEMM_21NOV2026.md). Ela registra a decisão vigente do proprietário: AKITEMM vende, fila cresce mesmo com porteira fechada, caixa acumula, porteira aplica as travas, relógio dá o ritmo e catraca executa no tabuleiro. **Em mensagens, enviar somente links originais VILELA, nunca URL genérica, laboratório ou preview.** A aprovação de tela e resultado pertence ao proprietário, após publicação real verificável.

Ler este documento antes de atuar no projeto. Cumprir todas as etapas em toda alteração, sem exigir que o proprietário repita esta instrução.

1. Executar exatamente o pedido. Reutilizar código, rotas, banco, serviços, interface e fluxos já existentes. Não criar sistemas paralelos, prévias, atalhos, duplicações nem gambiarras.
2. **Não mudar o que não foi solicitado.** Preservar cores, fotos, molduras, textos, componentes, organização visual e funcionalidades já aprovadas. Manter as travas visuais. Se a solução exigir mudar algo fora do pedido, avisar o proprietário **antes** dessa mudança.
3. Implementar o fluxo completo, não apenas abrir a página. Conferir cliques, painéis, leitura, gravação, atualização, retorno e comportamento em PC/celular.
4. Testar a função solicitada de ponta a ponta e executar os testes de regressão, autorização, segurança, isolamento de contas, dados, integridade e proteção visual relevantes.
5. Se algum teste falhar, **corrigir a causa e repetir os testes**. Não editar provas para disfarçar falhas nem publicar com validação incompleta.
6. **Publicar somente após aprovação explícita do proprietário** na infraestrutura REAL existente e verificar: implantação da versão correta, saúde do serviço, domínio público e operação da função no endereço publicado. CI verde, código corrigido ou status SUCCESS do deploy, isoladamente, **não** significam entrega final.
7. Informar ao proprietário somente o que foi efetivamente feito e verificado. Não dizer "pronto", "concluído", "funcional" ou "publicado" antes da verificação correspondente. Explicar objetivamente o que ainda falta, sem comunicados de commits ou longas justificativas.
8. Não tratar valores fictícios como saldos reais. Funcionalidades internas devem operar na plataforma pública, mas pagamentos, giros financeiros e saques continuam condicionados a autorização e conciliação externas comprovadas.

**Critério de conclusão:** implementação → testes comprovados → ajustes necessários → retestes aprovados → aprovação explícita do proprietário → publicação real → prova funcional no sistema público.

Regra reafirmada pelo proprietário em 20/11/2026. A obrigação vale para todas as alterações futuras.

## Ordem vigente do proprietário — 28/11/2026: linguagem da interface

Não inserir nas telas avisos sobre dinheiro fictício, ausência de dinheiro real, simulação financeira, ausência de movimentação real ou textos equivalentes. Usar status objetivos da operação (pendente, confirmado, indisponível, aguardando START) e erros concretos. A ordem vale para Escritório, Operador, Central, loja e estados transitórios. Preservar internamente a procedência dos registros, flags, auditorias e travas; não apagar histórico técnico nem alterar saldos, permissões ou mecanismos financeiros. Não apresentar registro de uma fonte como sendo de outra.

Na aba Posições do Operador, Atualizar posições pertence ao quadro FILAS e Gerenciar na Central fica ao final da aba. Reutilizar os mesmos controles e rotas.

## Ordem vigente — 01/12/2026: START, STOP e relógio

Leitura obrigatória: [continuidade START/STOP e relógio](docs/CONTINUIDADE_VIGENTE_START_STOP_RELOGIO_01DEZ2026.md). A decisão mais recente substitui as regras anteriores de dois comandos obrigatórios para iniciar a distribuição. START e programação válida são dois acessos ao mesmo estado de início no ensaio; STOP afeta somente a distribuição. A AKITEMM e a fila permanecem vivas. Não confundir especificação registrada com função implementada; manter controles financeiros e dados fictícios segregados.

## Marco aprovado de 01/12/2026

Antes de novos ajustes na Distribuição, ler [registro de aceite e preservação](docs/MARCO_APROVADO_START_LOOP_01DEZ2026.md). O código publicado aprovado pelo proprietário foi preservado na branch `preservacao/loop-3-0-start-aprovado-20261201`. Não reescrever essa referência. Não confundir preservação de código com backup de dados.

## Política vigente — 01/12/2026: branches e rastreabilidade

Criar, testar, corrigir e retestar exclusivamente em `desenvolvimento`. Registrar cada implementação no `CHANGELOG.md` com objetivo, alterações, evidências e pendências. Após aprovação explícita do proprietário, promover a revisão validada para `main` (REAL) e publicar no Railway, conferindo o domínio real. Durante a migração, preservar a branch atualmente publicada; não mudar bancos de dados, não excluir branches não auditadas e não alterar telas fora da missão. Esta política substitui referências anteriores à branch de trabalho, sem modificar regras de negócio.
