'use strict';
// JORNADA TECNICA DESCARTAVEL DA INTERFACE REAL.
// Comeca com ZERO produtos em banco efemero; NAO cadastra mercadoria AKITEMM,
// NAO toca Railway, NAO cria pagamento, saldo, pedido ou posicao LOOP.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const https=require('node:https');
const {once}=require('node:events');
const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {chromium}=require('playwright');
const {IdentidadeClienteLoopReal,COOKIE}=require('../src/producao/identidade-cliente-loop-sqlite');
const {CatalogoMultiDistribuidoresSQLite}=require('../src/producao/catalogo-multidistribuidores-sqlite');
const {ControleEconomicoLojaSQLite}=require('../src/producao/controle-economico-loja-sqlite');
const {SessaoAdminComercialSQLite}=require('../src/producao/sessao-admin-comercial-sqlite');
const {AuditoriaOperacionalSQLite}=require('../src/producao/auditoria-operacional-sqlite');
const {ManutencaoComercialSQLite}=require('../src/producao/manutencao-comercial-sqlite');
const {criarCatalogoMercadoriasReal}=require('../src/producao/catalogo-mercadorias-real');
const {criarAppIdentidadeLoop}=require('../src/producao/servidor-identidade-loop');
const {montarComercialSemHomologacao}=
 require('../src/producao/montar-comercial-sem-homologacao');
const {gerarPngTeste}=require('./fixtures/gerar-png-teste');
const FOTO=gerarPngTeste();
const SENHA='OperadorDeTesteIsoladoUnico-2026-MuitoLongo';
const DOC='Documentos da conta descartavel usados somente para verificar o registro do primeiro produto na interface, com pagamentos inteiramente desabilitados.';

// Prova geometrica sem alterar o HTML, as regras ou o visual aprovado.
async function conferirAcoesSemSobreposicao(page,seletor){
 const original=page.viewportSize();
 try{
  for(const largura of [320,360,390,412]){
   await page.setViewportSize({width:largura,height:844});
   const r=await page.locator(seletor).evaluate(raiz=>{
    const ctrls=[...raiz.querySelectorAll('button,a,summary,[role="button"]')]
     .filter(el=>{const rect=el.getBoundingClientRect();
      return rect.width>8&&rect.height>8&&
       getComputedStyle(el).visibility!=='hidden';})
     .map(el=>({nome:(el.getAttribute('aria-label')||el.textContent||el.id)
      .trim().slice(0,55),box:el.getBoundingClientRect()}));
    const colisao=[];
    for(let i=0;i<ctrls.length;i++)for(let j=i+1;j<ctrls.length;j++){
     const a=ctrls[i],b=ctrls[j];
     const dx=Math.min(a.box.right,b.box.right)-Math.max(a.box.left,b.box.left);
     const dy=Math.min(a.box.bottom,b.box.bottom)-Math.max(a.box.top,b.box.top);
     if(dx>3&&dy>3)colisao.push([a.nome,b.nome,Math.round(dx),Math.round(dy)]);
    }
    return {colisao,largura:document.documentElement.scrollWidth,
     visor:innerWidth};
   });
   assert.deepEqual(r.colisao,[],
    'Sobreposicao em '+seletor+' '+largura+'px: '+JSON.stringify(r));
   assert.ok(r.largura<=r.visor+1,
    'Tela excede largura em '+seletor+' '+largura+'px: '+JSON.stringify(r));
  }
 }finally{await page.setViewportSize(original);}
}

