# Adaptadores universais de fornecedores AKITEMM

## Estado e limites

A Central mantém os canais manual e CSV existentes e agora oferece um registro de adaptadores API isolados por fornecedor. A versão 2 do contrato define autenticação, verificação de Sandbox, catálogo/SKU, disponibilidade, cobertura, frete, pedido idempotente, consulta por chave, status, rastreamento, cancelamento e devolução. O contrato v1 permanece compatível.

Nenhum fornecedor real foi cadastrado ou homologado por esta implementação. O repositório não inclui endpoints fictícios de parceiros. O catálogo recebido é uma cópia de revisão (catalogoPublicado=false, estoqueConfirmado=false); não ativa oferta, estoque vendável ou checkout. Operações externas só executam quando NODE_ENV não é production. Em produção, pedidos de fornecedor e sincronização Sandbox são bloqueados. As travas financeiras existentes permanecem independentes.

## Implementar um adaptador

1. Obtenha autorização, documentação oficial, parceiro e credenciais de Sandbox. Não use endpoint fornecido por terceiros sem validar a origem e o contrato.
2. Implemente em módulo próprio adaptadorId e versaoContrato: 2, além de consultarEstoque/consultarStatus para compatibilidade.
3. Implemente cada método universal (verificarConexao, listarProdutos, consultarDisponibilidade, consultarCobertura, cotarFrete, enviarPedidoIdempotente, consultarPedidoPorChave, consultarStatus, consultarRastreamento, cancelarPedidoIdempotente, solicitarDevolucaoIdempotente). Normalize para os formatos validados em src/integracoes/registro-fornecedores.js; nunca retorne tokens, cabeçalhos ou mensagens brutas.
4. Registre uma instância por fornecedor no RegistroFornecedores durante a composição do serviço. IDs e adaptadorId devem ser únicos e determinísticos. Credencial deve vir de vault/secret manager por resolverCredencialFornecedores; cadastre na Central apenas uma referência allowlisted no prefixo AKITEMM_FORNECEDOR_SANDBOX_. Não grave segredo no SQLite nem o envie pelo navegador.
5. Execute apenas no ambiente isolado com contas e endereços fictícios. Confirme Sandbox em verificarConexao. Teste catálogo inválido/duplicado, falta de estoque, cobertura negativa, expiração do frete, timeout, reconciliação, replay idempotente, cancelamento e devolução.
6. Sincronização automática pode ser agendada chamando executarSincronizacoesAutomaticas() no worker isolado; controle intervalo com iniciarAgendador(). O agendador não inicia implicitamente ao carregar o servidor. Para um worker isolado, habilite AKITEMM_FORNECEDORES_SANDBOX_AGENDADOR=true e, opcionalmente, defina AKITEMM_FORNECEDORES_INTERVALO_MS (mínimo 60 segundos); a inicialização falha se NODE_ENV=production. Não instale o worker em produção.
7. Antes de homologar parceiro, faça revisão de segurança, termos/contrato, observabilidade e aprovação operacional. Só um gate separado pode habilitar venda real; esta interface não o faz.

## Persistência e rastreabilidade

FornecedoresUniversaisSQLite grava referências não secretas, configuração por fornecedor, tentativas sem payload, eventos com hash de cada sincronização, snapshot atual de catálogo e operações idempotentes. As cinco tabelas universais estão cobertas pelo backup integral cifrado da identidade; backups parciais ou hashes inválidos falham fechados. Endereço e itens são transmitidos somente ao adaptador chamado em Sandbox, não são registrados nas tentativas. Respostas e logs da Central não contêm credenciais. Um timeout deixa operação INDETERMINADO; reenviar com a mesma chave é bloqueado até a consulta por chave reconciliar o estado.

Rotas da Central reutilizam a sessão do Administrador e CSRF. Não existe campo para inserir segredo. A rota de cotação recebe CEP e SKU/quantidade, valida estoque e cobertura e não envia pedido. Frete/catálogo não equivalem a pagamento. O CSV/manual continua separado e nenhuma importação é promovida automaticamente a uma API.

## Prova automatizada local

node --test test/fornecedores-universais-sqlite.test.js test/registro-fornecedores-frete.test.js usa dois adaptadores fictícios independentes e SQLite descartável. O workflow Validacao desenvolvimento executa a suíte Linux completa; os workflows Chromium da Central e da Distribuição validam as telas e componentes visuais, sem tocar em dados operacionais.
