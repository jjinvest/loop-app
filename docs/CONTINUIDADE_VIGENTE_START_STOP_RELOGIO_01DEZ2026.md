# LOOP 3.0 / AKITEMM — ordem vigente de continuidade — 01/12/2026

## Decisão do proprietário (00h54–00h56, Brasília)

Esta decisão substitui instruções anteriores que exigiam START e abertura da porteira como duas ações obrigatórias para iniciar a distribuição. É especificação de comportamento solicitada, NÃO declaração de implementação concluída.

- AKITEMM, Fila e Distribuição LOOP são os três blocos de um sistema integrado. A divisão em blocos facilita a construção, não implica criar outros painéis, sistemas ou endereços.
- A loja virtual AKITEMM continua operando. A fila reage às vendas elegíveis confirmadas e nunca é interrompida por START/STOP da distribuição. A qualificação de R$250 segue as regras vigentes dos produtos; não substituir a comprovação de origem do registro por um número visual.
- START na Distribuição LOOP é o comando geral da catraca. No ensaio, um único comando deve armar o relógio e permitir a entrada pela porteira, respeitando a programação; não exigir outro botão para o mesmo início. STOP interrompe a catraca e os eventos, preserva fila, programação, registros e histórico. Não interrompe a AKITEMM nem a entrada de posições elegíveis na fila.
- Salvar uma programação válida de início no relógio é outra forma de pedir START. START e relógio devem representar o mesmo estado persistido, e não dois estados contraditórios. Os controles manuais ficam na Distribuição LOOP, onde o operador acompanha o efeito de suas ações. O modo Parado não é um comando de início.
- Conforme a terminologia do proprietário: Manual = programação definida pelo operador; Automático = horário comercial 09h–18h. Parado = interrupção da catraca. O código atual usa rótulos Automático/Agendada para enums MANUAL/AUTOMATICA; essa divergência precisa ser revisada explicitamente, sem trocar regras ou rótulos por suposição.
- O relógio representa a programação e seus eventos efetivamente persistidos. Luzes e contadores devem refletir os registros, nunca fabricar eventos, valores ou pagamentos apenas porque o tempo passou. O painel de operador e cliente devem mostrar informações coerentes da fonte autorizada.
- A programação deve usar data e horário de Brasília; indicadores diários reiniciam à meia-noite sem apagar o histórico nem perder a posição do ciclo. Data de uma meta e data de hoje são informações distintas.
- Ajuste visual solicitado para depois do teste: pequena esfera com cronômetro regressivo dentro do espaço do relógio existente, indicando a espera até a primeira luz prevista. Preservar layout aprovado. Não criar outra tela.

## Limites de execução e responsabilidade

A regra acima descreve a intenção funcional do proprietário. A verificação deve usar dados fictícios persistidos, identificados e não sacáveis, sem misturar com contas financeiras reais ou gerar remessas. Reutilizar o núcleo de domínio e a interface existente; manter a separação da procedência dos dados. Não remover controles de autorização, conciliação, integridade ou proteção financeira. A operação comercial e a legalidade do modelo de remuneração dependem de avaliação independente e não estão autorizadas por este documento. O proprietário conduz o ensaio no painel; não iniciar ou apagar o lote em seu nome sem autorização específica.

## Estado verificado nesta passagem

- PR #168, revisão funcional `a962bcf585485d7cd5799ca9918f01bb5a63fb59`, deployment Railway `3c370946-f26f-4500-86c7-ff1423510d32`: SUCCESS. Os seis workflows do PR passaram.
- A inicialização registrou 1.000 posições fictícias e R$250.000 fictícios, zero eventos e giros, catraca ativa e porteira fechada. É uma fotografia da inicialização, não prova do estado atual.
- No teste do proprietário, o painel mostrou 1.000 posições, meta 66 luzes, zero eventos/ciclos, previsão com porteira fechada, --:-- e meta datada de 30/11/2026. A data da meta precisava ser corrigida. Isso não prova que a execução completa esteja funcionando.
- PR #168 conecta salvar programação à ativação do relógio de conferência, mas ainda conserva a porteira independente. Portanto a nova equivalência START/relógio/porteira e a comprovação da execução publicada continuam PENDENTES; não declarar prontidão do sistema.
- O checkout comercial e pagamentos reais não foram liberados. Não confundir testes automatizados, deploy SUCCESS e aceite funcional no navegador.

## Próximo executor

Ler este registro antes do histórico, conferir HEAD, arquivos e publicação; preservar as telas e os dados existentes. Validar o comportamento acima em ensaio sem dinheiro real, incluindo parada, retomada, data futura, janela de horário, fila viva durante STOP, idempotência e coerência das projeções. Só marcar o aceite quando houver prova da execução no painel existente. Não pedir ao proprietário que repita as decisões já registradas.
