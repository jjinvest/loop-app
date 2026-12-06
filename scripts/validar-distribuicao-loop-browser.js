'use strict';
const express=require('express');
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {
 renderizarInterfaceAprovada,renderizarDistribuicaoVisitante
}=require('../src/producao/interface-aprovada-loop');
const raiz=path.resolve(__dirname,'..');
const app=express();
const fixture={
 vagas:[
  {numero:1234567,nickVisual:'TesteA',origemFila:'A'},
  {numero:67890,nickVisual:'TesteB',origemFila:'B'},
  null,null,null,{numero:1234567,nickVisual:'TesteA',origemFila:'A'}
 ],
 centro:{numero:24680,nickVisual:'Centro',origemFila:'B'},
 filaA:14,filaB:7
};
function secaoTabuleiro(){
 const html=renderizarInterfaceAprovada();
 const inicio=html.indexOf('<section class="painel" id="conteudoTabuleiro"');
 assert.notEqual(inicio,-1,'secao de tabuleiro autenticada ausente');
 const tags=/<\/?section\b[^>]*>/gi;tags.lastIndex=inicio;let profundidade=0,fim=-1,m;
 while((m=tags.exec(html))){
  profundidade+=m[0][1]==='/'?-1:1;
  if(profundidade===0){fim=tags.lastIndex;break;}
 }
 assert.ok(fim>inicio,'secao de tabuleiro sem fechamento');
 return html.slice(inicio,fim).replace(/\s+hidden(?=[\s>])/,'');
}
function paginaAutenticada(perfil){
 const quadro=secaoTabuleiro();
 const estado=JSON.stringify(fixture).replace(/</g,'\\u003c');
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<link rel="stylesheet" href="/identidade/assets/cliente.css">'+
  '<link rel="stylesheet" href="/identidade/assets/loop03-aprovado.css">'+
  '<link rel="stylesheet" href="/identidade/assets/cliente-integrado.css">'+
  '<link rel="stylesheet" href="/identidade/assets/botoes-real.css">'+
  '<link rel="stylesheet" href="/identidade/assets/harmonia-toque-real.css">'+
  '<title>Tabuleiro '+perfil+'</title></head><body><main class="cliente-integrado">'+quadro+
  '<p id="estadoTeste" role="status"></p></main><script src="/identidade/assets/tabuleiro-visual.js"></script><script>'+ 
  'window.loopVisualTeste='+estado+';const $=id=>document.getElementById(id);'+
  'const v=window.LoopTabuleiroVisual.criar({elemento:$,corIdentificadoresVagas:"#FFFFFF"});'+
  'loopVisualTeste.vagas.forEach((p,i)=>v.preencherVaga("tabuleiroMotorVaga"+(i+1),p));'+
  'v.preencherVaga("tabuleiroMotorCentro",loopVisualTeste.centro,true);'+
  'v.preencherFila("motorFilaA",Array.from({length:10},(_,i)=>({numero:1234567+i,ordem:i+1,nickVisual:i===0?"TesteA":"FilaA"+(i+1),indicacoesVinculadas:i===0?2:0,dourada:i===4})),"A");'+
  'v.preencherFila("motorFilaB",Array.from({length:10},(_,i)=>({numero:67890+i,ordem:i+1,nickVisual:i===0?"TesteB":"FilaB"+(i+1),indicacoesVinculadas:i===0?1:0})),"B");'+
  '$("estadoTeste").textContent="Perfil "+'+JSON.stringify(perfil)+'+" · quadro sincronizado";'+
  '</script></body></html>';
}
app.get('/visual/:perfil',(req,res)=>{
 if(!['operador','cliente'].includes(req.params.perfil))return res.sendStatus(404);
 res.type('html').send(paginaAutenticada(req.params.perfil));
});
app.get('/distribuicao',(_req,res)=>res.type('html').send(renderizarDistribuicaoVisitante()));
app.get('/api/loop/distribuicao-publica',(_req,res)=>res.set('Cache-Control','no-store').json(fixture));
app.get('/identidade/assets/cliente.css',(_req,res)=>res.type('css').sendFile(path.join(raiz,'src/laboratorio/checkout-staging-ui.css')));
app.get('/identidade/assets/loop03-aprovado.css',(_req,res)=>res.type('css').sendFile(path.join(raiz,'src/laboratorio/loop-03-shell.css')));
app.get('/identidade/assets/cliente-integrado.css',(_req,res)=>res.type('css').sendFile(path.join(raiz,'src/candidato/escritorio-cliente-integrado.css')));
app.get('/identidade/assets/botoes-real.css',(_req,res)=>res.type('css').sendFile(path.join(raiz,'src/producao/acabamento-botoes-real.css')));
app.get('/identidade/assets/identidade-visual-nick.css',(_req,res)=>res.type('css').sendFile(path.join(raiz,'src/producao/identidade-visual-nick.css')));
app.get('/identidade/assets/harmonia-toque-real.css',(_req,res)=>res.type('css').sendFile(path.join(raiz,'src/producao/harmonia-toque-real.css')));
app.get('/identidade/assets/tabuleiro-visual.js',(_req,res)=>res.type('js').sendFile(path.join(raiz,'src/shared/tabuleiro-visual-loop.js')));
app.get('/identidade/assets/distribuicao-visitante.js',(_req,res)=>res.type('js').sendFile(path.join(raiz,'src/producao/distribuicao-visitante-loop.js')));
(async()=>{
 let server,browser;
 try{
  server=app.listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port;
  fs.mkdirSync(path.join(raiz,'artifacts/distribuicao-loop-visual'),{recursive:true});
  for(const perfil of ['operador','cliente','visitante'])for(const device of [
   {nome:'computador',largura:1365,altura:900},
   {nome:'celular',largura:390,altura:844}
  ]){
   const page=await browser.newPage({viewport:{width:device.largura,height:device.altura},deviceScaleFactor:1});
   const erros=[];page.on('pageerror',e=>erros.push(e.message));
   await page.goto(base+(perfil==='visitante'?'/distribuicao':'/visual/'+perfil),{waitUntil:'networkidle'});
   if(perfil==='visitante')await page.getByText('Atualizada · somente leitura').waitFor({timeout:5000});
   else await page.locator('#estadoTeste').waitFor();
   const medidas=await page.evaluate(()=>{
    const areas=[...document.querySelectorAll('.espaco-tabuleiro-demo')];
    return {overflow:document.documentElement.scrollWidth>innerWidth+1,
     bolas:areas.map(area=>{
      const externa=area.getBoundingClientRect();
      const interior=area.querySelector('.bola-tabuleiro-interior').getBoundingClientRect();
      const titulo=area.querySelector('.titulo-espaco-tabuleiro-demo').getBoundingClientRect();
      const esfera=area.querySelector('.bola-tabuleiro-interior');
      return {proporcao:interior.width/externa.width,tituloExterno:titulo.bottom<=externa.top+2,
       numero:area.querySelector('.selo-posicao-demo').textContent,
       nick:area.querySelector('.nick-posicao-tabuleiro').textContent,
       rotulo:area.querySelector('.titulo-espaco-tabuleiro-demo').textContent,
       corRotulo:getComputedStyle(area.querySelector('.titulo-espaco-tabuleiro-demo')).color,
       fundoExterno:getComputedStyle(area).backgroundColor,
       imagemExterna:getComputedStyle(area).backgroundImage,
       cor:getComputedStyle(esfera).backgroundImage,
       acessivel:esfera.getAttribute('role')==='button'};
     })};
   });
   assert.equal(medidas.overflow,false,perfil+' '+device.nome+': rolagem horizontal');
   assert.equal(medidas.bolas.length,7);
   if(perfil!=='visitante'){
    assert.deepEqual(medidas.bolas.slice(0,6).map(b=>b.corRotulo),
     Array(6).fill('rgb(255, 255, 255)'),
     perfil+' '+device.nome+': identificadores 1 a 6 em branco puro');
    assert.equal(medidas.bolas[6].rotulo,'CENTRO');
    assert.equal(medidas.bolas[6].corRotulo,'rgb(17, 24, 39)',
     perfil+' '+device.nome+': cor aprovada do CENTRO preservada');
    assert.equal(medidas.bolas[2].fundoExterno,'rgb(255, 255, 255)',
     perfil+' '+device.nome+': encaixe externo da vaga 3 branco puro');
    assert.equal(medidas.bolas[2].imagemExterna,'none',
     perfil+' '+device.nome+': nenhum degradê sobre o branco puro da vaga 3');
   }
   for(const [i,b] of medidas.bolas.entries()){
    assert.ok(Math.abs(b.proporcao-.78)<.025,perfil+' '+device.nome+' esfera '+i+' tamanho '+b.proporcao);
    assert.equal(b.tituloExterno,true,perfil+' '+device.nome+' título dentro da vaga '+i);
   }
   assert.equal(medidas.bolas[0].numero,'#1234567');
   assert.equal(medidas.bolas[0].nick,'TesteA');
   assert.equal(medidas.bolas[1].numero,'#0067890');
   assert.equal(medidas.bolas[1].nick,'TesteB');
   assert.equal(medidas.bolas[6].numero,'#0024680');
   if(perfil!=='visitante'){
    assert.equal(await page.locator('#motorFilaA .loop03-fila-indicacoes').count(),1);
    assert.equal(await page.locator('#motorFilaB .loop03-fila-indicacoes').count(),1);
    const identidadeFilas=await page.evaluate(()=>{
     const a=document.querySelector('#motorFilaA'),b=document.querySelector('#motorFilaB');
     const bolaA=a.querySelector('.loop03-inicial-fila.loop03-a');
     const bolaB=b.querySelector('.loop03-inicial-fila.loop03-b');
     const dourada=a.querySelector('.loop03-inicial-fila.loop03-dourada');
     const estilo=e=>({largura:e.getBoundingClientRect().width,altura:e.getBoundingClientRect().height,
      borda:getComputedStyle(e).borderTopColor,fundo:getComputedStyle(e).backgroundImage,
      sombra:getComputedStyle(e).boxShadow});
     const retanguloVisivel=(lista)=>lista.getBoundingClientRect();
     const contagemVisivel=lista=>{const caixa=retanguloVisivel(lista);return [...lista.querySelectorAll(':scope > .loop03-linha-fila')]
      .filter(linha=>{const r=linha.getBoundingClientRect();return r.top>=caixa.top-1&&r.bottom<=caixa.bottom+1}).length};
     return {fundoDocumento:getComputedStyle(document.body).backgroundColor,linhasA:a.querySelectorAll(':scope > .loop03-linha-fila').length,
      linhasB:b.querySelectorAll(':scope > .loop03-linha-fila').length,
      visiveisA:contagemVisivel(a),visiveisB:contagemVisivel(b),
      idA:bolaA.querySelector('.loop03-numero-titular').textContent,
      nickA:bolaA.querySelector('.loop03-nick-bola').textContent,
      idB:bolaB.querySelector('.loop03-numero-titular').textContent,
      nickB:bolaB.querySelector('.loop03-nick-bola').textContent,
      a:estilo(bolaA),b:estilo(bolaB),dourada:estilo(dourada)};
    });
    assert.notEqual(identidadeFilas.fundoDocumento,'rgb(255, 255, 255)',perfil+' '+device.nome+': folha base carregada');
    assert.equal(identidadeFilas.linhasA,10,perfil+' '+device.nome+': dez lugares na Fila A');
    assert.equal(identidadeFilas.linhasB,10,perfil+' '+device.nome+': dez lugares na Fila B');
    assert.equal(identidadeFilas.visiveisA,10,perfil+' '+device.nome+': dez lugares A visíveis; '+JSON.stringify(identidadeFilas));
    assert.equal(identidadeFilas.visiveisB,10,perfil+' '+device.nome+': dez lugares B visíveis; '+JSON.stringify(identidadeFilas));
    assert.equal(identidadeFilas.idA,'#1234567');assert.equal(identidadeFilas.nickA,'TesteA');
    assert.equal(identidadeFilas.idB,'#0067890');assert.equal(identidadeFilas.nickB,'TesteB');
    assert.ok(Math.abs(identidadeFilas.a.largura-(device.largura<=680?52:62))<1);
    assert.ok(Math.abs(identidadeFilas.b.largura-(device.largura<=680?52:62))<1);
    assert.equal(identidadeFilas.a.borda,'rgb(228, 196, 67)');
    assert.equal(identidadeFilas.b.borda,'rgb(232, 237, 243)');
    assert.equal(identidadeFilas.dourada.borda,'rgb(195, 139, 33)');
    assert.match(identidadeFilas.a.sombra,/rgb\(184, 189, 195\)/);
    assert.match(identidadeFilas.b.sombra,/rgb\(136, 149, 164\)/);
    assert.notEqual(identidadeFilas.dourada.fundo,identidadeFilas.a.fundo);
   }else{
    assert.equal(await page.locator('#totalFilaVisitanteA').innerText(),'14');
    assert.equal(await page.locator('#totalFilaVisitanteB').innerText(),'7');
   }
   await page.screenshot({path:path.join(raiz,'artifacts/distribuicao-loop-visual',perfil+'-'+device.nome+'.png'),fullPage:true});
   if(perfil!=='visitante'){
    const aparenciasInterior=await page.evaluate(()=>{
     const v=window.LoopTabuleiroVisual.criar({elemento:id=>document.getElementById(id),corIdentificadoresVagas:'#FFFFFF'});
     const area=document.getElementById('tabuleiroMotorVaga3');
     const bola=area.parentElement;
     const externa=area.closest('.espaco-tabuleiro-demo');
     const estados=[
      {numero:73101,origemFila:'A'},
      {numero:73102,origemFila:'B'},
      {numero:73103,estadoAdesao:'PENDENTE'},
      {numero:73104,estadoAdesao:'ACEITE_ENSAIO'},
      {numero:73105,empresa:true}
     ];
     return estados.map(p=>{
      v.preencherVaga('tabuleiroMotorVaga3',p);
      return {interna:getComputedStyle(bola).backgroundImage,
       texto:area.textContent,
       corNumero:getComputedStyle(area).color,
       corRotulo:getComputedStyle(externa.querySelector('.titulo-espaco-tabuleiro-demo')).color,
       externa:getComputedStyle(externa).backgroundColor,
       diametro:bola.getBoundingClientRect().width,
       fracao:bola.getBoundingClientRect().width/externa.getBoundingClientRect().width};
     });
    });
    assert.equal(new Set(aparenciasInterior.map(x=>x.interna)).size,5,
     perfil+' '+device.nome+': cores dinâmicas A/B/azul/verde/dourada preservadas');
    const diametroBase=aparenciasInterior[0].diametro;
    assert.deepEqual(aparenciasInterior.map(x=>x.corNumero),[
     'rgb(57, 36, 6)','rgb(17, 24, 39)','rgb(255, 255, 255)',
     'rgb(255, 255, 255)','rgb(87, 58, 11)'
    ],perfil+' '+device.nome+': cores dinâmicas do número interno preservadas');
    assert.deepEqual(aparenciasInterior.map(x=>x.corRotulo),
     Array(5).fill('rgb(255, 255, 255)'),
     perfil+' '+device.nome+': rótulo externo segue branco em todos os estados');
    for(const [i,estado] of aparenciasInterior.entries()){
     assert.equal(estado.externa,'rgb(255, 255, 255)');
     assert.equal(estado.texto,'#'+String(73101+i).padStart(7,'0'));
     assert.ok(Math.abs(estado.diametro-diametroBase)<2.1,
      perfil+' '+device.nome+': dimensões internas estáveis entre cores ('+estado.diametro+')');
     assert.ok(estado.fracao>=.72&&estado.fracao<=.81,
      perfil+' '+device.nome+': proporção da bola interna ('+estado.fracao+')');
    }
   }
   await page.evaluate(()=>{
    const v=window.LoopTabuleiroVisual.criar({elemento:id=>document.getElementById(id),corIdentificadoresVagas:'#FFFFFF'});
    v.preencherVaga('tabuleiroMotorVaga3',null);
   });
   await page.evaluate(()=>{
    const v=window.LoopTabuleiroVisual.criar({elemento:id=>document.getElementById(id),corIdentificadoresVagas:'#FFFFFF'});
    v.preencherVaga('tabuleiroMotorVaga6',null);
    v.preencherVaga('tabuleiroMotorVaga5',{numero:1234567,nickVisual:'TesteA',origemFila:'A'});
   });
   const deslocada=await page.locator('.tabuleiro-vaga-5').innerText();
   assert.match(deslocada,/#1234567[\s\S]*TesteA/,'identidade da bola preservada ao deslocar para vaga 5');
   await page.locator('.tabuleiro-vaga-5 .bola-tabuleiro-interior').click();
   const detalhe=page.locator('.loop03-detalhe-bola-publico');
   await detalhe.waitFor();
   assert.match(await detalhe.innerText(),/#1234567/);
   assert.match(await detalhe.innerText(),/TesteA/);
   assert.deepEqual(erros,[],perfil+' '+device.nome+': erros JavaScript');
   await page.close();
   console.log('VISUAL_DISTRIBUICAO_OK '+perfil+' '+device.nome+' '+device.largura+'x'+device.altura);
  }
 }catch(e){console.error(e.stack||e);process.exitCode=1;}
 finally{if(browser)await browser.close();if(server)await new Promise(ok=>server.close(ok));}
})();
