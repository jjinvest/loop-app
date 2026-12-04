'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {createServer}=require('node:http');
const {documentoParticipacao}=require('../src/producao/regulamento-participacao-loop-v1');
const {renderizarTermosParticipacaoPublicos}=require('../src/producao/interface-aprovada-loop');
const root=path.join(__dirname,'..');
const cssCliente=fs.readFileSync(path.join(root,'src/candidato/escritorio-cliente-integrado.css'),'utf8');
const termosPublicos=renderizarTermosParticipacaoPublicos();
const js=fs.readFileSync(path.join(root,'src/producao/interface-aprovada-contas.js'),'utf8');
const css=fs.readFileSync(path.join(root,'src/producao/acabamento-botoes-real.css'),'utf8');
const inicio=js.indexOf(' function abrirTermosParticipacao(posicaoId){');
const fim=js.indexOf(' // Controles de CPF/Termos existentes nos DEZ cartões da própria conta.',inicio);
if(inicio<0||fim<0)throw Error('COMPONENTE_TERMOS_PARTICIPACAO_NAO_ENCONTRADO');
const componente=js.slice(inicio,fim);
const doc=documentoParticipacao();
const destino=path.join(root,'artifacts','termos-participacao');
fs.mkdirSync(destino,{recursive:true});
(async()=>{
 const server=createServer((req,res)=>{
  if(req.url==='/termos-participacao'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(termosPublicos);}
  if(req.url==='/identidade/assets/cliente-integrado.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(cssCliente);}
  if(req.url==='/identidade/assets/botoes-real.css'){res.writeHead(200,{'Content-Type':'text/css'});return res.end(css);}
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
   return res.end('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body class="cliente-integrado"><main id="conteudoPosicoes"><h1>Minhas Posições</h1><section id="posicao"></section></main></body></html>');}
  if(req.url==='/api/loop/termos-participacao'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
   return res.end(JSON.stringify({...doc,revisaoJuridicaPendente:true,financeiroReal:false}));}
  res.writeHead(404,{'Content-Type':'application/json'});res.end('{"erro":"NOT_FOUND"}');
 });
 server.listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));
 const browser=await chromium.launch({headless:true});
 try{
  for(const cenario of [
   {nome:'computador',width:1440,height:1000},
   {nome:'celular',width:390,height:844}
  ]){
   const page=await browser.newPage({viewport:{width:cenario.width,height:cenario.height},
    deviceScaleFactor:1,isMobile:cenario.nome==='celular',hasTouch:cenario.nome==='celular'});
   await page.goto('http://127.0.0.1:'+server.address().port+'/');
   await page.addStyleTag({content:css});
   await page.addScriptTag({content:`
    let csrf='csrf-browser-fixture';
    let modoOperadorAtual=false;
    const erro=e=>e?.message||'Falha no teste visual';
    ${componente}
    window.montarTesteTermos=()=>renderizarEntradaTermosParticipacao(
     document.getElementById('posicao'),{numero:934});
   `});
   await page.evaluate(()=>window.montarTesteTermos());
   await page.getByRole('button',{name:'Ler termos e confirmar participação da posição 934'}).click();
   await page.getByText('FIM DO TEXTO INTEGRAL.').waitFor();
   await page.screenshot({path:path.join(destino,cenario.nome+'.png'),fullPage:true});
   if(await page.locator('dialog.loop03-regulamento-participacao h2').textContent()!=='LOOP 3.0')throw Error('TITULO_AUSENTE_'+cenario.nome);
   const subtitulo=await page.locator('dialog.loop03-regulamento-participacao header p').textContent();
   if(subtitulo!=='Programa de Incentivo Comercial')throw Error('SUBTITULO_AUSENTE_'+cenario.nome+': '+JSON.stringify(subtitulo));
   const rotulo=await page.locator('dialog.loop03-regulamento-participacao .loop03-regulamento-versao').textContent();
   if(rotulo!==doc.rotuloVersao)throw Error('VERSAO_AUSENTE_'+cenario.nome+': '+JSON.stringify(rotulo));
   if(await page.getByRole('checkbox').isChecked())throw Error('ACEITE_INICIA_MARCADO_'+cenario.nome);
   if(!(await page.getByRole('button',{name:'CONFIRMAR PARTICIPAÇÃO',exact:true}).isDisabled()))throw Error('ACEITE_LIBERADO_DURANTE_REVISAO_'+cenario.nome);
   const geometria=await page.evaluate(()=>({
    viewport:innerWidth,scroll:document.documentElement.scrollWidth,
    dialog:document.querySelector('dialog').getBoundingClientRect().toJSON(),
    documento:{client:document.querySelector('.loop03-regulamento-leitura').clientHeight,
     scroll:document.querySelector('.loop03-regulamento-leitura').scrollHeight}
   }));
   if(geometria.scroll>geometria.viewport||geometria.dialog.x<0||
      geometria.dialog.right>geometria.viewport||geometria.dialog.y<0||
      geometria.dialog.bottom>cenario.height)throw Error('OVERFLOW_VIEWPORT_'+cenario.nome);
   if(geometria.documento.scroll<=geometria.documento.client)throw Error('DOCUMENTO_SEM_ROLAGEM_'+cenario.nome);
   console.log(JSON.stringify({cenario:cenario.nome,titulo:'LOOP 3.0',versao:doc.versao,
    aceiteInicialDesmarcado:true,botaoBloqueadoEmRevisao:true,semOverflowHorizontal:true,
    documentoRolavel:true,geometria}));
   await page.close();
   const publica=await browser.newPage({viewport:{width:cenario.width,height:cenario.height},
    deviceScaleFactor:1,isMobile:cenario.nome==='celular',hasTouch:cenario.nome==='celular'});
   await publica.goto('http://127.0.0.1:'+server.address().port+'/termos-participacao');
   await publica.getByText('FIM DO TEXTO INTEGRAL.').waitFor();
   if(await publica.getByRole('heading',{name:'LOOP 3.0'}).count()!==1)throw Error('TERMO_PUBLICO_TITULO_AUSENTE_'+cenario.nome);
   if(await publica.locator('.loop03-regulamento-versao').textContent()!==doc.rotuloVersao)throw Error('TERMO_PUBLICO_VERSAO_AUSENTE_'+cenario.nome);
   if(!(await publica.locator('.loop03-regulamento-leitura pre').textContent()).includes('35. Declaração de aceite'))throw Error('TERMO_PUBLICO_INCOMPLETO_'+cenario.nome);
   if(await publica.locator('input,button[type=submit],form').count())throw Error('FORMULARIO_INDEVIDO_NA_LEITURA_PUBLICA_'+cenario.nome);
   const caixa=await publica.locator('.loop03-regulamento-participacao').boundingBox();
   const largura=await publica.evaluate(()=>({viewport:innerWidth,documento:document.documentElement.scrollWidth}));
   if(!caixa||largura.documento>largura.viewport||caixa.x<0||caixa.x+caixa.width>largura.viewport)throw Error('TERMO_PUBLICO_OVERFLOW_'+cenario.nome);
   await publica.screenshot({path:path.join(destino,'leitura-publica-'+cenario.nome+'.png'),fullPage:true});
   console.log(JSON.stringify({cenario:cenario.nome,leituraPublica:true,textoIntegral:true,semFormularioDeAceite:true,semOverflowHorizontal:true}));
   await publica.close();
  }
 }finally{await browser.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
