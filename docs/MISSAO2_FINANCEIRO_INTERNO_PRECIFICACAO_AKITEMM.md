# Missão 2 — financeiro interno e precificação AKITEMM

Revisão de código na branch `desenvolvimento`, 04/12/2026. Não houve acesso ou escrita em banco ativo, lançamento real, mudança de regra financeira, publicação ou promoção.

## Indicações e carteira individual

O cadastro, vínculo de indicação ou aceite de termos, por si só, não cria bônus. A projeção de comissões em `direitos-divulgacao-loop-sqlite.js` só conta a cadeia elegível documentada: indicação permanente, confirmação de cadastro/termos, vínculo financeiro único, pedido pago e confirmado, classificação qualificadora e posição comprovada pelo motor. O resultado é uma obrigação **a conferir** (R$ 25 por ativação elegível nesta implementação), não saldo disponível.

A carteira usa `loop_real_indicacoes_validas_financeiro` e o livro financeiro imutável. `registrarBonusPorIndicadoVerde()` exige registro validado, posição do indicado, pedido/pagamento/comprovante compatíveis e uma prova externa homologada. A origem `bonus:<indicado>` é única; repetição idempotente retorna o lançamento já existente, e divergência é rejeitada. O crédito lançado no grupo `BONUS` é reconhecido contabilmente no livro, mas não habilita saque: `saqueRealHabilitado` permanece `false`.

**Cobertura e limite da evidência:** a leitura de código confirma a separação entre obrigação projetada, crédito reconhecido e disponibilidade bloqueada. Não prova liquidação bancária nem cobertura de obrigações atuais em produção. O método de lançamento depende de prova externa, mas não consulta por si só saldo conciliado de reserva antes do crédito reconhecido. A simulação de reserva descrita em `BONUS_CONFIRMACAO_RESERVA_26NOV2026.md` é SQLite em memória, não extrato real. Uma conciliação independente entre obrigações, saldo bancário segregado e lançamentos é pré-requisito contábil/jurídico para qualquer regra de disponibilidade ou pagamento; esta missão não a implementou.

## Caixas e proposta dos três depósitos

A arquitetura registrada separa operação comercial AKITEMM dos três cofres internos do LOOP: esquerda/investimento, centro/participação de clientes e direita/suporte/reserva. A referência histórica de cinco eventos detalha destinações existentes; a nota de bônus especifica cobertura de bônus somente pela reserva, sem antecipação pelo caixa central. Os documentos mais antigos têm parâmetros e valores históricos que não devem ser usados isoladamente como regra atual.

O pedido recebido menciona alterar o destino de “três depósitos”, mas não especifica quais depósitos, valores, eventos de origem nem destinos propostos. Sem essa informação e sem validação contábil e jurídica, **nenhuma regra, código, livro, saldo ou histórico foi alterado**. A proposta, quando detalhada, impactará no mínimo: mapeamento de evento→cofre, entradas e saídas dos cofres de investimento/reserva, cobertura das obrigações de bônus, conciliação de origem/destino e relatórios/exportações contábeis. Qualquer tratamento deverá preservar os lançamentos originais e registrar ajustes como novos eventos conciliados, sem reclassificar nem apagar o histórico.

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
