Warning: truncated output (original token count: 13294)
Total output lines: 312

## [Em desenvolvimento] — 2026-12-06 — Fotos sem posição privilegiada e carrossel AKITEMM, complemento Etapa 8

- As dez vagas da galeria exibem “Foto 1” a “Foto 10”; adicionar, trocar e excluir continuam por foto. O formulário e as rotas deixam de exigir a posição 1. Para publicação permanece a validação genérica de pelo menos uma foto, aceita em qualquer posição. A resposta da exclusão não identifica mais uma foto como principal/capa.
- Os cartões da vitrine percorrem todas as fotos publicadas por ordem de posição e recomeçam continuamente; com uma foto, ela permanece fixa. Só o `src`/texto alternativo do elemento de imagem muda. Formato, dimensão, textos, preços, botões e bordas dos cartões não são alterados. O vídeo continua apenas nos detalhes, sem `autoplay`, e depende de ação do usuário.
- Testes locais direcionados aprovados: 24/24, incluindo publicação com foto na posição 2, API genérica, persistência da galeria, fluxo PDF, catálogo e vitrine. Chromium Linux desktop e celular aprovados no GitHub Actions (execução 47665427102), cobrindo cadastro sem posição privilegiada, carrossel cíclico e estático, edição/exclusão e permissões. CI Linux completo aprovado (execução 47665426943). Capturas desktop e celular foram armazenadas como artefatos da execução Chromium. Nenhuma promoção ou publicação feita; aguardando aprovação.

## [Em desenvolvimento] — 2026-12-06 — Exclusão de fotos no formulário de edição, Etapa 7 reaberta

- O formulário do Operador “Editar produto · AKITEMM”, na seção “Fotos do produto”, mostra um botão × sobre cada foto já cadastrada, inclusive a capa. A confirmação reaproveita a rota de exclusão existente, com sessão autenticada, CSRF e revisão esperada; a edição atualiza a galeria persistida e o catálogo oficial sem remover o produto ou as outras fotos.
- Ao excluir a capa, a próxima foto disponível é selecionada pela resposta canônica da galeria. Sem foto na posição de capa, a validação de publicação continua impedindo a publicação até adicionar ou trocar a capa. O fluxo de adicionar/substituir fotos foi mantido. Cliente e Visitante não recebem esse controle.
- A prova Chromium do formulário cobre computador e celular, confirmação/cancelamento, remoção de capa, persistência após recarregar e adição de nova capa; as imagens da validação ficam como artefatos do GitHub Actions. Testes locais direcionados: 8/8 aprovados; verificador de integridade aprovou 957 arquivos e sua regressão passou 5/5. GitHub Actions Chromium Linux aprovado em computador e celular (run 277, revisão 958cd1f1); prova autenticada percorreu abertura do formulário, três botões × visíveis, confirmação cancelada sem alteração, exclusão da capa com adoção da foto 2, bloqueio de publicação sem foto na posição 1, inclusão da nova capa, persistência após reload e ausência dos controles para Cliente/Visitante. As capturas de computador e celular estão nos artefatos `etapa-7-formulario-fotos-pc` e `etapa-7-formulario-fotos-celular` por 14 dias. A trava verificadora permanece sem alteração; a referência Railway externa não foi alterada. Não publicado, aguardando aprovação. A Etapa 8 permanece intacta.

## [Em desenvolvimento] — 2026-12-06 — Ajuste da leitura dos termos, Etapa 8

- Etapa 8: o leitor “Ler os termos vigentes” não exibe a linha editorial “Versão 1.0 — Minuta para revisão”. A recorrência vinha da interface reapresentar `rotuloVersao` da API em um elemento separado, embora o corpo já retirasse essa linha. Removida apenas essa projeção visual; documento, 35 cláusulas, versão/hash e registros permanecem intactos. Referências SHA-1 de interface e teste Chromium foram atualizadas no manifesto, sem alterar o verificador. Testes de unidade e Chromium desktop/celular verificam ausência do rótulo na interface.

## [Em desenvolvimento] — 2026-12-06 — Gestão individual de fotos AKITEMM, Etapa 7

