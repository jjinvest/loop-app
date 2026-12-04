# Missão 2 — financeiro interno e precificação AKITEMM

Revisão de código na branch `desenvolvimento`, 04/12/2026. Não houve acesso ou escrita em banco ativo, lançamento real, mudança de regra financeira, publicação ou promoção.

## Indicações e carteira individual

O cadastro, vínculo de indicação ou aceite de termos, por si só, não cria bônus. A projeção de comissões em `direitos-divulgacao-loop-sqlite.js` só conta a cadeia elegível documentada: indicação permanente, confirmação de cadastro/termos, vínculo financeiro único, pedido pago e confirmado, classificação qualificadora e posição comprovada pelo motor. O resultado é uma obrigação **a conferir** (R$ 25 por ativação elegível nesta implementação), não saldo disponível.

A carteira usa `loop_real_indicacoes_validas_financeiro` e o livro financeiro imutável. `registrarBonusPorIndicadoVerde()` exige registro validado, posição do indicado, pedido/pagamento/comprovante compatíveis e uma prova externa homologada. A origem `bonus:<indicado>` é única; repetição idempotente retorna o lançamento já existente, e divergência é rejeitada. O crédito lançado no grupo `BONUS` é reconhecido contabilmente no livro, mas não habilita saque: `saqueRealHabilitado` permanece `false`.

**Cobertura e limite da evidência:** a leitura de código confirma a separação entre obrigação projetada, crédito reconhecido e disponibilidade bloqueada. Não prova liquidação bancária nem cobertura de obrigações atuais em produção. O método de lançamento depende de prova externa, mas não consulta por si só saldo conciliado de reserva antes do crédito reconhecido. A simulação de reserva descrita em `BONUS_CONFIRMACAO_RESERVA_26NOV2026.md` é SQLite em memória, não extrato real. Uma conciliação independente entre obrigações, saldo bancário segregado e lançamentos é pré-requisito contábil/jurídico para qualquer regra de disponibilidade ou pagamento; esta missão não a implementou.

## Caixas e proposta dos três depósitos

A arquitetura registrada separa operação comercial AKITEMM dos três cofres internos do LOOP: esquerda/investimento, centro/participação de clientes e direita/suporte/reserva. A referência histórica de cinco eventos detalha destinações existentes; a nota de bônus especifica cobertura de bônus somente pela reserva, sem antecipação pelo caixa central. Os documentos mais antigos têm parâmetros e valores históricos que não devem ser usados isoladamente como regra atual.

### Proposta documentada — evento 6

O proprietário propôs redirecionar somente o **sexto evento** do ciclo normal do cofre de investimento para o cofre de reserva. O mapeamento vigente continua 1/3/5 → `LOOP_CENTRO`, 2/6 → `LOOP_ESQUERDA`, 4 → `LOOP_DIREITA`. A proposta para ciclos futuros, condicionada a validação contábil e jurídica, seria:

| Evento | Origem operacional | Destino vigente | Destino proposto | Valor de referência do ensaio |
|---|---|---|---|---:|
| 2 | `vendaId` do segundo evento válido do ciclo | `LOOP_ESQUERDA` — investimento | `LOOP_ESQUERDA` — investimento | R$ 250,00 |
| 4 | `vendaId` do quarto evento válido do ciclo | `LOOP_DIREITA` — reserva/suporte | `LOOP_DIREITA` — reserva/suporte | R$ 250,00 |
| 6 | `vendaId` do sexto evento válido do ciclo | `LOOP_ESQUERDA` — investimento | `LOOP_DIREITA` — reserva | R$ 250,00 |

No modelo matemático de um ciclo normal completo, isso mudaria a referência de investimento de R$ 500,00 para R$ 250,00, e a de reserva de R$ 250,00 para R$ 500,00; os três eventos do centro permaneceriam iguais. Esses valores vêm do cenário/teste de referência, não são extratos, depósitos, saldos ou prova de caixa real. Não foi possível consultar os lançamentos atuais do banco de produção em modo somente leitura nesta sessão; não afirmo IDs ou valores bancários reais.

A regra especial **DOURADA_INTEGRAL_V2** permanece fora da proposta: quando a posição central pertence à empresa, os seis eventos continuam destinados a `LOOP_DOURADAS`. Ciclos concluídos, lançamentos, snapshots e históricos existentes não seriam reclassificados; eventual mudança poderia valer apenas para novos ciclos após decisão formal e implementação aprovada.

Antes de qualquer alteração operacional, contabilidade e jurídico precisam avaliar origem e titularidade dos fundos, liquidez e segregação da reserva, obrigações de bônus e demais compromissos, tratamento fiscal/contratual, conciliação e data de vigência. Até lá, **nenhuma regra, código, livro, saldo ou histórico foi alterado**.

Referências: `ARQUITETURA_FINANCEIRA_CAIXAS_E_SPLIT.md`, `DIRETRIZES_ESCRITORIOS_E_CAIXAS.md` e `BONUS_CONFIRMACAO_RESERVA_26NOV2026.md`.

## Precificação administrativa

O preço de venda e o custo opcional do fornecedor já eram registrados por oferta/distribuidor, com revisão e histórico. Foram acrescentados três campos administrativos opcionais: impostos estimados, taxas estimadas e orçamento promocional. Os campos ficam separados por oferta, aceitam branco como desconhecido e zero como valor estimado explicitamente informado, têm revisão otimista, auditoria administrativa e histórico append-only.

A margem só é calculada quando há custo e os três componentes estimados. Nenhum desconhecido é convertido em zero. Ela é marcada como estimativa, nunca como lucro líquido ou valor apurado. Tributos continuam não apurados. Exportação CSV distingue campos estimados e completude. Os dados não são enviados à vitrine pública e não mudam publicação, classificação, preço, estoque ou checkout. O preço de venda obrigatório de uma nova oferta e as regras preexistentes de publicação permanecem como estavam; os novos campos não adicionam bloqueios.

As tabelas de estimativas são cobertas pelo backup quando presentes, mantendo aceitos snapshots históricos sem essas tabelas. O histórico das estimativas é protegido contra alteração e exclusão.

## Testes fictícios executados

- `test/controle-economico-loja-sqlite.test.js`: persistência, completude da margem, entradas independentes por distribuidor, conflito de revisão, imutabilidade do histórico, CSV e ausência de exposição na vitrine.
- `test/admin-comercial-integracao-operacional.test.js`: sessão administrativa, CSRF, API de estimativas, histórico de auditoria e formulário; a criação normal de produto/oferta continua sem preencher campos novos.
- Resultado local: 9/9 testes direcionados passaram.
- `test/backup-identidade-real-restauracao.test.js`: a validação estrutural do banco com as tabelas de estimativas passou até o estágio de restauração; a restauração local não conclui no Termux porque `fs.linkSync` retorna `EACCES` ao criar o arquivo novo. Este é o limite local de hard link do ambiente; a restauração precisa ser confirmada no CI Linux.

Nenhum teste usa banco ativo ou movimenta dinheiro. Não foi executado teste visual em navegador nesta alteração administrativa.
