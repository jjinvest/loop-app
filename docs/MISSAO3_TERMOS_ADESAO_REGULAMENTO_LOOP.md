# Missão 3 — Termos de adesão e regulamento de participação LOOP 3.0

## Revisão da minuta e implementação candidata

- Documento: versão apresentada pelo proprietário, `Versão 1.0 — Minuta para revisão`.
- Identificador interno imutável: `LOOP-PARTICIPACAO-1.0-MINUTA`.
- SHA-256 do texto integral: `a527813b38d233c03b78994783f27a24a6e0f15b1bb1d69d3501a4a443f7706a`.
- Estado: revisão jurídica e funcional pendente. Não substitui Termos de Uso nem Política de Privacidade vigentes, não libera adesões e não está publicado.
- As 35 cláusulas estão reproduzidas no módulo versionado sem revisão editorial. O título, subtítulo, rótulo de versão e fim do texto estão cobertos por teste.

## Implementação candidata

- Minhas Posições oferece leitura por posição em modal responsivo com superfície escura, acabamento dourado, texto integral rolável, CPF e caixa de aceite inicialmente desmarcada.
- O botão `CONFIRMAR PARTICIPAÇÃO` fica desabilitado enquanto a revisão estiver pendente. A leitura integral agora é pública no endpoint e em `/termos-participacao`, sem login; o POST de aceite continua exigindo sessão do titular, origem, JSON, CSRF, limite de requisições, titularidade e CPF correspondente ao cadastro.
- O registro isolado associa titular, posição, HMAC de CPF, versão, hash, manifestação explícita e timestamp. O banco preserva o texto integral por versão; gatilhos impedem alterações/exclusões e chaves únicas impedem aceite duplicado. O CPF em claro não é persistido.
- A confirmação não muda o estado do motor, as filas ou a posição. O serviço SQLite de aceite somente pode ser instanciado em `NODE_ENV=test`; não cria esquema nem grava no banco ativo. As tabelas de cadastro e aceites existentes não são substituídas.
- A consulta de aceite retorna o texto exato vinculado ao hash e versão registrados. Versões posteriores podem coexistir sem apagar aceites anteriores.

## Conferência funcional das cláusulas e divergências

| Cláusulas | Correspondência observada | Divergência ou pendência antes de ativar |
| --- | --- | --- |
| 1–8, 10–14, 16–19, 23–26, 30–31, 33–35 | Cadastro e posições têm identidade de titular; o motor limita e projeta posições; telas distinguem estados de conferência; documentos de cadastro e compras AKITEMM são fluxos separados; há controles de sessão e dados protegidos. | Os limites e critérios comerciais devem ser apresentados previamente de forma vinculada a uma versão e a uma oferta. O aceite novo não altera nem ativa posições existentes. |
| 3, 6 e 15 | O sistema mantém operações financeiras reais bloqueadas; os livros e rotas existentes distinguem conferência, reconhecimento e disponibilidade. | Não há evidência técnica de conciliação que prove a origem exclusiva em recursos próprios nem de que cada benefício foi coberto por resultado comercial apurado. A redação impõe uma condição que a plataforma atualmente não consegue certificar. |
| 9, 20 e 21 | Existem classificações e validação de produtos/pedidos e os bônus têm estados de qualificação/conferência. | Não foi encontrado um catálogo jurídico versionado de produtos elegíveis e critérios de bônus apresentado ao cliente antes da compra. A elegibilidade efetiva precisa corresponder à oferta divulgada. |
| 22, 27–29 | Registros e históricos são preservados; os livros de ensaio são imutáveis. | O texto promete compromisso de pagamento quando o bônus se constitui e preservação das obrigações no encerramento. A aplicação não comprova a cobertura real nem executa pagamentos; o evento exato de constituição e o tratamento de obrigações em encerramento precisam de validação jurídica/contábil e regra operacional explícita. |
| 25–26 | Existem relógio, metas, controles operacionais, parada e manutenção. | A minuta não detalha aviso, prazo ou tratamento de participações durante interrupções; a equipe jurídica/funcional deve validar se as mensagens e políticas atuais atendem ao texto. |
| 32 | CPF é verificado contra o HMAC cadastrado; o novo registro mantém apenas HMAC e referências documentais. | A política de privacidade vigente deve ser confrontada com as finalidades específicas de identificação, segurança, execução do LOOP e retenção de provas de aceite. Esta alteração não amplia nem reescreve a política. |

Esta conferência é técnica, não substitui revisão jurídica, contábil ou regulatória. As divergências acima não foram ocultadas nem corrigidas alterando o texto aprovado.

