# Consolidação e preservação de referências — 03/12/2026

A conferência remota encontrou 185 heads. As 159 candidatas constavam com o SHA registrado e as 26 reservadas foram localizadas. A única atualização em relação à lista de limpeza foi o avanço esperado de `desenvolvimento`. A tabela congela a conferência no HEAD `6c1a12e`, com o histórico Git completo. A coluna de commits exclusivos usa `git rev-list --count HEAD..<SHA>`. Equivalência funcional precisa de comparação de implementação e comportamento.

Nenhuma referência está liberada para exclusão. Preservar as 26 reservadas até fechar a análise residual das divergências e comprovar a recuperação das referências independentes. Revalidar os SHAs e os vínculos de PR imediatamente antes de qualquer limpeza autorizada.

| Branch | SHA conferido | Base comum | Commits exclusivos | Resultado da revisão |
|---|---|---|---:|---|
| `ajuste/conexoes-compartilhadas-20261125` | `8ce9cfcd4e94d4a38c580a4dba4a8f642da50869` | `4ed76dce` | 4 | Projeções de posições, Financeiro e relógio, com prova de contagens. A conferência atual consulta eventos diários e de 24 h no SQLite, e ciclos concluídos no snapshot. Recuperada a prova de 100 eventos e 16 ciclos, usando a projeção SQL e o contrato atual do espelhamento. |
| `ajuste/distribuicao-cartoes-ordem-20261124` | `bc463ea03d87b9ebec52bc316937efd29c356c14` | `b762eda2` | 13 | Oito cartões já integrados no PR #141. Os testes atuais cobrem projeção de cofres e saldo por posição. A leitura de cofres e distribuição agora descarta respostas atrasadas após troca de cenário. Preservar a variante de apresentação dos repasses e o visual aprovado. |
| `ajuste/transicao-sessao-sem-piscada-20261125` | `296d1f0bb3bb1734e3ac3de747d457e8cfc072e1` | `4ed76dce` | 2 | Ocultação durante consulta de sessão recuperada em 6c1a12e com regressão. |
| `base-limpa/loop-3-0-marco-zero-v0-20261121` | `b4dfc1cbfb76b14571cc7db881422bb4c28833c4` | `e88a1460` | 8 | Pacote independente de auditoria. O diff afeta 1.514 arquivos, com cerca de 204 mil linhas removidas. A integração integral substituiria a base atual. Preservar o pacote. |
| `checkpoint/fluxo-integrado-filas-catraca-20261106` | `efcc58ef27dc575858725014119d35c6d918cdbd` | `efcc58ef` | 0 | Ancestral comprovado após ampliar o histórico local. |
| `desenvolvimento` | `6c1a12e1746fcd3da13ac16637b6c53dadcea734` | `6c1a12e1` | 0 | Branch única de integração, comparada com o remoto antes das mudanças. |
| `diagnostico/escrita-chatgpt-20261127` | `f0b2da4a256fa34ed32a43cc315ed6401e164c42` | `4b677a94` | 2 | Dois commits de diagnóstico de escrita em um arquivo. Sem mudança operacional. |
| `docs/preservacao-integral-20261126` | `b353a024acfbc2be159ffcb79dff27e164bdeaf7` | `6e22deb1` | 8 | Acervo documentado em docs/README.md. Preservar a referência para inventários de infraestrutura e exportações pendentes de revisão. |
| `feat/lote-mil-acompanhamento-titular-20261128` | `3172969679c9be04784823cbb57b076f6440b668` | `769ae7e5` | 3 | Projeção por titular em três commits. O fluxo atual ganhou vínculo explícito nos PRs #166 e #167. Recuperada a proteção de consultas do Financeiro e histórico na troca de sessão. A apresentação alternativa de saldos segue reservada. |
| `feature/akitemm-catalogo-digital-canais-20261123` | `de9c61849f41cdfd5836eee982ae79e9e91761fd` | `4846d6e4` | 12 | Recuperados capa e catálogo público de PDFs próprios publicados, com prova pela API autenticada, leitura pública da capa e arquivo PDF privado. O filtro Cursos existente recebe o PDF no mesmo cartão. Os canais CURSO e AFILIADO voltados a plataformas parceiras seguem fora da vitrine conforme a regra vigente de loja própria. |
| `feature/akitemm-quatro-banners-editaveis-20261122` | `8382653a260e691dcce0bb5d31ad4d2018e4406b` | `7b3ad1ff` | 12 | Upload e ordem dos quatro slots cobertos pelo teste atual. As rotinas de backup da base atual validam tanto a tabela principal como extensões e mosaicos. Mantida a implementação vigente. |
| `feature/unificar-escritorio-real-20261105` | `ba05bd9cc68ffbfe53e64a9ac471dbd64b626be1` | `ba05bd9c` | 0 | Base da integração atual e última origem de publicação registrada. Preservar até verificar a migração. |
| `fix/akitemm-banner-retangulo-zoom-20261123` | `8ce4fa1d081817d22f3db85b3d42533d5e5860f9` | `4846d6e4` | 7 | Enquadramento e zoom têm implementação posterior. Testes de banner panorâmico e quatro/seis fotos aprovados. Diferenças finas de controles seguem reservadas. |
| `fix/akitemm-classificacao-vitrine-20261128` | `0f9910b1e57606521e0a72484cc303b7bc83e7fd` | `769ae7e5` | 1 | Adaptação de 0f9910b integrada em 09ca1cf. Classificação de vitrine funciona sem chave de pedidos, com histórico e validação de recuperação. |
| `fix/akitemm-quatro-banners-integracao-limpa-20261122` | `6a57b996f871a07e53612d632375ec65a4a598d1` | `73be7deb` | 12 | Variante de quatro banners. A implementação atual cobre os quatro slots e as extensões, com sanitização, revisão e validação de restauração. Preservar o código histórico. |
| `fix/caixa-catraca-reserva-integridade-20261122` | `673d72e6b9ea6f2e48aaddb1fb18a358527c8e22` | `0eaef7cf` | 5 | Os cinco commits se anulam no diff líquido em relação à base comum. A validação de caixa atual passou no Termux. |
| `fix/conexoes-internas-relogio-20261127` | `5e37b9487526083095530c592679f4cf98cf4b89` | `6e22deb1` | 8 | Programação persistida e próxima luz já integradas em 86a3aee pelo PR #147. As provas de publicação de 27/11 foram recuperadas no documento do relógio e identificadas como históricas. |
| `fix/foto-perfil-akitemm-dois-perfis-20261122` | `40e880e7ee24d7e6596e5ff8c8950718c14cb2ab` | `3893a704` | 7 | Testes atuais aprovados para alternância Cliente/Operador e revalidação da foto autenticada ao retornar à loja. A variante antiga alterna também a foto do operador no cabeçalho e fica reservada para decisão visual. |
| `fix/loop-filas-duas-bolas-20261124` | `597c8fa09120fd08a276ae216120e804f18746f7` | `5be517b6` | 12 | PR #172 protege a identidade da posição. Os testes atuais validam ordinal, ID permanente, privacidade e paginação de filas. Preservar a variante visual de duas esferas enquanto a equivalência de apresentação estiver aberta. |
| `fix/relogio-distribuicao-20261126` | `740b10ea2bb02305c6304d0c9efb02fcc8152802` | `4ed76dce` | 1 | Proposta anterior ao PR #147. O visor atual já usa dia do turno, data-alvo futura, horário de Brasília e previsão limitada. O servidor também já ajusta a data de turno noturno para a aplicabilidade da meta. A prova de programação persistida passou. Preservar a redação e os testes próprios da variante. |
| `fix/relogio-luzes-ciclos-20261128` | `c8e933ebd17dcef51b1278dabed94e40254a5dba` | `769ae7e5` | 5 | Limite do índice recuperado em 6c1a12e. START repetido conserva a cadência e o ciclo prossegue na virada do dia. O motor atual expõe contadores persistidos separados dos valores de previsão. Recuperada a janela móvel de 24 h de ciclos concluídos da proposta de conexões compartilhadas. A variante do placar de produção fica reservada. |
| `fix/teste-escrita-catraca-20261014` | `65071ef46af2a81b8cdadd3daef262e0a4ab1152` | `4afc8e4d` | 34 | Variante histórica de laboratório, autenticação e CI de novembro. Preservar a documentação e manter o laboratório fora do runtime público. |
| `main` | `1f896176eaa6a2de9ee9cb1910a7a64663098dd7` | `c59af22c` | 6 | Branch padrão. Seis commits exclusivos de homologação Asaas Sandbox. Preservar a história na futura promoção e revisar os três arquivos alterados. |
| `preservacao/antes-consolidacao-20261201` | `ba05bd9cc68ffbfe53e64a9ac471dbd64b626be1` | `ba05bd9c` | 0 | Referência original ba05bd9 para restauração da base anterior à consolidação. |
| `preservacao/loop-3-0-start-aprovado-20261201` | `2757bd3a972a976c672eb3a67cd311029d3150cf` | `2757bd3a` | 0 | Referência 2757bd3 do START aprovado em ensaio. Preservar como referência de código. |
| `seguranca/trava-base-real-20261119` | `f6c1df33d0ef3f78702b69f487f0872f3e4b579f` | `f6c1df33` | 0 | Ancestral comprovado. Preservar a referência da trava e as âncoras externas. |


