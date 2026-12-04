# Missão 3 — Termos de adesão e regulamento de participação LOOP 3.0

## Revisão da minuta e implementação candidata

- Documento: versão apresentada pelo proprietário, `Versão 1.0 — Minuta para revisão`.
- Identificador interno imutável: `LOOP-PARTICIPACAO-1.0-MINUTA`.
- SHA-256 do texto integral: `a527813b38d233c03b78994783f27a24a6e0f15b1bb1d69d3501a4a443f7706a`.
- Estado: revisão jurídica e funcional pendente. Não substitui Termos de Uso nem Política de Privacidade vigentes, não libera adesões e não está publicado.
- As 35 cláusulas estão reproduzidas no módulo versionado sem revisão editorial. O título, subtítulo, rótulo de versão e fim do texto estão cobertos por teste.

## Implementação candidata

- Minhas Posições oferece leitura por posição em modal responsivo com superfície escura, acabamento dourado, texto integral rolável, CPF e caixa de aceite inicialmente desmarcada.
- O botão `CONFIRMAR PARTICIPAÇÃO` fica desabilitado enquanto a revisão estiver pendente. O GET é autenticado; a rota de POST exige sessão, origem, JSON, CSRF, limite de requisições, titularidade e CPF correspondente ao cadastro.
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
