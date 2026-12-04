# 12 — Integrações Externas

Captura documental: 26/11/2026. Base técnica `6e22deb194ec7f1cd1e0ce596cb1f3ed1f0e2f89`. Não altera regras nem certifica operação bancária.

Adaptadores são substituíveis; mudar PSP não pode duplicar obrigação. Contrato de porta não significa banco conectado. Asaas Sandbox, Celcoin, fornecedor e conta receptora aparecem em projetos e históricos com escopos distintos. Não presumir homologação produtiva a partir de testes ou e-mail enviado.

Cadeia externa a demonstrar: pedido com classificação/custos congelados → liquidação PSP reconsultada → pagamento fornecedor/custos → parcela LOOP conciliada e segregada → reserva/consumo do evento → beneficiário → pagamento/saque → conciliação. Estado desconhecido/INDETERMINADO exige revisão, não repetição cega. Um webhook não é prova independente de liquidação.

Integrações presentes incluem Resend para e-mail, S 3 compatível para backups, Railway para execução, domínio e conectores financeiros candidatos. Inventário lista NOMES necessários por serviço; nenhum segredo ou nova credencial foi criado. Não ligar ambiente sandbox a contas comerciais por semelhança de ID.

A confirmação de pagamentos reais, Pix, split, fornecedor, tributos e conformidade jurídica/contábil permanece sem certificação nesta captura. Não prometer que basta conectar chave bancária: há dependências internas/produtivas de consumo/reserva além de autenticação. Registrar novos comprovantes por SHA, ambiente, operação e limite da prova.

## Fontes integrais preservadas

- [INTEGRACAO_INTERNA_START_VENDAS_RELOGIO_26 NOV2026.md](../INTEGRACAO_INTERNA_START_VENDAS_RELOGIO_26NOV2026.md)
- [RECUPERACAO_INDEPENDENTE_DR_COMERCIAL_07 NOV2026.md](../RECUPERACAO_INDEPENDENTE_DR_COMERCIAL_07NOV2026.md)
- [AKITEMM_LOOP_PIX_SANDBOX_V6.md](../AKITEMM_LOOP_PIX_SANDBOX_V6.md)
- [Código: src/producao/portas-financeiras-modulares.js](../../src/producao/portas-financeiras-modulares.js)
- [Código: src/producao/conciliacao-financeira-externa-readonly.js](../../src/producao/conciliacao-financeira-externa-readonly.js)
- [Código: src/producao/pedidos-fornecedor-outbox.js](../../src/producao/pedidos-fornecedor-outbox.js)
- [Código: src/adapters/email-recuperacao-resend.js](../../src/adapters/email-recuperacao-resend.js)


## Revisão de implementação — 03/12/2026

Esta seção registra a conferência do código vigente em `desenvolvimento`; não altera a captura histórica acima, não comprova conexões externas e não autoriza operação financeira.

### AKITEMM e fornecedores

- O cadastro manual e a importação CSV de fornecedor persistem no SQLite do catálogo e mantêm revisão/histórico. CSV passa por prévia antes da confirmação; os registros de estoque importados não são tratados como estoque confirmado por API. O cadastro por si só não conecta um fornecedor.
- `RegistroFornecedores` é um registro em memória de adaptadores. A consulta de estoque e status depende de adaptador implementado; frete não tem fallback estimado. A cotação transmite CEP e SKU/quantidade, sem nome, CPF ou endereço completo, e valida preço/prazo/opção/expiração retornados.
- O mecanismo de múltiplos distribuidores seleciona oferta pela prioridade administrativa e disponibilidade consultada, congela preço e frete em cotação cifrada e mantém `checkoutReal:false`. Restrição regional e cobertura de entrega só podem ser afirmadas a partir da resposta de um fornecedor homologado; neste estado não há prova para nenhuma região.
- O outbox durável de pedidos existe como preparação interna: requer pagamento conciliado, pedido imutável aprovado e custo do fornecedor liberado; usa chave idempotente e cifra o endereço. Em timeout após possível envio, marca `INDETERMINADO` e exige reconciliação, sem reenvio cego. Ele não está montado nas rotas HTTP. Não há envio externo, atualização de entrega nem rastreio real conectados.
- A Central expõe cadastro/canal manual e CSV; as consultas de catálogo e histórico interno seguem separadas. Sem fornecedor e frete homologados, o estado de loja mantém fornecedores ativos em zero e checkout real fechado. Nenhum dado foi alterado nesta revisão.