## Stash do Termux

`6da0759` preserva alterações em 21 arquivos instalados de `qs` e `body-parser` e um resumo de diff chamado `et -e`. As versões do stash (`qs 6.17.1`, `body-parser 2.4.0`) já constam do lockfile vigente. Os arquivos versionados em `node_modules` ainda trazem versões anteriores. A instalação reproduzível do CI usa `npm ci`, com o lockfile como fonte. O commit de catraca citado no resumo (`9235871`) já é ancestral de desenvolvimento via PR #163. O stash local permanece íntegro.

## Preparação da promoção

1. Fixar o SHA de desenvolvimento que passou no CI Node 24 e registrar a aprovação explícita do proprietário.
2. Confirmar a origem Git, o commit ativo, a política de deploy automático, as âncoras da trava e o backup/restauração de cada serviço real no Railway. Consulta somente leitura ao Railway confirmou o último deploy bem-sucedido de `loop-identidade-real` no ambiente `homologacao` do projeto `loop-asaas-homologacao`. Deploy `890709a7-1524-44e8-86da-10afbb99c48f`, de 01/12/2026 às 15h09 de Brasília, revisão `ba05bd9`, branch `feature/unificar-escritorio-real-20261105`. Confirmar a configuração dos demais serviços públicos, as âncoras, o backup e a política de disparo antes da promoção.
3. Revisar a promoção por PR de desenvolvimento para main. A branch padrão tinha seis commits exclusivos de homologação Asaas e a comparação de merge deve preservar essas revisões. A simulação encontrou um conflito add/add no workflow manual Asaas Sandbox. O único conteúdo divergente era o rótulo de uma etapa, alinhado ao de main em desenvolvimento. Nova simulação com `git merge-tree` confirmou árvore resultante sem conflitos. Revisar os gatilhos de CI antes da promoção.
4. Após aprovação, promover o SHA revisado e usar o procedimento de publicação com a âncora atualizada sob controle do proprietário. Conferir revisão implantada, saúde do serviço e os fluxos Cliente/Operador no domínio oficial. Usar a revisão real previamente confirmada para rollback de código. Restauração de banco é uma operação separada.
5. Conferir novamente as referências e a recuperação dos dados antes de solicitar aprovação para limpeza.


