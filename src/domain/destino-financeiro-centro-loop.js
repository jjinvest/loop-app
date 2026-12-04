'use strict';

// Roteamento financeiro FICTICIO pelo titular operacional da posicao central.
// Uma posicao desistente ou de adesao vencida pertence operacionalmente ao
// LOOP; a conta de um cliente real nao recebe suas parcelas 1, 3 e 5.
const DESTINOS=Object.freeze([
 'LOOP_CENTRO','LOOP_DIREITA','LOOP_CENTRO',
 'LOOP_ESQUERDA','LOOP_CENTRO','LOOP_DIREITA'
]);
// Regra anterior preservada para snapshots e provisoes ja registrados.
const DESTINOS_INTERNOS_LEGADOS=Object.freeze([
 'LOOP_CENTRO','LOOP_ESQUERDA','LOOP_CENTRO',
 'LOOP_DIREITA','LOOP_CENTRO','LOOP_ESQUERDA'
]);
const COFRE_DOURADAS='LOOP_DOURADAS';
function centroDoLoop(posicao){
 return !!posicao&&typeof posicao==='object'&&
  (posicao.titularOperacional==='LOOP_EMPRESA'||posicao.empresa===true||
   ['PRAZO_ENCERRADO','DESISTENTE'].includes(posicao.statusAdesao));
}
// V2: somente os NOVOS ciclos com centro da empresa destinam os seis eventos
// integralmente ao cofre dourado. V1 preserva as provisoes/ciclos imutaveis.
// Nenhum credito novo e gerado na criacao da posicao.
const REGRA_DOURADA_INTEGRAL='DOURADA_INTEGRAL_V2';
const REGRA_DOURADA_LEGADA='DOURADA_PARTILHADA_V1';
const REGRA_DESTINACAO_INTERNA='DESTINACAO_INTERNA_V2';
const REGRA_DESTINACAO_INTERNA_LEGADA='DESTINACAO_INTERNA_V1';
function cofreDoEvento({posicaoCentro,ordem,regraDourada=REGRA_DOURADA_INTEGRAL,
 regraDestinacaoInterna=REGRA_DESTINACAO_INTERNA}={}){
 if(!Number.isInteger(ordem)||ordem<1||ordem>6)
  throw new RangeError('Evento financeiro exige ordem de 1 a 6');
 if(![REGRA_DOURADA_INTEGRAL,REGRA_DOURADA_LEGADA].includes(regraDourada)||
    ![REGRA_DESTINACAO_INTERNA,REGRA_DESTINACAO_INTERNA_LEGADA].includes(regraDestinacaoInterna))
  throw new RangeError('Regra de destinacao desconhecida');
 if(!centroDoLoop(posicaoCentro))return (regraDestinacaoInterna===REGRA_DESTINACAO_INTERNA_LEGADA?
  DESTINOS_INTERNOS_LEGADOS:DESTINOS)[ordem-1];
 return regraDourada===REGRA_DOURADA_LEGADA&&![1,3,5].includes(ordem)?
  DESTINOS_INTERNOS_LEGADOS[ordem-1]:COFRE_DOURADAS;
}
function origemDoCentro(posicao){
 if(!centroDoLoop(posicao))return 'PARTICIPANTE_REAL_SIMULADO';
 return posicao.statusAdesao==='DESISTENTE'?'DESISTENCIA_ASSUMIDA_LOOP':
  posicao.statusAdesao==='PRAZO_ENCERRADO'?'ADESAO_VENCIDA_ASSUMIDA_LOOP':
  'POSICAO_OPERACIONAL_LOOP';
}
module.exports={COFRE_DOURADAS,centroDoLoop,cofreDoEvento,origemDoCentro,
 REGRA_DOURADA_INTEGRAL,REGRA_DOURADA_LEGADA,
 REGRA_DESTINACAO_INTERNA,REGRA_DESTINACAO_INTERNA_LEGADA,
 DESTINOS_INTERNOS_V2:DESTINOS,DESTINOS_INTERNOS_LEGADOS};