### Situação por provedor e etapa

| Provedor | Recebimentos | Repartição/split | Pagamentos/saques | Webhooks e conciliação |
| --- | --- | --- | --- | --- |
| Mercado Pago | Sem adaptador de API identificado; aparece somente como candidato de custódia da loja no plano | Sem implementação ou prova | Sem implementação ou prova | Sem conexão verificada |
| Celcoin | Prova disponível apenas de OAuth Sandbox e consulta GET de participantes Pix; não recebe cobranças | Sem split conectado | Sem transferência/Pix conectado | A consulta read-only não comprova webhook nem liquidação |
| Banco Inter | Sem cliente/API ou autenticação identificados; aparece como rota planejada de custódia LOOP | Sem implementação | Sem implementação | Sem extrato ou webhook autenticado conectado |
| Asaas | Adaptador de Sandbox consulta por GET cobrança, transferência e saldo; a prova Celcoin/Asaas não cria cobranças. Há também prova manual histórica de Sandbox separada | Sem split conectado | Sem transferência/Pix conectado | Há código Sandbox de webhook e conciliação por fontes declaradas; isso não certifica entrega, liquidação nem conexão atual. O verificador de produção Asaas é GET-only e não cria transações |

O plano modular lista papéis e candidatos, mas declara autenticação/contrato não comprovados e todas as operações reais fechadas. Receber, liquidar, repartir e pagar são capacidades distintas; nenhuma combinação de plano, webhook recebido, fixture ou consulta de status libera fundos. Nenhuma chamada externa foi feita nesta revisão.

### Refinamento de prontidão Sandbox — 04/12/2026

