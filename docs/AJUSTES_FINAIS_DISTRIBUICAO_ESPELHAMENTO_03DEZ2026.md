# Ajustes finais da Distribuição LOOP — 03/12/2026

## Escopo desta revisão

Implementação local em `desenvolvimento`, sem promoção para `main`, publicação ou escrita em bancos ativos. O motor de distribuição, a sequência de vagas e as travas financeiras não foram alterados.

- O resumo financeiro do operador lê modo, giros diários e meta do controle ativo da catraca. Os giros continuam vindo dos ciclos persistidos pelo controlador, que só os conta após seis eventos válidos. O saldo fictício da bancada é informado separadamente, com cobertura em eventos/ciclos e `autorizaGiros:false` / `financeiroReal:false`.
- A identificação visual usa o identificador numérico persistido e o nick corrente projetado pelo titular estável da conta. A alteração autenticada confirma senha atual e CPF já cifrado; o nick é único com comparação binária (maiúsculas/minúsculas distintas). Nicks anteriores ficam reservados como aliases e seus links redirecionam para a grafia atual.
- A migração de uma tabela antiga `NOCASE` copia as linhas, recria índices e triggers e valida referências estrangeiras. Os aliases fazem parte dos snapshots cifrados de identidade.
- O tabuleiro compartilhado posiciona a identificação da bola dentro do encaixe existente; os títulos das seis vagas e do centro permanecem externos. A bola interna mede 78% do encaixe, mantém a cor de origem e não recebe badges de indicação. As filas mantêm suas indicações. Quando o renderer não fornece callback de perfil, a posição continua clicável e mostra apenas o número completo e o nick.
- O HTML/CSS da visão autenticada de cliente e operador é compartilhado. A tela pública `/distribuicao` usa os mesmos encaixes e renderer em somente leitura, com endpoint de allowlist contendo números, nicks públicos, estado visual e contagens das filas. Não retorna IDs de titular, CPF, nomes civis, detalhes de fila ou dados financeiros. A API pública é encaminhada somente por GET no gateway. Nenhum dado pessoal foi acrescentado à projeção visual.

## Verificações executadas

- `node --test test/tabuleiro-visual-unico.test.js`: 10/10 aprovados, inclusive troca de identidade ao mover a posição, fallback clicável público, número completo e ausência de dados pessoais. A integração adicional valida a tela visitante e a projeção sanitizada através do gateway.
- `node --test test/identidade-real-nick-case-sensivel.test.js`: 3/3 aprovados: caixa de nick, alteração por API com sessão/CSRF/senha/CPF, alias anterior e migração SQLite com FK, índice, integridade e linha preservada.
- `node --test test/resumo-financeiro-operador-catraca.test.js`: 2/2 aprovados para fonte do controle ativo, caixa fictícia sem autorização de giros e estrutura/responsividade CSS.
- `node --test test/backup-identidade-real-alias-nick.test.js`: 1/1 aprovado; alias validado e incluído no backup cifrado.
- `node --test test/motor-loop-integrado-identidade.test.js`: 4/4 aprovados após a alteração de identidade.
- `node --test test/identidade-real-persistencia.test.js test/identidade-real-contato-cifrado-fim-a-fim.test.js test/api-identidade-real-sem-pagamentos.test.js`: 5/5 aprovados.
- Reexecução conjunta dos grupos direcionados de renderer, nick, API, motor, persistência, relógio, papéis, caixa e CSS: 43/43 aprovados, zero falhas e zero ignorados. A suíte de restauração de backup foi executada separadamente e encontrou `EACCES` somente na etapa de hard link no Termux.

## Pendências concretas antes de declarar revisão totalmente validada

- Não há ferramenta de navegador/desktop disponível nesta sessão e o Termux não tem Chromium/Playwright. A folha responsiva e os contratos passaram, mas a inspeção visual efetiva em computador e celular não foi possível.
- A tela e a API de visitante agora existem com projeção reduzida e somente leitura. Ainda falta inspeção visual real em computador e celular porque não há navegador/Playwright disponível nesta sessão.
- Os testes de restauração de backup conseguem validar e decifrar o arquivo, mas falham na etapa final de hard link, com `EACCES` no filesystem do Termux. O destino ativo continua protegido; a recuperação deve ser confirmada em um runner Linux compatível antes da promoção.

A restauração de backup no Termux e a inspeção visual em navegador continuam como limites de ambiente. Esta revisão permanece somente em `desenvolvimento`; não houve publicação ou alteração de banco ativo.

## Reconciliação do CI em desenvolvimento

- As expectativas antigas de testes de links, convites, nicks, pedidos e relatórios foram alinhadas à grafia exata preservada pela conta. Os testes de igualdade de nick permanecem case-sensitive; a consulta de um titular com outra grafia não foi tornada permissiva.
- O contrato visual mantém exatamente 24 arquivos. Somente os SHA Git-blob do HTML das vagas e do CSS dos encaixes foram atualizados após aprovação específica do proprietário; a verificação confirma que os outros 22 continuam iguais.
- A diferença de 934 para 938 era de inventário de arquivos: três testes adicionados no commit `0712a6e9` e `src/producao/distribuicao-visitante-loop.js` no commit `9d72f395`. Não são linhas de banco nem registros de participantes. Foram rastreados e adicionados ao inventário integral. A validação desta missão ainda acrescenta de forma explícita o workflow Chromium, seu script e a folha de estilo independente da identidade, chegando a 941 arquivos.
- `node scripts/trava-base-real.js` confirma 941 arquivos e `test/trava-base-real.test.js` mantém as provas de bloqueio para edição, inclusão e remoção não autorizadas. `docs/TRAVA_BASE_REAL_ATUAL_20261119.json` recebeu hashes e trilha de origem somente para o candidato de desenvolvimento. Nenhuma âncora externa Railway ou serviço foi alterado; por isso isso não habilita publicação.
- O workflow `.github/workflows/validar-distribuicao-loop-visual.yml` usa Chromium headless e fixtures inventadas para verificar Operador, Cliente e Visitante em computador e celular, proporção do encaixe, posição externa dos rótulos, identidade ao mover, indicações nas filas autenticadas, clique acessível e ausência de overflow. Ele salva seis capturas como artefato da execução.
- A primeira execução do Chromium mostrou 75,3% no desktop apesar da regra CSS em 78%, porque a porcentagem era calculada dentro da área sem as bordas. Corrigi a regra para 81% dessa área, resultando em aproximadamente 78% do diâmetro externo. O renderer, cores e regra do motor não mudaram; o teste local do renderer e da trava visual passou novamente.
- Na primeira rodada móvel, o encaixe central mediu 75,1% devido à borda mais espessa do círculo central. A escala interna do centro foi ajustada separadamente; vagas 1–6, cores e estrutura mantiveram as regras aprovadas. O workflow testa as sete medições em cada perfil/dispositivo.
