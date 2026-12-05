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
 const esperado=TEXTO
  .replace(/^TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO$/m,
   'TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3.0')
  .replace(/^Versão 1\.0 — Minuta para revisão$/m,'Documento em revisão')
  .replace(/\n\n(?=\d{1,2}\. )/g,'\n');
 assert.equal(conteudo,esperado,'somente título e espaçamento visual são ajustados no painel');
 assert.equal((conteudo.match(/Documento em revisão/g)||[]).length,1,
  'a apresentação mostra uma única identificação de revisão');
 assert.doesNotMatch(conteudo,/Versão 1\.0 — Minuta para revisão/,
  'a apresentação não expõe o rótulo técnico da versão');
 assert.match(TEXTO,/Versão 1\.0 — Minuta para revisão/,
  'a versão interna do documento original permanece intacta');
 assert.match(conteudo,/TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3\.0(?!\.)/);
 assert.doesNotMatch(conteudo,/\n\n\d{1,2}\. /,
  'cláusulas do mesmo capítulo não mantêm linhas vazias entre si');
 assert.equal((conteudo.match(/CAPÍTULO [IVX]+ —/g)||[]).length,5,
  'a separação entre capítulos é preservada');
 assert.equal((conteudo.match(/^\d{1,2}\. /gm)||[]).length,35);
 assert.match(conteudo,/35\. Declaração de aceite/);
 assert.match(conteudo,/FIM DO TEXTO INTEGRAL\./);
});

test('atalho de leitura da participação permanece dentro do painel CPF recolhível',()=>{
 const fonte=fs.readFileSync('src/producao/interface-aprovada-contas.js','utf8');
 const inicio=fonte.indexOf(' function renderizarEntradaTermosParticipacao(');
 const fim=fonte.indexOf('\n\n // Controles de CPF/Termos existentes',inicio);
 assert.ok(inicio>=0&&fim>inicio,'renderer do atalho de leitura localizado');
 const formulario=elemento('form');
 formulario.className='loop03-controles-cpf-form';
 let painel;
 painel={querySelector:()=>formulario};
 const corpo={children:[painel],append(...nodes){this.children.push(...nodes);},
  querySelector:()=>painel};
 const aberturas=[];
 const documentMock={createElement:elemento};
 const compilar=new Function('document','modoOperadorAtual','abrirTermosParticipacao',
  fonte.slice(inicio,fim)+'; return renderizarEntradaTermosParticipacao;');
 const renderizar=compilar(documentMock,false,id=>aberturas.push(id));
 renderizar(corpo,{numero:824});
 assert.equal(corpo.children.length,1,'nenhum botão adicional fica fora do cartão CPF');
 assert.equal(formulario.children.length,1);
 const acao=formulario.children[0];
 assert.equal(acao.className,'loop03-abrir-regulamento-participacao');
 assert.equal(acao.textContent,'Ler termos de participação');
 acao.handlers.click();
 assert.deepEqual(aberturas,[824],'ação existente mantém sua posição de destino');
});