A credencial `ASAAS_SANDBOX_API_KEY` está cadastrada como secret de Actions; o valor não foi lido nem copiado. O verificador existente foi liberado também por `workflow_dispatch` em `desenvolvimento`, mantendo-o GET-only, fixo ao pagamento Sandbox de teste já registrado e sem log de dados pessoais. O hash Git-blob do arquivo foi atualizado apenas no manifesto candidato; o verificador e as âncoras externas permanecem intactos. O workflow [`47243062745`](https://github.com/jjinvest/loop-app/actions/runs/47243062745) terminou com sucesso: GET autenticado retornou HTTP 200 e conferiu ID, cliente Sandbox, referência, tipo Pix e valor de R$250; status remoto `RECEIVED`. A saída confirmou `PAGAMENTO_REAL=false`. A prova é de uma cobrança de teste já existente; não houve POST, não prova crédito bancário nem libera saldo/posição. CI [`47243134522`](https://github.com/jjinvest/loop-app/actions/runs/47243134522) `Validacao desenvolvimento` passou (`npm ci` + `npm test`); os Chromium da Central [`47243134500`](https://github.com/jjinvest/loop-app/actions/runs/47243134500) e Distribuição [`47243134599`](https://github.com/jjinvest/loop-app/actions/runs/47243134599) também passaram no HEAD `73a3fde4`.

| Integração/etapa | Código existente | Trabalho ainda necessário | Dependência externa |
| --- | --- | --- | --- |
| Fornecedor: cadastro e oferta | Cadastro manual/CSV, histórico, vínculo produto-SKU e contratos internos de estoque/status/frete/pedido | Adaptador do fornecedor escolhido e conexão de credenciais, mais cotação regional, confirmação de estoque, pedido, status e entrega ligados às rotas | Parceiro, regiões autorizadas, API/documentação e credencial Sandbox |
| Asaas: recebimento AKITEMM | Criação Pix e consulta/reconciliação de pedido no Sandbox em módulo isolado; webhook/staging e provas idempotentes; GET remoto por secret | Completar a homologação externa autenticada por etapa e manter a montagem só no ambiente isolado; não conectar o fluxo ao financeiro real | Secret Sandbox está cadastrado; falta prova externa das etapas ainda não executadas. Produção requer contrato, KYC, limites e aprovação adicionais |
| Celcoin: recebimento | OAuth Sandbox + GET de participantes Pix somente | Adaptador de cobrança, consulta do pagamento/liquidação, webhook autenticado, correlação, replay e reconciliação | Segredos de Sandbox não aparecem nos secrets do repositório; credenciais, produto contratado e homologação são necessários além do código |
| Celcoin: repartição | Apenas planejador e histórico fictício; split descrito para contas BaaS internas | Adaptador de split e reconciliação de cada perna; esclarecer que o destino contratado suporta o fluxo pretendido | Contrato/escopo Celcoin e contas Sandbox; split interno não prova repasse a Inter ou Mercado Pago |
| Banco Inter: custódia e transferência | Nome lógico/candidato no plano e conciliadores de fixtures | Cliente API, autenticação/certificado, titularidade, saldo, extrato, transferência, confirmação e estorno | Conta empresarial aprovada, app/certificado, escopos API Banking e homologação Inter |
| Mercado Pago: custódia da loja | Nome lógico/candidato e projeções de roteamento; sem adaptador MP | Conector de relatórios Account Money: solicitar/consultar/baixar/validar arquivo, correlacionar IDs e conciliar. Recebimento por MP exige decisão de produto e adaptador próprio; split/pagamento também não existem | Conta comercial aprovada, credenciais/escopos, layout e homologação das APIs de Reports e de cada operação escolhida |
| Pagamentos/Pix-out | Interface e planejamento; GET Asaas para observar transferências, sem comando de escrita de pagamento | Adaptador de envio/consulta/estorno idempotente, saldo e titularidade, autorização, reserva, conciliação e contingência por instituição | Contrato Pix-out, credenciais, limites, saldo real e homologação. Asaas/Celcoin são candidatos, não provedores aprovados |
| Split/repartição externa | Cálculo e roteamento de ensaio; sem conector operacional entre PSP e bancos externos | Implementar API específica após fixar recebedor/destinos, custo/tarifa, idempotência por perna e tratamento de reversão | Contrato do produto de split, confirmação dos destinos suportados e homologação externa; credenciais sozinhas não completam o módulo |

Nenhum módulo desta tabela está liberado para operação real. As adaptações apenas de leitura e os conectores Sandbox de cobrança são distintos de integração com as rotas comerciais/financeiras reais. Não houve POST externo. A prova externa Asaas a seguir é uma consulta GET autenticada do registro Sandbox preexistente; não repete os 72 testes locais.

### Evidência e pendências concretas

- Passaram 72 testes direcionados de cadastro/canais e fornecedores, cotação e frete, outbox/idempotência, catálogo/carrinho, conciliação read-only, Asaas, Celcoin e travas modulares; zero falhas, zero skips. Os fixtures e bancos desses testes são isolados.
- Não foi encontrada falha interna reproduzível nesse escopo que justificasse mudar lógica, dados ou rotas. Por isso, esta revisão corrige a documentação de estado e mantém as travas existentes, sem adicionar conectores artificiais.
- Para avançar com fornecedor: identificação do parceiro escolhido, regiões cobertas, contrato/documentação de API, credencial de sandbox, catálogo/SKUs autorizados e endpoints de cotação/estoque/pedido/status/rastreio.
- Para avançar cada PSP/banco: credenciais de sandbox autorizadas por titular, documentação/escopo de API e webhooks, contas de teste, referências fictícias e comprovantes de homologação por etapa (recebimento, split e pagamento), além de autorização para consultar esses ambientes. Mercado Pago e Inter ainda precisam da implementação do adaptador após definição formal do fluxo.
- Não foram consultados segredos locais, bancos ativos nem serviços externos; operações reais, checkout, cobranças, split, transferências e saques continuam desabilitados.

### Estrutura universal AKITEMM — 2026-12-04

O cadastro manual/CSV anterior permanece compatível. Foi adicionada uma interface administrativa para adaptadores API registrados explicitamente, com credencial referenciada fora do banco, configuração multi-fornecedor, tentativas sem payload, eventos de sincronização com hash e cópia de catálogo não publicável. O contrato v2 separa verificação Sandbox, catálogo, disponibilidade, cobertura, frete, pedido, status, rastreamento, cancelamento e devolução. A documentação de implementação está em [Guia de adaptadores](../GUIA_ADAPTADORES_FORNECEDORES_AKITEMM.md).

O ambiente de produção bloqueia as chamadas operacionais Sandbox. Antes de aceitar um despacho no Sandbox, a implementação exige conexão validada, disponibilidade atual por SKU/quantidade, cobertura regional e cotação de frete. Chave idempotente repetida não duplica envio; timeout permanece indeterminado e não reenvia automaticamente. Catálogo sincronizado não altera produtos públicos, estoque vendável ou checkout. Não foi integrado fornecedor real nem afirmada homologação. Credenciais, documentação, contrato, regiões e ambiente de teste do parceiro permanecem dependências externas.

[Voltar ao índice geral](README.md).
