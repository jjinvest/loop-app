'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {renderizarInterfaceAprovada}=
 require('../src/producao/interface-aprovada-loop');
const pasta=path.resolve(__dirname,'../src');
const ler=p=>fs.readFileSync(path.join(pasta,p),'utf8');
function fake(opcoes={}){
 const criados=[];
 function elemento(){
  const classe=new Set();
  return {
   textContent:'',children:[],attributes:{},style:{},listeners:{},className:'',
   classList:{toggle:(nome,ativo)=>{
    if(ativo)classe.add(nome);else classe.delete(nome);
   },contains:nome=>classe.has(nome)},
   setAttribute(nome,valor){this.attributes[nome]=valor;},
   removeAttribute(nome){delete this.attributes[nome];},
   addEventListener(nome,fn){this.listeners[nome]=fn;},
   showModal(){this.open=true;},close(){this.open=false;},remove(){this.removido=true;},
   append(...xs){this.children.push(...xs);},
   replaceChildren(){this.children=[];},
   closest(){return this.esfera||null;}
  };
 }
 const elementos={};
 for(const n of ['tabuleiroMotorCentro',...Array.from({length:6},(_,i)=>
  'tabuleiroMotorVaga'+(i+1))]){
  elementos[n]=elemento();elementos[n].esfera=elemento();
  elementos[n].esfera.nick=elemento();elementos[n].esfera.titulo=elemento();
  elementos[n].esfera.bola=elemento();
  elementos[n].esfera.bola.classList.contains=n=>n==='bola-tabuleiro-interior';
  elementos[n].esfera.bola.nick=elementos[n].esfera.nick;
  elementos[n].esfera.querySelector=(selector)=>selector==='.nick-posicao-tabuleiro'?
   elementos[n].esfera.nick:selector==='.titulo-espaco-tabuleiro-demo'?
    elementos[n].esfera.titulo:selector==='.bola-tabuleiro-interior'?
     elementos[n].esfera.bola:null;
  elementos[n].parentElement=elementos[n].esfera.bola;
  elementos[n].esfera.bola.parentElement=elementos[n].esfera;
 }
 for(const id of ['motorFilaA','motorFilaB',...Array.from({length:6},
  (_,i)=>'motorBolinha'+(i+1))])elementos[id]=elemento();
 const contexto={window:{},document:{body:elemento(),createElement(tag){
  const e=elemento();e.tagName=tag;criados.push(e);return e;
 },createTextNode(text){const e=elemento();e.textContent=text;return e;}},Number,Object,String,Array};
 vm.runInNewContext(ler('shared/tabuleiro-visual-loop.js'),contexto);
 return {visual:contexto.window.LoopTabuleiroVisual.criar({
  elemento:id=>elementos[id],...opcoes
 }),el:elementos,criados};
}
test('mesmo desenho das filas e bolinhas nas duas interfaces',()=>{
 const estagio=ler('candidato/checkout-candidato-ui.html');
 const real=renderizarInterfaceAprovada();
 assert.match(estagio,/src="\/staging\/assets\/tabuleiro-visual.js" defer/);
 assert.match(real,/src="\/identidade\/assets\/tabuleiro-visual.js" defer/);
 for(const [html,asset] of [
  [estagio,'/staging/assets/tabuleiro-visual.js'],
  [real,'/identidade/assets/tabuleiro-visual.js']])
  assert.ok(html.indexOf(asset)<html.indexOf('cliente.js'));
 for(const caminho of [
  'candidato/checkout-candidato-ui.js',
  'producao/interface-aprovada-contas.js']){
  const code=ler(caminho);
  assert.match(code,/LoopTabuleiroVisual\.criar/);
  assert.match(code,/visualTabuleiro\.preencherVaga/);
  assert.match(code,/visualTabuleiro\.preencherFila/);
  assert.match(code,/visualTabuleiro\.preencherLuzes/);
  assert.doesNotMatch(code,/function preencherVagaMotor\(/);
  assert.doesNotMatch(code,/style\.opacity=i<d\.tabuleiro/);
 }
});
test('filas mostram ordem na esfera e numero proprio ao lado',()=>{
 const {visual,el}=fake();
 visual.preencherFila('motorFilaA',[{numero:9,minha:true,
  estadoAdesao:'PENDENTE'}],'A');
 assert.equal(el.motorFilaA.children.length,1);
 const row=el.motorFilaA.children[0];
 assert.equal(row.children[1].children[0].textContent,'#0000009');
 assert.equal(row.children[0].textContent,'1');
 assert.match(row.children[1].children[0].textContent,/#0000009/);
 assert.equal(row.children[1].children.length,1);
 assert.equal(row.children[1].className,'loop03-inicial-fila loop03-bola-interativa loop03-azul');
 visual.preencherFila('motorFilaB',21,'B');
 assert.equal(el.motorFilaB.children.length,21,
  'cada lugar existente deve aparecer, nao reduzir fila a um resumo');
 assert.equal(el.motorFilaB.children[0].children[0].textContent,'1');
 assert.equal(el.motorFilaB.children[20].children[0].textContent,'21');
 assert.equal(el.motorFilaB.children[0].children[1].children[0].textContent,
  '');
 assert.equal(el.motorFilaB.children[20].children[1].children[0].textContent,
  '');
 assert.equal(el.motorFilaB.children[0].children[1].children.length,1,
  'nenhum nick ou ID de terceiro pode ser inferido');
 visual.preencherFila('motorFilaB',0,'B');
 assert.equal(el.motorFilaB.children[0].textContent,'Fila vazia');
 assert.throws(()=>visual.preencherFila('motorFilaB',-1,'B'),
  /FILA_FONTE_INVALIDA/);
});
test('ordem da fila e IDs próprios permanecem distintos até o milésimo lugar',()=>{
 const {visual,el}=fake();
 const itens=Array.from({length:30},(_,i)=>({
  numero:10000+i*17,ordem:971+i,minha:i===18
 }));
 visual.preencherFila('motorFilaA',itens,'A');
 assert.equal(el.motorFilaA.children.length,30);
 assert.equal(el.motorFilaA.children[0].children[0].textContent,'971');
 assert.equal(el.motorFilaA.children[29].children[1].children[0].textContent,'#'+String(10000+29*17).padStart(7,'0'));
 assert.equal(el.motorFilaA.children[18].children[0].textContent,'989');
 assert.match(el.motorFilaA.children.map(x=>
  x.children[1].children[0].textContent).join(' '),/#0010000/);
});
test('roda usa centro roxo, periferia branca, sexta verde e dourada permanente',()=>{
 const html=ler('candidato/checkout-candidato-ui.html');
 const css=ler('candidato/escritorio-cliente-integrado.css');
 for(let i=1;i<=6;i++){
  assert.match(html,new RegExp('<span class="titulo-espaco-tabuleiro-demo">'+i+
   '<\\/span>\\s*<div class="bola-tabuleiro-interior">\\s*<strong class="selo-posicao-demo" id="tabuleiroMotorVaga'+i+'">'));
  assert.match(html,new RegExp('id="nickTabuleiroVaga'+i+'"'));
 }
 assert.match(html,/id="nickTabuleiroCentro"/);
 assert.ok(css.includes('.mapa-tabuleiro-posicoes-demo > .tabuleiro-vaga-6'));
 assert.ok(css.includes('.mapa-tabuleiro-posicoes-demo > .tabuleiro-centro'));
 assert.ok(css.includes('espaco-tabuleiro-demo:has(> .bola-tabuleiro-interior > .selo-posicao-demo.posicao-dourado)'));
 const {visual,el}=fake();
 visual.preencherVaga('tabuleiroMotorVaga2',null);
 assert.equal(el.tabuleiroMotorVaga2.esfera.nick.textContent,'');
 assert.match(el.tabuleiroMotorVaga2.esfera.bola.style.background,/#f6f8fa/);
 visual.preencherVaga('tabuleiroMotorVaga6',null);
 assert.match(el.tabuleiroMotorVaga6.esfera.bola.style.background,/#51d598/);
 visual.preencherVaga('tabuleiroMotorCentro',null,true);
 assert.match(el.tabuleiroMotorCentro.esfera.bola.style.background,/#a66be5/);
 visual.preencherVaga('tabuleiroMotorVaga2',{numero:23,nickVisual:'Vilela',indicacoesVinculadas:7});
 assert.equal(el.tabuleiroMotorVaga2.esfera.nick.textContent,'Vilela');
 assert.equal(el.tabuleiroMotorVaga2.children.length,0,'indicações permanecem nas filas, não dentro da bola');
 assert.match(css,/width:81%;height:81%/);
 visual.preencherVaga('tabuleiroMotorVaga2',{numero:24,nickVisual:'<script>'});
 assert.equal(el.tabuleiroMotorVaga2.esfera.nick.textContent,'');
 visual.preencherVaga('tabuleiroMotorVaga6',{numero:25,dourada:true});
 assert.equal(el.tabuleiroMotorVaga6.classList.contains('posicao-dourado'),true);
 assert.match(el.tabuleiroMotorVaga6.esfera.bola.style.background,/#ebc35d/);
 visual.preencherVaga('tabuleiroMotorVaga6',{numero:29,dourada:false});
 assert.match(el.tabuleiroMotorVaga6.esfera.bola.style.background,/#51d598/);
 visual.preencherVaga('tabuleiroMotorCentro',{numero:26,dourada:true},true);
 assert.equal(el.tabuleiroMotorCentro.classList.contains('posicao-dourado'),true);
 assert.match(el.tabuleiroMotorCentro.esfera.bola.style.background,/#ebc35d/);
 visual.preencherVaga('tabuleiroMotorCentro',{numero:27},true);
 assert.match(el.tabuleiroMotorCentro.esfera.bola.style.background,/#a66be5/);
});
test('visitante abre detalhe público com número completo e nick, sem dados pessoais',()=>{
 const {visual,el,criados}=fake();
 const posicao={numero:1234567,nickVisual:'Lia'};
 visual.preencherVaga('tabuleiroMotorVaga6',posicao);
 assert.equal(el.tabuleiroMotorVaga6.esfera.bola.attributes.role,'button');
 el.tabuleiroMotorVaga6.esfera.bola.listeners.click();
 const dialog=criados.find(x=>x.tagName==='dialog')||criados.at(-3);
 assert.ok(dialog.open);
 assert.equal(dialog.children[0].textContent,'#1234567');
 assert.equal(dialog.children[1].textContent,'Lia');
 assert.equal(dialog.children.some(x=>/CPF|email|telefone/i.test(x.textContent)),false);
});
test('tabuleiro circular respeita azul verde dourada e 6 eventos',()=>{
 const {visual,el}=fake();
 visual.preencherVaga('tabuleiroMotorCentro',null,true);
 assert.equal(el.tabuleiroMotorCentro.textContent,'#0000');
  const css=ler('laboratorio/loop-03-shell.css');
  for(const regra of [
   'tabuleiro-centro:has(.posicao-dourado)',
   'espaco-tabuleiro-demo:not(.tabuleiro-centro):has(.posicao-azul)',
   'espaco-tabuleiro-demo:not(.tabuleiro-centro):has(.posicao-cliente)',
   'tabuleiro-vaga-6:not(:has(.posicao-dourado))'
  ]) assert.ok(css.includes(regra),'cor do tabuleiro: '+regra);
 visual.preencherVaga('tabuleiroMotorVaga1',{
  numero:12,minha:true,estadoAdesao:'PENDENTE'
 });
 assert.equal(el.tabuleiroMotorVaga1.textContent,'#0000012');
 assert.equal(el.tabuleiroMotorVaga1.classList.contains('posicao-azul'),true);
 assert.equal(el.tabuleiroMotorVaga1.classList.contains('loop03-iluminada'),true);
 visual.preencherVaga('tabuleiroMotorVaga2',{
  numero:13,estadoAdesao:'ACEITE_ENSAIO'});
 assert.equal(el.tabuleiroMotorVaga2.classList.contains('posicao-verde'),true);
 visual.preencherVaga('tabuleiroMotorVaga2',{
  numero:13,fila:'B',estadoAdesao:'ACEITE_ENSAIO'});
 assert.equal(el.tabuleiroMotorVaga2.classList.contains('posicao-fila-b'),true);
 visual.preencherVaga('tabuleiroMotorVaga2',{numero:13,minha:true});
 assert.equal(el.tabuleiroMotorVaga2.classList.contains('posicao-cliente'),true);
 visual.preencherVaga('tabuleiroMotorVaga2',null);
 assert.equal(el.tabuleiroMotorVaga2.classList.contains('posicao-vazia'),true);
 visual.preencherVaga('tabuleiroMotorVaga3',{
  numero:14,dourada:true,numeroVisual:'88',nomeVisual:'Empresa'});
 assert.equal(el.tabuleiroMotorVaga3.textContent,'#88\nEmpresa');
 assert.equal(el.tabuleiroMotorVaga3.classList.contains('posicao-dourado'),true);
 visual.preencherLuzes(5);
 assert.equal(el.motorBolinha5.classList.contains('loop03-marcador-aceso'),true);
 assert.equal(el.motorBolinha6.classList.contains('loop03-marcador-aceso'),false);
 assert.match(el.motorBolinha6.attributes['aria-label'],/aguardando/);
 visual.preencherLuzes(6);
 assert.equal(el.motorBolinha6.classList.contains('loop03-marcador-aceso'),true);
 assert.throws(()=>visual.preencherLuzes(7),/EVENTOS_TABULEIRO_INVALIDOS/);
});

test('Etapa 5 deixa branco puro apenas o encaixe externo da vaga 3',()=>{
 const css=ler('producao/acabamento-botoes-real.css');
 assert.match(css,/\.cliente-integrado #conteudoTabuleiro \.loop03-roda\s+\.mapa-tabuleiro-posicoes-demo > \.tabuleiro-vaga-3\{\s*background:#FFFFFF!important;border-color:#f6f9ff!important;/);
 const regra=css.slice(css.indexOf('Etapa 5: somente o encaixe externo da vaga 3'));
 assert.doesNotMatch(regra,/\.bola-tabuleiro-interior\s*\{/,
  'a correção não define estilo para a bola interior');
});

test('a instância real do renderer separa rótulos da identidade da bola',()=>{
 const motor=ler('shared/tabuleiro-visual-loop.js');
 const real=ler('producao/interface-aprovada-contas.js');
 assert.match(motor,/corIdentificadoresVagas==='#FFFFFF'/);
 assert.match(motor,/!centro&&corIdentificadoresVagas/);
 assert.match(real,/LoopTabuleiroVisual\.criar\(\{elemento:\$,aoAbrirPosicao:[^}]*corIdentificadoresVagas:'#FFFFFF'\}\)/);
});

test('rótulos brancos não mudam a cor da bola nem o título do CENTRO',()=>{
 const {visual,el}=fake({corIdentificadoresVagas:'#FFFFFF'});
 visual.preencherVaga('tabuleiroMotorVaga1',{numero:31,origemFila:'A'});
 assert.equal(el.tabuleiroMotorVaga1.esfera.titulo.style.color,'#FFFFFF');
 assert.equal(el.tabuleiroMotorVaga1.style.color,'#392406');
 visual.preencherVaga('tabuleiroMotorCentro',{numero:32,origemFila:'B'},true);
 assert.equal(el.tabuleiroMotorCentro.esfera.titulo.style.color,'#111827');
 assert.equal(el.tabuleiroMotorCentro.style.color,'#111827');
 const visitante=fake();
 visitante.visual.preencherVaga('tabuleiroMotorVaga2',{numero:33,origemFila:'B'});
 assert.equal(visitante.el.tabuleiroMotorVaga2.esfera.titulo.style.color,'#111827');
});

test('a interface real compartilhada ativa branco apenas para Cliente e Operador',()=>{
 const real=ler('producao/interface-aprovada-contas.js');
 assert.match(real,/LoopTabuleiroVisual\.criar\(\{elemento:\$,aoAbrirPosicao:[^}]*corIdentificadoresVagas:'#FFFFFF'\}\)/);
});

test('painel responsivo preserva paginação em 30 sem reordenar as filas',()=>{
 const client=ler('candidato/checkout-candidato-ui.js');
 const real=ler('producao/interface-aprovada-contas.js');
 assert.match(client,/validas\.slice\(0,10\)/);
 assert.match(client,/paginasFilasTabuleiro\[fila\]\*30/);
 assert.match(client,/for\(let inicio=0;inicio<limite;inicio\+=30\)/);
 assert.match(client,/filaAbertaNoTabuleiro===fila/);
 assert.match(real,/desdeInicio=1/);
 assert.match(real,/d\.janela\.length>20/);
 assert.match(real,/d\.pagina\.length>30/);
});

 test('lugares livres numerados de 1 a 9 sem bolas ou indicações fictícias',()=>{
 const {visual,el}=fake();
 visual.preencherFila('motorFilaA',[],'A',{reservarLugares:9});
 assert.equal(el.motorFilaA.children.length,9);
 for(let i=0;i<9;i++){
  const linha=el.motorFilaA.children[i];
  assert.equal(linha.children.length,1);
  assert.equal(linha.children[0].textContent,String(i+1));
 }
 visual.preencherFila('motorFilaA',[{numero:123,ordem:1,indicacoesVinculadas:5}],'A',{reservarLugares:9});
 assert.equal(el.motorFilaA.children.length,9);
 assert.equal(el.motorFilaA.children[0].children[1].children[0].textContent,'#0000123');
 assert.equal(el.motorFilaA.children[0].children[2].children[1].textContent,'5');
 assert.equal(el.motorFilaA.children[1].children.length,1);
 visual.preencherFila('motorFilaB',[],'B',{reservarLugares:9});
 assert.equal(el.motorFilaB.children[8].children[0].textContent,'9');
 });

test('fila do lote de mil não oculta posições após o centésimo lugar',()=>{
 const {visual,el}=fake();
 const itens=Array.from({length:900},(_,i)=>({numero:i+101,nome:'P'+(i+101)}));
 visual.preencherFila('motorFilaB',itens,'B',{exibirNomesTeste:true});
 assert.equal(el.motorFilaB.children.length,900);
 assert.equal(el.motorFilaB.children.at(-1).children[0].textContent,'900');
 assert.equal(el.motorFilaB.children.at(-1).children[1].children[0].textContent,'#0001000');
});

 test('posição conserva cor, número, identificação e indicações ao sair da fila',()=>{
 const {visual,el}=fake();
 const p={numero:103,origemFila:'A',nome:'Pessoa 103',nomeVisualTeste:true,indicacoesVinculadas:5};
 visual.preencherFila('motorFilaA',[p],'A',{exibirNomesTeste:true});
 const bola=el.motorFilaA.children[0].children[1];
 assert.equal(bola.children[0].textContent,'#0000103');
 assert.equal(bola.children[1].textContent,'Pessoa 103');
 for(const vaga of [6,5,1]){
  const id='tabuleiroMotorVaga'+vaga;
  visual.preencherVaga(id,p);
  assert.equal(el[id].textContent,bola.children[0].textContent);
  assert.equal(el[id].esfera.nick.textContent,bola.children[1].textContent);
  assert.match(el[id].esfera.bola.style.background,/#f4b827/);
  assert.equal(el[id].children.length,0,'indicações aparecem nas filas, nunca na distribuição');
 }
 visual.preencherVaga('tabuleiroMotorVaga6',{numero:104,origemFila:'B',nickVisual:'Teste'});
 assert.match(el.tabuleiroMotorVaga6.esfera.bola.style.background,/#d6dde7/);
 visual.preencherVaga('tabuleiroMotorVaga5',{numero:105,origemFila:'B',pendente:true,nome:'Não autorizado'});
 assert.match(el.tabuleiroMotorVaga5.esfera.bola.style.background,/#1e58b0/);
 assert.equal(el.tabuleiroMotorVaga5.esfera.nick.textContent,'');
 visual.preencherVaga('tabuleiroMotorVaga5',{numero:105,dourada:true,nome:'Empresa',nomeVisualTeste:true});
 assert.equal(el.tabuleiroMotorVaga5.textContent,'#0000105');
 assert.equal(el.tabuleiroMotorVaga5.esfera.nick.textContent,'');
 assert.match(el.tabuleiroMotorVaga5.esfera.bola.style.background,/#ebc35d/);
 visual.preencherVaga('tabuleiroMotorVaga5',null);
 assert.equal(el.tabuleiroMotorVaga5.esfera.nick.textContent,'');
 assert.match(el.tabuleiroMotorVaga5.esfera.bola.style.background,/#f6f8fa/);
 });