- Na galeria de detalhes, somente a sessão autenticada do Operador recebe o botão × em cada miniatura. A ação pede confirmação e remove a foto da galeria ativa do catálogo persistente por revisão esperada e CSRF; a API recusa cliente/visitante, chamadas sem Operador e chamadas sem CSRF.
- A exclusão preserva produto, descrição, preços, configuração, demais fotos e versões imutáveis do histórico. Quando a foto principal (posição 1) é removida, a próxima foto ativa vira a capa no detalhe, no catálogo e após recarregar. Reutilizar a posição continua a sequência de versões.
- Foram adicionados testes SQLite/HTTP isolados para confirmação, permissões, conflito de revisão, exclusão, persistência, fallback e preservação do histórico. A prova Chromium existente cobre a operação autenticada em celular e computador e a ausência de botão/acesso à API para Cliente autenticado e Visitante. CI Linux aprovado no GitHub Actions: 1.866/1.866 testes. Chromium do fluxo AKITEMM aprovado em computador e celular: exclusão da capa e de foto secundária, confirmação/cancelamento, fallback, persistência após recarga, Cliente autenticado e Visitante sem botão nem acesso à API. Trava visual renovada somente para o CSS da galeria autorizado nesta etapa; verificador e demais referências preservados. Sem publicação; aguardando aprovação.

## [Em desenvolvimento] — 2026-12-06 — Ajuste do encaixe da vaga 3, Etapa 5