async function principal(){
 const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'loop-operador-zero-'));
 const chave=path.join(pasta,'https.key');
 const cert=path.join(pasta,'https.crt');
 execFileSync('openssl',['req','-x509','-nodes','-newkey','rsa:2048',
  '-keyout',chave,'-out',cert,'-days','1','-subj','/CN=127.0.0.1',
  '-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
 const banco=new DatabaseSync(':memory:');
 banco.exec('PRAGMA foreign_keys=ON');
 let app,server,browser;
 let midia,catalogo;
 try{
  const contas=new IdentidadeClienteLoopReal({
   banco,chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),
   chaveCodigo:randomBytes(32),
   termos:{versao:'LOOP-TERMOS-2026',texto:DOC},
   privacidade:{versao:'LOOP-PRIV-2026',texto:DOC},
   enviarEmail:async()=>true
  });
  const auditoria=new AuditoriaOperacionalSQLite({
   banco,chaveAuditoria:randomBytes(32)
  });
  const manutencao=new ManutencaoComercialSQLite({banco,auditoria});
  catalogo=new CatalogoMultiDistribuidoresSQLite({
   banco,auditoria,manutencao,distribuidorHomologado:()=>false
  });
  const controle=new ControleEconomicoLojaSQLite({banco,auditoria,manutencao});
  const {classificacaoLoop}=montarComercialSemHomologacao({
   banco,chavePedidos:randomBytes(32),auditoria,manutencao,
   catalogoLeitura:catalogo
  });
  const sessoes=new SessaoAdminComercialSQLite({
   banco,chaveAdmin:randomBytes(32),credencialAdmin:SENHA
  });
  midia=criarCatalogoMercadoriasReal({
   arquivo:path.join(pasta,'catalogo.sqlite'),
   tokenRaiz:'f'.repeat(64),
   buscarProdutoCompartilhado:id=>
    catalogo.buscarProdutoAdministrativo({produtoId:id})
  });
  const catalogoMidiaLeitura={
   banco:midia.repo.banco,
   listarVitrinePreparacao:args=>midia.listarVitrinePreparacao(args),
   listarFotosProdutoCompartilhado:args=>
    midia.listarFotosProdutoCompartilhado(args),
   abrirFotoPublicada:args=>midia.abrirFotoPublicada(args),
   listarVideoProdutoCompartilhado:args=>midia.listarVideoProdutoCompartilhado(args),
   abrirVideoPublicado:args=>midia.abrirVideoPublicado(args)
  };
  server=https.createServer({
   key:fs.readFileSync(chave),cert:fs.readFileSync(cert)
  },(req,res)=>app(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='https://127.0.0.1:'+server.address().port;
  app=criarAppIdentidadeLoop({
   contas,origemHttps:base,permitirCadastro:false,
   catalogoVitrine:{
    banco,listarVitrinePreparacao:args=>catalogo.listarVitrinePreparacao(args)
   },
   catalogoMidiaLeitura,
   adminComercial:{
    sessoes,controle,catalogo,auditoria,manutencao,
    catalogoMidia:midia,classificacaoLoop
   }
  });
  browser=await chromium.launch({headless:true,
   ...(process.env.AKITEMM_CHROMIUM_EXECUTABLE?{executablePath:process.env.AKITEMM_CHROMIUM_EXECUTABLE}:{})});
  const ctx=await browser.newContext({
   ignoreHTTPSErrors:true,
   viewport:{width:390,height:844},deviceScaleFactor:1,
   isMobile:process.env.AKITEMM_PC_PROVA!=='1',hasTouch:true
  });
  const page=await ctx.newPage();
  const errosNavegador=[];
  page.on('pageerror',erro=>errosNavegador.push(erro.message));
  page.setDefaultTimeout(12000);
  await page.goto(base+'/escritorio',{waitUntil:'domcontentloaded'});
  const token=await page.evaluate(async senha=>{
   const res=await fetch('/api/operador/entrar',{
    method:'POST',headers:{'Content-Type':'application/json'},
    credentials:'same-origin',body:JSON.stringify({nick:'OPERADOR',senha})
   });
   if(!res.ok)throw Error('LOGIN_OPERADOR_FALHOU_'+res.status);
   return (await res.json()).operador;
  },SENHA);
  assert.equal(token,true);
  await page.goto(base+'/loja',{waitUntil:'domcontentloaded'});
  await page.locator('#conteudoLojaLoop').waitFor({state:'visible'});
  const estadoOperador=await page.evaluate(async()=>{
   const r=await fetch('/api/operador/estado',{
    credentials:'same-origin',cache:'no-store'
   });
   return {status:r.status,corpo:r.ok?await r.json():null};
  });
  assert.equal(estadoOperador.status,200);
  assert.equal(estadoOperador.corpo?.operador,true,
   'o cookie de operador precisa persistir no mesmo dominio da loja');
  await conferirAcoesSemSobreposicao(page,'#akitemmFerramentasOperadorVitrine');
  assert.equal(await page.locator('#akitemmOperadorMais').count(),0,
   'o botao + superior nao existe na loja real');
  await page.locator('footer .akitemm-acesso-operador').waitFor({
   state:'visible',timeout:12000
  }).catch(e=>{
   throw Error('OPERADOR_RODAPE_OCULTO_COM_SESSAO_VALIDA: '+
    JSON.stringify({errosNavegador,operador:true,
     endereco:page.url()})+' '+e.message);
  });
  const vazio=await page.evaluate(async()=>{
   const res=await fetch('/api/loja/catalogo',{credentials:'same-origin'});
   if(!res.ok)throw Error('CATALOGO_INDISPONIVEL_'+res.status);
   return res.json();
  });
  assert.equal(vazio.produtos.length,0);
  assert.equal(vazio.total,0);
  assert.equal(vazio.checkoutReal,false);
  assert.equal(await page.locator('#catalogoLojaLoop .akitemm-slot-vazio').count(),20);
  assert.equal(await page.locator('#catalogoLojaLoop [data-produto-id]').count(),0);
  // No operador, os 20 quadrinhos vazios possuem alça visível e funcional.
  await page.locator(
   '#catalogoLojaLoop [data-akitemm-slot="1"] .akitemm-alca-arrastar'
  ).waitFor({state:'visible'});
  assert.equal(await page.locator(
   '#catalogoLojaLoop .akitemm-slot-vazio .akitemm-alca-arrastar'
  ).count(),20);
  // Ofertas mantém os espaços vazios; não cria promoções fictícias.
  await page.locator('[data-akitemm-cor="CINZA"]').click();
  await page.locator('#akitemmFiltroOfertas').click();
  assert.equal(await page.locator('[data-akitemm-cor="CINZA"]').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#akitemmFiltroOfertas').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#akitemmFiltroTodos').getAttribute('aria-pressed'),'false');
  await page.locator('[data-akitemm-cor="CINZA"]').click();
  assert.equal(await page.locator('#akitemmFiltroOfertas').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('[data-akitemm-cor="CINZA"]').getAttribute('aria-pressed'),'true');
  await page.locator('#akitemmFiltroOfertas').click();
  await page.locator('#catalogoLojaLoop .akitemm-slot-vazio .akitemm-alca-arrastar')
   .first().waitFor({state:'visible'});
  assert.equal(await page.locator('#catalogoLojaLoop [data-produto-id]').count(),0);
  await page.locator('#akitemmFiltroTodos').click();
  await page.locator('#catalogoLojaLoop [data-akitemm-slot="1"] .akitemm-alca-arrastar')
   .waitFor({state:'visible'});
  const vazioOriginal=await page.evaluate(async()=>{
   const r=await fetch('/api/admin/catalogo-midia/slots');
   return (await r.json()).layoutVazio;
  });
  // O conteúdo fica abaixo do cabeçalho: é obrigatório rolar até os
  // cartões antes de enviar um toque físico. waitFor(visible) não rola.
  await page.locator(
   '#catalogoLojaLoop [data-akitemm-slot="1"] .akitemm-alca-arrastar'
  ).scrollIntoViewIfNeeded();
  const sessaoTouch=await ctx.newCDPSession(page);
  const puxar=await page.locator(
   '#catalogoLojaLoop [data-akitemm-slot="1"] .akitemm-alca-arrastar'
  ).boundingBox();
  const soltar=await page.locator(
   '#catalogoLojaLoop [data-akitemm-slot="2"]'
  ).boundingBox();
  assert.ok(puxar&&soltar);
  const x1=puxar.x+puxar.width/2,y1=puxar.y+puxar.height/2;
  // No móvel, o centro do segundo cartão horizontal pode ficar FORA da
  // viewport. Soltar sobre a faixa visível evita um gesto impossível.
  const viewport=page.viewportSize();
  const x2=Math.min(soltar.x+Math.min(12,soltar.width/5),
   viewport.width-12);
  const y2=soltar.y+Math.min(soltar.height/2,85);
  assert.ok(x2>soltar.x&&x2<soltar.x+soltar.width,
   'A área de soltura deve estar visível dentro do segundo cartão');
  assert.ok(y1>0&&y1<viewport.height&&y2>0&&y2<viewport.height,
   'Cartões devem estar efetivamente dentro da altura da tela');
  console.log('GESTO_VAZIO='+JSON.stringify({
   larguraViewport:viewport.width,puxar,soltar,x1,y1,x2,y2
  }));
  await sessaoTouch.send('Input.dispatchTouchEvent',{
   type:'touchStart',touchPoints:[{x:x1,y:y1}]
  });
  await new Promise(resolve=>setTimeout(resolve,260));
  for(let i=1;i<=5;i++)await sessaoTouch.send('Input.dispatchTouchEvent',{
   type:'touchMove',touchPoints:[{
    x:x1+(x2-x1)*i/5,y:y1+(y2-y1)*i/5
   }]
  });
  await sessaoTouch.send('Input.dispatchTouchEvent',{
   type:'touchEnd',touchPoints:[]
  });
  await page.getByText('Molduras vazias trocadas entre as posições',{
   exact:false
  }).waitFor({timeout:12000}).catch(async err=>{
   const dados=await page.evaluate(()=>({
    aviso:document.querySelector('.akitemm-arrasto-aviso')?.textContent,
    slots:[...document.querySelectorAll('.akitemm-slot-vazio')].slice(0,3)
     .map(n=>({slot:n.dataset.akitemmSlot,classes:n.className})),
    erros:document.getElementById('akitemmResultadoProdutos')?.textContent
   }));
   throw Error('ARRASTE_VAZIOS_NAO_CONFIRMADO '+JSON.stringify(dados)+
    ' '+err.message);
  });
  await page.waitForFunction(cores=>document.querySelector(
   '#catalogoLojaLoop [data-akitemm-slot="1"]'
  )?.classList.contains('akitemm-slot-'+cores[1].toLowerCase()),
  vazioOriginal.cores);
  const depoisVazios=await page.evaluate(async()=>{
   const r=await fetch('/api/admin/catalogo-midia/slots');
   return (await r.json()).layoutVazio;
  });
  assert.equal(depoisVazios.revisao,vazioOriginal.revisao+1);
  assert.equal(depoisVazios.cores[0],vazioOriginal.cores[1]);
  assert.equal(depoisVazios.cores[1],vazioOriginal.cores[0]);
  assert.deepEqual(depoisVazios.cores.slice().sort(),
   vazioOriginal.cores.slice().sort());
  await page.waitForTimeout(750);
  // Produto ainda não criado: salvar formulário incompleto no SQLite.
  await page.locator('#catalogoLojaLoop [data-akitemm-slot="1"]').click();
  const d0=page.locator('#akitemmOperadorFotosReal');
  await d0.getByRole('heading',{name:'Cadastrar produto · AKITEMM'}).waitFor();
  await d0.getByRole('textbox',{name:'Nome do produto'}).fill('Rascunho não publicado');
  await d0.getByLabel('Cor física do produto (escreva livremente)')
   .fill('Colorido, verde e azul');
  await d0.getByLabel('Preço normal (R$)').fill('350');
  await d0.getByRole('button',{
   name:'Salvar rascunho e continuar depois'
  }).click();
  await d0.getByRole('heading',{
   name:'Produtos não publicados · AKITEMM'
  }).waitFor();
  await d0.getByText('Rascunho não publicado').waitFor();
  assert.equal(await page.locator('#catalogoLojaLoop [data-produto-id]').count(),0);
  await d0.locator('.akitemm-modal-fechar').click();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Produtos não publicados'}).click();
  await d0.getByText('Rascunho não publicado').waitFor();
  await d0.getByRole('button',{name:'Continuar cadastro'}).click();
  assert.equal(await d0.getByRole('textbox',{name:'Nome do produto'}).inputValue(),
   'Rascunho não publicado');
  assert.equal(await d0.getByLabel('Cor física do produto (escreva livremente)')
   .inputValue(),'Colorido, verde e azul');
  assert.equal(await d0.getByLabel('Preço normal (R$)').inputValue(),'350');
  await d0.locator('.akitemm-modal-fechar').click();
  await page.getByRole('button',{name:'Produtos não publicados'}).click();
  page.once('dialog',d=>void d.accept());
  await d0.getByRole('button',{name:'Descartar este rascunho'}).click();
  await d0.getByText('Rascunho descartado.').waitFor();
  await d0.locator('.akitemm-modal-fechar').click();
  // Cadastro manual direto no quadradinho, com foto e cor no mesmo painel.
  const m=page.locator('#akitemmOperadorFotosReal');
  const criarProduto=async({slot,codigo,nome,cor})=>{
   if(process.env.AKITEMM_PC_PROVA==='1')await page.setViewportSize({width:1280,height:844});
   await page.locator('#catalogoLojaLoop [data-akitemm-slot="'+slot+'"]').click();
   await m.waitFor({state:'visible'});
   await m.getByRole('heading',{name:'Cadastrar produto · AKITEMM'}).waitFor();
   await conferirAcoesSemSobreposicao(page,'#akitemmOperadorFotosReal');
   // A ajuda deve mostrar exatamente ONDE corrigir, não só mensagem genérica.
   await m.getByRole('button',{name:'Salvar produto e colocar na vitrine'}).click();
   await m.locator('.akitemm-erros-cadastro:not([hidden])').waitFor();
   assert.equal(await m.getByRole('textbox',{name:'Nome do produto'})
    .getAttribute('aria-invalid'),'true');
   assert.equal(await m.getByLabel('Classificação comercial LOOP (não é cor física)').getAttribute('aria-invalid'),'true');
   await page.mouse.move(0,0);
   assert.equal(await m.getByRole('textbox',{name:'Nome do produto'}).evaluate(x=>getComputedStyle(x).outlineColor),'rgb(230, 189, 115)');
   await m.getByRole('textbox',{name:'Nome do produto'}).fill('A');
   assert.equal(await m.getByRole('textbox',{name:'Nome do produto'}).getAttribute('aria-invalid'),'true');
   await m.getByRole('button',{name:/Corrigir: Digite o nome do produto/}).click();
   assert.equal(await m.getByRole('textbox',{name:'Nome do produto'})
    .evaluate(x=>document.activeElement===x),true);
   await m.getByRole('textbox',{name:'Nome do produto'}).fill(nome);
   await m.getByRole('textbox',{name:'Nome do produto'}).evaluate(x=>{if(x.hasAttribute('aria-invalid'))throw Error('CAMPO_CORRIGIDO_CONTINUA_INVALIDO');});
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.equal(await m.locator('.akitemm-campo-pendente').first().evaluate(x=>getComputedStyle(x).animationName),'none');
   await page.emulateMedia({reducedMotion:'no-preference'});
   await m.locator('textarea').first().fill('Descrição de teste temporária');
   await m.getByLabel('Categoria (opcional)').fill('Calçados');
   await m.getByLabel('Marca (opcional)').fill('Marca própria');
   await m.getByLabel('Preço normal (R$)').fill('299,90');
   await m.getByLabel('Preço promocional (R$) — opcional').fill('350,00');
   await m.getByRole('button',{name:'Salvar produto e colocar na vitrine'}).click();
   assert.equal(await m.getByLabel('Preço promocional (R$) — opcional')
    .getAttribute('aria-invalid'),'true');
   await m.getByRole('button',{name:/Corrigir: O preço promocional precisa ser menor/}).click();
   assert.equal(await m.getByLabel('Preço promocional (R$) — opcional')
    .evaluate(x=>document.activeElement===x),true);
   await m.getByLabel('Preço promocional (R$) — opcional').fill('249,90');
   await m.getByLabel('Cor física do produto (escreva livremente)')
    .fill('Colorido, azul, preto e branco');
   await m.getByLabel('Quantidade disponível (opcional)').fill('12');
   if(slot!==1){
    await m.locator('textarea').first().fill('');
    for(const rotulo of ['Categoria (opcional)','Marca (opcional)',
     'Quantidade disponível (opcional)','Preço promocional (R$) — opcional'])
     await m.getByLabel(rotulo).fill('');
   }
   const codigoArea=m.locator('details').filter({hasText:'Código do produto'});
   await codigoArea.locator('summary').click();
   await codigoArea.locator('input').fill(codigo);
   await m.getByLabel('Classificação comercial LOOP (não é cor física)').selectOption(cor);
   // Sem nenhuma foto, o produto não publica; a validação não privilegia a posição 1.
   await m.getByRole('button',{name:'Salvar produto e colocar na vitrine'}).click();
   const slotFoto2=m.locator('.akitemm-midia-slot').nth(1);
   assert.equal(await m.locator('.akitemm-midia-slot').count(),10);
   assert.equal(await m.locator('.akitemm-midia-video input[type=file]').count(),1);
   assert.equal(await m.locator('.akitemm-midia-slot').first().locator('.akitemm-escolher-foto').evaluate(el=>el.childNodes[0].textContent),'＋ Foto 1');
   assert.equal(await slotFoto2.locator('.akitemm-escolher-foto').evaluate(el=>el.childNodes[0].textContent),'＋ Foto 2');
   assert.match(await m.locator('.akitemm-editor-status').textContent(),
    /Adicione pelo menos uma foto para publicar/);
   assert.doesNotMatch(await m.innerText(),/Foto de capa|capa obrigatória/i);
   assert.equal(await m.locator('.akitemm-recorte-opcional input[type=checkbox]').count(),0);
   const [seletorNativo]=await Promise.all([page.waitForEvent('filechooser'),slotFoto2.locator('input[type=file]').tap()]);
   await seletorNativo.setFiles({name:'imagem-prova.png',mimeType:'image/png',buffer:FOTO});
   await conferirAcoesSemSobreposicao(page,'#akitemmOperadorFotosReal');
   // Enquadramento automático; recorte só se o operador pedir.
   const corte=slotFoto2.getByRole('button',{name:'Ajustar corte da foto (opcional)'});
   await corte.waitFor({state:'visible'});
   assert.equal(await slotFoto2.locator('.akitemm-foto-ajustes').isHidden(),true);
   await corte.click();
   await slotFoto2.getByRole('button',{name:'Usar foto inteira'}).click();
   assert.equal(await slotFoto2.locator('.akitemm-foto-ajustes').isHidden(),true);
   if(slot===1){
    const adicional=m.locator('.akitemm-midia-slot').nth(2);
    await adicional.locator('input[type=file]').setInputFiles({name:'detalhe.png',mimeType:'image/png',buffer:FOTO});
    await adicional.locator('canvas:not([hidden])').waitFor({state:'visible'});
   }
   if(slot===1&&process.env.AKITEMM_VIDEO_PROVA){
    await m.locator('.akitemm-midia-video input[type=file]').setInputFiles(process.env.AKITEMM_VIDEO_PROVA);
    await page.waitForFunction(()=>{const v=document.querySelector('.akitemm-midia-video video');return v?.duration>0&&v.duration<=30;});
    await m.locator('.akitemm-midia-video video').evaluate(async v=>{v.muted=true;await v.play();v.pause();});
   }
   await m.getByRole('button',{name:'Salvar produto e colocar na vitrine'}).click();
   await m.getByText('Produto e foto salvos na posição ',{exact:false}).waitFor({
    timeout:15000
   }).catch(async e=>{
    const diag=await m.evaluate(d=>({
     status:d.querySelector('.akitemm-editor-status')?.textContent,
     pendencias:d.querySelector('.akitemm-erros-cadastro')?.textContent,
     titulo:d.querySelector('h2')?.textContent
    }));
    throw Error('CADASTRO_PRODUTO_NAO_CONFIRMADO '+JSON.stringify(diag)+
     ' '+e.message);
   });
   await m.locator('.akitemm-modal-fechar').click();
   await page.locator('#catalogoLojaLoop [data-produto-id="'+codigo+'"]')
    .waitFor({state:'visible'});
   if(process.env.AKITEMM_PC_PROVA==='1')await page.setViewportSize({width:390,height:844});
  };
  await criarProduto({slot:1,codigo:'primeiro-produto',
   nome:'Produto de ensaio de operador',cor:'VERDE'});
  if(process.env.AKITEMM_VIDEO_PROVA){
   const videoEstado=await page.evaluate(()=>fetch('/api/admin/catalogo-midia/produtos/primeiro-produto/video').then(r=>r.json()));
   assert.equal(videoEstado.arquivoAnexado,true);
   assert.ok(videoEstado.duracaoMs>0&&videoEstado.duracaoMs<=30000);
   const parcial=await page.evaluate(()=>fetch('/api/admin/catalogo-midia/produtos/primeiro-produto/video/arquivo',{headers:{Range:'bytes=0-99'}}).then(async r=>({status:r.status,bytes:(await r.arrayBuffer()).byteLength})));
   assert.deepEqual(parcial,{status:206,bytes:100});
  }
  const produto=catalogo.buscarProdutoAdministrativo({
   produtoId:'primeiro-produto'
  });
  const indicadoresOperador=page.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-indicadores-produto');
  await indicadoresOperador.waitFor({state:'visible'});
  assert.match(await indicadoresOperador.innerText(),/Vendidas 0/);
  assert.equal(await indicadoresOperador.locator('.akitemm-curtir-produto').count(),0,
   'Operador consulta o contador sem receber ação de curtida de Cliente');
  assert.equal(await indicadoresOperador.locator('.akitemm-contagem-curtidas').count(),1);
  assert.equal(produto.titulo,'Produto de ensaio de operador');
  assert.equal(produto.ativo,true);
  if(process.env.AKITEMM_PC_PROVA==='1')await page.setViewportSize({width:1280,height:844});
  assert.equal(midia.fotos.listar('primeiro-produto').fotos.length,2);
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[2,3]);
  // Exclusão individual permanece limitada ao Operador e à galeria autenticada.
  await midia.fotos.salvar({produtoId:'primeiro-produto',posicao:4,
   bytes:FOTO,mime:'image/png',revisaoEsperada:0});
  await page.evaluate(()=>window.dispatchEvent(new Event('akitemm:catalogo-atualizar')));
  await page.waitForTimeout(400);
  const cardOperador=page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]');
  await cardOperador.getByRole('button',{name:'Ver detalhes'}).click();
  const painelOperador=page.locator('#akitemmProdutoInlineConteudo');
  const controlesExcluir=painelOperador.locator('.akitemm-excluir-foto-produto');
  await page.waitForFunction(()=>document.querySelectorAll(
   '#akitemmProdutoInlineConteudo .akitemm-excluir-foto-produto').length===3);
  assert.equal(await controlesExcluir.count(),3);
  const seletorX=painelOperador.getByRole('button',{name:'Excluir foto 2 de Produto de ensaio de operador'});
  const botaoX=await seletorX.evaluate(el=>{const r=el.getBoundingClientRect(),p=getComputedStyle(el,'::before');return {alvo:{largura:r.width,altura:r.height},icone:{largura:parseFloat(p.width),altura:parseFloat(p.height)}}});
  assert.deepEqual(botaoX,{alvo:{largura:44,altura:44},icone:{largura:22,altura:22}},
   'o × deve ser visualmente pequeno, com alvo de toque acessível em computador e celular');
  page.once('dialog',dialog=>void dialog.dismiss());
  await painelOperador.getByRole('button',{name:'Excluir foto 3 de Produto de ensaio de operador'}).click();
  assert.equal(await controlesExcluir.count(),3,'cancelar confirmacao nao remove a foto');
  page.once('dialog',dialog=>void dialog.accept());
  await painelOperador.getByRole('button',{name:'Excluir foto 2 de Produto de ensaio de operador'}).click();
  await painelOperador.getByText('Foto removida do catálogo.').waitFor();
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[3,4]);
  assert.equal(await painelOperador.locator('.akitemm-detalhe-foto-principal').getAttribute('src'),
   '/api/loja/produtos/primeiro-produto/foto/3');
  assert.equal(catalogo.buscarProdutoAdministrativo({produtoId:'primeiro-produto'}).titulo,
   'Produto de ensaio de operador');
  assert.match(await painelOperador.innerText(),/R\$\s?299,90/);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .getByRole('button',{name:'Ver detalhes'}).click();
  const painelReaberto=page.locator('#akitemmProdutoInlineConteudo');
  await painelReaberto.locator('.akitemm-detalhe-foto-principal').waitFor();
  assert.equal(await painelReaberto.locator('.akitemm-detalhe-foto-principal').getAttribute('src'),
   '/api/loja/produtos/primeiro-produto/foto/3','a foto restante deve persistir após recarregar');
  assert.equal(await painelReaberto.locator('.akitemm-excluir-foto-produto').count(),2,
   'as duas fotos restantes persistem após recarregar');
  assert.equal(catalogo.buscarProdutoAdministrativo({produtoId:'primeiro-produto'}).titulo,
   'Produto de ensaio de operador');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .getByRole('button',{name:'Ver detalhes'}).click();
  const painelFinal=page.locator('#akitemmProdutoInlineConteudo');
  await painelFinal.locator('.akitemm-detalhe-foto-principal').waitFor();
  assert.equal(await painelFinal.locator('.akitemm-detalhe-foto-principal').getAttribute('src'),
   '/api/loja/produtos/primeiro-produto/foto/3');
  assert.equal(await painelFinal.locator('.akitemm-excluir-foto-produto').count(),2,
   'as duas fotos restantes estão disponíveis sem posição privilegiada');
  assert.match(await painelFinal.innerText(),/R\$\s?249,90/);
  assert.match(await painelFinal.innerText(),/Descrição de teste temporária/);
  await page.locator('#akitemmVoltarProdutos').click();
  const imagemOperador=page.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-imagem-produto img');
  await imagemOperador.scrollIntoViewIfNeeded();
  await imagemOperador.evaluate(img=>img.decode());
  const estadoInicialCarrossel=await page.evaluate(()=>{
   const card=document.querySelector('#catalogoLojaLoop [data-produto-id="primeiro-produto"]');
   const imagem=card.querySelector('.akitemm-imagem-produto img');
   const r=card.getBoundingClientRect(),ir=card.querySelector('.akitemm-imagem-produto').getBoundingClientRect();
   return {src:new URL(imagem.src).pathname,alt:imagem.alt,
    fotos:[...card.querySelectorAll('.akitemm-imagem-produto img')].length,
    video:card.querySelector('video'),
    cartao:{x:r.x,y:r.y,width:r.width,height:r.height},
    imagem:{x:ir.x,y:ir.y,width:ir.width,height:ir.height},
    texto:card.querySelector('.akitemm-dados-produto').innerText};
  });
  const fotosCarrossel=['/api/loja/produtos/primeiro-produto/foto/3',
   '/api/loja/produtos/primeiro-produto/foto/4'];
  assert.ok(fotosCarrossel.includes(estadoInicialCarrossel.src));
  assert.equal(estadoInicialCarrossel.fotos,1,'o cartão preserva um único elemento de imagem');
  assert.equal(estadoInicialCarrossel.video,null,'vídeo não entra no carrossel da vitrine');
  const indiceInicial=fotosCarrossel.indexOf(estadoInicialCarrossel.src);
  for(let i=1;i<=fotosCarrossel.length;i++){
   const esperado=fotosCarrossel[(indiceInicial+i)%fotosCarrossel.length];
   await page.waitForFunction(url=>{
    const img=document.querySelector('#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-imagem-produto img');
    return img&&new URL(img.src).pathname===url;
   },esperado,{timeout:6000});
  }
  const estadoFinalCarrossel=await page.evaluate(()=>{
   const card=document.querySelector('#catalogoLojaLoop [data-produto-id="primeiro-produto"]');
   const r=card.getBoundingClientRect(),ir=card.querySelector('.akitemm-imagem-produto').getBoundingClientRect();
   return {src:new URL(card.querySelector('.akitemm-imagem-produto img').src).pathname,
    cartao:{x:r.x,y:r.y,width:r.width,height:r.height},
    imagem:{x:ir.x,y:ir.y,width:ir.width,height:ir.height},
    texto:card.querySelector('.akitemm-dados-produto').innerText};
  });
  assert.equal(estadoFinalCarrossel.src,estadoInicialCarrossel.src,
   'o carrossel percorre todas as fotos e retorna à primeira em ordem');
  assert.deepEqual(estadoFinalCarrossel.cartao,estadoInicialCarrossel.cartao,
   'a movimentação das imagens não altera dimensões/posição do cartão');
  assert.deepEqual(estadoFinalCarrossel.imagem,estadoInicialCarrossel.imagem,
   'o espaço da imagem conserva dimensões e bordas do quadrinho');
  assert.equal(estadoFinalCarrossel.texto,estadoInicialCarrossel.texto,
   'preços, textos e botões permanecem inalterados durante o carrossel');
  fs.mkdirSync(path.join(process.cwd(),'artifacts'),{recursive:true});
  const sufixoTela=process.env.AKITEMM_PC_PROVA==='1'?'pc':'celular';
  await cardOperador.screenshot({path:path.join(process.cwd(),'artifacts',
   'etapa-8-carrossel-operador-'+sufixoTela+'.png')});
  // Mesmo tocando no quadrinho 18, o segundo produto vai para a posição 2.
  await criarProduto({slot:18,codigo:'segundo-produto',
   nome:'Segundo produto de ensaio',cor:'DOURADO'});
  const mapa=await page.evaluate(async()=>{
   const res=await fetch('/api/admin/catalogo-midia/slots',{
    credentials:'same-origin'
   });
   if(!res.ok)throw Error('MAPA_DO_OPERADOR_INDISPONIVEL');
   return res.json();
  });
  assert.equal(mapa.total,400);
  assert.deepEqual(mapa.slots.map(x=>x.produtoId),
   ['primeiro-produto','segundo-produto']);
  const antes=await page.evaluate(async()=>{
   const res=await fetch('/api/loja/catalogo',{credentials:'same-origin'});
   return res.json();
  });
  assert.equal(antes.produtos.length,2);
  assert.equal(antes.produtos[0].precoAnunciadoCentavos,24990);
  assert.equal(antes.produtos[0].precoOriginalAnunciadoCentavos,29990);
  assert.equal(antes.produtos[0].estoqueInformadoOperador,12);
  assert.equal(antes.produtos[0].precoCentavos,null);
  assert.equal(antes.produtos[0].compravel,false);
  assert.equal(antes.checkoutReal,false);
  assert.equal(antes.produtos[0].produtoId,'primeiro-produto');
  assert.equal(antes.produtos[1].produtoId,'segundo-produto');
  // No celular, segurar a alça e arrastar o segundo até o primeiro.
  const alca=page.locator(
   '#catalogoLojaLoop [data-produto-id="segundo-produto"] .akitemm-alca-arrastar'
  );
  await alca.waitFor({state:'visible'});
  // Na lista vertical os produtos ficam um abaixo do outro: centralizar
  // o primeiro cartão deixa ambos na viewport para o gesto CDP de toque.
  await page.evaluate(()=>{
   document.querySelector(
    '#catalogoLojaLoop [data-produto-id="primeiro-produto"]'
   )?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  });
  await page.waitForTimeout(100);
  const inicio=await alca.boundingBox();
  const destino=await page.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"]'
  ).boundingBox();
  assert.ok(inicio&&destino,'origem e alvo precisam estar na tela');
  console.log('GESTO_PRODUTO_POSICOES='+JSON.stringify({
   inicio,destino,viewport:await page.evaluate(()=>({
    largura:innerWidth,altura:innerHeight,
    elementoOrigem:document.elementFromPoint(
     document.querySelector('[data-produto-id="segundo-produto"] .akitemm-alca-arrastar')
      ?.getBoundingClientRect().left+22,
     document.querySelector('[data-produto-id="segundo-produto"] .akitemm-alca-arrastar')
      ?.getBoundingClientRect().top+22
    )?.className||null
   }))
  }));
  const cdps=await ctx.newCDPSession(page);
  const p1={x:inicio.x+inicio.width/2,y:inicio.y+inicio.height/2};
  const p2={x:destino.x+destino.width*0.35,
   y:destino.y+destino.height*0.30};
  await cdps.send('Input.dispatchTouchEvent',{
   type:'touchStart',touchPoints:[p1]
  });
  await new Promise(resolve=>setTimeout(resolve,260));
  for(let i=1;i<=5;i++){
   const fracao=i/5;
   await cdps.send('Input.dispatchTouchEvent',{
    type:'touchMove',touchPoints:[{
     x:p1.x+(p2.x-p1.x)*fracao,
     y:p1.y+(p2.y-p1.y)*fracao
    }]
   });
  }
  await cdps.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const descricaoArrasto=await page.evaluate(()=>({
   aviso:document.querySelector('.akitemm-arrasto-aviso')?.textContent,
   ordenacao:[...document.querySelectorAll(
    '#catalogoLojaLoop [data-produto-id]'
   )].map(x=>x.dataset.produtoId),
   alcas:document.querySelectorAll('.akitemm-alca-arrastar').length
  }));
  console.log('ARRASTE_TOUCH_DIAGNOSTICO='+JSON.stringify(descricaoArrasto));
  await page.getByText('Produto movido para o quadrinho 1.',{exact:false}).waitFor({
   timeout:12000
  });
  await page.waitForTimeout(750);
  const comparacaoOrdem=await page.evaluate(async()=>{
   const resposta=await fetch('/api/loja/catalogo',{cache:'no-store'});
   const api=await resposta.json();
   return {statusApi:resposta.status,
    api:api.produtos?.map(p=>({id:p.produtoId,ordem:p.posicaoVitrine})),
    dom:[...document.querySelectorAll('#catalogoLojaLoop [data-produto-id]')]
     .map(c=>({id:c.dataset.produtoId,ordem:c.dataset.akitemmOrdem})),
    botao:document.getElementById('atualizarCatalogoLoja')?.disabled,
    erro:document.getElementById('akitemmResultadoProdutos')?.textContent
   };
  });
  console.log('COMPARACAO_ORDEM='+JSON.stringify(comparacaoOrdem));
  console.log('ERROS_NAVEGADOR='+JSON.stringify(errosNavegador));
  await page.waitForFunction(()=>{
   const cards=[...document.querySelectorAll(
    '#catalogoLojaLoop [data-produto-id]'
   )].map(c=>c.dataset.produtoId);
   return cards[0]==='segundo-produto'&&cards[1]==='primeiro-produto';
  });
  assert.equal((await page.locator('#catalogoLojaLoop .akitemm-alca-arrastar')
   .count())>=2,true);
  const gravado=await page.evaluate(async()=>{
   const res=await fetch('/api/admin/catalogo-midia/slots',{
    credentials:'same-origin'
   });
   return (await res.json()).slots;
  });
  assert.deepEqual(gravado.map(x=>x.produtoId),
   ['segundo-produto','primeiro-produto']);
  // Correção manual: colocar o produto no quadrinho 18 vazio,
  // manter a ordem publicada e confirmar no banco real.
  const movimentoLivre=await page.evaluate(async()=>{
   const s=await fetch('/api/admin/comercial/sessao',{credentials:'same-origin'});
   const sessao=await s.json();
   const atual=await fetch('/api/admin/catalogo-midia/slots',{
    credentials:'same-origin'
   });
   const slots=(await atual.json()).slots;
   const produto=slots.find(x=>x.produtoId==='primeiro-produto');
   const res=await fetch('/api/admin/catalogo-midia/reordenar-vitrine',{
    method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json',
     'X-Loop-Admin-Csrf':sessao.csrfToken},
    body:JSON.stringify({produtoId:'primeiro-produto',
     novaPosicao:18,revisaoEsperada:produto.revisao})
   });
   return {status:res.status,corpo:await res.json()};
  });
  assert.equal(movimentoLivre.status,200);
  assert.equal(movimentoLivre.corpo.posicao,18);
  assert.equal(movimentoLivre.corpo.manual,true);
  await page.evaluate(()=>window.dispatchEvent(new Event('akitemm:catalogo-atualizar')));
  await page.waitForFunction(()=>document.querySelector(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"]'
  )?.dataset.akitemmOrdem==='18');
  const registrado=await page.evaluate(async()=>{
   const r=await fetch('/api/loja/catalogo',{cache:'no-store'});
   const dados=await r.json();
   return dados.produtos.map(p=>[p.produtoId,p.posicaoVitrine]);
  });
  assert.deepEqual(registrado,[['segundo-produto',1],['primeiro-produto',18]]);
  // Sem identidade de cliente, o operador não pode comprar.
  assert.equal(await page.locator('#registrarPedidoLoja').isDisabled(),true);
  const publicado=await page.evaluate(async()=>{
   const res=await fetch('/api/loja/catalogo',{credentials:'same-origin'});
   return res.json();
  });
  assert.equal(publicado.produtos.length,2);
  assert.equal(publicado.produtos[0].precoCentavos,null);
  assert.equal(publicado.produtos[0].compravel,false);
  assert.equal(publicado.checkoutReal,false);
  assert.deepEqual(publicado.produtos.find(p=>p.produtoId==='primeiro-produto')
   .fotos.map(f=>f.posicao),[3,4]);
  assert.deepEqual(publicado.produtos.find(p=>p.produtoId==='segundo-produto')
   .fotos.map(f=>f.posicao),[2]);
  assert.equal((await page.request.get(
   base+publicado.produtos[0].fotos[0].url,{
    ignoreHTTPSErrors:true
   })).status(),200);
  assert.equal(await page.locator('#registrarPedidoLoja').isDisabled(),true);

  // O formulário mantém edição/deleção das fotos sem privilegiar uma posição.
  await page.evaluate(()=>window.dispatchEvent(new Event('akitemm:catalogo-atualizar')));
  await page.waitForTimeout(250);
  await page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-alca-arrastar').click();
  const formularioEdicao=page.locator('#akitemmOperadorFotosReal');
  await formularioEdicao.getByRole('heading',{name:'Editar produto · AKITEMM'}).waitFor();
  const grupoFotos=formularioEdicao.locator('.akitemm-midia-grupo')
   .filter({hasText:'Fotos do produto'}).first();
  assert.match(await grupoFotos.innerText(),/Fotos do produto/);
  const slotsFotos=grupoFotos.locator('.akitemm-midia-slot');
  assert.equal(await slotsFotos.count(),10,'o formulário preserva os dez espaços de foto');
  const slotFoto3=grupoFotos.locator('.akitemm-midia-slot[data-posicao="3"]');
  const excluirFoto3=slotFoto3.locator('.akitemm-excluir-foto-formulario');
  await excluirFoto3.waitFor({state:'visible'});
  assert.equal(await grupoFotos.locator('.akitemm-excluir-foto-formulario').count(),10,
   'os dez espaços têm um controle individual, oculto até receber foto');
  assert.equal(await grupoFotos.locator('.akitemm-excluir-foto-formulario:visible').count(),2,
   'as duas fotos cadastradas mostram seus próprios ×');
  const geometriaX=await excluirFoto3.evaluate(el=>{
   const b=el.getBoundingClientRect(),i=el.closest('.akitemm-foto-salva')
    .querySelector('img').getBoundingClientRect();
   return {alvo:{largura:b.width,altura:b.height},dentroFoto:
    b.left>=i.left&&b.top>=i.top&&b.right<=i.right+1&&b.bottom<=i.bottom+1,
    posicao:getComputedStyle(el).position};
  });
  assert.deepEqual(geometriaX,{alvo:{largura:44,altura:44},dentroFoto:true,posicao:'absolute'},
   'o × fica no canto da imagem e mantém alvo acessível no computador/celular');
  fs.mkdirSync(path.join(process.cwd(),'artifacts'),{recursive:true});
  const nomeCaptura=process.env.AKITEMM_PC_PROVA==='1'?
   'etapa-7-formulario-fotos-pc.png':'etapa-7-formulario-fotos-celular.png';
  await formularioEdicao.screenshot({path:path.join(process.cwd(),'artifacts',nomeCaptura)});
  page.once('dialog',dialog=>void dialog.dismiss());
  await excluirFoto3.click();
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[3,4],
   'cancelar a confirmação não altera a galeria cadastrada');
  page.once('dialog',dialog=>void dialog.accept());
  await excluirFoto3.click();
  await slotFoto3.locator('.akitemm-foto-salva img').waitFor({state:'hidden'});
  await slotFoto3.getByText('Foto 3 removida do catálogo.').waitFor();
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[4]);
  assert.equal(await grupoFotos.locator('.akitemm-excluir-foto-formulario:visible').count(),1,
   'a edição remove somente o X da imagem apagada e mantém o da foto restante');
  const catalogoAposExclusao=await page.evaluate(async()=>fetch('/api/loja/catalogo',{
   credentials:'same-origin',cache:'no-store'}).then(r=>r.json()));
  assert.deepEqual(catalogoAposExclusao.produtos.find(x=>x.produtoId==='primeiro-produto')
   .fotos.map(x=>x.posicao),[4],
   'o catálogo oficial mantém a foto restante em qualquer posição');
  await formularioEdicao.getByRole('button',{name:'Salvar foto e publicar na vitrine'}).click();
  await formularioEdicao.locator('.akitemm-editor-status')
   .filter({hasText:'Foto gravada. Produto disponível na vitrine'}).waitFor();
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[4],
   'a publicação continua válida com uma foto fora da posição 1');
  const slotFoto2Edicao=grupoFotos.locator('.akitemm-midia-slot[data-posicao="2"]');
  const slotFoto4Edicao=grupoFotos.locator('.akitemm-midia-slot[data-posicao="4"]');
  await slotFoto2Edicao.locator('input[type=file]').setInputFiles({
   name:'nova-foto-2.png',mimeType:'image/png',buffer:FOTO
  });
  await slotFoto2Edicao.locator('canvas:not([hidden])').waitFor({state:'visible'});
  await slotFoto4Edicao.locator('input[type=file]').setInputFiles({
   name:'substituta-foto-4.png',mimeType:'image/png',buffer:FOTO
  });
  await slotFoto4Edicao.locator('canvas:not([hidden])').waitFor({state:'visible'});
  await formularioEdicao.getByRole('button',{name:'Salvar foto e publicar na vitrine'}).click();
  await formularioEdicao.locator('.akitemm-editor-status')
   .filter({hasText:'Foto gravada. Produto disponível na vitrine'}).waitFor();
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[2,4],
   'adicionar e substituir fotos continua funcionando em qualquer quadrinho');
  assert.equal(midia.fotos.listar('primeiro-produto').fotos.find(f=>f.posicao===4).versao,2,
   'a troca da foto conserva o histórico versionado da vaga');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-alca-arrastar').click();
  const formularioReaberto=page.locator('#akitemmOperadorFotosReal');
  await formularioReaberto.getByRole('heading',{name:'Editar produto · AKITEMM'}).waitFor();
  await formularioReaberto.locator('.akitemm-excluir-foto-formulario:visible').first()
   .waitFor({state:'visible'});
  assert.equal(await formularioReaberto.locator('.akitemm-excluir-foto-formulario:visible').count(),2,
   'as fotos e os controles de edição persistem após recarregar');
  assert.deepEqual(midia.fotos.listar('primeiro-produto').fotos.map(f=>f.posicao),[2,4]);
  assert.equal(midia.fotos.listar('primeiro-produto').fotos.find(f=>f.posicao===4).versao,2);
  await formularioReaberto.getByRole('button',{name:'Fechar'}).click();
  const fotoOperadorPersistida=await imagemOperador.evaluate(async img=>{
   await img.decode();
   return {url:new URL(img.src).pathname,
    largura:img.naturalWidth,altura:img.naturalHeight};
  });
  assert.ok(['/api/loja/produtos/primeiro-produto/foto/2',
   '/api/loja/produtos/primeiro-produto/foto/4'].includes(fotoOperadorPersistida.url));

  // Visitante usa a MESMA vitrine real criada pelo operador,
  // mas não recebe controles de administração nem consegue editar.
  const viewportEtapa7=process.env.AKITEMM_PC_PROVA==='1'?1280:390;
  const mobileEtapa7=process.env.AKITEMM_PC_PROVA!=='1';
  const ctxCliente=await browser.newContext({
   ignoreHTTPSErrors:true,viewport:{width:viewportEtapa7,height:844},
   deviceScaleFactor:1,isMobile:mobileEtapa7,hasTouch:mobileEtapa7
  });
  const cliente=await ctxCliente.newPage();
  cliente.setDefaultTimeout(12000);
  await cliente.goto(base+'/loja',{waitUntil:'domcontentloaded'});
  await cliente.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .waitFor({state:'visible'});
  assert.equal(await cliente.locator('.akitemm-alca-arrastar').count(),0);
  assert.equal(await cliente.locator('#catalogoLojaLoop .akitemm-slot-vazio').count(),18);
  assert.equal(await cliente.locator('#akitemmAbasProdutos button').count(),10);
  assert.equal(await cliente.locator('#akitemmCarregarMais').isHidden(),false);
  assert.equal(await cliente.locator('#catalogoLojaLoop').getAttribute('data-perfil-vitrine'),'cliente');
  assert.equal(await cliente.locator('#catalogoLojaLoop .ak-faixa-horizontal').first().evaluate(el=>getComputedStyle(el).flexDirection),'row');
  assert.equal(await cliente.locator('#catalogoLojaLoop [data-produto-id]').count(),2);
  const cards=cliente.locator('#catalogoLojaLoop [data-produto-id]');
  assert.equal(await cards.first().getAttribute('data-produto-id'),'segundo-produto');
  const fotoUnica=cliente.locator('#catalogoLojaLoop [data-produto-id="segundo-produto"] .akitemm-imagem-produto img');
  const urlFotoUnica=await fotoUnica.evaluate(img=>new URL(img.src).pathname);
  await cliente.waitForTimeout(4000);
  assert.equal(await fotoUnica.evaluate(img=>new URL(img.src).pathname),urlFotoUnica,
   'um produto com uma foto permanece fixo no cartão');
  const produtoCliente=cliente.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"]');
  await produtoCliente.scrollIntoViewIfNeeded();
  assert.match(await produtoCliente.innerText(),/R\$\s?249,90/);
  const fotoCliente=await produtoCliente.locator('.akitemm-imagem-produto img')
   .evaluate(async img=>{
    await img.decode();
    return {url:new URL(img.src).pathname,
     largura:img.naturalWidth,altura:img.naturalHeight};
   });
  assert.ok(['/api/loja/produtos/primeiro-produto/foto/2',
   '/api/loja/produtos/primeiro-produto/foto/4'].includes(fotoCliente.url),
   'cliente exibe uma das mesmas fotos cadastradas no catálogo oficial');
  assert.ok(fotoCliente.largura>0&&fotoCliente.altura>0,
   'a foto publicada carrega na vitrine do cliente');
  const antesCarrosselCliente=await produtoCliente.evaluate(card=>({
   src:new URL(card.querySelector('.akitemm-imagem-produto img').src).pathname,
   rect:(()=>{const r=card.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})(),
   imagem:(()=>{const r=card.querySelector('.akitemm-imagem-produto').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})(),
   texto:card.querySelector('.akitemm-dados-produto').innerText
  }));
  await produtoCliente.screenshot({path:path.join(process.cwd(),'artifacts',
   'etapa-8-carrossel-cliente-'+sufixoTela+'.png')});
  await cliente.waitForFunction(([id,atual])=>{
   const img=document.querySelector('#catalogoLojaLoop [data-produto-id="'+id+'"] .akitemm-imagem-produto img');
   return img&&new URL(img.src).pathname!==atual;
  },['primeiro-produto',antesCarrosselCliente.src],{timeout:6000});
  await cliente.waitForFunction(([id,inicial])=>{
   const img=document.querySelector('#catalogoLojaLoop [data-produto-id="'+id+'"] .akitemm-imagem-produto img');
   return img&&new URL(img.src).pathname===inicial;
  },['primeiro-produto',antesCarrosselCliente.src],{timeout:6000});
  const depoisCarrosselCliente=await produtoCliente.evaluate(card=>({
   src:new URL(card.querySelector('.akitemm-imagem-produto img').src).pathname,
   rect:(()=>{const r=card.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})(),
   imagem:(()=>{const r=card.querySelector('.akitemm-imagem-produto').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})(),
   texto:card.querySelector('.akitemm-dados-produto').innerText
  }));
  assert.deepEqual(depoisCarrosselCliente,antesCarrosselCliente,
   'o Cliente percorre a galeria e retorna à mesma imagem sem mover cartão, textos ou preços');
  await produtoCliente.locator('.akitemm-imagem-produto').click();
  await cliente.locator('#akitemmVisualizacaoProduto h2')
   .filter({hasText:'Produto de ensaio de operador'}).waitFor();
  assert.match(await cliente.locator('#akitemmProdutoInlineConteudo').innerText(),
   /R\$\s?299,90/);
  assert.match(await cliente.locator('#akitemmProdutoInlineConteudo').innerText(),
   /R\$\s?249,90/);
  await cliente.locator('#akitemmProdutoInlineConteudo .akitemm-detalhe-foto-principal')
   .waitFor({state:'visible'});
  assert.equal(await cliente.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"] video').count(),0,
   'o vídeo de apresentação não aparece no carrossel automático');
  assert.equal(await cliente.locator('#akitemmProdutoInlineConteudo .akitemm-excluir-foto-produto').count(),0,
   'visitante nao recebe controle de exclusao');
  assert.equal(await cliente.locator('#akitemmOperadorFotosReal .akitemm-excluir-foto-formulario').count(),0,
   'cliente não recebe controle de exclusão no formulário do Operador');
  assert.equal(await cliente.evaluate(()=>fetch(
   '/api/admin/catalogo-midia/produtos/primeiro-produto/fotos/2',{
    method:'DELETE',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revisaoEsperada:1})
   }).then(r=>r.status)),401,'visitante nao pode excluir pela API');
  await cliente.locator('#akitemmProdutoInlineConteudo .akitemm-detalhe-avaliacoes')
   .filter({hasText:'Ainda não há avaliações de compras verificadas.'}).waitFor();
  if(process.env.AKITEMM_VIDEO_PROVA){
   const v=cliente.locator('#akitemmProdutoInlineConteudo video');
   await v.waitFor({state:'visible'});
   assert.equal(await v.evaluate(el=>el.autoplay),false);
   assert.equal(await v.evaluate(el=>el.paused),true,
    'o vídeo permanece parado até ação explícita do cliente');
   assert.equal(await cliente.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"] video').count(),0);
   await v.evaluate(async el=>{el.muted=true;await el.play();el.pause();});
   console.log('VIDEO_MP4_VALIDADO: SELECAO -> PREVIA -> UPLOAD -> SQLITE -> RANGE_206 -> REPRODUCAO_CLIENTE');
  }
  await cliente.locator('#akitemmVoltarProdutos').click();
  await cliente.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .waitFor({state:'visible'});
  assert.equal(await cliente.locator('#akitemmVisualizacaoProduto').isHidden(),true);
  const proibido=await cliente.evaluate(()=>fetch(
   '/api/admin/catalogo-midia/produtos/primeiro-produto/anuncio',
   {credentials:'same-origin'}
  ).then(r=>r.status));
  assert.equal(proibido,401);
  const detalhes=await cliente.evaluate(()=>fetch(
   '/api/loja/produtos/primeiro-produto/avaliacoes'
  ).then(r=>r.json()));
  assert.equal(detalhes.total,0);
  assert.equal(detalhes.origem,'COMPRAS_VERIFICADAS');
  await ctxCliente.close();
  const docsCliente=contas.documentos();
  const titularCliente=await contas.cadastrar({nome:'Cliente de Ensaio',nick:'ClienteTeste',
   email:'cliente-etapa7@example.invalid',senha:'ClienteEtapa7SenhaSegura2026!',
   aceiteTermos:true,aceitePrivacidade:true,versaoTermos:docsCliente.termos.versao,
   hashTermos:docsCliente.termos.hash,versaoPrivacidade:docsCliente.privacidade.versao,
   hashPrivacidade:docsCliente.privacidade.hash});
  const sessaoCliente=await contas.entrar({nick:'ClienteTeste',
   senha:'ClienteEtapa7SenhaSegura2026!'});
  const ctxAutenticado=await browser.newContext({ignoreHTTPSErrors:true,
   viewport:{width:viewportEtapa7,height:844},deviceScaleFactor:1,
   isMobile:mobileEtapa7,hasTouch:mobileEtapa7});
  await ctxAutenticado.addCookies([{name:COOKIE,value:sessaoCliente.token,url:base,
   httpOnly:true,secure:true,sameSite:'Strict'}]);
  const clienteAutenticado=await ctxAutenticado.newPage();
  await clienteAutenticado.goto(base+'/loja',{waitUntil:'domcontentloaded'});
  const indicadoresCliente=clienteAutenticado.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-indicadores-produto');
  await indicadoresCliente.waitFor({state:'visible'});
  assert.match(await indicadoresCliente.innerText(),/Vendidas 0/);
  const botaoCurtir=indicadoresCliente.locator('.akitemm-curtir-produto');
  await botaoCurtir.waitFor({state:'visible'});
  assert.equal(await botaoCurtir.getAttribute('aria-pressed'),'false');
  assert.match(await botaoCurtir.innerText(),/♡ 0/);
  await botaoCurtir.click();
  await clienteAutenticado.waitForFunction(()=>{
   const b=document.querySelector('#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-curtir-produto');
   return b?.getAttribute('aria-pressed')==='true'&&b.textContent.includes('1');
  });
  await clienteAutenticado.reload({waitUntil:'domcontentloaded'});
  const likePersistido=clienteAutenticado.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-curtir-produto');
  await likePersistido.waitFor({state:'visible'});
  assert.equal(await likePersistido.getAttribute('aria-pressed'),'true',
   'a curtida do titular persiste após recarregar a vitrine');
  assert.match(await likePersistido.innerText(),/♥ 1/);
  await likePersistido.click();
  await clienteAutenticado.waitForFunction(()=>{
   const b=document.querySelector('#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-curtir-produto');
   return b?.getAttribute('aria-pressed')==='false'&&b.textContent.includes('0');
  });
  await clienteAutenticado.reload({waitUntil:'domcontentloaded'});
  const unlikePersistido=clienteAutenticado.locator(
   '#catalogoLojaLoop [data-produto-id="primeiro-produto"] .akitemm-curtir-produto');
  await unlikePersistido.waitFor({state:'visible'});
  assert.equal(await unlikePersistido.getAttribute('aria-pressed'),'false',
   'a descurtida também persiste após recarregar');
  await clienteAutenticado.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .getByRole('button',{name:'Ver detalhes'}).click();
  await clienteAutenticado.locator('#akitemmProdutoInlineConteudo .akitemm-detalhe-foto-principal')
   .waitFor({state:'visible'});
  assert.equal(await clienteAutenticado.locator(
   '#akitemmProdutoInlineConteudo .akitemm-excluir-foto-produto').count(),0,
   'cliente autenticado nao recebe controle de exclusao');
  assert.equal(await clienteAutenticado.evaluate(()=>fetch(
   '/api/admin/catalogo-midia/produtos/primeiro-produto/fotos/2',{
    method:'DELETE',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revisaoEsperada:1})
   }).then(r=>r.status)),401,'cliente autenticado nao pode excluir pela API');
  await ctxAutenticado.close();
  // A exclusao de uma foto secundaria tambem deixa as outras intactas.
  await page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .getByRole('button',{name:'Ver detalhes'}).click();
  const painelSecundaria=page.locator('#akitemmProdutoInlineConteudo');
  await painelSecundaria.locator('.akitemm-excluir-foto-produto').first().waitFor();
  const controlesFotoSecundaria=painelSecundaria.locator('.akitemm-excluir-foto-produto');
  assert.equal(await controlesFotoSecundaria.count(),2,
   'as imagens restantes continuam com controle individual');
  const fotosAntesExclusaoSecundaria=midia.fotos.listar('primeiro-produto').fotos
   .map(f=>f.posicao);
  const controleFotoSecundaria=controlesFotoSecundaria.last();
  const posicaoExcluida=Number((await controleFotoSecundaria.getAttribute('aria-label'))
   .match(/foto\s+(\d+)/i)?.[1]);
  assert.ok(fotosAntesExclusaoSecundaria.includes(posicaoExcluida));
  page.once('dialog',dialog=>void dialog.accept());
  await controleFotoSecundaria.click();
  await painelSecundaria.getByText('Foto removida do catálogo.').waitFor();
  const fotosDepoisExclusaoSecundaria=midia.fotos.listar('primeiro-produto').fotos
   .map(f=>f.posicao);
  assert.deepEqual(fotosDepoisExclusaoSecundaria,
   fotosAntesExclusaoSecundaria.filter(posicao=>posicao!==posicaoExcluida));
  assert.equal(fotosDepoisExclusaoSecundaria.length,1);
  assert.match(await painelSecundaria.innerText(),/R\$\s?249,90/);
  assert.match(await painelSecundaria.innerText(),/Descrição de teste temporária/);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#catalogoLojaLoop [data-produto-id="primeiro-produto"]')
   .getByRole('button',{name:'Ver detalhes'}).click();
  const painelPersistido=page.locator('#akitemmProdutoInlineConteudo');
  await painelPersistido.locator('.akitemm-detalhe-foto-principal').waitFor();
  assert.equal(await painelPersistido.locator('.akitemm-detalhe-foto-principal').getAttribute('src'),
   '/api/loja/produtos/primeiro-produto/foto/'+fotosDepoisExclusaoSecundaria[0]);
  assert.equal(await painelPersistido.locator('.akitemm-excluir-foto-produto').count(),1);
  assert.equal(banco.prepare('PRAGMA quick_check').get().quick_check,'ok');
  console.log('ETAPA_7_VALIDADA: exclusao autenticada individual, confirmacao, persistencia, visitante/cliente sem controle nem API; CADASTRO -> FOTO -> SQLITE isolado');
 }finally{
  if(browser)await browser.close();
  if(server)await new Promise(ok=>server.close(ok));
  if(midia)midia.fechar();
  banco.close();
  fs.rmSync(pasta,{recursive:true,force:true});
 }
}
principal().catch(e=>{
 console.error('FALHA_OPERADOR_ZERO_PRODUTOS: '+(e?.stack||String(e)));
 process.exitCode=1;
});
