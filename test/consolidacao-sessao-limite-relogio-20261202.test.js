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

test('cofres e distribuição descartam respostas de uma visita anterior ao cenário',async()=>{
 const vm=require('node:vm');
 const js=fs.readFileSync(path.join(__dirname,'../src/producao/interface-aprovada-contas.js'),'utf8');
 const extrair=(inicio,fim)=>js.slice(js.indexOf(inicio),js.indexOf(fim));
 const pendentes=[],saldos=[];
 const painel={hidden:false,textContent:''};
 const contexto=vm.createContext({
  $:()=>painel,modoOperadorAtual:true,versaoEntradaOperador:1,visualTesteModulo:'CATRACA',
  consultaCofresEmCurso:null,aplicarSaldoCompartilhado:saldo=>saldos.push(saldo),
  consultarSaldoCompartilhado:()=>new Promise((resolve,reject)=>pendentes.push({resolve,reject}))
 });
 vm.runInContext(extrair(' async function carregarDistribuicaoFinanceira(',
  ' async function carregarAbaOperador(')+
  extrair(' async function carregarCofresOperador(',' function atualizarSeletorCenarioOperador()'),contexto);
 const cofreAntigo=contexto.carregarCofresOperador();
 const distribuicaoAntiga=contexto.carregarDistribuicaoFinanceira();
 contexto.versaoEntradaOperador=3;
 const distribuicaoAtual=contexto.carregarDistribuicaoFinanceira();
 pendentes[2].resolve('saldo atual');
 await distribuicaoAtual;
 pendentes[0].resolve('saldo antigo');
 pendentes[1].reject(Error('origem antiga'));
 await Promise.all([cofreAntigo,distribuicaoAntiga]);
 assert.deepEqual(saldos,['saldo atual']);
 assert.equal(painel.textContent,'');
});

test('conferência no Financeiro rejeita totais que divergem das posições',async()=>{
 const vm=require('node:vm');
 const fonte=fs.readFileSync(path.join(__dirname,'../src/producao/interface-aprovada-contas.js'),'utf8');
 const inicio=fonte.indexOf(' let conferenciaFinanceiraConsultando=false;');
 const fim=fonte.indexOf(' async function carregarFinanceiroReal(',inicio);
 assert.ok(inicio>=0&&fim>inicio);
 const elementos=new Map([
  ['painelConta',{hidden:false}],
  ['conteudoFinanceiro',{hidden:false}],
  ['estadoFinanceiro',{after:p=>elementos.set(p.id,p)}]
 ]);
 const resposta={origem:'LIVRO_CONFERENCIA_ISOLADO',financeiroReal:false,sacavel:false,
  geracao:1,participacaoCentavos:100,bonusCentavos:30,
  posicoes:[{numero:7,vinculadoEm:1764000000000,participacaoCentavos:100,bonusCentavos:30}]};
 const contexto=vm.createContext({
  modoOperadorAtual:false,csrf:'ensaio',versaoEntradaOperador:1,
  $:nome=>elementos.get(nome),fetch:async()=>({ok:true,json:async()=>resposta}),
  formatarDinheiroReal:String,
  document:{createElement:()=>({setAttribute(){},remove(){elementos.delete(this.id);}})}
 });
 const consultar=vm.runInContext(fonte.slice(inicio,fim)+';carregarConferenciaTitular',contexto);
 await consultar();
 assert.match(elementos.get('finConferenciaTitular').textContent,/Posição #7: 130/);
 resposta.bonusCentavos=31;
 await consultar();
 assert.equal(elementos.has('finConferenciaTitular'),false);
 resposta.bonusCentavos=30;
 await consultar();
 assert.equal(elementos.has('finConferenciaTitular'),true);
 resposta.posicoes.push({...resposta.posicoes[0]});
 resposta.participacaoCentavos*=2;
 resposta.bonusCentavos*=2;
 await consultar();
 assert.equal(elementos.has('finConferenciaTitular'),false);
});