- Somente o círculo externo da vaga 3 da Distribuição recebe fundo branco puro (#FFFFFF) e borda clara, no acabamento de produção compartilhado por Cliente, Operador e Visitante. O ajuste não redefine a bola interna; a cor e identidade dinâmica continuam vindo do renderer oficial.
- A validação Chromium foi ampliada para medir o fundo externo e conferir, em computador e celular para os três perfis, as aparências A, B, azul, verde e dourada da bola interna, número e proporção. As demais vagas, o CENTRO, o renderer e o motor não foram modificados.
- Testes locais direcionados: 24/24 aprovados; CI Linux e Chromium no GitHub Actions pendentes. A referência externa do Railway não foi alterada; não publicado, aguardando aprovação visual.

## [Em desenvolvimento] — 2026-12-06 — Minhas Posições do Cliente, Etapa 4

- O quadro autenticado do Cliente mantém a contagem persistente das posições ativas do titular, com atualização pelo snapshot oficial do motor; a contagem não participa da virada diária. O resumo e a contagem ficam centralizados e continuam abrindo o seletor de posições.
- “Ver minhas posições” passou a ser uma ação de rodapé que navega para a aba oficial, em todas as abas do escritório. A alteração só transforma o quadro na sessão autenticada do Cliente; ao entrar como Operador, a estrutura e o comportamento originais são restaurados. Nenhuma regra de contagem, dado ou configuração de produção foi alterada.
- Foram adicionadas verificações autenticadas Chromium em desktop e celular para alinhamento, rodapé, todas as abas, navegação, abertura do seletor e atualização automática após criação. Testes direcionados locais: 63/63 aprovados; CI Linux completo e prova Chromium estão pendentes. Não publicado; aguardando aprovação.

## [Em desenvolvimento] — 2026-12-05 — Quadros do Cliente da Etapa 3

- Conectada a contagem “Minhas Posições” exclusivamente à lista autenticada do titular no snapshot do motor; a posição selecionada exibe ID, ordem, nick, localização, indicações e estado individuais, atualizando ao escolher outra. Sem seleção, o quadro mostra traço.
- Ciclos e luzes do dia usam os contadores oficiais do motor e a data/hora do servidor em `America/Sao_Paulo`. A programação oficial fornece a meta do dia, inclusive com o modo Manual/STOP; sem programação aplicável hoje, o Cliente mostra `0 / 00`. O cálculo de previsão do relógio continua separado e sem mudança de regra.
- A virada de data civil em Brasília limpa imediatamente os contadores no Cliente e solicita novo snapshot oficial; a data de aplicabilidade do denominador é separada da regra operacional de turno noturno, que permanece intacta. A projeção compartilhada encaminha dia/meta do servidor; o modelo e os quadros específicos do Operador permanecem preservados.
- Testes direcionados funcionais em larguras de desktop e celular: 56/56 aprovados, incluindo contagem titular de 0/10 a 10/10, seleção individual, ausência de seleção, contadores oficiais, programação ausente/manual/futura e virada de meia-noite. `node scripts/trava-base-real.js` aprovou o inventário (957 arquivos) e `test/trava-base-real.test.js` passou 5/5; o verificador não foi alterado. CI Linux completo aprovado: 1.860/1.860 testes; cenários de backup/restauração passaram no Linux e as falhas observadas no Termux não reproduziram. Chromium em computador/celular passou para Termos, Central do Administrador e Operador/Cliente/Visitante. O E2E autenticado confirmou que seu próprio cenário mantém uma programação futura (22/11/2099); a expectativa antiga “sem agenda” foi atualizada para validar a origem oficial, os contadores diários zerados e `0 / 00` até a data alvo. A execução final do E2E e do CI para essa expectativa revisada está pendente. Sem publicação.

# 2026-12-05 — Restaura acabamento histórico das filas A/B

- Objetivo: recuperar exclusivamente a apresentação aprovada das bolinhas das filas A/B, conforme o contrato visual: fila A amarelo metálico com contorno prateado; fila B branco metálico com aro prateado; douradas da empresa permanecem ouro metálico.
- Alterações: restauradas as declarações CSS históricas das três identidades de bola, sem tocar no renderer, motor, dados, ordem, IDs, nicks, indicações, paginação ou telas da distribuição/Minhas Posições/termos. O manifesto candidato foi atualizado apenas para os arquivos alterados; verificador permanece intacto.
- Evidências: testes unitários direcionados aprovados (34/34); workflow Chromium Linux ampliado para conferir dez lugares, identificadores, nicks, indicações, dimensões e cores metálicas em computador e celular. O Chromium local não executa no Termux Android; o CI Linux executa a prova com a folha base e a folha específica reais da aplicação.
- Pendências: aprovação visual do proprietário após CI. Esta revisão não está publicada.

# CHANGELOG — LOOP 3.0 / AKITEMM

## [Em desenvolvimento] — 2026-12-06 — Identificadores numéricos da catraca

- Causa corrigida no renderer: a cor dinâmica inline da bola também era aplicada ao rótulo externo da vaga. A instância compartilhada Cliente/Operador agora fixa somente esses seis rótulos em branco puro (`#FFFFFF`); cores dinâmicas da bola e o título CENTRO mantêm o comportamento anterior.
- O Chromium verifica Cliente e Operador em computador/celular, incluindo a cor original do CENTRO. A revisão aguarda CI e aprovação visual; não publicada.

## [Em desenvolvimento] — 2026-12-05 — Espelhamento oficial das filas A/B

- Causa corrigida: o caminho normal do Cliente aplicava o endpoint de conferência isolada sobre o tabuleiro e podia manter essa lista antiga quando a leitura autenticada do motor atualizava somente os contadores. Cliente e Operador agora consomem as filas do mesmo motor SQLite oficial; cada leitura de estado e suas páginas carregam a revisão do snapshot e o contrato somente-leitura; a interface descarta respostas defasadas.
- Atualização das filas A/B verifica totais, revisão, ordem e posições da resposta. As expectativas dos testes de operador foram ajustadas para exigir que os quadros recebam a mesma revisão do motor. Em falha de coerência, remove a lista desatualizada e informa indisponibilidade, sem criar fila paralela nem alterar regras, visual aprovado ou dados. Mantidos nick, cor, indicação, titularidade visual, paginação e contadores.
- Testes direcionados Cliente/Operador, snapshot SQLite e respostas defasadas: 21 aprovados. CI completo e Chromium PC/celular ainda pendentes; não publicar antes da validação e aprovação do proprietário.

## [Em desenvolvimento] — 2026-12-05 — Identificação fora do corpo das cláusulas

- No expansor de termos do painel CPF compartilhado pelos dez cartões, a identificação canônica “Versão 1.0 — Minuta para revisão” fica fora do corpo. O texto das cláusulas não inclui essa linha, e o Capítulo I aparece diretamente após o título. Versão, rótulo e hash internos permanecem intactos.
- Validação unitária e Chromium autenticado em PC/celular conferem metadado separado, cabeçalho, cinco capítulos e 35 cláusulas. Nenhum outro componente, regra ou funcionalidade foi alterado.

## [Em desenvolvimento] — 2026-12-05 — Acabamento da leitura dos termos no painel CPF

- No conteúdo expansível do painel CPF de Minhas Posições, a apresentação usa o título “TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3.0.”, mostra uma única linha “Versão 1.0 — Minuta para revisão” e remove linhas vazias entre cláusulas do mesmo capítulo; a separação dos cinco capítulos e o texto canônico das 35 cláusulas permanecem preservados.
- A caixa de aceite não teve regras de habilitação alteradas. Testes verificam o estado inelegível bloqueado/desmarcado e a marcação e desmarcação no formulário elegível já existente, sem submeter confirmação.
- Testes unitários e Chromium PC/celular foram atualizados para verificar conteúdo, ordem, versão, espaçamento e comportamento do checkbox. CI Chromium remoto pendente; não publicado.

## [Em desenvolvimento] — 2026-12-04 — Leitura dos termos vigentes em Minhas Posições

- O campo “Ler os termos vigentes”, dentro do painel CPF dos cartões existentes, agora consulta o documento versionado de participação da Missão 3 e apresenta suas 35 cláusulas aprovadas integralmente, sem reescrevê-las.
- Mantidos os cartões, CPF, caixa de concordância, botão e estados de confirmação; esta alteração não habilita aceite nem altera ativação, permissões ou regras financeiras.
- Testes direcionados e Chromium verificam a igualdade integral com o documento canônico, as 35 cláusulas e a preservação dos controles. A expectativa visual foi atualizada para o rótulo da minuta versionada.

Registro central de alterações. Histórico anterior preservado no [índice vigente](docs/LEIA_PRIMEIRO_LOOP_30_INDICE_VIGENTE.md), no [comando mestre](docs/COMANDO_MESTRE_LOOP_03_CONTINUIDADE.md) e no histórico Git. Não se declara teste ou aprovação sem evidência.

## [Em desenvolvimento] — 2026-12-05 — Recolhimento do acesso aos termos nos cartões

- O atalho existente “Ler termos de participação” passou para dentro do formulário do painel CPF/termos e mantém o mesmo destino, identificação da posição e ação. Fechado, o painel recolhe também esse atalho e o cartão volta a seu estado compacto; aberto, conserva o painel dourado e a leitura integral.
- Cabeçalho visual agora aparece nos dois estados de formulário existentes dentro do painel. Sem mudança nas cláusulas, confirmações, permissões, APIs, dados ou demais componentes.
- Testes Chromium cobrem o atalho oculto/revelado, abertura e fechamento, layout PC/celular e capturas abertas/fechadas. Revisão não publicada.

## [Em desenvolvimento] — 2026-12-05 — Acabamento visual do painel CPF/termos

- Aplicados fundo escuro, bordas douradas, cabeçalho LOOP 3.0, subtítulo, confirmação e identificação da posição somente ao painel CPF aberto em Minhas Posições. Campo, leitura expansível, concordância e botão recebem acabamento local, sem mudar seus estados ou ações.
- Conteúdo canônico das 35 cláusulas e demais cartões/componentes permanecem intactos. Estilos ficam limitados a `.loop03-controles-cpf-termos` dentro de `#conteud…5294 tokens truncated…stado do pré-pedido pela API e o identificador renderizado, pois a lista usa linguagem de laboratório distinta do contrato do Sandbox.

### Conexões internas e jornada AKITEMM — 03/12/2026
- A conferência individual informa a geração do lote e a data do vínculo persistido. O Financeiro valida os totais contra as posições e a visibilidade da sessão antes de exibir a consulta.
- A jornada de navegador confere a inclusão da posição dourada manual na fila B, com reserva consumida e receita nova em zero, conforme o contrato vigente.
- Aprovaram localmente quatro testes direcionados de isolamento entre titulares, reabertura do SQLite, espelhamento autenticado, consistência do painel e trava dos 24 arquivos visuais. Publicação sujeita a aprovação.

### Prova autenticada do Financeiro de conferência — 03/12/2026
- Prova Chromium direcionada com três contas descartáveis, dois créditos representativos já gravados, reabertura dos dois bancos, leitura individual isolada e tentativa de saque bloqueada. A execução por workflow usa apenas os bancos temporários do próprio teste.

### Prova autenticada dos lançamentos do lote — 03/12/2026
- A prova direcionada aprovada no CI [47151936651](https://github.com/jjinvest/loop-app/actions/runs/47151936651), commit 6f327112: 100 contas autenticadas consultaram 230 bônus (R$ 5.750,00) e 69 participações (R$ 17.250,00), total de R$ 23.000,00. Reabertura do SQLite preservou os registros; a interface exibiu os casos mistos e de bônus; o titular sem crédito não recebeu registros; parâmetros de titular alheio foram rejeitados; tentativas de saque mantiveram HTTP 503. Fixture e contas ficaram em bancos descartáveis. Nenhum dado de produção foi escrito.

### Classificação manual de produtos AKITEMM — 03/12/2026
- O gateway administrativo agora liga a classificação ao SQLite do catálogo quando a instância não chega na composição. Se houver instância de outro banco, o gateway falha no início. A inicialização cria apenas as tabelas de regras e histórico; nenhum produto recebe regra automática.
- Teste autenticado isolado cobre produto sem classificação, seleção VERDE pelo operador, gravação e histórico no SQLite, bloqueio até capa e preço, publicação e quantidade persistida. Checkout, compra e financeiro continuam desativados.
- Passaram 32 testes direcionados de classificação, API, cadastro/edição, publicação e estoque, mais 24 de vitrine responsiva, posições, grade de 400 produtos e integridade. A jornada Chromium desktop/celular não pôde iniciar no Termux porque Playwright e navegador não estão instalados; contratos responsivos passaram. A prova de recuperação por backup da suíte de classificação continua sujeita à restrição conhecida de hard links do Termux.
- O CI Linux completo aprovou esta revisão em https://github.com/jjinvest/loop-app/actions/runs/47162453026.

### Distribuição pública e espelhamento LOOP — 03/12/2026
- Adicionada a tela pública somente de leitura `/distribuicao`, usando o mesmo renderer do tabuleiro, encaixes, bolas e cores da visão autenticada. A projeção fornece apenas números, nicks públicos, origem/estado visual e totais das filas; não fornece identificadores de titular, dados pessoais ou dados financeiros.
- A rota pública e o endpoint GET foram autorizados explicitamente no gateway. Atualização do quadro a cada 2,5 segundos; motor e movimentação não foram modificados.
- Cobertura de integração valida o gateway, a tela visitante e o formato sanitizado da API.

### Reconciliação da trava e prova Chromium da distribuição — 03/12/2026
- Testes antigos agora usam a grafia exata de nicks e referências de pedido; não houve normalização de caixa nem relaxamento das consultas.
- O contrato de 24 arquivos visuais foi mantido. Somente os hashes do HTML e do CSS da catraca foram reconciliados com o encaixe aprovado; as demais 22 referências seguem idênticas.
- O inventário da trava REAL identificou as quatro entradas ausentes como arquivos de teste/código: três criadas em `0712a6e9` e o cliente da visão Visitante em `9d72f395`. Nenhuma representa registro de banco ou dado de produção. O inventário versionado agora valida 941 arquivos, incluindo a prova Chromium e seu workflow. A âncora externa Railway não foi alterada.
- Workflow Chromium em desenvolvimento mede os encaixes e títulos e registra capturas de Operador, Cliente e Visitante em 1365×900 e 390×844, usando somente fixtures fictícias.
- A primeira renderização Chromium mediu 75,3% porque a porcentagem CSS excluía a borda externa. Ajustado o tamanho para 81% da área interna, que produz aproximadamente 78% do diâmetro externo; a suíte do motor/desenho foi retestada sem alteração de paleta ou lógica.
- No celular, o Chromium também mostrou o aro mais espesso do centro em 75,1%. Ajustada somente a escala interna do centro; as seis vagas e a paleta não mudaram. A prova mede individualmente as sete esferas em todos os perfis e dispositivos.
## 2026-12-03 — Integrações externas AKITEMM e LOOP

- Conferidos o cadastro manual/CSV de fornecedores, persistência e trilha de auditoria, cotação de estoque/frete, cotação multi-distribuidor e outbox de pedidos. A preparação de expedição mantém idempotência, cifra do endereço e revisão manual em estado indeterminado, mas não está conectada a rotas externas.
- Registrada a situação individual de Mercado Pago, Celcoin, Banco Inter e Asaas, separando recebimentos, split, pagamentos, webhooks e conciliação, em [Integrações Externas](docs/conhecimento-loop-30/12_INTEGRACOES_EXTERNAS.md).
- Não foi reproduzida falha interna nesta revisão; não houve mudança funcional, acesso a credenciais/serviços, alteração de dados ou operação financeira. Checkout e operações reais seguem bloqueados.
- Testes direcionados: 72 aprovados, 0 falhas, 0 ignorados, com fixtures e bancos isolados. CI completo e sincronização de `desenvolvimento` pendentes. Credenciais e homologação sandbox externas permanecem pendentes para cada parceiro/provedor.
## 2026-12-04 — Prova externa read-only Asaas em desenvolvimento

- Ampliado o guard do workflow `asaas-sandbox-verificar-pix-03nov2026.yml` para aceitar `workflow_dispatch` em `desenvolvimento`, sem alterar endpoint, referência fixa nem métodos GET. Nenhum POST ou movimento foi incluído.
- Atualizado somente o hash Git-blob do workflow no manifesto candidato; verificador da trava e âncoras externas preservados. `node scripts/trava-base-real.js` aprovou 943 arquivos.
- Detalhada a matriz de implementação versus dependências externas de fornecedores, Mercado Pago, Celcoin, Inter e Asaas em [Integrações Externas](docs/conhecimento-loop-30/12_INTEGRACOES_EXTERNAS.md).
- CI Linux do commit `2ad4c032bf317ca2f6f7c154b26bf60c1d4fbd1e`: `Validacao desenvolvimento` passou; validação Chromium da Central passou; Chromium da Distribuição ainda em execução na consulta.
- Prova autenticada read-only Asaas Sandbox aprovada no GitHub Actions [`47243062745`](https://github.com/jjinvest/loop-app/actions/runs/47243062745): GET HTTP 200, referência/valor/titularidade do cliente de teste conferidos, estado `RECEIVED`, zero escrita; não comprova liquidação bancária. No HEAD `73a3fde4`, passaram CI Linux [`47243134522`](https://github.com/jjinvest/loop-app/actions/runs/47243134522) (`npm ci` + `npm test`), Chromium Central [`47243134500`](https://github.com/jjinvest/loop-app/actions/runs/47243134500) e Distribuição [`47243134599`](https://github.com/jjinvest/loop-app/actions/runs/47243134599).

## 2026-12-04 — Minuta de adesão LOOP 3.0 em revisão

- Preparada em `desenvolvimento` a apresentação responsiva por posição e o documento imutável versão 1.0 com as 35 cláusulas fornecidas pelo proprietário. O aceite segue desabilitado até revisão jurídica e funcional; nenhuma adesão, operação financeira ou gravação em banco ativo foi ativada.
- Serviço isolado e rotas autenticadas preparados para titularidade, CPF verificado sem persistir CPF em claro, versão/hash, aceite explícito e horário; imutabilidade, idempotência e leitura posterior do documento foram testadas. O fluxo de produção permanece fechado.
- CI Linux no commit `6d473d5c8c333f20416bb63f7bf6365efc74a7ec`: [1.839/1.839 testes aprovados](https://github.com/jjinvest/loop-app/actions/runs/47350612373). Chromium aprovado em computador e celular para a minuta, com capturas no [artefato 15848642968](https://github.com/jjinvest/loop-app/actions/runs/47350612290/artifacts/15848642968). Os workflows de Chromium da Distribuição e Central também passaram: [47350612541](https://github.com/jjinvest/loop-app/actions/runs/47350612541) e [47350612369](https://github.com/jjinvest/loop-app/actions/runs/47350612369).
- Divergências funcionais relativas à origem/cobertura de recursos, critérios versionados de elegibilidade, constituição e preservação de bônus, interrupções e política de privacidade estão discriminadas no relatório da missão. Permanecem para decisão jurídica/contábil e validação do proprietário, sem alteração do texto aprovado.
- Revisão apenas preparada e enviada para `desenvolvimento`; sem merge em `main`, publicação ou substituição dos termos vigentes.

## 2026-12-04 — Controles de evidência e conservação da Missão 3

- Criado registro de governança de ensaio para snapshots versionados de elegibilidade/bônus, evidências de origem bancária/PSP e revisões externas verificadas por callback. As fontes distinguem venda comercial de aporte, preservam referências e hashes, rejeitam evidência insuficiente e deixam a prontidão bloqueada sem revisores externos.
- Obrigações constituídas são auditadas por referência ao crédito BONUS existente, indicação/pedido qualificado, comprovante, versão dos critérios, política de privacidade e hash dos termos. Unicidade, limite de cobertura, transação e imutabilidade impedem duplicidade; nenhum saldo/livro financeiro é escrito por esta trilha.
- Aceites isolados passam a exigir e conservar versões/hashes dos critérios e da política de privacidade, além do hash exato dos termos; CPF permanece somente em HMAC. Atestações externas e políticas não foram fabricadas; o serviço permanece test-only, não montado em produção.
- Testes direcionados: 10 aprovados, incluindo fechamento sem evidência externa, obrigação idempotente, vínculo com pedido, limite de cobertura e consulta dos aceites. CI Linux do commit `3d432aa106774c2827723565ed714fd999cb64a8` aprovou 1.843/1.843 testes ([run 47361478940](https://github.com/jjinvest/loop-app/actions/runs/47361478940)); Chromium passou em termos ([47361478941](https://github.com/jjinvest/loop-app/actions/runs/47361478941)), Central ([47361479422](https://github.com/jjinvest/loop-app/actions/runs/47361479422)) e Distribuição ([47361479117](https://github.com/jjinvest/loop-app/actions/runs/47361479117)). Sem alterações no visual, motor, cofres, filas, catraca, relógio ou saldos.
- Pendentes externos: extratos/liquidações e prova de titularidade/origem empresarial; revisão comercial da lista publicada de elegibilidade/bônus; parecer jurídico para as cláusulas 22 e 25–29; validação da política e retenção LGPD; integração operacional autenticada/custódia de relatórios. O novo aceite e operações reais permanecem desabilitados.


## 2026-12-04 — Integração autenticada de governança da Missão 3

- Integrado o aceite autenticado do titular e o registro de critérios, política, evidências externas, revisões e obrigações às trilhas persistidas existentes. Cada novo aceite e gravação de governança entra na auditoria HMAC append-only na mesma transação e SQLite; CPF e HMAC de CPF não entram na auditoria. As rotas administrativas exigem sessão de operador e CSRF. A aplicação recusa a dependência de ensaio em produção; rotas de governança só existem com serviço isolado injetado em `NODE_ENV=test`.
- Testes direcionados aprovaram aceite autenticado e sua auditoria sem duplicação em replay; governança HTTP (401 sem sessão, 403 sem CSRF), persistência/reabertura SQLite, revisão sintética, obrigação de teste, imutabilidade, auditoria íntegra, `integrity_check=ok` e recusa de montagem em `production`. Nenhuma evidência externa real foi fabricada; aceite definitivo e operações financeiras reais permanecem bloqueados.
- Detalhes, rotas de ensaio e impedimentos externos: [relatório da Missão 3](docs/MISSAO3_TERMOS_ADESAO_REGULAMENTO_LOOP.md).
- CI Linux do commit `a0251be3f8d47a1f0fcb4de6608707eecf6d6a6e` aprovou 1.845/1.845 testes ([47372001716]); Chromium aprovou minuta ([47372001843]), Central ([47372001954]) e Distribuição ([47372001711]). Trava candidata conferida: 956 arquivos. Evidências detalhadas no [relatório Missão 3](docs/MISSAO3_TERMOS_ADESAO_REGULAMENTO_LOOP.md).


## 2026-12-04 — Leitura pública dos Termos LOOP 3.0

- Incluída página pública responsiva `/termos-participacao` reutilizando o acabamento visual aprovado e o documento integral versionado; `/api/loop/termos-participacao` não exige sessão. O gateway público permite apenas GET para estas duas rotas.
- A apresentação pública é somente de leitura; não solicita CPF. Aceite individual continua vinculado à sessão e CPF, com trava de produção ativa até comprovações jurídicas/financeiras/privacidade. Pagamentos reais seguem desabilitados.
- Testes HTTP comprovam leitura anônima, texto e hash, tentativa de escrita sem sessão bloqueada e registro CPF/auditoria em fixture. Chromium valida página pública e modal aprovado em computador e celular.
- CI final da leitura pública: Linux 1.846/1.846 testes no commit `74cc1dedebf429a491ecd70baec0b6f76b48d13d` ([47374647172]); Chromium aprovou Termos desktop/celular ([47374647213], capturas [15860792423]), Central ([47374647482]) e Distribuição ([47374647020]). Trava candidata íntegra: 956 arquivos.


## 2026-12-04 — Correção do carregamento de Minhas Posições

- Removido o curto-circuito que tratava a resposta do espelho de distribuição como se também trouxesse os cartões individuais. O cliente agora atualiza o espelho e sempre consulta `/api/loop/estado` autenticado para montar os cartões, identificadores, estados e indicações.
- A comparação com `51f49619` confirma que o curto-circuito já existia antes da Missão 3; a inclusão dos termos não modificou o carregador. A regressão automatizada força o espelho a responder HTTP 200 e exige a consulta subsequente do estado autenticado e a renderização dos dez cartões.
- A prova Chromium autenticada passou a executar em pushes/PRs de `desenvolvimento`, em computador e celular. Termos, telas, dados, regras e operações financeiras permanecem inalterados.

- A validação Chromium autenticada revelou que o fixture ainda normalizava o nick para minúsculas, contrariando a regra vigente case-sensitive. Corrigidas somente as expectativas do teste para preservar a grafia; a regra e a interface não foram alteradas.
- Fixture Chromium ajustado para usar nick sintético compatível com a grafia transmitida pelo convite da loja; não altera regra de nick nem fluxo de produto.
- A regressão de Minhas Posições injeta uma resposta isolada HTTP 200 do espelho (sem depender da bancada) e verifica a consulta autenticada do motor; a fixture é removida logo após essa prova.
- O CI de desenvolvimento passou a executar o cenário autenticado isolado de Minhas Posições em computador e celular, gerando capturas sem dados pessoais após conferir o espelho HTTP 200, a consulta do estado, IDs, estados, indicações e dez cartões. Os demais fluxos Chromium permanecem fora desse cenário direcionado.
- A prova Chromium compara o texto de indicações do cartão com a mesma posição devolvida pelo estado autenticado.

## [Em desenvolvimento] — 2026-12-06 — Indicadores de vendas e curtidas AKITEMM

- Os cartões Cliente e Operador projetam a quantidade de unidades vendidas somente a partir dos itens de pedidos aprovados para expedição com `pagamento_id` registrado. Pedidos pendentes, sem pagamento e cancelados ficam fora; a composição imutável por pedido/SKU evita duplicar linhas.
- Cliente autenticado pode curtir/descurtir. A gravação é idempotente por produto/titular no SQLite da identidade, a API exige sessão, origem e CSRF, e a vitrine retorna o total e o estado individual sem expor titulares. Operador e Visitante só consultam o total.
- Os indicadores ficam sobrepostos à área de imagem sem alterar dimensões do cartão, textos, preços ou o carrossel. A estrutura persistente é reconhecida e validada na reabertura da base, preservando a trava contra tabelas de laboratório.
- Testes direcionados SQLite/HTTP aprovados. GitHub Actions Linux aprovou 1.868/1.868 testes na revisão `5c2d7f0d`; Chromium autenticado do Operador/vitrine passou em computador e celular na revisão `233f58c2` (código de interface e servidor idêntico), com artefatos `etapa-8-complemento-akitemm-pc` e `etapa-8-complemento-akitemm-celular`. Não publicado; aguardando aprovação.
