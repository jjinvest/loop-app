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
