'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {TEXTO,documentoParticipacao}=require('../src/producao/regulamento-participacao-loop-v1');

function elemento(tag){
 return {tag,children:[],handlers:{},dataset:{},className:'',textContent:'',disabled:false,
  append(...nodes){this.children.push(...nodes);},
  addEventListener(nome,fn){this.handlers[nome]=fn;},
  setAttribute(nome,valor){(this.attributes??={})[nome]=valor;}};
}

test('Ler os termos vigentes em Minhas Posições mostra integralmente as 35 cláusulas aprovadas',async()=>{
 const fonte=fs.readFileSync('src/producao/interface-aprovada-contas.js','utf8');
 const inicio=fonte.indexOf(' function renderizarControlesCpfTermos(');
 const fim=fonte.indexOf('\n\n // A mesma caixa de Fila A/B aprovada',inicio);
 assert.ok(inicio>=0&&fim>inicio,'renderer dos controles CPF/termos localizado');
 const renderer=fonte.slice(inicio,fim);
 const doc=documentoParticipacao();
 let urlConsultada;
 const fetchTeste=async(url,opcoes)=>{
  urlConsultada=url;
  assert.deepEqual(opcoes,{credentials:'same-origin',cache:'no-store'});
  return {ok:true,json:async()=>({...doc,financeiroReal:false})};
 };
 const documentMock={createElement:elemento,createTextNode:text=>({textContent:text})};
 const compilar=new Function('document','modoOperadorAtual','renderizarAceiteAzulEnsaio','fetch',
  renderer+'; return renderizarControlesCpfTermos;');
 const renderizar=compilar(documentMock,false,()=>{},fetchTeste);
 const raiz=elemento('article');
 renderizar(raiz,{numero:824,estadoAdesao:'PENDENTE'},1,false);
 const painel=raiz.children[0],form=painel.children[1],detalhes=form.children[2];
 const cabecalho=form.children[0];
 assert.equal(painel.children[0].textContent,'CPF');
 assert.equal(cabecalho.className,'loop03-cpf-termos-cabecalho');
 assert.deepEqual(cabecalho.children.map(x=>x.textContent),[
  'LOOP 3.0','Programa de Incentivo Comercial',
  'Confirmação de participação','Posição #824'
 ]);
 assert.equal(form.children[1].children[0].disabled,true,'campo CPF preservado');
 assert.equal(form.children[3].children[0].disabled,true,'concordância continua desabilitada');
 assert.equal(form.children[4].disabled,true,'confirmação continua desabilitada');
 detalhes.open=true;
 await detalhes.handlers.toggle();
 await new Promise(resolve=>setImmediate(resolve));
 const conteudo=detalhes.children[1].textContent;
 assert.equal(urlConsultada,'/api/loop/termos-participacao');
 assert.equal(conteudo,doc.rotuloVersao+'\n'+TEXTO,'campo recebe o documento canônico integral sem reescrita');
 assert.equal((conteudo.match(/^\d{1,2}\. /gm)||[]).length,35);
 assert.match(conteudo,/35\. Declaração de aceite/);
 assert.match(conteudo,/FIM DO TEXTO INTEGRAL\./);
});
