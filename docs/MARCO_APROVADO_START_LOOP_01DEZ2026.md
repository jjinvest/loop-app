# Marco de preservação — START LOOP aprovado pelo proprietário — 01/12/2026

## Aceite funcional relatado pelo proprietário

Em 01/12/2026 às 09h03–09h04 (Brasília), o proprietário confirmou que acionou START, que a Distribuição foi preenchida e que os contadores funcionaram. Solicitou preservar a versão antes de ajustes pontuais. Esse aceite é relato direto da conferência do proprietário; não é uma captura independente de sua sessão autenticada nem comprovação de todos os fluxos financeiros.

## Referência de recuperação

- Código publicado: `2757bd3a972a976c672eb3a67cd311029d3150cf`, PR #170.
- Branch de preservação criada neste marco: `preservacao/loop-3-0-start-aprovado-20261201`, apontando para a revisão publicada acima. Não avançar ou reescrever essa referência.
- Railway: deployment `c4418f4c-fbeb-4da9-a04b-706e64e1e507`, status SUCCESS conferido; serviço `loop-identidade-real`. URL oficial: https://akitemmloop.com.br.
- Manifesto de proteção visual e integridade: blob Git `936e31e458722e533b7aea7ac47d3fbf75e0a8f0` de `docs/TRAVA_BASE_REAL_ATUAL_20261119.json`.
- CI: seis workflows aprovados; suíte geral com 1.802 testes aprovados, zero falhas.
- Regra vigente: [START/STOP, relógio e fila viva](CONTINUIDADE_VIGENTE_START_STOP_RELOGIO_01DEZ2026.md).
- Logs HTTP confirmaram dois POST de configuração com status 200 (08h46 e 08h51, Brasília). Não contêm o corpo da requisição nem comprovação do saldo atual.
- Inventário na inicialização, antes da conferência: 1.000 posições fictícias, R$250.000 fictícios, zero eventos e giros, porteira fechada e catraca parada. O proprietário posteriormente iniciou a conferência. Não confundir essa fotografia inicial com o estado atual.

## Preservação e próximos ajustes

Manter o funcionamento aceito, telas e dados. Trabalhar a partir da branch oficial; modificar exclusivamente o trecho autorizado, testar regressões e publicar apenas após validação. Não alterar a referência de recuperação. Próxima pendência visual já solicitada: pequena esfera de contagem regressiva até a primeira luz dentro do relógio. Outros ajustes dependem da conferência do proprietário.

Nenhuma alteração de dados, pausa, START, reset, saque ou pagamento foi executada nesta preservação. O marco preserva o código e a documentação no GitHub, não constitui backup integral do volume SQLite, do estado em execução, de credenciais ou da infraestrutura. A cópia/restauração independente desses dados exige procedimento separado e verificação efetiva. Não liberar pagamentos reais com base neste aceite de conferência fictícia.