## Validação

- Teste isolado SQLite: versão/hash, bloqueio em revisão, CPF correto/incorreto, posição própria/terceira, aceite explícito, idempotência, imutabilidade e recuperação do documento aceito.
- Testes HTTP autenticados: minuta acessível somente com sessão, texto de cadastro preservado, POST bloqueado em revisão; em serviço explicitamente injetado para teste, confirma CPF/titular/posição, idempotência e leitura do documento aceito. Nenhuma tabela de participação é criada quando o serviço isolado não está conectado.
- Chromium: workflow `Validar termos de participação LOOP` verifica computador e celular, rolagem do documento, overflow, caixa desmarcada, versão e botão bloqueado; as capturas são publicadas como artefato do CI.
- Trava de integridade local: aprovada, 952 arquivos conferidos; verificador e âncoras externas preservados. CI Linux integral no commit `6d473d5c8c333f20416bb63f7bf6365efc74a7ec`: 1.839/1.839 testes aprovados no run [47350612373](https://github.com/jjinvest/loop-app/actions/runs/47350612373). A validação visual Chromium passou no run [47350612290](https://github.com/jjinvest/loop-app/actions/runs/47350612290) em computador e celular; as capturas PNG estão no artefato [15848642968](https://github.com/jjinvest/loop-app/actions/runs/47350612290/artifacts/15848642968). A falha anterior era uma ambiguidade no seletor do teste, corrigida com correspondência exata do botão; o componente e a trava de aceite não foram afrouxados. Também passaram os workflows Chromium de Distribuição [47350612541](https://github.com/jjinvest/loop-app/actions/runs/47350612541) e Central [47350612369](https://github.com/jjinvest/loop-app/actions/runs/47350612369).
- Publicação: não autorizada por esta missão; exige revisão jurídica/funcional e aprovação explícita posterior.

## Retomada — controles técnicos de governança e comprovação

Sem alterar o texto, sua hash SHA-256, o modal ou o CSS aprovados, esta revisão acrescenta em `src/producao/governanca-regulamento-participacao-ensaio-sqlite.js` um registro imutável, isolado para ensaio. O módulo não é montado pelo serviço produtivo e só pode ser instanciado em `NODE_ENV=test`; nenhuma migração ou escrita ocorreu nos bancos ativos.

- **Critérios comerciais (cláusula 9 e 20–21):** snapshots canônicos com versão, vigência, itens elegíveis, regras de bônus e referência/hash da divulgação ao consumidor. Reutilizar a versão com conteúdo diferente é rejeitado. A prontidão exige revisão externa vinculada ao hash do snapshot. Isso fornece versionamento e trilha; não cria nem declara uma oferta real publicada.
- **Origem dos recursos (cláusulas 3, 6 e 15):** registro identifica extrato bancário ou liquidação PSP, natureza (venda comercial ou aporte próprio), referência comercial, valor, data, hash do documento e referência de origem. Cada evidência exige atestação externa ligada ao hash; fontes sem revisão, rejeitadas, duplicadas ou de valor insuficiente não liberam a prontidão. A aceitação não é prova de solvência nem produz dinheiro.
- **Obrigações constituídas (cláusulas 21–22 e 27–29):** a trilha aceita somente um crédito BONUS existente no `loop_real_fin_lancamentos`, confere titular e vínculo com pedido/indicação validada, origem documental, regra de bônus versionada, política de privacidade e hash da minuta. A restrição única por lançamento impede duplicidade; alocação não pode superar a evidência; registros e trilhas são imutáveis. O procedimento apenas lê o lançamento financeiro e registra a trilha de auditoria no ensaio, sem alterar saldo, cofre ou o lançamento original. O aceite fica bloqueado enquanto existir crédito BONUS sem trilha.
- **Privacidade e conservação (cláusula 32):** snapshots por versão/hash exigem finalidades, minimização `CPF_HMAC`, referência de direitos e critérios de conservação para aceites e obrigações. Cada aceite registra as versões/hashes da minuta, critérios e política aplicáveis; o CPF informado continua sendo validado por HMAC e não é salvo em claro. Aceites, documentos e políticas não podem ser atualizados ou apagados; a consulta recupera o texto exato. O prazo e base legal não foram inventados e continuam dependendo de política aprovada.
- **Bloqueio de ativação:** a prontidão lista separadamente ausência de parecer jurídico, validação dos critérios, validação da privacidade, conciliação da origem e obrigações sem trilha. O endpoint de confirmação continua desabilitado em produção; a ativação do ensaio também falha sem esses controles. Nenhum destes registros habilita pagamento, saque ou distribuição.

### Provas e decisões externas ainda necessárias

1. **Financeiro/contábil:** extratos da conta titularizada pela empresa e liquidações efetivas do PSP, comprovantes de pedidos correspondentes, reconciliação de valores líquidos, estornos, custos, tributos e destinação; atestação independente de que os benefícios vêm de recursos próprios/resultados comerciais e não de novos participantes. Nenhuma dessas evidências foi fornecida nem consultada nesta retomada.
2. **Comercial:** aprovar a lista real, versionada e previamente divulgada de produtos elegíveis e condições de bônus, comprovar que a publicação consultada pelos clientes corresponde ao hash registrado e definir como alterações afetam ofertas e obrigações anteriores. Os dados de desenvolvimento são fixtures; não certificam o catálogo real.
3. **Jurídico:** parecer formal sobre as 35 cláusulas e o programa; definir o evento que constitui cada bônus, a preservação/liquidação de obrigações no encerramento e as mensagens/tratamento durante interrupções (cláusulas 22, 25–29). Nenhum parecer foi apresentado.
4. **Privacidade:** aprovar a versão da política, base/finalidade, prazo ou critério de retenção das provas de aceite e obrigações, direitos do titular e procedimento aplicável. A imutabilidade técnica preserva evidências, mas sua compatibilidade legal e eventual descarte/anonimização não foram validados.
5. **Operacional:** conectar os snapshots, atestações e relatórios a responsáveis autorizados, custódia de documentos e consulta administrativa autenticada no ambiente aprovado. Nesta etapa o serviço é somente de ensaio; não existem rotas produtivas para registrar essas evidências.

## Validação da retomada

- 10 testes direcionados passaram: versionamento/hash imutável, rejeição sem verificador externo, bloqueio por ausência das quatro classes de prova, vínculo de lançamento com pedido/indicação, limite de cobertura, prevenção de duplicidade, conservação dos aceites e preservação do saldo lido. A verificação local da trava passou; 955 arquivos conferidos.
- CI Linux final do commit `3d432aa106774c2827723565ed714fd999cb64a8`: 1.843/1.843 testes aprovados no [run 47361478940](https://github.com/jjinvest/loop-app/actions/runs/47361478940). Chromium passou na minuta ([47361478941](https://github.com/jjinvest/loop-app/actions/runs/47361478941)), Central ([47361479422](https://github.com/jjinvest/loop-app/actions/runs/47361479422)) e Distribuição ([47361479117](https://github.com/jjinvest/loop-app/actions/runs/47361479117)). Não repeti a suíte geral localmente.
- Sem mudança visual, motor, cofres, filas, catraca, relógio ou saldos. O workflow Chromium revalidou a tela da minuta aprovada em computador e celular; nenhum arquivo visual foi alterado nesta retomada.
- Resultado de negócio permanece **NÃO PRONTO PARA ADESÕES**: revisão jurídica, evidências financeiras e publicações comerciais reais pendentes. Nenhuma cláusula foi alterada para contornar essas dependências.


## Integração autenticada remanescente — revisão em desenvolvimento

- O aceite individual do titular mantém sua rota autenticada existente e agora grava, na mesma transação SQLite, um evento HMAC na auditoria administrativa append-only; o ator é pseudonimizado, e CPF/HMAC do CPF nunca entram na auditoria. Replay idêntico não duplica o evento. O serviço exige essa auditoria quando o aceite de ensaio está habilitado.
- O registro de governança foi conectado ao gateway administrativo já usado pelo Operador. As rotas de consulta e gravação herdam a sessão `ADMIN_COMERCIAL`; toda alteração exige a validação CSRF e `Origin` já aplicada às demais mutações. O endpoint consulta integridade e prontidão sem expor CPF ou dados pessoais de participantes.
- Rotas de ensaio disponíveis apenas quando o serviço de governança é explicitamente injetado em `NODE_ENV=test`: `/api/admin/loop/regulamento/governanca` (consulta), `/criterios`, `/privacidade`, `/evidencias-origem`, `/revisoes-externas` e `/obrigacoes`. A aplicação de identidade e o gateway recusam a injeção em produção e verificam que governança, auditoria e identidade compartilham o mesmo SQLite. Sem configuração, as rotas nem são montadas.
- Cada gravação é feita com `BEGIN IMMEDIATE` e o evento HMAC append-only da auditoria administrativa é gravado na mesma transação; a falha de qualquer parte reverte ambas. A trilha registra versões, hashes e referências, nunca CPF. Registros são somente leitura/imutáveis, limitados a JSON pequeno, validados por esquema e não permitem declarar uma revisão externa sem o verificador configurado.
- Testes direcionados validam a rota de aceite do titular com trilha HMAC sem CPF, idempotência sem evento duplicado e leitura autenticada; o teste HTTP administrativo em SQLite temporário cobre 401 sem sessão, 403 sem CSRF, critérios, política, evidência, quatro classes de revisão e obrigação ligada a lançamento sintético, auditoria encadeada, bloqueio de exclusão, reabertura do banco e `integrity_check=ok`. Outro teste comprova a recusa de montagem em `production`. As fixtures não representam extratos, PSP, clientes ou bônus reais. O aceite definitivo e operações financeiras reais seguem desabilitados.
- Nenhuma alteração foi feita nas 35 cláusulas, identidade visual, telas, banco ativo, saldos, motor, cofre, filas, catraca, relógio ou publicação.

### Impedimentos externos para ativação

Continuam pendentes, fora do código e não atestados por este ensaio: evidência real de origem/cobertura e reconciliação bancária/PSP; publicação e validação comercial dos critérios; parecer jurídico; política de privacidade e prazo/base de conservação aprovados. Mesmo com a API de ensaio integrada, ela não grava no ambiente produtivo e não substitui essas provas.

### CI da integração autenticada

- CI Linux do commit `a0251be3f8d47a1f0fcb4de6608707eecf6d6a6e`: **1.845/1.845 testes aprovados, 0 falhas**, workflow [47372001716](https://github.com/jjinvest/loop-app/actions/runs/47372001716).
- Chromium da minuta aprovou computador e celular no workflow [47372001843](https://github.com/jjinvest/loop-app/actions/runs/47372001843); Central [47372001954](https://github.com/jjinvest/loop-app/actions/runs/47372001954) e Distribuição [47372001711](https://github.com/jjinvest/loop-app/actions/runs/47372001711) também concluíram com sucesso. Os componentes visuais não foram alterados nesta integração.
- Testes locais direcionados: 12 aprovados. Trava de integridade candidata: `TRAVA_REAL_BASE_INTEGRA=956`. Revisão enviada somente a `desenvolvimento`; sem integração com `main` ou publicação.


## Disponibilização pública para leitura

- A minuta integral também é servida em `/termos-participacao` com o mesmo acabamento escuro/dourado aprovado, layout responsivo e conteúdo escapado como texto; essa página não solicita CPF nem oferece formulário de adesão. O endpoint `/api/loop/termos-participacao` também responde sem sessão e fornece o texto/hash/versionamento para a interface já existente em Minhas Posições.
- O gateway público foi ajustado para permitir somente `GET` nessas duas rotas. As rotas POST de aceite continuam privadas e com sessão/CSRF; em produção devolvem bloqueio enquanto revisão e evidências externas estiverem pendentes. O ensaio de aceite por CPF permanece disponível apenas em testes isolados, com CPF armazenado por HMAC e evento de auditoria sem CPF.
- Testes HTTP confirmaram leitura sem autenticação, conteúdo completo, cache público e CSP sem scripts; escrita anônima continua 401. A rota autenticada de teste valida CPF/titular/posição, persistência, idempotência e auditoria.
- Validação Chromium inclui agora a página pública em desktop e celular, além da apresentação existente em Minhas Posições.

### Validação e publicação autorizada — leitura pública

- Revisão funcional aprovada em `74cc1dedebf429a491ecd70baec0b6f76b48d13d`. CI Linux: **1.846/1.846 testes, 0 falhas**, [run 47374647172](https://github.com/jjinvest/loop-app/actions/runs/47374647172).
- Chromium aprovou leitura pública e modal de Minhas Posições em computador/celular, [run 47374647213](https://github.com/jjinvest/loop-app/actions/runs/47374647213), capturas no artefato [15860792423](https://github.com/jjinvest/loop-app/actions/runs/47374647213/artifacts/15860792423). Central [47374647482](https://github.com/jjinvest/loop-app/actions/runs/47374647482) e Distribuição [47374647020](https://github.com/jjinvest/loop-app/actions/runs/47374647020) também passaram.
- Os 25 testes direcionados locais passaram; trava candidata íntegra com 956 arquivos. A revisão foi promovida/publicada somente após estes checks; veja as evidências do deploy e da consulta pública registradas abaixo após a implantação.