### Verificação somente leitura do Railway

A configuração de `loop-identidade-real` confirmou o repositório, a branch anterior e o volume em `/dados-reais`. A consulta do volume retornou zero backups nativos e zero agendamentos. O log do deploy ativo registrou prova de PUT, GET, hash e restauração da mídia offsite na inicialização de 01/12. Esse registro cobre a execução daquela data. A cópia atual e a recuperação fora da instância ainda precisam de verificação. A conta disponível listou apenas o projeto atual e o serviço de identidade não apresenta domínio personalizado no Railway. O comando live de inicialização contém as duas âncoras Git esperadas para ba05bd9. O verificador é idêntico no candidato e o manifesto candidato tem outro hash. O domínio oficial respondeu HTTP 200 em healthz e readyz, e os endereços personalizados do escritório e da loja chegaram a HTTP 200 após redirecionamento, sem sessão. O domínio oficial está associado ao serviço de entrada `akitemm-escritorio-preview`, revisão `28dcc1b9` da branch anterior, com volume em `/dados-preview`. O Dockerfile e os dois scripts copiados para a imagem da entrada são idênticos no candidato. O serviço de webhook Sandbox não tem domínio personalizado. O volume de entrada também não apresenta backups nativos nem agendamentos. A validação autenticada com o titular e a prova de recuperação produtiva em destino isolado continuam pendentes.


