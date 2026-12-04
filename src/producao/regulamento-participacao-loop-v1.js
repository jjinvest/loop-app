'use strict';
const {createHash}=require('node:crypto');
const VERSAO='LOOP-PARTICIPACAO-1.0-MINUTA';
const ROTULO_VERSAO='Versão 1.0 — Minuta para revisão';
const TEXTO=`LOOP 3.0
TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO
Versão 1.0 — Minuta para revisão

CAPÍTULO I — NATUREZA E FINALIDADE

1. Identificação do programa
O LOOP 3.0 é um programa de incentivo comercial desenvolvido pela empresa responsável pela plataforma AKITEMM, destinado à divulgação da marca, ao crescimento comercial e ao relacionamento com seus clientes.

2. Finalidade comercial
O programa integra a estratégia de marketing e expansão comercial da empresa, buscando estimular a divulgação de seus produtos e serviços.

3. Recursos próprios
Os incentivos comerciais deverão ser financiados exclusivamente por recursos próprios da empresa, devidamente apurados e destinados a essa finalidade.

4. Natureza da participação
A participação no programa não confere ao participante propriedade sobre o patrimônio da empresa, participação societária ou poder de decisão sobre sua administração.

5. Ausência de garantia de rendimento
A participação não representa promessa de rendimento fixo, periódico ou garantido, nem assegura o recebimento de benefícios futuros.

6. Disponibilidade de recursos
A concessão de benefícios futuros estará condicionada à disponibilidade de recursos próprios, aos resultados comerciais efetivamente apurados e às condições estabelecidas neste regulamento.

CAPÍTULO II — PARTICIPAÇÃO E ATIVAÇÃO

7. Participação voluntária
A participação no LOOP 3.0 é facultativa, mediante manifestação expressa de interesse do cliente.

8. Independência comercial
O cliente poderá adquirir produtos na AKITEMM sem participar do LOOP 3.0.

9. Produtos elegíveis
A empresa poderá estabelecer critérios comerciais de elegibilidade para seus programas de incentivo, informados previamente ao consumidor.

10. Identificação do participante
A participação será vinculada ao titular cadastrado na plataforma, mediante identificação por CPF e confirmação eletrônica.

11. Aceite dos termos
A confirmação de participação dependerá da leitura e aceitação expressa deste regulamento.

12. Identificação das posições
As posições serão identificadas por números individuais, permitindo seu acompanhamento no escritório virtual.

13. Natureza das posições
As posições constituem registros internos de participação no programa, não representando, por si mesmas, valores financeiros disponíveis, títulos de propriedade ou garantia de recebimento.

14. Limites de participação
A quantidade máxima de posições por titular será definida pelas regras operacionais divulgadas pela empresa.

CAPÍTULO III — BENEFÍCIOS E INCENTIVOS COMERCIAIS

15. Origem dos benefícios
Os benefícios deverão decorrer de atividade comercial efetiva e de recursos próprios disponíveis, sem depender do ingresso de novos participantes para financiar obrigações anteriormente assumidas.

16. Ausência de obrigação de resultado
A existência de uma posição ativa não constitui garantia de recebimento de determinado valor ou benefício futuro.

17. Prazo de participação
A empresa não estabelece prazo garantido para a conclusão de posições ou concessão de benefícios condicionais.

18. Sistema de acompanhamento
O escritório virtual disponibilizará informações sobre posições, movimentações, registros e incentivos comerciais.

19. Valores em conferência
Valores apresentados como pendentes, estimados ou em conferência deverão ser claramente diferenciados dos valores efetivamente reconhecidos e disponibilizados.

20. Bônus de indicação
A empresa poderá conceder bônus comerciais vinculados a vendas efetivas e verificadas, observados os critérios previamente divulgados e a conformidade jurídica do programa.

21. Confirmação dos bônus
Os bônus serão reconhecidos após o cumprimento das condições aplicáveis e a validação da operação comercial correspondente.

22. Compromisso com bônus constituídos
Uma vez efetivamente constituído o bônus conforme as condições da oferta, a empresa assumirá o compromisso de pagamento, independentemente da concessão de novos incentivos.

23. Proteção contra irregularidades
Cadastros fraudulentos, operações simuladas, duplicidades e outras irregularidades comprovadas não gerarão benefícios legítimos.

CAPÍTULO IV — ADMINISTRAÇÃO DO PROGRAMA

24. Autonomia administrativa
Compete à empresa administrar o LOOP 3.0, estabelecer seu orçamento promocional, organizar suas atividades e definir suas estratégias comerciais.

25. Controle operacional
A empresa poderá estabelecer horários, metas, limites de processamento e procedimentos técnicos necessários ao funcionamento da plataforma.

26. Interrupção temporária
O funcionamento do programa poderá ser temporariamente interrompido para manutenção, segurança, conferência de informações ou adequações operacionais.

27. Alteração do regulamento
A empresa poderá atualizar as regras aplicáveis às participações futuras, mediante comunicação adequada e preservação das obrigações anteriormente constituídas.

28. Encerramento do programa
A empresa poderá encerrar o programa por decisão administrativa, comercial, financeira ou estratégica, observadas as condições anteriormente assumidas e a legislação aplicável.

29. Efeitos do encerramento
O encerramento não implica garantia de concessão de benefícios futuros ainda não constituídos, permanecendo preservadas as obrigações efetivamente assumidas pela empresa.

CAPÍTULO V — RESPONSABILIDADES, SEGURANÇA E DISPOSIÇÕES GERAIS

30. Responsabilidade pelo cadastro
O participante deverá fornecer informações verdadeiras e manter seus dados cadastrais atualizados.

31. Segurança da conta
O participante deverá preservar suas credenciais de acesso e comunicar eventuais acessos indevidos à plataforma.

32. Proteção de dados pessoais
Os dados pessoais serão tratados para finalidades legítimas relacionadas à identificação, segurança, execução do programa e cumprimento das obrigações aplicáveis, conforme a política de privacidade da empresa.

33. Independência dos termos da AKITEMM
As compras realizadas na AKITEMM serão regidas por seus próprios termos comerciais, independentemente da participação no LOOP 3.0.

34. Prevalência da legislação
As disposições deste regulamento serão interpretadas em conformidade com a legislação brasileira, preservando os direitos e obrigações legalmente aplicáveis.

35. Declaração de aceite
Ao confirmar eletronicamente sua participação, o titular declara ter lido e compreendido as condições deste regulamento, manifestando voluntariamente sua intenção de participar do LOOP 3.0.

FIM DO TEXTO INTEGRAL.`;
const HASH=createHash('sha256').update(TEXTO,'utf8').digest('hex');
function documentoParticipacao(){
 return Object.freeze({versao:VERSAO,rotuloVersao:ROTULO_VERSAO,
  texto:TEXTO,hash:HASH,estado:'EM_REVISAO',aceiteHabilitado:false});
}
module.exports={VERSAO,ROTULO_VERSAO,TEXTO,HASH,documentoParticipacao};
