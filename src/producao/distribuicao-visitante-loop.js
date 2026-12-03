'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const visual=window.LoopTabuleiroVisual?.criar({elemento:$});
 const campos=['tabuleiroMotorVaga1','tabuleiroMotorVaga2','tabuleiroMotorVaga3',
  'tabuleiroMotorVaga4','tabuleiroMotorVaga5','tabuleiroMotorVaga6','tabuleiroMotorCentro'];
 async function atualizar(){
  try{
   const r=await fetch('/api/loop/distribuicao-publica',{cache:'no-store'});
   if(!r.ok)throw Error('indisponivel');
   const d=await r.json();
   if(!visual||!Array.isArray(d.vagas)||d.vagas.length!==6)throw Error('indisponivel');
   d.vagas.forEach((p,i)=>visual.preencherVaga(campos[i],p));
   visual.preencherVaga(campos[6],d.centro,true);
   $('totalFilaVisitanteA').textContent=String(d.filaA);
   $('totalFilaVisitanteB').textContent=String(d.filaB);
   $('estadoDistribuicaoVisitante').textContent='Atualizada · somente leitura';
  }catch{
   $('estadoDistribuicaoVisitante').textContent='Distribuição temporariamente indisponível';
  }
 }
 void atualizar();setInterval(atualizar,2500);
})();