### Equivalência dos fluxos no candidato

- Banners AKITEMM: aprovados quatro slots e leitura de quatro/seis artes com enquadramento. Mantidos os esquemas e a interface em uso. A implementação alternativa de banners permanece no histórico.
- Fotos Cliente/Operador: aprovadas seleção da fonte autenticada, revalidação ao retornar à loja e separação de sessões no gateway. O aspecto visual alternativo do cabeçalho exige decisão específica.
- Filas e relógio: aprovados ID permanente, paginação, isolamento de identidade, projeção compartilhada e rejeição de resposta de cenário divergente. A variante visual de duas esferas e o placar alternativo da produção permanecem reservados.
- Recuperação: identidade e dados comerciais mantêm o processo de manifesto existente. O catálogo separado agora aceita manifesto assinado de mídia, verifica tamanho, hash, cifra e integridade das tabelas após GET e restaura em diretório temporário sem exigir o arquivo de origem.


### Fechamento funcional das propostas reservadas

A janela móvel de ciclos foi recuperada de `8ce9cfcd` com a hora real de conclusão do centro e teste no limite exato das 24 h. O dia civil e o histórico acumulado continuam disponíveis. A atualização é aditiva e não altera o visor. Os demais trechos de contagem daquele ramo já estão cobertos pela projeção atual. As variantes de cartões, duas esferas e cabeçalho ficam preservadas como alternativas de apresentação. Os fluxos de afiliados e as variantes de laboratório ficam preservados pelas regras comerciais e pela separação do serviço publicado.

A recuperação independente de mídia restaurou fotos, PDF, banner e vídeo em banco temporário com fixture. O executor resolve o caminho real do manifesto e da chave pública para barrar volumes ativos mesmo em caminhos indiretos. Nesta sessão não foram encontrados manifesto custodiado atual, credencial independente de DR ou sessão autorizada do domínio oficial. A prova com os dados produtivos continua aberta.

### Estado das seis missões após a publicação

| Missão | Evidência e estado |
|---|---|
| Consolidar alterações válidas | Correções úteis de classificação, sessão, relógio e catálogo integradas. Variantes visuais e comerciais incompatíveis permanecem preservadas. |
| Centralizar documentação | Índice e política de trabalho e promoção unificados, com o histórico mantido nos documentos de origem. |
| Validar funções e espelhamento | Virada, contadores, filas e sete vagas testados por HTTP e por projeção de interface. Em produção, o log confirmou a data e a meta diária e a rota protegida devolveu 401 sem sessão. Conferência autenticada dessa revisão no domínio continua dependendo de sessões autorizadas. |
| Organizar desenvolvimento, main e Railway | Promoção na primeira revisão `f766dec` e publicação da virada e do espelho em `7b9f37f`. Volumes e âncoras de proteção preservados e conferidos. |
| Revisar 20 divergentes | Revisão individual e simulações no material de preservação local, com adaptações úteis incorporadas e variantes restantes justificadas no inventário. |
| Conferir 26 reservadas | Referências auditadas e preservadas. Cópia local dos 185 heads e stash passou em fsck estrito. A recuperação produtiva de backups externos foi adiada pelo proprietário. |

O teste móvel usava a mensagem de preenchimento de um endereço existente para aguardar a resposta de gravação. A prova agora confere o POST, a confirmação exibida e a releitura do endereço inteiro. Um teste da mesma rota fecha e reabre o SQLite e verifica o isolamento entre contas.
