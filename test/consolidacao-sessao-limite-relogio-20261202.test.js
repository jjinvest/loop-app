'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {avaliarExecucaoDistribuicao}=require('../src/domain/politica-execucao-distribuicao-loop');
test('consolidacao: indice nao ultrapassa luzes planejadas depois do turno',()=>{
 const x=avaliarExecucaoDistribuicao({agenda:{modo:'AUTOMATICA',janelaInicio:'09:00',janelaFim:'10:00',metaCentrosDia:1},agoraMs:Date.parse('2026-12-02T11:00:00-03:00'),ativa:true});
 assert.equal(x.indice,6);assert.equal(x.podeExecutar,false);
});
test('consolidacao: entrada oculta durante consulta de sessao',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../src/producao/interface-aprovada-loop.js'),'utf8');
 const js=fs.readFileSync(path.join(__dirname,'../src/producao/interface-aprovada-contas.js'),'utf8');
 assert.ok(html.includes('aria-labelledby="tituloLogin" hidden>'));
 assert.ok(js.includes("document.body.removeAttribute('data-loop-sessao')"));
});

test('financeiro ignora consulta de sessão anterior e histórico fechado',async()=>{
 const vm=require('node:vm');
 const js=fs.readFileSync(path.join(__dirname,'../src/producao/interface-aprovada-contas.js'),'utf8');
 const trecho=js.slice(js.indexOf(' function verificarConsultaFinanceira()'),
  js.indexOf(' async function finSaqueReal('));
 const elementos=new Map();
 const elemento=id=>{
  if(!elementos.has(id))elementos.set(id,{hidden:false,textContent:'',
   setAttribute(){},replaceChildren(){}});
  return elementos.get(id);
 };
 const respostas=[];
 const contexto=vm.createContext({$:elemento,csrf:'sessao-a',versaoEntradaOperador:1,
  modoOperadorAtual:false,posicaoSelecionada:'1',posicoesResumoReal:[{numero:1}],
  fetch:()=>new Promise(resolve=>respostas.push(resolve))});
 vm.runInContext(trecho,contexto);

 const saldo=contexto.carregarFinanceiroReal();
 contexto.csrf='sessao-b';
 elemento('estadoFinanceiro').textContent='Estado da sessão B';
 respostas.shift()({ok:false});
 await saldo;
 assert.equal(elemento('estadoFinanceiro').textContent,'Estado da sessão B');

 elemento('finHistorico').hidden=true;
 const anterior=contexto.finHistoricoReal();
 await contexto.finHistoricoReal();
 const recente=contexto.finHistoricoReal();
 respostas.shift()({ok:true,json:async()=>({origem:'LIVRO_FINANCEIRO_REAL',registros:[]})});
 await anterior;
 assert.equal(elemento('finHistoricoMensagem').textContent,'Consultando lançamentos…');
 respostas.shift()({ok:false});
 await recente;
 assert.equal(elemento('finHistoricoMensagem').textContent,'Histórico indisponível nesta consulta.');
});
