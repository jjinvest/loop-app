'use strict';
// Navegador REAL (Chromium PC/celular) sobre a interface aprovada.
// Identidade criada com dados ficticios e mesma sessao no Escritorio/AKITEMM.
// Nao usa banco de laboratorio, checkout, webhook, bancos nem Pix.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const https=require('node:https');
const {execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {randomBytes}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {chromium}=require('playwright');
const {documentoParticipacao}=require('../src/producao/regulamento-participacao-loop-v1');
const {gerarPngTeste}=require('./fixtures/gerar-png-teste');
const {MotorLoopIntegradoSQLite}=require('../src/producao/motor-loop-integrado-sqlite');
const {OperacaoCatracaAdminSQLite}=require('../src/producao/operacao-catraca-admin-sqlite');
const {SessaoAdminComercialSQLite,COOKIE_ADMIN}=
 require('../src/producao/sessao-admin-comercial-sqlite');
const {CatalogoMultiDistribuidoresSQLite}=
 require('../src/producao/catalogo-multidistribuidores-sqlite');
const {ControleEconomicoLojaSQLite}=
 require('../src/producao/controle-economico-loja-sqlite');
const {AuditoriaOperacionalSQLite}=
 require('../src/producao/auditoria-operacional-sqlite');
const {ManutencaoComercialSQLite}=
 require('../src/producao/manutencao-comercial-sqlite');
const {IdentidadeClienteLoopReal,COOKIE}=
 require('../src/producao/identidade-cliente-loop-sqlite');
const {criarAppIdentidadeLoop}=
 require('../src/producao/servidor-identidade-loop');
const {PedidosComerciaisSQLite}=
 require('../src/producao/pedidos-comerciais-sqlite');
const {PreflightCapacidadeCheckoutSQLite}=
 require('../src/producao/preflight-capacidade-checkout-sqlite');
const {ClassificacaoComercialLoopSQLite}=
 require('../src/producao/classificacao-comercial-loop-sqlite');
const {EventosComerciaisLoopSQLite}=
 require('../src/producao/eventos-comerciais-loop-sqlite');
const {PromocaoPedidoMotorEnsaioSQLite}=
 require('../src/producao/promocao-pedido-motor-ensaio-sqlite');
const {PromocaoLotesEnsaioSQLite}=
 require('../src/producao/promocao-lotes-ensaio-sqlite');
const {SincronizadorComercialLoopEnsaioSQLite}=
 require('../src/producao/sincronizador-comercial-loop-ensaio-sqlite');
const {RecuperacaoReservasCheckoutSQLite}=
 require('../src/producao/recuperacao-reservas-checkout-sqlite');
const {criarLeituraComercialSegura}=
 require('../src/producao/montar-comercial-sem-homologacao');
const {TesourariaModularEnsaioSQLite}=
 require('../src/producao/tesouraria-modular-ensaio-sqlite');

const TEXTO='Termos para uma conta de teste de navegação da Loja AKITEMM e do '+
 'Escritório LOOP: os dados deste ensaio são fictícios, os recursos de compras '+
 'e benefícios financeiros reais não estão habilitados, e nenhuma posição real '+
 'nem transferência bancária será realizada. Não é contrato de produção.';
async function conferirLayoutReal(page,secao,{mobile=false}={}){
 const original=page.viewportSize();
 for(const largura of mobile?[320,360,390,412]:[768,1024,1440]){
  await page.setViewportSize({width:largura,height:844});
  const m=await page.evaluate(()=>({
   viewport:innerWidth,html:document.documentElement.scrollWidth,
   corpo:document.body.scrollWidth
  }));
  assert.ok(m.html<=m.viewport+1&&m.corpo<=m.viewport+1,
   'Tela real '+secao+' em '+largura+'px possui corte horizontal: '+
   JSON.stringify(m));
 }
 await page.setViewportSize(original);
}
async function conferirCheckboxAceiteElegivel(page){
 const fonte=fs.readFileSync(path.join(__dirname,
  '../src/producao/interface-aprovada-contas.js'),'utf8');
 const inicio=fonte.indexOf(' function renderizarAceiteAzulEnsaio(');
 const fim=fonte.indexOf('\n\n\n // Minuta independente',inicio);
 assert.ok(inicio>=0&&fim>inicio,'renderer do aceite elegível localizado');
 const resultado=await page.evaluate(async fonteRenderer=>{
  const raiz=document.createElement('div');
  raiz.setAttribute('data-teste-checkbox-aceite','');
  document.body.append(raiz);
  let posts=0;
  const doc={financeiroReal:false,termos:{versao:'LOOP-TESTE-1',
   hash:'a'.repeat(64),texto:'Termos elegíveis para teste isolado. '.repeat(8)}};
  const factory=new Function('document','modoOperadorAtual','requisitar',
   'csrf','carregarMotor','codigos','fetch',fonteRenderer+
   '; return renderizarAceiteAzulEnsaio;');
  const render=factory(document,false,async()=>doc,'csrf-teste',async()=>{}, {},
   async()=>{posts++;return {ok:true,json:async()=>({})};});
  render(raiz,{numero:999});
  const checkbox=raiz.querySelector('input[type=checkbox]');
  for(let i=0;i<20&&raiz.querySelector('button[type=submit]')?.disabled;i++)
   await new Promise(resolve=>setTimeout(resolve,0));
  const habilitado=checkbox&&!checkbox.disabled&&
   !raiz.querySelector('button[type=submit]').disabled;
  checkbox?.click();const marcado=checkbox?.checked===true;
  checkbox?.click();const desmarcado=checkbox?.checked===false;
  raiz.remove();
  return {habilitado,marcado,desmarcado,posts};
 },fonte.slice(inicio,fim));
 assert.deepEqual(resultado,{habilitado:true,marcado:true,desmarcado:true,posts:0},
  'o aceite elegível marca/desmarca sem submeter nem alterar dados');
}
async function conferirFiltrosAkitemmResponsivos(page){
 const tamanho=page.viewportSize();
 try{
  for(const largura of [320,390,600,820,1280,1440]){
   await page.setViewportSize({width:largura,height:844});
   const info=await page.evaluate(()=>{
    const regiao=document.querySelector('.akitemm-busca-filtros');
    const legenda=regiao?.querySelector('.akitemm-legenda-cores');
    const seletores=['#akitemmFiltroTodos','.akitemm-busca','#akitemmFiltroOfertas'];
    const cores=['CINZA','VERDE','DOURADO','ROXO'];
    const medir=el=>{
     const r=el.getBoundingClientRect();
     return {x:r.left,y:r.top,right:r.right,bottom:r.bottom,width:r.width};
    };
    return {
     container:medir(regiao),legenda:medir(legenda),
     topo:seletores.map(x=>medir(regiao.querySelector(x))),
     cores:cores.map(c=>medir(regiao.querySelector('[data-akitemm-cor="'+c+'"]'))),
     documento:document.documentElement.scrollWidth,
     viewport:innerWidth
    };
   });
   const {container,legenda,topo,cores}=info;
   assert.ok(info.documento<=info.viewport+1,
    'Filtros da AKITEMM cortam a tela em '+largura+'px');
   assert.ok(legenda.width>container.width*.95,
    'Legenda deve usar toda a largura em '+largura+'px');
   for(const r of [...topo,...cores]){
    assert.ok(r.width>40&&r.x>=container.x-2&&r.right<=container.right+2,
     'Filtro fora da moldura em '+largura+'px: '+JSON.stringify(r));
   }
   if(largura>800){
    assert.ok(cores.every(c=>Math.abs(c.y-cores[0].y)<2),
     'CINZA VERDE DOURADO ROXO precisam estar lado a lado no PC');
    for(let k=1;k<4;k++)assert.ok(cores[k].x>cores[k-1].right-2,
     'A ordem das cores não pode ser trocada nem sobreposta');
    assert.ok(topo.every(t=>Math.abs(t.y-topo[0].y)<2),
     'Todos, Busca e Ofertas na mesma fileira do PC');
   }else{
    assert.ok(Math.abs(cores[1].y-cores[0].y)<2&&
     Math.abs(cores[3].y-cores[2].y)<2&&
     cores[2].y>cores[0].bottom-2,
     'No celular/tablet, cores em duas colunas sem sobreposição');
   }
   if(largura<=450){
    assert.ok(Math.abs(topo[0].y-topo[2].y)<2,
     'Todos e Ofertas na primeira linha do celular');
    assert.ok(topo[1].y>topo[0].bottom-2,
     'Busca ocupa a segunda linha inteira no celular');
   }
  }
 }finally{await page.setViewportSize(tamanho);}
}

async function validarFinanceiroIndividual(){
 const fixture=JSON.parse(process.env.LOOP_FINANCEIRO_FIXTURE_JSON||'null');
 if(!fixture||!Number.isSafeInteger(fixture.geracao)||!Array.isArray(fixture.participantes)||
    fixture.participantes.length!==100||!Array.isArray(fixture.lancamentos)||
    fixture.lancamentos.length!==299)throw Error('FIXTURE_FINANCEIRA_INVALIDA');
 const {BancadaModulosLoopSQLite,chaveTitularConferencia}=
  require('../src/producao/bancada-modulos-loop-sqlite');
 const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'loop-financeiro-browser-'));
 const segredo={chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32)};
 const senha='SenhaFinanceiroEnsaio2026!';
 const nicks=fixture.participantes.map((_,i)=>'Teste'+String.fromCharCode(65+Math.floor(i/26),65+i%26));
 const abrirContas=()=>new IdentidadeClienteLoopReal({
  banco:new DatabaseSync(path.join(pasta,'contas.sqlite')),...segredo,
  termos:{versao:'LOOP-TERMO-2026',texto:TEXTO},
  privacidade:{versao:'LOOP-PRIVACIDADE-2026',texto:TEXTO},enviarEmail:async()=>true
 });
 const abrirConferencia=()=>new BancadaModulosLoopSQLite({
  banco:new DatabaseSync(path.join(pasta,'conferencia.sqlite')),
  consultarAgenda:()=>({modo:'MANUAL',janelaInicio:'09:00',janelaFim:'18:00',metaCentrosDia:0})
 });
 let contas,bancada,server,browser;
 try{
  contas=abrirContas();bancada=abrirConferencia();
  const docs=contas.documentos(),titulares=[];
  for(const [i,p] of fixture.participantes.entries()){
   if(typeof p.participante!=='string'||!/^participante-teste-[1-9][0-9]*$/.test(p.participante)||
      !Number.isSafeInteger(p.posicao)||p.posicao<1||p.posicao>1000||
      !Number.isSafeInteger(p.bonusCentavos)||p.bonusCentavos<0||
      !Number.isSafeInteger(p.participacaoCentavos)||p.participacaoCentavos<0||
      i&&fixture.participantes.slice(0,i).some(x=>x.participante===p.participante||x.posicao===p.posicao))
    throw Error('FIXTURE_PARTICIPANTE_INVALIDO');
   const novo=await contas.cadastrar({nome:'Participante de Ensaio',nick:nicks[i],
    email:nicks[i].toLowerCase()+'@example.invalid',senha,aceiteTermos:true,aceitePrivacidade:true,
    versaoTermos:docs.termos.versao,hashTermos:docs.termos.hash,
    versaoPrivacidade:docs.privacidade.versao,hashPrivacidade:docs.privacidade.hash});
   contas.banco.prepare('UPDATE loop_real_contas SET email_confirmado_em=? WHERE id=?')
    .run(Date.now(),novo.titularId);
   titulares.push(novo.titularId);
  }
  const geracao=fixture.geracao,porPosicao=new Map(
   fixture.participantes.map(p=>[p.posicao,p.participante]));
  const sim=bancada._novo(),maxPosicao=Math.max(...fixture.participantes.map(p=>p.posicao));
  for(let posicao=1;posicao<=maxPosicao;posicao++){
   const participante=porPosicao.get(posicao)||'participante-teste-sem-credito-'+posicao;
   sim.registrarPosicaoSimulada({nome:'P'+String(posicao).padStart(3,'0'),
    participanteId:participante,vendaId:'lote-fixture-'+geracao+'-'+posicao});
  }
  bancada.db.prepare('UPDATE loop_teste_modulos_estado SET snapshot=?,geracao=? WHERE modulo=?')
   .run(JSON.stringify(sim.exportarSnapshot()),geracao,'CATRACA');
  bancada.db.prepare('INSERT INTO loop_teste_fluxo_lotes VALUES(?,?)').run(geracao,Date.now());
  const receber=bancada.db.prepare('INSERT INTO loop_teste_fluxo_recebimentos VALUES(?,?,?,?,?,?)');
  for(const [i,p] of fixture.participantes.entries())
   receber.run(geracao,p.posicao,'lote-fixture-'+geracao+'-'+p.posicao,25000,
    Date.now()-i,'CONFIRMADA');
  const participantes=new Map(fixture.participantes.map((p,i)=>[p.participante,{...p,i}]));
  const refs=new Set(),posPorParticipante=new Set();
  let bonusCount=0,participacaoCount=0;
  for(const l of fixture.lancamentos){
   const p=participantes.get(l.participante);
   if(!p||p.posicao!==l.posicao||!/^(?:pdf-teste-[1-9][0-9]*-[1-9][0-9]*|indicacao-[1-9][0-9]*-[1-9][0-9]*)$/.test(l.referencia)||
      refs.has(l.referencia)||!Number.isSafeInteger(l.valor)||l.valor<=0||
      !Number.isSafeInteger(l.registradoEm)||l.registradoEm<=0||
      !['BONUS','LOOP_CENTRO'].includes(l.destino))
    throw Error('FIXTURE_LANCAMENTO_INVALIDO');
   refs.add(l.referencia);
   if(l.destino==='BONUS')bonusCount++;else participacaoCount++;
  }
  if(bonusCount!==230||participacaoCount!==69)throw Error('FIXTURE_CONTAGEM_DIVERGENTE');
  for(const [i,p] of fixture.participantes.entries()){
   if(posPorParticipante.has(p.posicao))throw Error('FIXTURE_POSICAO_DUPLICADA');
   posPorParticipante.add(p.posicao);
   bancada.vincularTitularConferencia({
    idOperacao:'vinculo-fixture-'+String(p.posicao).padStart(4,'0'),
    posicaoId:p.posicao,chaveTitular:chaveTitularConferencia(segredo.chaveCodigo,titulares[i])
   });
  }
  const lancar=bancada.db.prepare('INSERT INTO loop_teste_fluxo_lancamentos VALUES(?,?,?,?,?,?)');
  for(const l of fixture.lancamentos)
   lancar.run(geracao,l.referencia,l.destino,l.valor,l.posicao,l.registradoEm);
  contas.banco.close();contas=null;bancada.db.close();bancada=null;
  contas=abrirContas();bancada=abrirConferencia();
  const banco=contas.banco,motorLoop=new MotorLoopIntegradoSQLite({banco});
  const auditoria=new AuditoriaOperacionalSQLite({banco,chaveAuditoria:randomBytes(32)});
  const manutencao=new ManutencaoComercialSQLite({banco,auditoria});
  const catalogo=new CatalogoMultiDistribuidoresSQLite({banco,auditoria,manutencao,distribuidorHomologado:()=>false});
  const controle=new ControleEconomicoLojaSQLite({banco,auditoria,manutencao});
  const sessoes=new SessaoAdminComercialSQLite({banco,chaveAdmin:randomBytes(32),
   credencialAdmin:'CredencialAdministrativaIsolada2026!Teste'});
  const key=path.join(pasta,'tls.key'),cert=path.join(pasta,'tls.pem');
  execFileSync('openssl',['req','-x509','-nodes','-newkey','rsa:2048','-keyout',key,'-out',cert,
   '-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
  let app;
  server=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>app(req,res));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='https://127.0.0.1:'+server.address().port;
  app=criarAppIdentidadeLoop({contas,motorLoop,origemHttps:base,
   adminComercial:{catalogo,controle,sessoes,auditoria,manutencao,bancadaOperacional:bancada}});
  browser=await chromium.launch({headless:true});
  let totalBonus=0,totalParticipacao=0;
  for(const [i,nick] of nicks.entries()){
   const apiCtx=await browser.newContext({ignoreHTTPSErrors:true});
   try{
    const login=await apiCtx.request.post(base+'/api/contas/entrar',{
     headers:{Origin:base},data:{nick,senha}});
    assert.equal(login.status(),200,'Autenticação de teste '+(i+1));
    const cookie=login.headers()['set-cookie'].split(';')[0];
    const response=await apiCtx.request.get(base+'/api/financeiro/conferencia',{headers:{Cookie:cookie}});
    assert.equal(response.status(),200);
    const d=await response.json(),p=fixture.participantes[i];
    assert.equal(d.financeiroReal,false);assert.equal(d.sacavel,false);
    assert.equal(d.origem,'LIVRO_CONFERENCIA_ISOLADO');
    assert.deepEqual(d.posicoes.map(x=>x.numero),[p.posicao]);
    assert.equal(d.bonusCentavos,p.bonusCentavos);
    assert.equal(d.participacaoCentavos,p.participacaoCentavos);
    assert.equal(d.posicoes[0].bonusCentavos,p.bonusCentavos);
    assert.equal(d.posicoes[0].participacaoCentavos,p.participacaoCentavos);
    totalBonus+=d.bonusCentavos;totalParticipacao+=d.participacaoCentavos;
    const tentativaCruzar=await apiCtx.request.get(
     base+'/api/financeiro/conferencia?titularId='+encodeURIComponent(titulares[(i+1)%titulares.length]),
     {headers:{Cookie:cookie}});
    assert.equal(tentativaCruzar.status(),400);
   }finally{await apiCtx.close();}
  }
  assert.equal(totalBonus,575000);assert.equal(totalParticipacao,1725000);
  const titularSemCredito=await contas.cadastrar({nome:'Participante sem créditos',
   nick:'SemCredito',email:'semcredito@example.invalid',senha,aceiteTermos:true,
   aceitePrivacidade:true,versaoTermos:contas.documentos().termos.versao,
   hashTermos:contas.documentos().termos.hash,
   versaoPrivacidade:contas.documentos().privacidade.versao,
   hashPrivacidade:contas.documentos().privacidade.hash});
  contas.banco.prepare('UPDATE loop_real_contas SET email_confirmado_em=? WHERE id=?')
   .run(Date.now(),titularSemCredito.titularId);
  const dinheiro=centavos=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(centavos/100);
  const indicesUI=[
   fixture.participantes.findIndex(p=>p.bonusCentavos>0&&p.participacaoCentavos>0),
   fixture.participantes.findIndex(p=>p.bonusCentavos>0&&p.participacaoCentavos===0),
   -1
  ];
  assert.ok(indicesUI[0]>=0&&indicesUI[1]>=0);
  for(const i of indicesUI){
   const nick=i<0?'SemCredito':nicks[i],contexto=await browser.newContext({
    ignoreHTTPSErrors:true,viewport:{width:i===0?390:1280,height:844},
    isMobile:i===0,hasTouch:i===0
   });
   try{
    const pagina=await contexto.newPage();pagina.setDefaultTimeout(12000);
    await pagina.goto(base+'/escritorio');
    await pagina.locator('#login').fill(nick);await pagina.locator('#senha').fill(senha);
    await pagina.locator('#formLogin button[type=submit]').click();
    await pagina.locator('#painelConta').waitFor({state:'visible'});
    if(i===0)await pagina.locator('#loop03MenuIntegrado').click();
    const rota=base+'/api/financeiro/conferencia';
    const [response]=await Promise.all([
     pagina.waitForResponse(r=>r.url()===rota&&r.status()===200),
     pagina.locator('#abaFinanceiro').click()
    ]);
    const d=await response.json(),p=i<0?null:fixture.participantes[i];
    const quadro=pagina.locator('#finConferenciaTitular');
    if(p){
     await quadro.waitFor({state:'visible'});
     assert.equal(await quadro.textContent(),'Conferência · Bônus: '+dinheiro(p.bonusCentavos)+
      ' · Distribuição: '+dinheiro(p.participacaoCentavos)+' · Posição #'+p.posicao+': '+
      dinheiro(p.bonusCentavos+p.participacaoCentavos));
    }else{
     assert.equal(d.posicoes.length,0);await quadro.waitFor({state:'hidden'});
    }
    assert.equal(d.financeiroReal,false);assert.equal(d.sacavel,false);
    assert.equal(await pagina.locator('#finSaldoPosicoes').innerText(),'—');
    const sessao=await contexto.request.get(base+'/api/contas/me');
    assert.equal(sessao.status(),200);
    const {csrf}=await sessao.json();
    const saque=await contexto.request.post(base+'/api/financeiro/saques',{
     headers:{Origin:base,'X-Loop-Csrf':csrf},data:{origem:'POSICOES',valorCentavos:2500}
    });
    assert.equal(saque.status(),503);
    assert.equal((await saque.json()).erro,'SAQUE_REAL_NAO_HOMOLOGADO');
   }finally{await contexto.close();}
  }
  console.log('FINANCEIRO_299_CHROMIUM_OK geracao='+fixture.geracao+
   ' participantes=100 bonus=230 participacoes=69 total=2300000-centavos');
 }finally{
  await browser?.close();
  if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  contas?.banco.close();bancada?.db.close();fs.rmSync(pasta,{recursive:true,force:true});
 }
}

async function main(){
 if(process.argv.includes('--financeiro-individual'))return validarFinanceiroIndividual();
 const banco=new DatabaseSync(':memory:');
 banco.exec('PRAGMA foreign_keys=ON');
 const contas=new IdentidadeClienteLoopReal({
  banco,chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),
  chaveCodigo:randomBytes(32),
  termos:{versao:'LOOP-TERMO-2026',texto:TEXTO},
  privacidade:{versao:'LOOP-PRIVACIDADE-2026',texto:TEXTO},
  enviarEmail:async()=>true
 });
 const docs=contas.documentos(),nick='dozeletrasab';
 assert.equal(nick.length,12);
 const cliente=await contas.cadastrar({
  nome:'Pessoa de Ensaio',nick,email:'teste@example.invalid',
  senha:'SenhaDoEnsaio2026!',aceiteTermos:true,aceitePrivacidade:true,
  versaoTermos:docs.termos.versao,hashTermos:docs.termos.hash,
  versaoPrivacidade:docs.privacidade.versao,
  hashPrivacidade:docs.privacidade.hash
 });
 const motorLoop=new MotorLoopIntegradoSQLite({banco});
 const operacaoCatraca=new OperacaoCatracaAdminSQLite({banco,motor:motorLoop});
 motorLoop.registrarCompraEnsaio({
  titularId:cliente.titularId,pedidoId:'pedido-browser'
 });
 const auditoria=new AuditoriaOperacionalSQLite({
  banco,chaveAuditoria:randomBytes(32)
 });
 const manutencao=new ManutencaoComercialSQLite({banco,auditoria});
 const catalogo=new CatalogoMultiDistribuidoresSQLite({
  banco,distribuidorHomologado:()=>false,auditoria,manutencao
 });
 const controle=new ControleEconomicoLojaSQLite({banco,auditoria,manutencao});
 const sessoes=new SessaoAdminComercialSQLite({banco,
  chaveAdmin:randomBytes(32),
  credencialAdmin:'CredencialAdministrativaIsolada2026!Teste'
 });
 const admin=sessoes.autenticar('CredencialAdministrativaIsolada2026!Teste');
 const login=await contas.entrar({nick,senha:'SenhaDoEnsaio2026!'});
 // O ensaio utiliza o e-mail de teste confirmado; sem enviar mensagens.
 banco.prepare('UPDATE loop_real_contas SET email_confirmado_em=? WHERE id=?')
  .run(Date.now(),cliente.titularId);
 // Mesmas classes e banco das telas reais, com PSP estritamente simulado.
 const cotacoes=new Map();
 const chavePedidos=randomBytes(32);
 const cotacaoConfiavel=async({cotacaoId})=>cotacoes.get(cotacaoId);
 const pspEnsaio=async({pedidoId})=>{
  const pedido=banco.prepare(
   'SELECT valor_total_centavos FROM loja_real_pedidos WHERE pedido_id=?'
  ).get(pedidoId);
  return {pedidoId,pagamentoId:'PSP_'+pedidoId,moeda:'BRL',
   status:'CONFIRMADO',valorCentavos:pedido?.valor_total_centavos};
 };
 const basePedidos=()=>({banco,chavePedidos,
  consultarCotacaoConfiavel:cotacaoConfiavel,
  consultarPagamentoPsp:pspEnsaio});
 new PedidosComerciaisSQLite(basePedidos());
 const classificacaoLoop=new ClassificacaoComercialLoopSQLite({banco});
 const eventosComerciais=new EventosComerciaisLoopSQLite({
  banco,classificacaoLoop
 });
 const promocao=new PromocaoPedidoMotorEnsaioSQLite({
  banco,motor:motorLoop,classificacaoLoop,chaveCpfEnsaio:randomBytes(32)
 });
 const lotes=new PromocaoLotesEnsaioSQLite({
  banco,motor:motorLoop,classificacaoLoop,aceiteAzul:promocao.aceiteAzul
 });
 const integradorComercialEnsaio=new SincronizadorComercialLoopEnsaioSQLite({
  banco,motor:motorLoop,classificacaoLoop,promocao,lotes
 });
 const preflightCapacidade=new PreflightCapacidadeCheckoutSQLite({
  banco,motor:motorLoop,classificacaoLoop
 });
 const pedidosComerciais=new PedidosComerciaisSQLite({
  ...basePedidos(),eventosComerciais,classificacaoLoop,
  integradorComercialEnsaio,preflightCapacidade
 });
 // O convite da prova de navegador deve pertencer a um comprador
 // HABILITADO. A compra verde de R$10 libera SOMENTE o link, nunca posicao.
 // O PSP abaixo e ficticio apenas nesta execucao em memoria.
 catalogo.criarProduto({produtoId:'verdeLinkBrowser',
  titulo:'Produto verde de habilitacao do link na prova isolada'});
 catalogo.vincularOferta({
  produtoId:'verdeLinkBrowser',distribuidorId:'DIST_LINK_BROWSER',
  sku:'SKU_VERDE_LINK',precoUnitCentavos:1000
 });
 classificacaoLoop.configurarProduto({
  produtoId:'verdeLinkBrowser',cor:'VERDE',autorizado:true
 });
 const cotacaoLink='COTACAO_LINK_BROWSER';
 const enderecoLink={destinatario:'Pessoa de Ensaio',cep:'27250010',
  logradouro:'Rua de Ensaio',numero:'2',bairro:'Centro',
  cidade:'Volta Redonda',uf:'RJ',complemento:''};
 cotacoes.set(cotacaoLink,{
  cotacaoId:cotacaoLink,titularId:cliente.titularId,
  cepDestino:enderecoLink.cep,status:'APROVADA',
  expiraEm:Date.now()+600000,
  grupos:[{fornecedorId:'DIST_LINK_BROWSER',freteCentavos:0,
   itens:[{sku:'SKU_VERDE_LINK',precoUnitCentavos:1000,quantidade:1}]}]
 });
 const pedidosLink=new PedidosComerciaisSQLite({
  ...basePedidos(),eventosComerciais,classificacaoLoop
 });
 const pedidoLink=await pedidosLink.criarPedido({
  titularId:cliente.titularId,cotacaoId:cotacaoLink,
  chaveIdempotencia:'LINK_BROWSER_SEM_POSICAO',
  enderecoEntrega:enderecoLink
 });
 assert.equal((await pedidosLink.confirmarPagamento({
  pedidoId:pedidoLink.pedidoId
 })).confirmado,true);
 assert.equal(motorLoop.consultar({titularId:cliente.titularId})
  .minhasPosicoes.length,1,'compra verde barata nao insere posicao');

 const leituraComercial=criarLeituraComercialSegura({
  banco,pedidos:pedidosComerciais
 });
 const tesourariaEnsaio=new TesourariaModularEnsaioSQLite({banco});
 const recuperacaoReservas=new RecuperacaoReservasCheckoutSQLite({
  banco,preflight:preflightCapacidade,pedidos:pedidosComerciais
 });
 // Testar HTTPS real e Origin idêntico ao configurado, sem reescrever headers.
 const pastaTls=fs.mkdtempSync(path.join(os.tmpdir(),'loop-navegador-https-'));
 const arquivoChave=path.join(pastaTls,'chave-teste.pem');
 const arquivoCert=path.join(pastaTls,'cert-teste.pem');
 execFileSync('openssl',['req','-x509','-nodes','-newkey','rsa:2048',
  '-keyout',arquivoChave,'-out',arquivoCert,'-days','1',
  '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],
 {stdio:'ignore'});
 let app=null;
 const server=https.createServer({
  key:fs.readFileSync(arquivoChave),
  cert:fs.readFileSync(arquivoCert)
 },(req,res)=>app(req,res));
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const base='https://127.0.0.1:'+server.address().port;
 app=criarAppIdentidadeLoop({
  contas,motorLoop,origemHttps:base,
  permitirCadastro:true,preflightCapacidade,
  pedidosComerciais:leituraComercial.leituraPedidos,
  remessasOutbox:leituraComercial.leituraRemessas,
  catalogoVitrine:{banco,listarVitrinePreparacao:params=>catalogo.listarVitrinePreparacao(params)},
  tesourariaEnsaio,
  aceitePosicaoAzulEnsaio:integradorComercialEnsaio,
  adminComercial:{auditoria,manutencao,catalogo,controle,sessoes,
   operacaoCatraca,classificacaoLoop,integradorComercialEnsaio,recuperacaoReservas}
 });
 let browser=null;
 try{
  const pasta=path.join(process.cwd(),'artifacts');
  fs.mkdirSync(pasta,{recursive:true});
  browser=await chromium.launch({headless:true});
  // Prova de login UNICO real: formulario Nick/Senha -> mesmo LOOP,
  // AKITEMM e Escritório do Administrador pelo rodape, PC e celular.
  for(const visual of [
   {nome:'pc',largura:1440,altura:900,mobile:false},
   {nome:'celular',largura:390,altura:844,mobile:true}
  ]){
   const contextoOperador=await browser.newContext({
    viewport:{width:visual.largura,height:visual.altura},
    deviceScaleFactor:1,ignoreHTTPSErrors:true,
    isMobile:visual.mobile,hasTouch:visual.mobile
   });
   const operadorPage=await contextoOperador.newPage();
   operadorPage.setDefaultTimeout(15000);
   await operadorPage.goto(base+'/escritorio');
   await operadorPage.locator('#painelLogin').waitFor({state:'visible'});
   // Não deve existir terceiro seletor de foto solto abaixo do login,
   // nem no computador nem no Android. O input pode ficar no body para
   // atender ao toque sobre a foto, mas sua caixa tem de estar fora da tela.
   const entrada=await operadorPage.locator('#arquivoFotoPerfil')
    .evaluate(input=>{
     const s=getComputedStyle(input),r=input.getBoundingClientRect();
     const visivel=s.display!=='none'&&s.visibility!=='hidden'&&
      s.opacity!=='0'&&r.width>0&&r.height>0&&
      r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight;
     return {visivel,foraDoFormulario:input.parentElement===document.body,
      posicao:s.position,opacidade:s.opacity,esquerda:r.left,
      ariaOculto:input.getAttribute('aria-hidden')};
    });
   assert.equal(entrada.visivel,false,
    'O seletor nativo de arquivos não pode aparecer abaixo do login');
   if(entrada.foraDoFormulario){
    assert.equal(entrada.posicao,'fixed');
    assert.equal(entrada.opacidade,'0');
    assert.ok(entrada.esquerda<-1000);
    assert.equal(entrada.ariaOculto,'true');
   }
   assert.equal(await operadorPage.locator(
    'script[src^="/identidade/assets/cliente.js?rev="]').count(),1,
    'A entrada precisa solicitar a versao nova do JS de login');
   // PC e Android: minúsculas não podem virar OPERADOR sozinhas.
   await operadorPage.locator('#login').fill('operador');
   assert.equal(await operadorPage.locator('#login').inputValue(),'operador');
   await operadorPage.locator('#senha').fill(
    'CredencialAdministrativaIsolada2026!Teste');
   await operadorPage.locator('#formLogin button[type=submit]').click();
   await operadorPage.locator('#erroLogin').filter({
    hasText:/Nick ou senha incorretos/
   }).waitFor({state:'visible'});
   assert.equal(await operadorPage.locator('#loopOperadorAtalhos').isHidden(),true);
   await operadorPage.locator('#login').fill('OPERADOR');
   assert.equal(await operadorPage.locator('#login').inputValue(),'OPERADOR');
   assert.equal(await operadorPage.locator('#senha').inputValue(),
    'CredencialAdministrativaIsolada2026!Teste');
   const olho=operadorPage.locator('.alternar-visibilidade[data-senha="senha"]');
   const segredoDigitado='CredencialAdministrativaIsolada2026!Teste';
   const alternarOlho=async()=>{
    if(visual.mobile){
     const pos=await olho.boundingBox();
     assert.ok(pos&&pos.width>=32&&pos.height>=32,
      'Botão precisa ter alvo de toque no Android');
     const x=pos.x+pos.width/2,y=pos.y+pos.height/2;
     const acertou=await operadorPage.evaluate(({x,y})=>
      document.elementFromPoint(x,y)?.closest(
       'button.alternar-visibilidade[data-senha="senha"]')!==null,{x,y});
     assert.equal(acertou,true,'toque deve atingir o botão, não o campo');
     await operadorPage.touchscreen.tap(x,y);
    }else await olho.click();
   };
   await alternarOlho();
   assert.equal(await operadorPage.locator('#senha').getAttribute('type'),'text');
   assert.equal(await operadorPage.locator('#senha').inputValue(),segredoDigitado,
    'Olho revela a senha completa sem apagá-la');
   assert.equal(await olho.getAttribute('aria-pressed'),'true');
   assert.equal(await olho.getAttribute('aria-label'),'Ocultar senha');
   const segurancaVisual=await operadorPage.locator('#senha').evaluate(el=>
    getComputedStyle(el).webkitTextSecurity||'none');
   assert.notEqual(segurancaVisual,'disc','Campo revelado não pode continuar mascarado');
   await alternarOlho();
   assert.equal(await operadorPage.locator('#senha').getAttribute('type'),'password');
   assert.equal(await operadorPage.locator('#senha').inputValue(),segredoDigitado);
   assert.equal(await olho.getAttribute('aria-pressed'),'false');
   assert.equal(await olho.getAttribute('aria-label'),'Mostrar senha');
   await operadorPage.locator('#formLogin button[type=submit]').click();
   await operadorPage.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   const atalhosVisao=operadorPage.locator(
    '#loopOperadorAtalhos [data-visao-do-escritorio]');
   assert.equal(await atalhosVisao.count(),2,'Operador deve ver as duas visões');
   for(let i=0;i<2;i++)assert.equal(await atalhosVisao.nth(i).isVisible(),true);
   assert.equal(await atalhosVisao.first().getAttribute('aria-current'),'page');
   assert.equal(new URL(operadorPage.url()).pathname,'/escritorio');
   assert.equal(await operadorPage.locator('#loop03NickIntegrado').innerText(),
    'OPERADOR');
   assert.equal(await operadorPage.locator('#abaConta').isDisabled(),false);
   // Aba Minhas Posições do OPERADOR: duas molduras independentes,
   // ambas preenchidas pelo mesmo endpoint autenticado do motor.
   if(visual.mobile)await operadorPage.locator('#loop03MenuIntegrado').click();
   await operadorPage.locator('#abaPosicoes').click();
   await operadorPage.locator('#adminResumoPosicoes .loop03-resumo-quadro')
    .first().waitFor({state:'visible'});
   assert.equal(await operadorPage.locator(
    '#adminResumoPosicoes .loop03-resumo-quadro').count(),2);
   const quadros=await operadorPage.locator('#adminResumoPosicoes')
    .evaluate(area=>{
     const elementos=[...area.querySelectorAll(':scope > .loop03-resumo-quadro')];
     const rect=area.getBoundingClientRect();
     return {display:getComputedStyle(area).display,
      titulos:elementos.map(x=>x.querySelector('h3')?.textContent),
      rotulos:elementos.map(x=>[...x.querySelectorAll(
       '.loop03-resumo-metade > span')].map(y=>y.textContent)),
      valores:elementos.map(x=>[...x.querySelectorAll(
       '.loop03-resumo-metade > strong')].map(y=>y.textContent)),
      contidos:elementos.every(x=>{
       const r=x.getBoundingClientRect();
       return r.left>=rect.left-2&&r.right<=rect.right+2;
      })};
    });
   assert.equal(quadros.display,'grid');
   assert.deepEqual(quadros.titulos,['FILAS','TABULEIRO / RELÓGIO DO TEMPO']);
   assert.deepEqual(quadros.rotulos,[
    ['Primeiro da fila A','Total da fila A',
     'Primeiro da fila B','Total da fila B'],
    ['Eventos no ciclo','Eventos acumulados',
     'Centros concluídos hoje','Ciclos concluídos no total']
   ]);
   assert.match(quadros.valores[0][0],/^(—|#\d+)$/);
   assert.match(quadros.valores[0][1],/^\d+$/);
   assert.match(quadros.valores[0][2],/^(—|#\d+)$/);
   assert.match(quadros.valores[0][3],/^\d+$/);
   assert.match(quadros.valores[1][0],/^\d+ \/ 6$/);
   for(let i=1;i<4;i++)assert.match(quadros.valores[1][i],/^\d+$/);

   assert.equal(quadros.contidos,true,
    'cartões não podem fugir das molduras no celular');
   assert.equal(await operadorPage.locator('#adminResumoPosicoes .loop03-resumo-filas #adminAtualizarPosicoes').count(),1);
   assert.equal(await operadorPage.locator('#adminPosicoesRodape a[href="/administrador"]').count(),1);
   assert.equal(await operadorPage.locator('#adminPosicoesRodape').evaluate(el=>el.parentElement.lastElementChild===el),true);
   await operadorPage.locator('#adminAtualizarPosicoes').click();
   await operadorPage.locator('#adminResumoPosicoes .loop03-resumo-quadro')
    .first().waitFor({state:'visible'});
   assert.equal(await operadorPage.locator(
    '#adminResumoPosicoes .loop03-resumo-quadro').count(),2);
   if(visual.mobile)await operadorPage.locator('#loop03MenuIntegrado').click();
   await operadorPage.locator('#abaResumo').click();
   // As fotos do usuário exigem o MESMO quadro central no operador:
   // CICLOS/24H acima, linha divisória, LUZES/24H abaixo.
   // As pontas continuam com os rótulos exclusivamente administrativos.
   const placarOperador=await operadorPage.locator(
    '.loop03-indicadores').evaluate(painel=>{
    const caixas=[...painel.querySelectorAll(':scope > .loop03-indicador')];
    const meio=caixas[1],partes=[...meio.querySelectorAll('.loop03-placar-metade')];
    const primeira=partes[0],segunda=partes[1];
    const a=primeira?.getBoundingClientRect(),b=segunda?.getBoundingClientRect();
    const divisoria=segunda?getComputedStyle(segunda).borderTopWidth:null;
    return {total:caixas.length,
     pontas:[caixas[0]?.querySelector('small')?.textContent,
      caixas[2]?.querySelector('small')?.textContent],
     topo:primeira?.querySelector('small')?.textContent,
     baixo:segunda?.querySelector('small')?.textContent,
     topoId:primeira?.querySelector('strong')?.id,
     baixoId:segunda?.querySelector('strong')?.id,
     visivel:segunda?getComputedStyle(segunda).display!=='none':false,
     direcao:meio?getComputedStyle(meio).flexDirection:null,
     abaixo:Boolean(a&&b&&b.top>a.top+5),divisoria};
   });
   assert.equal(placarOperador.total,3);
   assert.deepEqual(placarOperador.pontas,
    ['POSIÇÕES NAS FILAS','EVENTOS NO CICLO']);
   assert.equal(placarOperador.topo,'CICLOS DE HOJE');
   assert.equal(placarOperador.baixo,'LUZES DE HOJE');
   assert.equal(placarOperador.topoId,'loop03Giros24Integrado');
   assert.equal(placarOperador.baixoId,'loop03LuzesHoraIntegrado');
   assert.equal(placarOperador.visivel,true);
   assert.equal(placarOperador.direcao,'column');
   assert.equal(placarOperador.abaixo,true);
   assert.notEqual(placarOperador.divisoria,'0px');
   assert.equal(await operadorPage.locator('#loop03AlterarFotoTopo').isEnabled(),true);
   // Foto no Android deve abrir o seletor de arquivos pelo TOQUE real
   // no circulo, nao apenas setInputFiles sobre input escondido.
   assert.equal(await operadorPage.locator('body > #arquivoFotoPerfil').count(),1);
   assert.equal(await operadorPage.locator('#arquivoFotoPerfil')
    .evaluate(x=>getComputedStyle(x).opacity),'0',
    'O seletor do operador deve ficar invisível, mas funcional');
   const seletorPromise=operadorPage.waitForEvent('filechooser');
   await operadorPage.locator('#loop03AlterarFotoTopo').click();
   const seletor=await seletorPromise;
   await seletor.setFiles({
    name:'perfil-operador.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8DAAMIM/4EAAB/uBfsL2WiLAAAAAElFTkSuQmCC','base64')
   });
   await operadorPage.locator('#loop03ImagemFotoTopo')
    .waitFor({state:'visible'});
   const fotoAutenticada=await operadorPage.evaluate(async()=>{
    const r=await fetch('/api/admin/operador/foto-perfil',{
     credentials:'same-origin',cache:'no-store'
    });
    return {status:r.status,mime:r.headers.get('content-type'),
     tamanho:(await r.blob()).size};
   });
   assert.equal(fotoAutenticada.status,200);
   assert.equal(fotoAutenticada.mime,'image/jpeg',
    'foto da galeria deve ser convertida para JPEG leve antes do upload');
   assert.ok(fotoAutenticada.tamanho>0);
   // Verificar que a foto permanece na conta do operador ao recarregar.
   await operadorPage.reload();
   await operadorPage.locator('#loop03ImagemFotoTopo').waitFor({state:'visible'});
   assert.equal(await operadorPage.locator('body > #arquivoFotoPerfil').count(),1);
   assert.equal(await operadorPage.locator('#abaConta').isDisabled(),false);
   // Teste REAL dos banners com foto JPEG de galeria Android contendo
   // bytes extras após o marcador JPEG: a prévia aparece, mas o arquivo
   // original é rejeitado pelo validador binário. A normalização deve
   // gerar JPEG canônico, salvar, permitir GET e sobreviver a um reload.
   const jpegBase64=await operadorPage.evaluate(()=>{
    const c=document.createElement('canvas');c.width=440;c.height=740;
    const x=c.getContext('2d');x.fillStyle='#221b27';x.fillRect(0,0,440,740);
    x.fillStyle='#e2b659';x.fillRect(40,95,360,510);
    x.fillStyle='#222';x.font='bold 34px sans-serif';
    x.fillText('LOOP',148,370);
    return c.toDataURL('image/jpeg',0.90).split(',')[1];
   });
   const jpegAndroid=Buffer.concat([
    Buffer.from(jpegBase64,'base64'),
    Buffer.from('ANDROID-TRAILING-METADATA')
   ]);
   const revisaoBannerAntes=await operadorPage.evaluate(async()=>{
    const r=await fetch('/api/loop/banners',{credentials:'same-origin',cache:'no-store'});
    const d=await r.json();return d.slots?.[0]?.revisao;
   });
   assert.ok(Number.isSafeInteger(revisaoBannerAntes));
   const bannerEditavel=operadorPage.locator('#loop03PistaBanners .loop03-banner-item[data-banner-slot="1"]');
   await bannerEditavel.waitFor({state:'visible',timeout:12000});
   await bannerEditavel.click();
   await operadorPage.locator('#loop03BannerFormularioReal')
    .waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerArquivoReal').setInputFiles({
    name:'1001177708.jpg',mimeType:'image/jpeg',buffer:jpegAndroid
   });
   await operadorPage.locator('#loop03BannerFormularioReal .banner-editor-celula img')
    .first().waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerSalvarReal').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Banner salvo e publicado'}).waitFor({state:'visible'});
   const bannerSalvo=await operadorPage.evaluate(async()=>{
    const r=await fetch('/api/loop/banners/1/imagem',{
     credentials:'same-origin',cache:'no-store'
    });
    const a=new Uint8Array(await r.arrayBuffer());
    return {status:r.status,mime:r.headers.get('content-type'),
     tamanho:a.length,inicio:[...a.slice(0,3)],fim:[...a.slice(-2)]};
   });
   assert.equal(bannerSalvo.status,200);
   assert.equal(bannerSalvo.mime,'image/jpeg');
   assert.deepEqual(bannerSalvo.inicio,[255,216,255]);
   assert.deepEqual(bannerSalvo.fim,[255,217]);
   // Enquadramento interno após tocar na foto; sem recortes listados.
   await operadorPage.locator('#loop03BannerArquivoReal').setInputFiles({
    name:'1001177708.jpg',mimeType:'image/jpeg',buffer:jpegAndroid
   });
   await operadorPage.locator('#loop03BannerFormularioReal .banner-editor-celula')
    .first().click();
   const cortar=operadorPage.locator(
    '#loop03BannerFormularioReal .banner-editor-painel');
   await cortar.waitFor({state:'visible'});
   await cortar.locator('input[type=range]').evaluate(el=>{
    el.value='120';el.dispatchEvent(new Event('input',{bubbles:true}));
   });
   await cortar.getByRole('button',{name:'Aplicar'}).click();
   await cortar.waitFor({state:'hidden'});
   await operadorPage.locator('#loop03BannerSalvarReal').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Banner salvo e publicado'}).waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerFormularioReal .banner-real-fechar').click();
   await operadorPage.reload();
   await operadorPage.locator('[data-banner-imagem="1"]')
    .waitFor({state:'visible',timeout:12000});
   await operadorPage.waitForFunction(()=>{
    const img=document.querySelector('[data-banner-imagem="1"]');
    return img?.complete===true&&img.naturalWidth>0&&!img.hidden;
   },null,{timeout:12000});
   const bannerPersistido=await operadorPage.evaluate(async()=>{
    const r=await fetch('/api/loop/banners',{credentials:'same-origin'});
    const d=await r.json();return {status:r.status,slot:d.slots?.[0]};
   });
   assert.equal(bannerPersistido.status,200);
   assert.equal(bannerPersistido.slot.temImagem,true);
   assert.equal(bannerPersistido.slot.revisao,revisaoBannerAntes+2);
   // Limpeza deste ensaio: a tela dos proximos testes volta ao estado inicial.
   const limpezaBanner=await operadorPage.evaluate(async revisaoEsperada=>{
    const sessao=await fetch('/api/admin/comercial/sessao',{
     credentials:'same-origin',cache:'no-store'
    }).then(r=>r.json());
    return fetch('/api/admin/loop/banners/1/imagem',{
     method:'DELETE',credentials:'same-origin',
     headers:{'X-Loop-Admin-Csrf':sessao.csrfToken,
      'X-Banner-Revisao-Esperada':String(revisaoEsperada)}
    }).then(r=>r.status);
   },bannerPersistido.slot.revisao);
   assert.equal(limpezaBanner,200);
   // Duas fotos distintas e independentes: exatamente a montagem
   // usada pelo operador no celular, sem transformar o banner em foto única.
   const segundaFotoBase64=await operadorPage.evaluate(()=>{
    const c=document.createElement('canvas');c.width=700;c.height=430;
    const x=c.getContext('2d');x.fillStyle='#147849';
    x.fillRect(0,0,700,430);
    x.fillStyle='#f7e7b0';x.font='bold 36px sans-serif';
    x.fillText('QUADRO 2',120,210);
    return c.toDataURL('image/jpeg',0.9).split(',')[1];
   });
   await operadorPage.locator(
    '#loop03PistaBanners .loop03-banner-item[data-banner-slot="2"]'
   ).click();
   await operadorPage.locator('#loop03BannerFormularioReal')
    .waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerColunasReal').selectOption('2');
   await operadorPage.locator('#loop03BannerFormularioReal .banner-editor-celula').nth(1).waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerArquivoReal').setInputFiles({
    name:'quadro-1.jpg',mimeType:'image/jpeg',buffer:jpegAndroid
   });
   await operadorPage.locator('#loop03BannerSalvarReal').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Banner salvo e publicado'}).waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerArquivo2').setInputFiles({
    name:'quadro-2.jpg',mimeType:'image/jpeg',
    buffer:Buffer.from(segundaFotoBase64,'base64')
   });
   await operadorPage.locator('#loop03BannerSalvarReal').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Banner salvo e publicado'}).waitFor({state:'visible'});
   let segundo=await operadorPage.evaluate(async()=>{
    const d=await fetch('/api/loop/banners',{credentials:'same-origin'})
     .then(r=>r.json());
    return d.slots.find(x=>x.slot===2);
   });
   assert.equal(segundo.colunas,2);
   assert.equal(segundo.publicado,true);
   assert.deepEqual(segundo.fotos.slice(0,2).map(x=>x.temImagem),[true,true]);
   operadorPage.once('dialog',d=>d.accept());
   await operadorPage.locator('#loop03BannerFormularioReal .banner-editor-celula')
    .nth(1).locator('.banner-editor-lixeira').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Foto 2 excluída.'}).waitFor({state:'visible'});
   segundo=await operadorPage.evaluate(async()=>{
    const d=await fetch('/api/loop/banners',{credentials:'same-origin'})
     .then(r=>r.json());
    return d.slots.find(x=>x.slot===2);
   });
   assert.equal(segundo.publicado,true);
   assert.deepEqual(segundo.fotos.slice(0,2).map(x=>x.temImagem),[true,false]);
   operadorPage.once('dialog',d=>d.accept());
   await operadorPage.locator('#loop03BannerFormularioReal .banner-editor-celula')
    .first().locator('.banner-editor-lixeira').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Foto 1 excluída.'}).waitFor({state:'visible'});
   segundo=await operadorPage.evaluate(async()=>{
    const d=await fetch('/api/loop/banners',{credentials:'same-origin'})
     .then(r=>r.json());
    return d.slots.find(x=>x.slot===2);
   });
   assert.equal(segundo.publicado,false);
   await operadorPage.locator('#loop03BannerColunasReal').selectOption('1');
   await operadorPage.locator('#loop03BannerSalvarReal').click();
   await operadorPage.locator('#loop03BannerEditorStatus')
    .filter({hasText:'Formato salvo.'}).waitFor({state:'visible'});
   await operadorPage.locator('#loop03BannerFormularioReal .banner-real-fechar').click();
   // Foto do operador somente em modo operador autenticado.
   await operadorPage.goto(base+'/loja?visao=operador',{
    waitUntil:'domcontentloaded'
   });
   assert.equal(await operadorPage.locator('#akitemmAlternarVisao').count(),0);
   await operadorPage.locator('#akitemmFotoTitular')
    .waitFor({state:'visible',timeout:12000});
   assert.equal(await operadorPage.locator('#akitemmFotoTitular')
    .evaluate(img=>new URL(img.src).pathname),
    '/api/admin/operador/foto-perfil');
   // Os dois cookies coexistem: cliente logado continua cliente.
   const loginCliente=await operadorPage.evaluate(async({nick,senha})=>{
    const r=await fetch('/api/contas/entrar',{
     method:'POST',credentials:'same-origin',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify({nick,senha})
    });
    return r.status;
   },{nick,senha:'SenhaDoEnsaio2026!'});
   assert.equal(loginCliente,200,'cliente precisa manter sua propria sessao');
   for(const rota of ['/loja?visao=cliente','/loja']){
    await operadorPage.goto(base+rota,{waitUntil:'domcontentloaded'});
    await operadorPage.waitForFunction(nick=>
     document.getElementById('akitemmNomeTitular')?.textContent
      ?.toLowerCase()===nick.toLowerCase(),nick);
    assert.equal(await operadorPage.locator('#akitemmFotoTitular').isHidden(),true,
     'foto de operador nao pode aparecer para cliente autenticado');
    assert.equal(await operadorPage.locator('.akitemm-acesso-operador').isHidden(),true);
    assert.equal(await operadorPage.locator('#akitemmGerenciarOfertasReal').count(),0);
    assert.equal(await operadorPage.locator('#akitemmBannerMaisReal').isHidden(),true);
   }
   // A visão operador requer escolha explícita e a sessão autorizada.
   await operadorPage.goto(base+'/loja?visao=operador',{
    waitUntil:'domcontentloaded'
   });
   await operadorPage.locator('#akitemmFotoTitular')
    .waitFor({state:'visible',timeout:12000});
   assert.equal(await operadorPage.locator('#akitemmFotoTitular')
    .evaluate(img=>new URL(img.src).pathname),
    '/api/admin/operador/foto-perfil');
   // Duas imagens distintas no mesmo banner da AKITEMM, sem unir fotos.
   await operadorPage.waitForFunction(()=>
    document.querySelector('.akitemm-banner')
     ?.classList.contains('akitemm-banner-operador-clicavel'));
   await operadorPage.locator('.akitemm-banner').click({position:{x:90,y:90}});
   await operadorPage.locator('#akitemmBannerFormularioReal').waitFor({state:'visible'});
   await operadorPage.locator('#akitemmBannerColunasReal').selectOption('2');
   await operadorPage.locator('#akitemmBannerFormularioReal .banner-editor-celula').nth(1).waitFor({state:'visible'});
   await operadorPage.locator('#akitemmBannerArquivoOperador').setInputFiles({
    name:'loja-quadro-1.jpg',mimeType:'image/jpeg',buffer:jpegAndroid
   });
   await operadorPage.locator('#akitemmBannerControlesOperador [data-acao="foto"]').click();
   await operadorPage.locator('#akitemmBannerStatus')
    .filter({hasText:'Banner salvo e publicado'}).waitFor({state:'visible'});
   await operadorPage.locator('#akitemmBannerArquivo2').setInputFiles({
    name:'loja-quadro-2.jpg',mimeType:'image/jpeg',
    buffer:Buffer.from(segundaFotoBase64,'base64')
   });
   await operadorPage.locator('#akitemmBannerControlesOperador [data-acao="foto"]').click();
   await operadorPage.locator('#akitemmBannerStatus')
    .filter({hasText:'Banner salvo e publicado'}).waitFor({state:'visible'});
   let lojaBanner=await operadorPage.evaluate(async()=>{
    const d=await fetch('/api/loja/banners').then(r=>r.json());
    return d.slots.find(x=>x.slot===1);
   });
   assert.equal(lojaBanner.colunas,2);
   assert.equal(lojaBanner.publicado,true);
   assert.deepEqual(lojaBanner.fotos.slice(0,2).map(x=>x.temImagem),[true,true]);
   operadorPage.once('dialog',d=>d.accept());
   await operadorPage.locator('#akitemmBannerFormularioReal .banner-editor-celula')
    .nth(1).locator('.banner-editor-lixeira').click();
   await operadorPage.locator('#akitemmBannerStatus')
    .filter({hasText:'Foto 2 excluída.'}).waitFor({state:'visible'});
   lojaBanner=await operadorPage.evaluate(async()=>{
    const d=await fetch('/api/loja/banners').then(r=>r.json());
    return d.slots.find(x=>x.slot===1);
   });
   assert.equal(lojaBanner.publicado,true);
   assert.deepEqual(lojaBanner.fotos.slice(0,2).map(x=>x.temImagem),
    [true,false]);
   operadorPage.once('dialog',d=>d.accept());
   await operadorPage.locator('#akitemmBannerFormularioReal .banner-editor-celula')
    .first().locator('.banner-editor-lixeira').click();
   await operadorPage.locator('#akitemmBannerStatus')
    .filter({hasText:'Foto 1 excluída.'}).waitFor({state:'visible'});
   await operadorPage.locator('#akitemmBannerColunasReal').selectOption('1');
   await operadorPage.locator('#akitemmBannerControlesOperador [data-acao="foto"]').click();
   await operadorPage.locator('#akitemmBannerStatus')
    .filter({hasText:'Formato salvo.'}).waitFor({state:'visible'});
   await operadorPage.locator('#akitemmBannerFormularioReal .banner-real-fechar').click();
   await operadorPage.goto(base+'/escritorio?visao=operador',{
    waitUntil:'domcontentloaded'
   });
   await operadorPage.locator('#loop03ImagemFotoTopo')
    .waitFor({state:'visible',timeout:12000});
   if(visual.mobile)await operadorPage.locator('#loop03MenuIntegrado').click();
   await operadorPage.locator('#abaPosicoes').click();
   await operadorPage.locator('#conteudoPosicoes').waitFor({state:'visible'});
   // A composição da fotografia permanece 2 cartões por fileira,
   // independente da largura e sem eliminar os controles adicionados.
   await operadorPage.locator('#adminResumoPosicoes .loop03-resumo-quadro')
    .nth(1).waitFor({state:'visible'});
   await operadorPage.locator('#adminResumoComercial .loop03-resumo-contador')
    .nth(1).waitFor({state:'visible'});
   await operadorPage.evaluate(()=>{window.cartoesComerciaisProva=[...document.querySelectorAll('#adminResumoComercial .loop03-resumo-contador')];});
   let sinalizarConsulta;
   const consultaIniciada=new Promise(r=>{sinalizarConsulta=r;});
   const rotaIndicadores='**/api/admin/loop/indicadores-comerciais';
   await operadorPage.route(rotaIndicadores,async rota=>{
    sinalizarConsulta();await new Promise(r=>setTimeout(r,400));await rota.continue();
   });
   await Promise.all([consultaIniciada,operadorPage.locator('#adminAtualizarPosicoes').click()]);
   const cartoesPreservados=()=>operadorPage.evaluate(()=>{
    const atuais=[...document.querySelectorAll('#adminResumoComercial .loop03-resumo-contador')];
    return atuais.length===2&&atuais.every((el,i)=>el===window.cartoesComerciaisProva[i]);
   });
   assert.equal(await cartoesPreservados(),true,'a consulta pendente não substitui os cartões por texto');
   await operadorPage.waitForFunction(()=>document.getElementById('adminResumoComercial').getAttribute('aria-busy')==='false');
   assert.equal(await cartoesPreservados(),true,'mesmos dados não recriam os cartões');
   await operadorPage.unroute(rotaIndicadores);
   const quadrosPosicoesOperador=await operadorPage.evaluate(()=>{
    const ler=seletor=>[...document.querySelectorAll(seletor)].map(el=>({
     left:el.getBoundingClientRect().left,top:el.getBoundingClientRect().top,
     right:el.getBoundingClientRect().right
    }));
    return {
     filas:ler('#adminResumoPosicoes .loop03-resumo-quadro'),
     comercial:ler('#adminResumoComercial .loop03-resumo-contador')
    };
   });
   for(const grupo of [quadrosPosicoesOperador.filas,
    quadrosPosicoesOperador.comercial]){
    assert.equal(grupo.length,2);
    assert.ok(Math.abs(grupo[0].top-grupo[1].top)<3,
     'os dois cartões devem estar lado a lado e não empilhados');
    assert.ok(grupo[0].right<=grupo[1].left+3);
   }
   // Cofres exclusivos do operador, logo abaixo dos indicadores comerciais.
   const painelCofres=operadorPage.locator('#loop03CofresOperador');
   await painelCofres.waitFor({state:'visible'});
   await operadorPage.locator('#loop03CofresEstado').filter({
    hasText:/Aguardando atualização/
   }).waitFor({state:'visible'});
   const geometriaCofres=await painelCofres.evaluate(painel=>{
    return [...painel.querySelectorAll('.loop03-cofre')].map(el=>({
     codigo:el.dataset.cofre,largura:el.getBoundingClientRect().width,
     altura:el.getBoundingClientRect().height,
     valor:el.querySelector('.loop03-cofre-valor')?.textContent
    }));
   });
   assert.deepEqual(geometriaCofres.map(x=>x.codigo),
    ['INVESTIMENTO','CENTRAL','RESERVA']);
   assert.ok(geometriaCofres[1].largura>geometriaCofres[0].largura);
   assert.ok(geometriaCofres[1].altura>geometriaCofres[2].altura);
   assert.ok(geometriaCofres.every(x=>x.valor==='—'));
   const saldosCofres=await operadorPage.evaluate(async()=>{
    const r=await fetch('/api/admin/loop/cofres',{credentials:'same-origin'});
    return {status:r.status,d:await r.json()};
   });
   assert.equal(saldosCofres.status,200);
   assert.equal(saldosCofres.d.somenteLeitura,true);
   assert.equal(saldosCofres.d.estado,'AGUARDANDO_CONCILIACAO_EXTERNA');
   assert.equal(saldosCofres.d.cofres.length,3);
   assert.ok(saldosCofres.d.cofres.every(x=>x.saldoCentavos===null));
   await operadorPage.locator('#loop03CofresAtualizar').click();
   await operadorPage.locator('#loop03CofresEstado').filter({
    hasText:/Aguardando atualização/
   }).waitFor();
   if(visual.mobile)await operadorPage.locator('#loop03MenuIntegrado').click();
   await operadorPage.locator('#abaTabuleiro').click();
   await operadorPage.locator('#conteudoTabuleiro').waitFor({state:'visible'});
   await operadorPage.locator('#atualizarTabuleiroIntegrado').click();
   const modal=operadorPage.locator('#loopOperadorCatracaDialog');
   await modal.waitFor({state:'visible'});
   assert.equal(new URL(operadorPage.url()).pathname,'/escritorio',
    'toque no relogio NUNCA navega a outra pagina');
   const campo=(parte,tipo)=>modal.locator('label')
    .filter({hasText:parte}).locator(tipo);
   await modal.getByRole('button',{name:'Escolher abertura'}).click();
   const seletorHorario=operadorPage.locator('#loopOperadorHorarioDialog');
   await seletorHorario.waitFor({state:'visible'});
   for(const nome of ['Limpar','Cancelar','Definir'])
    assert.equal(await seletorHorario.getByRole('button',{name:nome}).isVisible(),true);
   const larguras=await seletorHorario.evaluate(el=>{
    const botoes=[...el.querySelectorAll('.loop-operador-horario-acoes button')];
    return botoes.map(b=>({left:b.getBoundingClientRect().left,
     right:b.getBoundingClientRect().right}));
   });
   assert.ok(larguras.every(b=>b.left>=0&&b.right<=visual.largura+1),
    'Limpar, Cancelar e Definir devem caber dentro da largura do celular');
   await seletorHorario.getByRole('button',{name:'Cancelar'}).click();
   await seletorHorario.waitFor({state:'detached'});
   await campo('Modo','select').selectOption('AUTOMATICA');
   await campo('Abertura','input').fill('09:00');
   await campo('Fechamento','input').fill('18:00');
   await campo('Meta diária de centros','input').fill('5');
   await campo('Data da meta','input').fill('2099-11-22');
   const ritmo=modal.locator('.loop-operador-catraca-resumo');
   await ritmo.getByText('5 centros × 6 = 30 luzes').waitFor();
   assert.match(await ritmo.innerText(),/Cada luz: 18 min/);
   assert.match(await ritmo.innerText(),/Cada centro: 108 min/);
   assert.match(await ritmo.innerText(),/Turno: 09:00–18:00 \(540 min\)/);
   const posicoes=await operadorPage.evaluate(()=>{
    const modal=document.querySelector('#loopOperadorCatracaDialog');
    const resumo=modal.querySelector('.loop-operador-catraca-resumo');
    const salvar=[...modal.querySelectorAll('button')]
     .find(b=>b.textContent==='Salvar programação');
    const topo=resumo.getBoundingClientRect();
    const rodape=salvar.getBoundingClientRect();
    const janela=modal.getBoundingClientRect();
    const campos=modal.querySelector('form');
    const scroll=campos.getBoundingClientRect();
    return {topo:topo.top,rodape:rodape.bottom,
     modalTopo:janela.top,modalFim:janela.bottom,
     viewport:innerHeight,campos:scroll.height,
     scrollavel:campos.scrollHeight>campos.clientHeight};
   });
   assert.ok(posicoes.topo>=posicoes.modalTopo-1&&
    posicoes.rodape<=posicoes.modalFim+1&&
    posicoes.rodape<=posicoes.viewport+1,
    'Resumo e botao Salvar precisam permanecer visiveis sem rolar a pagina');
   if(visual.mobile)assert.equal(posicoes.scrollavel,true,
    'Somente campos internos devem ter rolagem vertical no celular');
   await modal.getByRole('button',{name:'Salvar programação'}).click();
   await modal.locator('.loop-operador-catraca-rodape .mensagem-operador')
    .filter({hasText:'Programação salva e confirmada'}).waitFor();
   assert.match(await modal.locator('.loop-operador-catraca-resumo').innerText(),
    /PROGRAMAÇÃO GRAVADA NO SERVIDOR/);
   assert.equal(await operadorPage.locator('#loopOperadorAgendaConfirmada').count(),0,
    'Programação confirmada não deve recriar aviso na Distribuição');
   await modal.getByRole('button',{name:'Fechar'}).click();
   await modal.waitFor({state:'detached'});
   await operadorPage.locator('#atualizarTabuleiroIntegrado').click();
   const reaberto=operadorPage.locator('#loopOperadorCatracaDialog');
   await reaberto.waitFor({state:'visible'});
   assert.equal(await reaberto.locator('label')
    .filter({hasText:'Meta diária de centros'}).locator('input').inputValue(),'5');
   assert.match(await reaberto.locator('.loop-operador-catraca-resumo').innerText(),
    /Cada luz: 18 min/);
   assert.match(await reaberto.locator('.loop-operador-catraca-resumo').innerText(),
    /PROGRAMAÇÃO GRAVADA NO SERVIDOR/);
   assert.equal(await reaberto.locator('label').filter({hasText:'Data da meta'})
    .locator('input').inputValue(),'2099-11-22');
   await reaberto.getByRole('button',{name:'Fechar'}).click();
   await reaberto.waitFor({state:'detached'});
   assert.equal(new URL(operadorPage.url()).pathname,'/escritorio');
   await operadorPage.locator('#loopAcessoAdminMenu:not([hidden])')
    .waitFor({state:'attached'});
   // Acessar loja no papel operador explicitamente, mesmo com conta cliente ativa.
   await operadorPage.goto(base+'/loja?visao=operador');
   await operadorPage.locator('#akitemmNomeTitular').filter({
    hasText:'OPERADOR'
   }).waitFor();
   await operadorPage.locator('footer .akitemm-acesso-operador:not([hidden])')
    .click();
   await operadorPage.waitForURL(url=>url.pathname==='/administrador');
   await operadorPage.locator('#loopAdminEstado').waitFor({state:'visible'});
   await operadorPage.goto(base+'/escritorio');
   await operadorPage.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   await operadorPage.locator('#loopAcessoAdminMenu').click();
   await operadorPage.waitForURL(url=>url.pathname==='/administrador');
   await operadorPage.goto(base+'/escritorio');
   await operadorPage.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   if(visual.mobile)await operadorPage.locator('#loop03MenuIntegrado').click();
   // Regressao da sessao expirada: nao deixar o painel do relogio vazio.
   await contextoOperador.clearCookies();
   await operadorPage.locator('#abaTabuleiro').click();
   await operadorPage.locator('#atualizarTabuleiroIntegrado').click();
   await operadorPage.locator('#painelLogin').waitFor({state:'visible'});
   assert.match(await operadorPage.locator('#erroLogin').innerText(),
    /Sessão do operador encerrada/);
   await operadorPage.locator('#login').fill('OPERADOR');
   await operadorPage.locator('#senha').fill(
    'CredencialAdministrativaIsolada2026!Teste');
   await operadorPage.locator('#formLogin button[type=submit]').click();
   await operadorPage.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   if(visual.mobile)await operadorPage.locator('#loop03MenuIntegrado').click();
   await operadorPage.locator('#sair').click();
   await operadorPage.locator('#painelLogin').waitFor({state:'visible'});
   const encerrado=await operadorPage.evaluate(async()=>{
    const resposta=await fetch('/api/operador/estado',{cache:'no-store'});
    return resposta.json();
   });
   assert.deepEqual(encerrado,{operador:false});
   await contextoOperador.close();
  }
  for(const item of [
   {nome:'pc',largura:1440,altura:900},
   {nome:'celular',largura:390,altura:844}
  ]){
   // Convite público da Loja -> cadastro do Escritório, sem cookie.
   const novoNick=item.nome==='pc'?'BravoPc':'BravoCelular';
   const convite=await browser.newContext({
    viewport:{width:item.largura,height:item.altura},
    deviceScaleFactor:1,ignoreHTTPSErrors:true
   });
   const cadastro=await convite.newPage();
   cadastro.setDefaultTimeout(15000);
   // Os acessos reais base e personalizado entregam a MESMA interface.
   await cadastro.goto(base+'/minha-conta');
   await cadastro.locator('#painelLogin').waitFor({state:'visible'});
   assert.equal(await cadastro.locator('#conviteIndicadorEntrada').count(),0);
   await cadastro.goto(base+'/escritorio');
   await cadastro.locator('#painelLogin').waitFor({state:'visible'});
   assert.equal(await cadastro.locator('#conviteIndicadorEntrada').count(),0);
   await cadastro.goto(base+'/escritorio/'+nick);
   assert.equal(new URL(cadastro.url()).pathname,'/escritorio');
   assert.equal(new URL(cadastro.url()).searchParams.get('ref'),
    nick,'o link personalizado deve preservar a grafia do indicador');
   await cadastro.locator('#painelCadastro').waitFor({state:'visible'});
   assert.equal(await cadastro.locator('#painelLogin').isHidden(),true,
    'visitante com convite válido chega diretamente ao cadastro');
   assert.equal(await cadastro.locator('#conviteIndicadorEntrada').count(),0);
   assert.equal(await cadastro.locator('#cadastroIndicador').inputValue(),
    nick);
   assert.equal(await cadastro.locator('#cadastroIndicadorAviso').count(),0);
   assert.equal(await cadastro.locator('#versaoTermosCadastro').textContent(),'LOOP-TERMOS-CADASTRO');
   assert.equal(await cadastro.locator('#versaoPrivacidadeCadastro').textContent(),'LOOP-PRIVACIDADE-CADASTRO');
   assert.equal(await cadastro.locator('#documentosCadastroDetalhes summary')
    .innerText(),'Ler Termos de Uso e Privacidade');
   assert.equal(await cadastro.locator('#cadastroTermos').evaluate(el=>
    el.closest('label').textContent.trim()),
    'Li e aceito a Política de Privacidade e os Termos de Uso apresentados acima.');
   const prata=await cadastro.locator('.loop03-marca-entrada .loop03-marca-versao')
    .evaluate(el=>getComputedStyle(el).webkitTextFillColor);
   assert.equal(prata,'rgb(225, 232, 243)','3.0 sempre prateado');
   const orientacao=await cadastro.locator('#painelCadastro > p.subtexto')
    .evaluate(el=>getComputedStyle(el).color);
   assert.equal(orientacao,'rgb(238, 233, 225)',
    'orientacao do cadastro legivel no PC e celular');
   const tamanhoQuadrinho=await cadastro.locator('#cadastroTermos')
    .evaluate(el=>({largura:el.getBoundingClientRect().width,
      altura:el.getBoundingClientRect().height}));
   assert.ok(tamanhoQuadrinho.largura>=24&&tamanhoQuadrinho.altura>=24,
    'checkbox de aceite deve ser legivel e tocavel');
   await cadastro.goto(base+'/convite/loja?ref='+nick);
   // goto ja aguarda a resposta final; ler a rota evita espera circular
   // quando a vitrine fica aberta e nao redireciona o visitante ao login.
   const destinoInicial=new URL(cadastro.url());
   assert.equal(destinoInicial.pathname,'/loja',
    'o convite deve abrir a loja; atual: '+cadastro.url());
   assert.equal(destinoInicial.searchParams.get('ref'),nick,
    'o convite deve preservar o indicador ate a escolha de cadastro');
   // O visitante ve primeiro a vitrine publica, antes de cadastrar.
   await cadastro.locator('#conteudoLojaLoop').waitFor({state:'visible'});
   await cadastro.locator('#akitemmAbrirConta').click();
   await cadastro.waitForURL(url=>url.pathname==='/escritorio'&&
    url.searchParams.get('ref')===nick.toLowerCase()&&
    url.searchParams.get('cadastro')==='1');
   await cadastro.locator('#painelCadastro').waitFor({state:'visible'});
   assert.equal(await cadastro.locator('#cadastroIndicador').inputValue(),
    nick.toLowerCase());
   assert.equal(await cadastro.locator('#cadastroIndicadorAviso').count(),0);
   assert.equal(await cadastro.locator('#conviteIndicadorEntrada').count(),0);
   await cadastro.locator('#cadastroNome').fill('Pessoa Convidada');
   await cadastro.locator('#cadastroNick').fill(novoNick);
   await cadastro.locator('#cadastroEmail').fill(
    novoNick.toLowerCase()+'@example.invalid');
   await cadastro.locator('#cadastroCpf').fill(item.nome==='pc'?'52998224725':'11144477735');
   await cadastro.locator('#cadastroTelefone').fill('21988887777');
   await cadastro.locator('#cadastroSenha').fill('SenhaDoEnsaio2026!');
   await cadastro.locator('#cadastroConfirmarSenha').fill('SenhaDoEnsaio2026!');
   await cadastro.locator('#cadastroTelefone').fill('21988887777');
   await cadastro.locator('#cadastroTermos').waitFor({state:'attached'});
   await cadastro.locator('#documentosCadastroDetalhes').waitFor({state:'attached'});
   assert.equal(await cadastro.locator('#cadastroTermos').count(),1);
   await cadastro.locator('#cadastroTermos').check();
   if(await cadastro.locator('#captchaCadastroArea').isVisible()){
    const codigo=await cadastro.locator('#captchaCadastroImagem').evaluate(img=>{
     const svg=atob(img.src.split(',')[1]);
     return [...svg.matchAll(/<text[^>]*>([A-Z0-9])</g)].map(x=>x[1]).join('');
    });
    await cadastro.locator('#captchaCadastroResposta').fill(codigo);
   }
   await cadastro.locator('#formCadastro button[type=submit]').click();
   await cadastro.locator('#painelLogin').waitFor({state:'visible'});
   assert.equal(contas.listarIndicados(cliente.titularId).total,
    item.nome==='pc'?1:2);
   // Prova real tela -> API -> SQLite cifrado, nao apenas formulario valido.
   const contato=banco.prepare([
    'SELECT c.id AS titularId,k.cpf_hmac AS cpfHmac,',
    'k.cpf_ct AS cpfCifra,k.telefone_ct AS telefoneCifra',
    'FROM loop_real_contas c',
    'JOIN loop_real_contatos_cadastro k ON k.titular_id=c.id',
    'WHERE c.nick=?'
   ].join(' ')).get(novoNick);
   assert.ok(contato&&contato.cpfHmac.length===64,
    'CPF e telefone devem persistir no SQLite real da conta '+novoNick);
   assert.ok(!JSON.stringify(contato).includes('52998224725')&&
    !JSON.stringify(contato).includes('11144477735')&&
    !JSON.stringify(contato).includes('21988887777'),
    'Contato em claro nao pode ficar gravado no banco');
   assert.equal(contas.dadosTitular(contato.titularId).telefone,'21988887777');
   assert.equal(contas.dadosTitular(contato.titularId).cpfConfirmado,false);
   // Esta conta convidada ainda não confirmou e-mail: provar o contador
   // de reenvio na mesma interface, sem adulterar a conta já verificada.
   const loginConvite=await contas.entrar({
    nick:novoNick,senha:'SenhaDoEnsaio2026!'
   });
   await convite.addCookies([{
    name:COOKIE,value:loginConvite.token,url:base,
    httpOnly:true,secure:true,sameSite:'Strict'
   }]);
   await cadastro.goto(base+'/escritorio',{waitUntil:'domcontentloaded'});
   await cadastro.locator('#painelConta').waitFor({state:'visible'});
   if(item.largura<=860)
    await cadastro.locator('#loop03MenuIntegrado').click();
   await cadastro.locator('#abaConta').click();
   await cadastro.locator('#painelVerificarEmail').waitFor({state:'visible'});
   await cadastro.locator('#solicitarCodigoEmail').click();
   await cadastro.locator('#contadorReenvioEmail').waitFor({state:'visible'});
   assert.match(await cadastro.locator('#contadorReenvioEmail').innerText(),
    /Reenviar em [12]:[0-5][0-9]/);
   assert.equal(await cadastro.locator('#solicitarCodigoEmail').isDisabled(),true);
   assert.match(await cadastro.locator('#estadoEmailCodigo').innerText(),
    /Solicitação recebida/);
   await convite.close();
   const contexto=await browser.newContext({
    viewport:{width:item.largura,height:item.altura},
    deviceScaleFactor:1,ignoreHTTPSErrors:true
   });
   // Localhost é HTTP no ensaio; o cookie de prova é injetado SOMENTE
   // no navegador de teste. O login real em produção usa HTTPS+Secure.
   await contexto.addCookies([{
    name:COOKIE,value:login.token,url:base,
    httpOnly:true,secure:true,sameSite:'Strict'
   }]);
   const page=await contexto.newPage();
   page.setDefaultTimeout(15000);
   page.on('pageerror',e=>console.log('E2E_PAGE_ERROR='+e.message));
   await page.goto(base+'/escritorio',{waitUntil:'domcontentloaded'});
   await page.locator('#painelConta').waitFor({state:'visible'});
   assert.equal(await page.locator('#cadastroNick').getAttribute('maxlength'),'12');
   assert.equal(await page.locator('#login').getAttribute('maxlength'),'12');
   assert.equal(await page.locator('#conteudoResumo').isVisible(),true);
   // No operador sempre existem quatro espaços base; o cliente não recebe
   // espaços vazios: vê apenas a quantidade de banners completos publicados.
   await page.waitForFunction(()=>
    document.getElementById('loop03PistaBanners')?.dataset.carrosselDinamico==='true');
   const estadoBanners=await page.evaluate(async()=>{
    const r=await fetch('/api/loop/banners',{credentials:'same-origin'});
    if(!r.ok)throw Error('BANNER_ESTADO_INDISPONIVEL');
    return r.json();
   });
   assert.deepEqual(estadoBanners.slots.slice(0,4).map(x=>x.slot),[1,2,3,4],
    'quatro posições originais continuam guardadas para o operador');
   const publicados=estadoBanners.slots.filter(x=>x.publicado).length;
   await page.waitForFunction(esperados=>{
    const pista=document.getElementById('loop03PistaBanners');
    const visiveis=[...pista.querySelectorAll('.loop03-banner-item[data-banner-slot]')]
      .filter(x=>getComputedStyle(x).display!=='none');
    return visiveis.length===esperados;
   },publicados);
   assert.equal(await page.locator('#loop03PistaBanners .loop03-banner-item[data-banner-slot]:visible').count(),publicados,
    'o cliente vê exatamente os banners com fotos completas');
   assert.equal(await page.locator('#loop03BannerMaisReal').isHidden(),true,
    'o cliente não pode criar banners');
   assert.equal(await page.locator('.loop03-banners-pontos button').count(),publicados,
    'os pontos do carrossel seguem o total de fotos publicadas');

   // Cliente troca a foto clicando no retrato do LOOP com Minha Conta fechada.
   // A imagem deve ser salva automaticamente no SQLite real.
   const escolhaFoto=page.waitForEvent('filechooser',{timeout:12000});
   await page.locator('#loop03AlterarFotoTopo').click();
   const escolher=await escolhaFoto;
   await escolher.setFiles({
    name:'foto-perfil.png',mimeType:'image/png',buffer:gerarPngTeste()
   });
   await page.waitForFunction(()=>document.getElementById('statusFotoPerfil')
    ?.textContent.includes('Foto salva no LOOP e disponível também na AKITEMM.'));
   await page.locator('#loop03ImagemFotoTopo').waitFor({state:'visible'});
   const imagemLoop=await page.locator('#loop03ImagemFotoTopo').evaluate(
    img=>({ok:img.complete&&img.naturalWidth>0,src:img.getAttribute('src')})
   );
   assert.equal(imagemLoop.ok,true,'foto salva deve aparecer no LOOP');
   assert.match(imagemLoop.src,/^\/api\/contas\/foto-perfil/);
   assert.equal(await page.locator('#perfilCliente').isVisible(),false);
   assert.match(await page.locator('#perfilCliente').innerText(),/dozeletrasab/);
   const menuLoja=page.locator('.loop03-atalho-loja');
   const barraLoja=page.locator('.barra-conta a.loop03-loja-prata');
   assert.equal(await menuLoja.getAttribute('href'),'/loja');
   assert.equal(await barraLoja.getAttribute('href'),'/loja');
   assert.equal(await page.locator('#abaFinanceiro').isDisabled(),false);
   assert.equal(await page.locator('#abaTabuleiro').isDisabled(),false);
   assert.equal(await page.locator('#abaPosicoes').isDisabled(),false);
   assert.equal(await page.locator('#abaMeusPedidos').isDisabled(),false);
   // Aguardamos o motor preencher a tela aprovada, sem exigir quadro extra.
   await page.locator('#loop03TotalIntegrado')
    .filter({hasText:/[0-9]+\s*\/\s*10/}).waitFor();
   assert.equal(await page.locator('#loopEstadoIntegrado').count(),0);
   const geometria=await page.locator('#abaTabuleiro').evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const side=document.getElementById('loop03SidebarIntegrado');
    const box=side.getBoundingClientRect();
    return {largura:innerWidth,
     menu:{x:rect.x,y:rect.y,width:rect.width},
     lateral:{x:box.x,y:box.y,width:box.width},
     classe:side.className,
     transform:getComputedStyle(side).transform};
   });
   console.log('LOOP_GEOMETRIA_MENU_'+item.nome+'='+JSON.stringify(geometria));
   if(item.largura<=860)await page.locator('#loop03MenuIntegrado').click();
   await page.locator('#abaTabuleiro').click();
   assert.equal(await page.locator('#conteudoTabuleiro>.linha h2').innerText(),
    'PARTICIPAÇÃO DE LUCRO / LOOP 3.0');
   const filasAjustadas=await page.locator('#conteudoTabuleiro').evaluate(aba=>{
    const caixas=['quadroMotorFilaA','quadroMotorFilaB'].map(id=>
     aba.querySelector('#'+id));
    return caixas.map(caixa=>({
     altura:caixa.getBoundingClientRect().height,
     rolavel:caixa.querySelector('#motorFila'+caixa.id.slice(-1))?
      getComputedStyle(caixa.querySelector('#motorFila'+caixa.id.slice(-1))).overflowY:null
    }));
   });
   assert.ok(filasAjustadas.every(f=>f.altura>=(item.largura<=600?350:480)),
    'Filas A/B devem ser maiores e permitir dez posições com rolagem');
   assert.ok(filasAjustadas.every(f=>f.rolavel==='auto'),
    'Listas de fila com rolagem independente para dez ou mais posições');
   const relogio=page.locator('#relogioTabuleiroIntegrado');
   await relogio.waitFor({state:'visible'});
   const estadoRelogioCliente=await page.evaluate(async()=>{
    const r=await fetch('/api/loop/estado',{credentials:'same-origin',cache:'no-store'});
    const d=await r.json();
    return {status:r.status,agenda:d.agenda,
     ciclos:document.getElementById('loop03Giros24Integrado')?.innerText,
     luzes:document.getElementById('loop03LuzesHoraIntegrado')?.innerText};
   });
   assert.equal(estadoRelogioCliente.status,200);
   assert.equal(estadoRelogioCliente.agenda.origem,'CATRACA_REAL_MESMO_SQLITE');
   assert.equal(estadoRelogioCliente.agenda.metaProgramadaHoje,false,
    'uma meta com data futura não é programação do dia civil atual');
   assert.equal(estadoRelogioCliente.agenda.metaLotes.dataAlvo,'2099-11-22');
   assert.equal(estadoRelogioCliente.agenda.contadores.eventosHoje,0);
   assert.equal(estadoRelogioCliente.agenda.contadores.ciclosHoje,0);
   assert.equal(estadoRelogioCliente.ciclos,'0');
   assert.equal(estadoRelogioCliente.luzes,'0 / 00',
    'sem programação aplicável hoje, Cliente não inventa meta diária');
   assert.match(await page.locator('#tituloRelogioTabuleiro').innerText(),
    /PRÓXIMA LUZ · EVENTO/,
    'o relógio mantém a programação futura oficial sem usá-la como meta de hoje');
   assert.equal(await page.locator('#celebracaoGiroCatraca').count(),1);
   assert.equal(await page.locator('#celebracaoGiroCatraca').locator('.confete').count(),0);
   assert.equal(await page.locator('#conteudoTabuleiro').getByText(
    'Mesmo motor V6 e mesmo SQLite',{exact:false}).count(),0);
   await page.locator('#motorContadorEventos')
    .filter({hasText:/RELÓGIO DE PARTICIPAÇÃO DE LUCRO — FORA DO TURNO OU PAUSADO/})
    .waitFor();
   assert.equal(await page.locator('#estadoTabuleiroIntegrado').isHidden(),true,
    'sem mensagens duplicadas no rodapé do tabuleiro');
   assert.equal(await page.locator('#tabuleiroMotorCentro').innerText(),'',
    'esfera vazia não mostra marcador fictício');
   assert.equal(await page.locator('#motorFilaB .loop03-linha-fila').count(),9);
   assert.equal(await page.locator('#motorFilaB .loop03-bola-interativa').count(),1);
   assert.equal(await page.locator('#motorFilaB .loop03-fila-ordinal-branca').last().innerText(),'9');
   const linhaFilaB=page.locator('#motorFilaB .loop03-linha-fila').first();
   await linhaFilaB.locator('.loop03-numero-titular').filter({hasText:/^#0000001$/}).waitFor();
   assert.equal(await linhaFilaB.locator('.loop03-fila-ordinal-branca').innerText(),'1',
    'ordem branca independente da identidade');
   assert.equal(await linhaFilaB.locator('.loop03-inicial-fila').count(),1,
    'esfera de estado separada da ordem');
   assert.equal(await linhaFilaB.locator('.loop03-inicial-fila .loop03-numero-titular').innerText(),'#0000001');
   await linhaFilaB.locator('.loop03-bola-interativa').click();
   const fichaBola=page.locator('#loopDetalheBolaFila');
   await fichaBola.waitFor({state:'visible'});
   assert.match(await fichaBola.innerText(),/#1/);
   assert.doesNotMatch(await fichaBola.innerText(),/CPF:|Telefone:|E-mail:/);
   await fichaBola.getByRole('button',{name:'Fechar'}).click();
   assert.equal(await linhaFilaB.locator('.loop03-numero-titular').innerText(),'#0000001',
    'ID permanente real');
   assert.match(await linhaFilaB.innerText(),/dozeletrasab/i);
   assert.equal(await page.locator('#motorBolinha1').getAttribute('aria-label'),
    'Evento 1 aguardando');
   assert.equal(await page.locator('#motorBolinha6')
    .evaluate(el=>el.classList.contains('loop03-marcador-aceso')),false);
   if(item.largura<=860)await page.locator('#loop03MenuIntegrado').click();
   await page.route('**/api/loop/conferencia/distribuicao',route=>
    route.fulfill({status:200,contentType:'application/json',body:'{}'}));
   const espelhoPosicoes=await page.evaluate(async()=>{
    const r=await fetch('/api/loop/conferencia/distribuicao',{
     credentials:'same-origin',cache:'no-store'});
    return {status:r.status,ok:r.ok};
   });
   assert.equal(espelhoPosicoes.status,200,
    'a regressão exige o espelho de distribuição respondendo com sucesso');
   const respostaEstadoPosicoes=page.waitForResponse(r=>
    r.url().endsWith('/api/loop/estado')&&r.status()===200);
   await page.locator('#abaPosicoes').click();
   const estadoAutenticado=await (await respostaEstadoPosicoes).json();
   assert.ok(Array.isArray(estadoAutenticado.minhasPosicoes),
    'a aba consulta o estado autenticado mesmo com o espelho HTTP 200');
   const posicaoUm=estadoAutenticado.minhasPosicoes.find(p=>p.numero===1);
   assert.ok(Number.isSafeInteger(posicaoUm?.indicacoesQualificadasEnsaio),
    'o estado autenticado fornece o total de indicações da posição');
   await page.unroute('**/api/loop/conferencia/distribuicao');
   await page.locator('#posicoesPainel').filter({hasText:/#1[\s\S]*Fila B/}).waitFor();
   assert.equal(await page.locator(
    '#posicoesPainel .loop03-unidade-posicao:first-child .loop03-posicao-resumo-curto'
   ).innerText(),'Fila B · '+posicaoUm.indicacoesQualificadasEnsaio+' indicação(ões)',
    'o cartão exibe as indicações da mesma resposta autenticada');
   assert.equal(await page.locator('#posicoesPainel .loop03-unidade-posicao').count(),10,
    'a aba mostra os dez espaços, mesmo com uma só posição');
   assert.equal(await page.locator('#posicoesPainel .loop03-posicao-vazia').count(),9);
   assert.match(await page.locator('#posicoesPainel .loop03-unidade-posicao').last().innerText(),
    /Posição 10[\n\r\s\S]*Sem posição/);
   // Cada espaço tem CPF/Termos, sem exigir compra nem inventar aceites.
   const controlesCpf=page.locator('#posicoesPainel .loop03-controles-cpf-termos');
   assert.equal(await controlesCpf.count(),10,
    'dez cartões preservam os controles individuais de CPF/Termos');
   const painelVisual=page.locator('#posicoesPainel .loop03-unidade-posicao').first()
    .locator('.loop03-controles-cpf-termos');
   await painelVisual.locator(':scope > summary').click();
   await painelVisual.locator('.loop03-cpf-termos-cabecalho')
    .filter({hasText:/LOOP 3\.0/}).waitFor({state:'visible'});
   const atalhoTermos=painelVisual.locator('.loop03-abrir-regulamento-participacao');
   await atalhoTermos.waitFor({state:'visible'});
   assert.equal(await atalhoTermos.innerText(),'Ler termos de participação');
   assert.deepEqual(await painelVisual.locator('.loop03-cpf-termos-cabecalho')
    .locator(':scope > *').allTextContents(),[
     'LOOP 3.0','Programa de Incentivo Comercial',
     'Confirmação de participação','Posição #1'
    ]);
   const estiloPainel=await painelVisual.evaluate(el=>{
    const caixa=getComputedStyle(el),botao=getComputedStyle(el.querySelector('button'));
    return {fundo:caixa.backgroundImage,borda:caixa.borderTopColor,
     larguraBorda:caixa.borderTopWidth,fundoBotao:botao.backgroundImage};
   });
   assert.match(estiloPainel.fundo,/linear-gradient/);
   assert.equal(estiloPainel.borda,'rgb(198, 162, 84)');
   assert.equal(estiloPainel.larguraBorda,'1px');
   assert.match(estiloPainel.fundoBotao,/linear-gradient/);
   await painelVisual.locator('.loop03-documento-posicao > summary').click();
   const metadadoPainel=painelVisual.locator('.loop03-documento-posicao-identificacao');
   assert.equal(await metadadoPainel.count(),0,
    'o rótulo editorial não é exibido separadamente no leitor de termos');
   const leituraPainel=painelVisual.locator('.loop03-documento-posicao > p');
   await leituraPainel.filter({hasText:/FIM DO TEXTO INTEGRAL\./})
    .waitFor({state:'visible'});
   const textoPainel=await leituraPainel.evaluate(el=>el.textContent);
   const documentoPainel=documentoParticipacao();
   const textoPainelEsperado=documentoPainel.texto
    .replace(/^Versão 1\.0 — Minuta para revisão\n?/m,'')
    .replace(/^TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO$/m,
     'TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3.0')
    .replace(/\n\n(?=CAPÍTULO I —)/,'\n')
    .replace(/\n\n(?=\d{1,2}\. )/g,'\n');
   assert.equal(textoPainel,textoPainelEsperado);
   assert.doesNotMatch(await painelVisual.innerText(),/Versão 1\.0 — Minuta para revisão/,
    'nenhuma parte visível do painel repete o rótulo editorial');
   assert.doesNotMatch(textoPainel,/Documento em revisão/);
   assert.match(textoPainel,/TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3\.0\nCAPÍTULO I —/);
   assert.match(textoPainel,/TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3\.0(?!\.)/);
   assert.doesNotMatch(textoPainel,/\n\n\d{1,2}\. /);
   assert.equal((textoPainel.match(/^CAPÍTULO [IVX]+ —/gm)||[]).length,5);
   assert.equal((textoPainel.match(/^\d{1,2}\. /gm)||[]).length,35);
   if(process.argv.includes('--posicoes-only')){
    await painelVisual.screenshot({path:path.join(pasta,
     'minhas-posicoes-cpf-termos-'+item.nome+'.png')});
   }
   await painelVisual.locator(':scope > summary').click();
   assert.equal(await atalhoTermos.isVisible(),false,
    'o atalho de leitura fica recolhido dentro do painel CPF e não alonga o cartão');
   const vazio=page.locator('#posicoesPainel .loop03-unidade-posicao').nth(1);
   await vazio.locator('.loop03-controles-cpf-termos > summary').click();
   assert.equal(await vazio.locator('input[name=cpf]').isDisabled(),true);
   assert.equal(await vazio.locator('input[type=checkbox]').isDisabled(),true);
   assert.equal(await vazio.getByRole('button',{name:'Confirmar CPF e termos'}).isDisabled(),true);
   await vazio.locator('.loop03-documento-posicao > summary').click();
   const identificacaoTermos=vazio.locator('.loop03-documento-posicao-identificacao');
   assert.equal(await identificacaoTermos.count(),0,
    'não existe linha de rótulo editorial na leitura do documento');
   const campoTermos=vazio.locator('.loop03-documento-posicao > p');
   await campoTermos.filter({hasText:/FIM DO TEXTO INTEGRAL\./})
    .waitFor({state:'visible'});
   const documento=await campoTermos.evaluate(el=>el.textContent);
   const termosAprovados=documentoParticipacao();
   const documentoEsperado=termosAprovados.texto
    .replace(/^Versão 1\.0 — Minuta para revisão\n?/m,'')
    .replace(/^TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO$/m,
     'TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3.0')
    .replace(/\n\n(?=CAPÍTULO I —)/,'\n')
    .replace(/\n\n(?=\d{1,2}\. )/g,'\n');
   assert.equal(documento,documentoEsperado,
    'o painel altera título e espaçamento visual sem modificar as 35 cláusulas');
   assert.equal((documento.match(/Versão 1\.0 — Minuta para revisão/g)||[]).length,0,
    'o rótulo de estado não aparece no corpo das cláusulas');
   assert.doesNotMatch(await vazio.locator('.loop03-controles-cpf-termos').innerText(),
    /Versão 1\.0 — Minuta para revisão/,
    'o rótulo editorial não aparece em outra parte visível do cartão');
   assert.doesNotMatch(documento,/Documento em revisão/);
   assert.match(documento,/TERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO NO LOOP 3\.0\nCAPÍTULO I —/,
    'o Capítulo I vem imediatamente após o título');
   assert.equal((documento.match(/^\d{1,2}\. /gm)||[]).length,35,
    'o campo contém as 35 cláusulas');
   assert.doesNotMatch(documento,/\n\n\d{1,2}\. /,
    'cláusulas consecutivas não possuem grandes espaços vazios');
   assert.equal((documento.match(/^CAPÍTULO [IVX]+ —/gm)||[]).length,5,
    'os cinco capítulos mantêm sua separação');
   const caixaAceite=vazio.locator('input[type=checkbox]');
   assert.equal(await caixaAceite.isDisabled(),true,
    'o aceite permanece bloqueado no estado sem elegibilidade');
   assert.equal(await caixaAceite.isChecked(),false);
   assert.equal(await caixaAceite.evaluate(el=>{el.click();return el.checked;}),false,
    'o checkbox inelegível não marca nem altera a trava existente');
   await conferirCheckboxAceiteElegivel(page);
   await vazio.locator('.loop03-controles-cpf-termos > summary').click();
   assert.equal(await page.locator('#posicoesPainel .loop03-controles-cpf-termos[open]').count(),0);

   // Confirmar geometria no navegador: tres cartoes lado a lado,
   // quarto na proxima linha, mesmo no telefone em pe.
   await page.locator('#posicoesPainel .loop03-grade-posicoes')
    .waitFor({state:'visible'});
   const gradeMedida=await page.evaluate(()=>{
     // Buscar o elemento e medir no mesmo frame: uma atualizacao de dados
     // nao pode entregar um no desconectado da arvore.
     const el=document.querySelector('#posicoesPainel .loop03-grade-posicoes');
     if(!el)return {display:'AUSENTE',caixas:[]};
     const caixas=[...el.querySelectorAll(':scope > .loop03-unidade-posicao')]
      .slice(0,4).map(n=>{
       const b=n.getBoundingClientRect();
       return {x:b.left,y:b.top,width:b.width};
      });
     return {display:getComputedStyle(el).display,
      conectado:el.isConnected,
      clienteIntegrado:!!el.closest('.cliente-integrado'),
      parentWidth:el.getBoundingClientRect().width,caixas};
    });
   assert.equal(gradeMedida.display,'grid',
    'Minhas Posicoes precisa de display:grid: '+JSON.stringify(gradeMedida));
   assert.equal(gradeMedida.caixas.length,4);
   const [c1,c2,c3,c4]=gradeMedida.caixas;
   assert.ok(c1.x<c2.x&&c2.x<c3.x&&
     Math.abs(c1.y-c2.y)<3&&Math.abs(c2.y-c3.y)<3&&
     c4.y>c1.y+10&&Math.abs(c4.x-c1.x)<3&&
     c1.width<gradeMedida.parentWidth/2,
    'tres cartoes compactos por fileira, nao empilhados');
   if(process.argv.includes('--posicoes-only')){
    await page.screenshot({path:path.join(pasta,
     'minhas-posicoes-'+item.nome+'.png'),fullPage:true});
    const esperada=estadoAutenticado.minhasPosicoes.length+' / '+
     estadoAutenticado.limitePosicoesAtivas;
    assert.equal(await page.locator('#loop03TotalIntegrado').innerText(),esperada);
    assert.equal(await page.locator('#loop03CardPosicoesIntegrado').count(),1,
     'o resumo do Cliente fica separado do botão de navegação');
    const geometriaPosicoes=await page.evaluate(()=>{
     const quadro=document.getElementById('loop03CardPosicoesIntegrado');
     const titulo=document.querySelector('#loop03AbrirSeletorPosicoesIntegrado small');
     const total=document.getElementById('loop03TotalIntegrado');
     const acao=document.getElementById('loop03IrPosicoesIntegrado');
     const c=quadro.getBoundingClientRect(),t=titulo.getBoundingClientRect(),
      n=total.getBoundingClientRect(),a=acao.getBoundingClientRect();
     return {alinhamento:getComputedStyle(titulo).textAlign,
      centroTitulo:t.left+t.width/2,centroQuadro:c.left+c.width/2,
      centroTotal:n.left+n.width/2,rodape:c.bottom-a.bottom,
      acao:getComputedStyle(acao).display};
    });
    assert.equal(geometriaPosicoes.alinhamento,'center');
    assert.ok(Math.abs(geometriaPosicoes.centroTitulo-
     geometriaPosicoes.centroQuadro)<2,JSON.stringify(geometriaPosicoes));
    assert.ok(Math.abs(geometriaPosicoes.centroTotal-
     geometriaPosicoes.centroQuadro)<2,JSON.stringify(geometriaPosicoes));
    assert.ok(geometriaPosicoes.rodape>=0&&geometriaPosicoes.rodape<16,
     'botão Ver minhas posições permanece no rodapé: '+JSON.stringify(geometriaPosicoes));
    assert.equal(await page.locator('#loop03IrPosicoesIntegrado').innerText(),
     'Ver minhas posições');
    const abrirAbaCliente=async id=>{
     if(item.largura<=860&&await page.locator('#loop03MenuIntegrado')
       .getAttribute('aria-expanded')!=='true')
      await page.locator('#loop03MenuIntegrado').click();
     await page.locator('#'+id).click();
    };
    for(const id of ['abaResumo','abaTabuleiro','abaPosicoes','abaEquipe',
     'abaFinanceiro','abaMeusPedidos','abaLinks','abaConta']){
     await abrirAbaCliente(id);
     assert.equal(await page.locator('#'+id).getAttribute('aria-selected'),'true');
     assert.equal(await page.locator('#loop03CardPosicoesIntegrado').isVisible(),true,
      'quadro de posições visível na aba '+id);
     assert.equal(await page.locator('#loop03TotalIntegrado').innerText(),esperada,
      'contagem autenticada permanece na aba '+id);
     await page.locator('#loop03IrPosicoesIntegrado').click();
     await page.locator('#abaPosicoes[aria-selected="true"]').waitFor();
     await page.locator('#posicoesPainel').waitFor({state:'visible'});
    }
    await abrirAbaCliente('abaFinanceiro');
    await page.locator('#loop03AbrirSeletorPosicoesIntegrado').click();
    await page.locator('#seletorPosicoesResumo').waitFor({state:'visible'});
    assert.equal(await page.locator('#abaFinanceiro').getAttribute('aria-selected'),'true',
     'o resumo continua permitindo seleção sem trocar de aba');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#seletorPosicoesResumo').isHidden(),true);
    if(item.nome==='celular'){
     const antes=estadoAutenticado.minhasPosicoes.length;
     assert.ok(antes<estadoAutenticado.limitePosicoesAtivas);
     motorLoop.registrarCompraEnsaio({titularId:cliente.titularId,
      pedidoId:'ETAPA4_AUTO_CREATE_CELULAR'});
     await page.waitForFunction(({total,limite})=>
      document.getElementById('loop03TotalIntegrado')?.textContent===
       (total+1)+' / '+limite,
      {total:antes,limite:estadoAutenticado.limitePosicoesAtivas},
      {timeout:20000});
     assert.equal(await page.locator('#conteudoFinanceiro').isVisible(),true,
      'a posição é atualizada automaticamente sem navegar de aba');
    }
    await contexto.close();
    if(item.nome==='celular'){
     console.log('MINHAS_POSICOES_AUTENTICADAS_PC_CELULAR_OK');
     return;
    }
    continue;
   }

   if(item.largura<=860)await page.locator('#loop03MenuIntegrado').click();
   await page.locator('#abaFinanceiro').click();
   assert.equal(await page.locator('#conteudoFinanceiro').isVisible(),true);
   assert.equal(await page.locator('#finSaldoSelecionado').innerText(),'—');
   assert.equal(await page.locator('#finSaldoPosicoes').innerText(),'—');
   const minimo=await page.locator('#conteudoFinanceiro .fin-nota').innerText();
   assert.match(minimo,/Valor mínimo para saque: R\$ 25,00 \(fixo\)/);
   const blocoTopo=page.locator('#loop03AbrirSeletorPosicoesIntegrado');
   await blocoTopo.click();
   assert.equal(await page.locator('#seletorPosicoesResumo').isVisible(),true,
    'seletor de posições abre sem sair do Financeiro');
   await page.locator('#opcoesPosicoesResumo button').first().click();
   assert.equal(await page.locator('#conteudoFinanceiro').isVisible(),true,
    'seletor superior não muda de aba');
   assert.equal(await page.locator('#loop03NumeroIntegrado').innerText(),'1ª posição');
   assert.equal(await page.locator('#seletorPosicoesResumo').isHidden(),true);
   await page.locator('#finEscolherPosicoes').click();
   assert.equal(await page.locator('#finEscolherPosicoes').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#finEscolherBonus').getAttribute('aria-pressed'),'false');
   await page.locator('#finAbrirHistorico').click();
   assert.equal(await page.locator('#finHistorico').isVisible(),true);
   await page.locator('#finHistoricoMensagem').filter({
    hasText:/Sem lançamentos financeiros comprovados/
   }).waitFor();
   await page.locator('#finAbrirHistorico').click();
   assert.equal(await page.locator('#finHistorico').isHidden(),true);
   await page.locator('#finValorSaque').fill('25');
   await page.locator('#finSolicitarSaque').click();
   await page.locator('#finSaqueResposta').filter({
    hasText:/Saque indisponível no momento/
   }).waitFor();
   await conferirLayoutReal(page,'financeiro-'+item.nome,{
    mobile:item.largura<=860
   });
   const finGeometria=await page.evaluate(()=>({
    viewport:innerWidth,html:document.documentElement.scrollWidth,
    campos:[...document.querySelectorAll('#conteudoFinanceiro .fin-indicador')]
     .map(e=>({largura:Math.round(e.getBoundingClientRect().width),
      visivel:e.getBoundingClientRect().width>0}))
   }));
   assert.equal(finGeometria.campos.length,4);
   assert.equal(finGeometria.campos.every(x=>x.visivel),true);
   assert.ok(finGeometria.html<=finGeometria.viewport+1);
   await page.screenshot({path:path.join(
    pasta,'identidade-real-financeiro-'+item.nome+'.png'),fullPage:true});
   const diagnosticoTesouraria=await page.evaluate(async()=>{
    const r=await fetch('/api/loop/tesouraria-ensaio',{cache:'no-store'});
    const d=await r.json().catch(()=>({}));
    return {http:r.status,erro:d.erro||null,
     saldo:d.saldoFicticioDisponivelCentavos??null,
     valor:document.getElementById('tesourariaEnsaioSaldo').textContent,
     oculto:document.getElementById('tesourariaEnsaioModulo').hidden};
   });
   console.log('DIAGNOSTICO_FINANCEIRO_'+item.nome+'='+
    JSON.stringify(diagnosticoTesouraria));
   await page.locator('#tesourariaEnsaioSaldo').filter({
    hasText:/Disponível: R\$\s*0,00/
   }).waitFor();
   assert.equal(await page.locator('#estadoFinanceiro').textContent(),'');
   await page.locator('#tesourariaEnsaioSolicitar').click();
   await page.locator('#tesourariaEnsaioStatus').filter({
    hasText:/Solicitação indisponível/
   }).waitFor();
   assert.equal(tesourariaEnsaio.verificar().integridade,'OK');
   if(item.largura<=860)await page.locator('#loop03MenuIntegrado').click();
   await page.locator('#abaEquipe').click();
   await page.locator('#equipeResumo').filter({
    hasText:/cadastro\(s\) pelo seu link/
   }).waitFor();
   assert.match(await page.locator('#listaEquipe').innerText(),
    new RegExp(novoNick,'i'));
   const indicado=page.locator('#listaEquipe .loop03-rede-pessoa')
    .filter({hasText:new RegExp(novoNick,'i')});
   await indicado.waitFor({state:'visible'});
   assert.equal(await indicado.getAttribute('data-estado'),'vermelho',
    'cadastro pendente nunca e apresentado como qualificado');
   const menu=indicado.locator('.loop03-rede-pessoa-menu');
   assert.equal(await menu.getAttribute('aria-expanded'),'false');
   await menu.click();
   assert.equal(await menu.getAttribute('aria-expanded'),'true');
   const detalhes=indicado.locator('.loop03-rede-pessoa-detalhes');
   await detalhes.waitFor({state:'visible'});
   const botoes=detalhes.locator('.loop03-rede-posicao');
   assert.equal(await botoes.count(),10,
    'Minha Equipe preserva os dez botoes das posicoes');
   for(let n=1;n<=10;n++){
    assert.equal(await botoes.nth(n-1).innerText(),String(n));
    assert.equal(await botoes.nth(n-1).isDisabled(),true,
     'cadastro sem confirmação e qualificação não pode ser vinculado');
   }
   assert.match(await indicado.innerText(),/indicação ainda não é válida/i);
   const check=await page.evaluate(()=>fetch('/api/contas/minha-rede',{
    credentials:'same-origin',cache:'no-store'
   }).then(r=>r.json()));
   const pendente=check.indicados.find(p=>p.nick===novoNick.toLowerCase());
   assert.equal(pendente?.indicacaoValida,false);
   assert.equal(pendente?.posicaoDestinoReservada,null);
   assert.equal(check.resumo.cadastrosConfirmados,0);
   assert.equal(check.resumo.indicacoesVinculadas,0);
   assert.equal(check.resumo.aDistribuir,0);
   assert.ok(await page.locator('#equipeResumo').evaluate(el=>{
    const css=getComputedStyle(el);
    const largura=el.getBoundingClientRect().width;
    const pai=el.parentElement.getBoundingClientRect().width;
    const estiloPai=getComputedStyle(el.parentElement);
    const espaco=Number.parseFloat(estiloPai.paddingLeft||'0')+
     Number.parseFloat(estiloPai.paddingRight||'0')+
     Number.parseFloat(estiloPai.borderLeftWidth||'0')+
     Number.parseFloat(estiloPai.borderRightWidth||'0');
    return css.display==='block'&&largura>200&&
     Math.abs(largura-(pai-espaco))<=6;
   }),'total de cadastros deve ocupar toda a largura do resumo');
   await indicado.locator('.loop03-rede-pessoa-menu').click();
   await detalhes.waitFor({state:'hidden'});
   if(item.largura<=860)await page.locator('#loop03MenuIntegrado').click();
   await page.locator('#abaLinks').click();
   await page.waitForFunction(()=>
    document.getElementById('linkLoja')?.value.includes('/loja/'));
   assert.match(await page.locator('#linkLoja').inputValue(),
    /\/loja\/dozeletrasab/);
   assert.match(await page.locator('#linkEscritorio').inputValue(),
    /\/escritorio\/dozeletrasab/);
   if(item.largura<=860)await page.locator('#loop03MenuIntegrado').click();
   await page.locator('#abaConta').click();
   assert.equal(await page.locator('#perfilCliente').isVisible(),true);
   await page.locator('#perfilCliente .loop03-perfil-linha').first()
    .waitFor({state:'visible'});
   assert.equal(await page.locator('#perfilCliente .loop03-perfil-linha').count(),4);
   assert.doesNotMatch(await page.locator('#perfilCliente').innerText(),
    /LOOP-TERMOS-|LOOP-PRIVACIDADE-/);
   // Pelo painel Minha Conta a escolha NÃO grava sozinha; o botão Salvar
   // confirma a troca, usando o mesmo endpoint privado do retrato superior.
   const seletorConta=page.waitForEvent('filechooser',{timeout:12000});
   await page.locator('#formFotoPerfil .loop03-escolher-foto').click();
   await (await seletorConta).setFiles({
    name:'foto-perfil-manual.png',mimeType:'image/png',
    buffer:gerarPngTeste(120,45,65)
   });
   await page.locator('#statusFotoPerfil').filter({
    hasText:'Foto selecionada.'
   }).waitFor({state:'visible'});
   await page.locator('#formFotoPerfil button[type=submit]').click();
   await page.locator('#statusFotoPerfil').filter({
    hasText:'Foto salva no LOOP e disponível também na AKITEMM.'
   }).waitFor({state:'visible'});
   // Esta conta de prova já teve e-mail confirmado: não exibe reenvio.
   assert.equal(await page.locator('#painelVerificarEmail').isHidden(),true);
   assert.equal(await page.locator('#painelIdentidadeTeste').isHidden(),true);
   await page.screenshot({
    path:path.join(pasta,'identidade-real-escritorio-'+item.nome+'.png'),
    fullPage:true
   });
   await barraLoja.click();
   await page.waitForURL(url=>url.pathname==='/loja');
   await page.locator('#conteudoLojaLoop').waitFor({state:'visible'});
   await page.locator('#akitemmNomeTitular').filter({
    hasText:nick.toLowerCase()
   }).waitFor({state:'visible'});
   // Mesmo acabamento de marca entre as duas interfaces: LOOP e aro
   // dourados, versão 3.0 prateada (sem branco integral na loja).
   const identidadeMarca=await page.locator('.akitemm-marca-loop')
    .evaluate(el=>{
     const versao=el.querySelector('em')||el.querySelector('span:last-child');
     const aro=el.querySelector('.akitemm-anel');
     return {
      html:el.outerHTML.slice(0,1100),
      loop:getComputedStyle(el).color,
      versao:versao?getComputedStyle(versao).color:null,
      aro:aro?getComputedStyle(aro,'::before').color:null
     };
    });
   console.log('E2E_MARCA_LOJA='+JSON.stringify(identidadeMarca));
   assert.equal(identidadeMarca.loop,'rgb(247, 195, 93)',
    'LOOP no cabeçalho da loja deve ser dourado');
   assert.equal(identidadeMarca.versao,'rgb(229, 233, 241)',
    '3.0 deve permanecer prateado: '+identidadeMarca.html);
   if(identidadeMarca.aro!==null)
    assert.equal(identidadeMarca.aro,'rgb(247, 195, 93)',
     'símbolo do LOOP deve ser dourado');
   await page.locator('#akitemmFotoTitular').waitFor({state:'visible'});
   const imagemLoja=await page.locator('#akitemmFotoTitular').evaluate(
    img=>({ok:img.complete&&img.naturalWidth>0,src:img.getAttribute('src')})
   );
   assert.equal(imagemLoja.ok,true,
    'foto do LOOP também deve aparecer na AKITEMM no mesmo titular');
   assert.match(imagemLoja.src,/^\/api\/contas\/foto-perfil/);
   // Botoes internos reais da AKITEMM: dados da conta e avisos.
   await page.locator('#akitemmAbrirConta').click();
   assert.equal(await page.locator('#akitemmDadosConta').isVisible(),true);
   await page.locator('#akitemmDadosContaConteudo').filter({
    hasText:/Nome: Pessoa de Ensaio[\s\S]*E-mail: teste@example.invalid/
   }).waitFor({state:'visible'});
   assert.equal(await page.locator('#akitemmAbrirConta').getAttribute('aria-expanded'),'true');
   await page.locator('#akitemmAbrirConta').click();
   assert.equal(await page.locator('#akitemmDadosConta').isHidden(),true);
   await page.locator('#akitemmSino').click();
   await page.locator('#akitemmNotificacoesConteudo').filter({
    hasText:/E-mail confirmado/
   }).waitFor({state:'visible'});
   assert.equal(await page.locator('#akitemmSino').getAttribute('aria-expanded'),'true');
   await page.locator('#akitemmSino').click();
   assert.equal(await page.locator('#akitemmNotificacoes').isHidden(),true);
   // O convite permanece dentro do mesmo painel retrátil aprovado.
   await page.locator('#tituloDivulgarLojaLoop').click();
   const linkPessoal=page.locator('#enderecoDivulgarLojaLoop');
   assert.match(await linkPessoal.inputValue(),/\/loja\/dozeletrasab$/);
   assert.equal(await page.locator('#copiarDivulgarLojaLoop').isEnabled(),true);
   await page.locator('#copiarDivulgarLojaLoop').click();
   await page.locator('#statusDivulgarLojaLoop').filter({
    hasText:/Link pessoal copiado|Link selecionado/
   }).waitFor({state:'visible'});
   await page.locator('#akitemmMeusCursos summary').click();
   await page.locator('#akitemmAtualizarMeusCursos').click();
   await page.locator('#akitemmListaMeusCursos').filter({
    hasText:/nenhum arquivo foi liberado|Biblioteca indisponível|Arquivos digitais|arquivos digitais/i
   }).waitFor({state:'visible'});
   // Rodape tem conteudo real e documento vigente, sem inventar politicas.
   await page.locator('[data-akitemm-informacao="sobre"]').click();
   assert.match(await page.locator('#akitemmInformacaoConteudo').innerText(),
    /Loja Oficial conectada ao Escritório/);
   await page.locator('#akitemmModalInformacao [aria-label="Fechar"]').click();
   await page.locator('[data-akitemm-informacao="privacidade"]').click();
   await page.locator('#akitemmInformacaoConteudo').filter({
    hasText:/LOOP-PRIVACIDADE-2026/
   }).waitFor({state:'visible'});
   await page.locator('#akitemmModalInformacao [aria-label="Fechar"]').click();
   await page.locator('[data-akitemm-informacao="trocas"]').click();
   assert.match(await page.locator('#akitemmInformacaoConteudo').innerText(),
    /política comercial de trocas e devoluções ainda não foi publicada/i);
   await page.locator('#akitemmModalInformacao [aria-label="Fechar"]').click();
   await page.locator('[data-akitemm-informacao="contato"]').click();
   assert.equal(await page.locator('#akitemmSuporte').getAttribute('open'),'');
   assert.equal(await page.locator('#registrarPedidoLoja').isDisabled(),true);
   assert.equal(await page.locator('#akitemmBusca').isDisabled(),false);
   assert.match(await page.locator('#statusPedidoLoja').innerText(),
    /checkout real ainda não foi liberado/i);
   // Cliente vê os mesmos espaços e cores, sem ferramentas administrativas.
   await page.locator('#catalogoLojaLoop[data-perfil-vitrine="cliente"]').waitFor({state:'attached'});
   assert.equal(await page.locator('#akitemmAbasProdutos').isHidden(),false);
   assert.equal(await page.locator('#akitemmAbasProdutos button').count(),10);
   assert.equal(await page.locator('#akitemmCarregarMais').isHidden(),false);
   assert.equal(await page.locator('#catalogoLojaLoop .akitemm-slot-vazio').count(),20);
   assert.equal(await page.locator('#catalogoLojaLoop .akitemm-alca-arrastar').count(),0);
   await page.locator('#akitemmCarregarMais').click();
   assert.equal(await page.locator('#catalogoLojaLoop .akitemm-slot-vazio').count(),40);
   await page.locator('#akitemmCarregarMais').click();
   await conferirFiltrosAkitemmResponsivos(page);
   for(const filtro of ['#akitemmFiltroOfertas',...['CINZA','VERDE','DOURADO','ROXO'].map(c=>'[data-akitemm-cor="'+c+'"]'),...['cursos','fisicos','novidades','mais-vendidos'].map(c=>'[data-akitemm-categoria="'+c+'"]')]){
    const b=page.locator(filtro);
    assert.equal(await b.isDisabled(),false);
    await b.click();
    assert.equal(await b.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#catalogoLojaLoop .akitemm-slot-vazio').count(),20);
    const corFiltro=filtro.match(/data-akitemm-cor="([A-Z]+)"/);
    if(corFiltro)assert.equal(await page.locator('#catalogoLojaLoop .akitemm-slot-'+corFiltro[1].toLowerCase()).count(),20);
    await page.locator('#akitemmFiltroTodos').click();
   }
   assert.equal(await page.locator('#catalogoLojaLoop .akitemm-slot-vazio').count(),20);
   assert.equal(await page.locator('#catalogoLojaLoop [data-produto-id]').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'vitrine sem transbordamento');
   assert.match(await page.locator('#estadoLojaLoop').innerText(),
    /capacidade técnica da sua conta.*disponível\(is\) no motor/i);
   await page.screenshot({
    path:path.join(pasta,'identidade-real-loja-'+item.nome+'.png'),
    fullPage:true
   });
   await page.locator('a.akitemm-voltar').click();
   await page.waitForURL(url=>url.pathname==='/minha-conta');
   await page.locator('#painelConta').waitFor({state:'visible'});
   // Ativar operador na mesma sessao de navegador e garantir que
   // nenhum dado de titular seja apresentado como propriedade dele.
   await contexto.addCookies([{
    name:COOKIE_ADMIN,value:admin.token,url:base,
    httpOnly:true,secure:true,sameSite:'Strict'
   }]);
   await page.goto(base+'/escritorio',{waitUntil:'domcontentloaded'});
   await page.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   assert.equal(await page.locator('#loop03NickIntegrado').innerText(),'OPERADOR');
   assert.equal(await page.locator('#loopAcessoAdminMenu').getAttribute('hidden'),null);
   assert.equal(await page.locator('#abaConta').isDisabled(),false);
   // Mesmo operador com sessão de cliente pode alternar de visão em PC/celular.
   await page.goto(base+'/escritorio?visao=cliente');
   await page.locator('#loopVoltarOperador').waitFor({state:'visible'});
   const atalhosCliente=page.locator(
    '#loopVoltarOperador [data-visao-do-escritorio]');
   assert.equal(await atalhosCliente.count(),2);
   assert.equal(await atalhosCliente.nth(0).isVisible(),true);
   assert.equal(await atalhosCliente.nth(1).getAttribute('aria-current'),'page');
   await atalhosCliente.nth(0).click();
   await page.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   await page.goto(base+'/loja?visao=operador');
   await page.locator('#akitemmNomeTitular').filter({hasText:'OPERADOR'}).waitFor();
   assert.equal(await page.locator('#copiarDivulgarLojaLoop').isDisabled(),true,
    'operador nunca recebe link privado de titular anterior');
   assert.equal(await page.locator('#enderecoDivulgarLojaLoop').inputValue(),'');
   await page.locator('#akitemmAbrirConta').click();
   assert.match(await page.locator('#akitemmDadosContaConteudo').innerText(),
    /Sessão do operador/);
   assert.equal(await page.locator('#akitemmEditarConta').getAttribute('href'),'/administrador');
   await page.locator('#akitemmAbrirConta').click();
   assert.equal(await page.locator('footer .akitemm-acesso-operador').getAttribute('hidden'),null);
   // A tela administrativa consulta a MESMA base e exige outro cookie.
   await page.goto(base+'/administrador',{waitUntil:'domcontentloaded'});
   await page.locator('#loopAdminEstado')
    .filter({hasText:/Fila B: 1/}).waitFor();
   assert.equal(await page.locator('#atualizarLoopAdmin').isVisible(),true);
   await page.screenshot({
    path:path.join(pasta,'identidade-real-admin-'+item.nome+'.png'),
    fullPage:true
   });
   await contexto.close();
  }
  // Prova de ponta a ponta das FUNCIONALIDADES recentes na mesma UI
  // aprovada: pedido -> PSP ensaio -> 2 posicoes douradas -> aceite
  // individual na tela -> admin sincroniza/prepara e consulta reservas.
  catalogo.criarProduto({
   produtoId:'produtoBrowserDourado',
   titulo:'Produto ficticio dourado para prova de navegador'
  });
  catalogo.vincularOferta({
   produtoId:'produtoBrowserDourado',distribuidorId:'DIST_BROWSER',
   sku:'SKU_BROWSER_DOURADO',precoUnitCentavos:25000
  });
  classificacaoLoop.configurarProduto({
   produtoId:'produtoBrowserDourado',cor:'DOURADO',autorizado:true
  });
  catalogo.ativarProduto({produtoId:'produtoBrowserDourado',ativo:true});
  const endereco={destinatario:'Pessoa de Ensaio',cep:'27250010',
   logradouro:'Rua de Ensaio',numero:'2',bairro:'Centro',
   cidade:'Volta Redonda',uf:'RJ',complemento:''};
  const cotacaoId='COTACAO_BROWSER_DOURADO_2026';
  cotacoes.set(cotacaoId,{
   cotacaoId,titularId:cliente.titularId,cepDestino:endereco.cep,
   status:'APROVADA',expiraEm:Date.now()+600000,
   grupos:[{fornecedorId:'DIST_BROWSER',freteCentavos:1000,
    itens:[{sku:'SKU_BROWSER_DOURADO',precoUnitCentavos:25000,
     quantidade:2}]}]
  });
  const compra=await pedidosComerciais.criarPedido({
   titularId:cliente.titularId,cotacaoId,
   chaveIdempotencia:'BROWSER_COMPRA_DOURADA_UNICA_2026',
   enderecoEntrega:endereco
  });
  assert.equal(compra.status,'AGUARDANDO_PAGAMENTO');
  assert.equal(preflightCapacidade.consultar({
   titularId:cliente.titularId
  }).reservadas,2);
  const confirmado=await pedidosComerciais.confirmarPagamento({
   pedidoId:compra.pedidoId
  });
  assert.equal(confirmado.confirmado,true);
  assert.equal(confirmado.integracaoInternaEnsaio?.novasPosicoes,2);
  assert.equal(motorLoop.consultar({
   titularId:cliente.titularId
  }).minhasPosicoes.length,3);
  assert.equal(preflightCapacidade.consultar({
   titularId:cliente.titularId
  }).reservadas,0);
  for(const visual of [
   {nome:'pc',largura:1440,altura:900,mobile:false},
   {nome:'celular',largura:390,altura:844,mobile:true}
  ]){
   const contexto=await browser.newContext({
    viewport:{width:visual.largura,height:visual.altura},
    deviceScaleFactor:1,ignoreHTTPSErrors:true,
    isMobile:visual.mobile,hasTouch:visual.mobile
   });
   await contexto.addCookies([
    {name:COOKIE,value:login.token,url:base,
     httpOnly:true,secure:true,sameSite:'Strict'}
   ]);
   const pagina=await contexto.newPage();
   pagina.setDefaultTimeout(15000);
   const erros=[];
   pagina.on('pageerror',e=>erros.push(e.message));
   await pagina.goto(base+'/escritorio');
   const diagnostico=await pagina.evaluate(async()=>{
    const resposta=await fetch('/api/loop/estado',{cache:'no-store'});
    const d=await resposta.json().catch(()=>({}));
    return {http:resposta.status,erro:d.erro||null,
     filaB:d.filaB??null,quantidadePosicoes:d.minhasPosicoes?.length??null};
   });
   console.log('DIAGNOSTICO_ESTADO_CLIENTE_'+visual.nome+'='+
    JSON.stringify(diagnostico));
   await conferirLayoutReal(pagina,'escritorio-'+visual.nome,{mobile:visual.mobile});
   await pagina.locator('#loop03TotalIntegrado').filter({
    hasText:String(diagnostico.quantidadePosicoes)+' / 10'
   }).waitFor();
   assert.equal(await pagina.locator('#loopEstadoIntegrado').count(),0);
   if(visual.mobile)await pagina.locator('#loop03MenuIntegrado').click();
   await pagina.locator('#abaMeusPedidos').click();
   await pagina.locator('#listaPedidos').filter({hasText:compra.pedidoId}).waitFor();
   assert.match(await pagina.locator('#listaPedidos').innerText(),
    /Aprovado para expedição/);
   assert.equal(await pagina.locator('.indicadores-cliente').count(),0);
   assert.equal(await pagina.locator('.loop03-indicadores .loop03-indicador').count(),3);
   assert.equal(await pagina.locator('#loop03TotalIntegrado').innerText(),
    String(diagnostico.quantidadePosicoes)+' / 10');
   assert.ok((await pagina.locator('#pedidosPaginacao').innerText())
    .includes('Página 1 · 2 pedido(s) no histórico'));
   assert.equal(await pagina.locator('#pedidosAnterior').isDisabled(),true);
   assert.equal(await pagina.locator('#pedidosProximo').isDisabled(),true);
   assert.equal(await pagina.locator('#pedidosResumo').innerText(),'2 pedidos no histórico');
   assert.equal(await pagina.locator('#conteudoMeusPedidos #atualizarPedidos').isVisible(),true);
   await pagina.locator('#listaPedidos .loop03-pedido-remessas > summary').first().click();
   assert.equal(await pagina.locator('#listaPedidos .loop03-pedido-remessas[open]').count(),1);
   assert.ok((await pagina.locator('#listaPedidos .loop03-pedido-remessas').first().innerText())
    .includes('Fornecedor'));
   const estiloNavegacao=await pagina.locator('#conteudoMeusPedidos .loop03-pedidos-paginacao')
    .evaluate(el=>getComputedStyle(el).display);
   assert.equal(estiloNavegacao,'grid',
    'a navegação de pedidos não pode empilhar botões grandes');
   if(visual.mobile)await pagina.locator('#loop03MenuIntegrado').click();
   await pagina.locator('#abaPosicoes').click();
   const confirmarAzul=pagina.locator('#posicoesPainel form.loop03-aceite-posicao');
   const aguardados=visual.mobile?1:2;
   // O controle fica recolhido para conservar os três cartões por fileira.
   // A confirmação individual só pode ser tocada após a expansão.
   await pagina.locator('#posicoesPainel .loop03-controles-cpf-termos')
    .filter({has:pagina.locator('form.loop03-aceite-posicao')})
    .first().locator(':scope > summary').click();
   await confirmarAzul.first().locator('button[type=submit]').waitFor({
    state:'visible'
   });
   assert.equal(await pagina.locator('#posicoesPainel .loop03-unidade-posicao').count(),10,
    'a lista mista mantém todos os espaços disponíveis');
   assert.equal(await pagina.locator('#posicoesPainel .loop03-posicao-vazia').count(),7,
    'três posições ocupadas não escondem sete vagas');
   assert.equal(await confirmarAzul.count(),aguardados,
    'cada posicao pendente precisa ter seu proprio aceite');
   const form=confirmarAzul.first();
   await form.locator('details summary').click();
   await form.locator('input[name=cpf]').fill('52998224725');
   await form.locator('input[type=checkbox]').check();
   await form.locator('button[type=submit]').click();
   await pagina.waitForFunction(quantidade=>
    document.querySelectorAll(
     '#posicoesPainel form.loop03-aceite-posicao'
    ).length===quantidade,aguardados-1);
   assert.equal(lotes.verificar().aceitesIndividuaisEnsaio,
    visual.mobile?2:1);
   const estadoCliente=await pagina.evaluate(async()=>{
    const r=await fetch('/api/loop/estado',{cache:'no-store'});
    return r.json();
   });
   assert.equal(estadoCliente.minhasPosicoes.length,3);
   assert.equal(estadoCliente.minhasPosicoes.filter(
    x=>x.estadoAdesao==='ACEITE_ENSAIO').length,visual.mobile?2:1);
   await pagina.screenshot({
    path:path.join(pasta,'integrado-posicoes-azul-'+visual.nome+'.png'),
    fullPage:true
   });
   if(visual.mobile)await pagina.locator('#loop03MenuIntegrado').click();
   await pagina.locator('#abaTabuleiro').click();
   await pagina.locator('#motorContadorEventos').filter({
    hasText:/RELÓGIO DE PARTICIPAÇÃO DE LUCRO —/
   }).waitFor();
   assert.equal(await pagina.locator('#estadoTabuleiroIntegrado').isHidden(),true,
    'mensagem do rodapé só reaparece diante de erro real');
   assert.doesNotMatch(await pagina.locator('#motorContadorEventos').innerText(),
    /eventos confirmados|de 6 eventos|0\s*\/\s*6|6\s*\/\s*6|relógio de teste/i);
   const centroPersistido=estadoCliente.tabuleiro?.centro;
   const centroEsperado=centroPersistido?
    (centroPersistido.dourada? 
     (centroPersistido.numeroVisual?'#'+centroPersistido.numeroVisual:'●'):
     '#'+centroPersistido.numero):'';
   assert.equal(await pagina.locator('#tabuleiroMotorCentro').innerText(),
    centroEsperado,'centro segue o estado do motor, nao um valor fixo');
   assert.equal(await pagina.locator('#motorBolinha6')
    .evaluate(el=>el.classList.contains('loop03-marcador-aceso')),false);
   assert.equal(await pagina.locator('#motorFilaB .loop03-linha-fila').count(),
    Math.max(9,Math.min(100,estadoCliente.filaB)),'lugares livres até 9, sem limitar a fila existente');
   assert.equal(await pagina.locator('#motorFilaB .loop03-bola-interativa').count(),
    Math.min(100,estadoCliente.filaB),'somente posições existentes têm bola');
   await pagina.screenshot({
    path:path.join(pasta,'integrado-tabuleiro-'+visual.nome+'.png'),
    fullPage:true
   });
   await pagina.goto(base+'/loja');
   await pagina.waitForFunction(()=>document.getElementById('copiarDivulgarLojaLoop')?.disabled===false);
   await pagina.locator('#akitemmDetalhesPedidos summary').click();
   await pagina.locator('#atualizarPedidosLoja').click();
   await pagina.locator('#pedidosLojaLoop').filter({
    hasText:compra.pedidoId
   }).waitFor({state:'visible'});
   assert.equal(await pagina.locator('#pedidosLojaLoop li').count(),2);
   const loja=pagina.locator('#estadoLojaLoop');
   await conferirLayoutReal(pagina,'loja-'+visual.nome,{mobile:visual.mobile});
   await loja.filter({hasText:/capacidade técnica da sua conta/}).waitFor();
   await pagina.waitForFunction(()=>!document.getElementById('akitemmBusca').disabled);
   assert.equal(await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id]').count(),1);
   // Mesmo cadastro de entrega do operador, habilitado somente para cliente.
   const diagnosticoEntrega=await pagina.evaluate(async()=>{
    const m=await fetch('/api/contas/me',{credentials:'same-origin'});
    const d=m.ok?await m.json():null;
    const op=await fetch('/api/operador/estado',{
     credentials:'same-origin'
    }).then(r=>r.json());
    return {
     inputDisabled:document.querySelector('#akitemmFormEntrega input[name=cep]')?.disabled,
     botaoDisabled:document.querySelector('#akitemmFormEntrega button[type=submit]')?.disabled,
     status:document.querySelector('#akitemmStatusEntrega')?.textContent,
     cliente:m.status===200,csrfPresente:typeof d?.csrf==='string',
     operador:op.operador===true
    };
   });
   assert.equal(await pagina.locator(
    '#akitemmFormEntrega input[name=cep]').isEnabled(),true,
    'Campo de CEP precisa funcionar como cliente: '+
     JSON.stringify(diagnosticoEntrega));
   assert.equal(await pagina.locator(
    '#akitemmFormEntrega button[type=submit]').isEnabled(),true);
   assert.equal(await pagina.locator('#registrarPedidoLoja').isDisabled(),true);
   const verificacaoInvalida=await pagina.evaluate(async()=>{
    const me=await (await fetch('/api/contas/me',{
     credentials:'same-origin'
    })).json();
    const resp=await fetch('/api/loja/entrega/verificar-cep',{
     method:'POST',headers:{'Content-Type':'application/json',
      'X-Loop-Csrf':me.csrf},
     credentials:'same-origin',body:JSON.stringify({cep:'invalid'})
    });
    return {status:resp.status,dados:await resp.json()};
   });
   assert.equal(verificacaoInvalida.status,400);
   assert.equal(verificacaoInvalida.dados.checkoutReal,false);
   await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id] button').click();
   assert.match(await pagina.locator('#akitemmProdutoInlineConteudo').innerText(),
    /Frete e compra dependem da integração comercial/);
   // Aparência idêntica para produto próprio e produto de terceiro.
   const textoVitrine=await pagina.locator(
    '#catalogoLojaLoop .produto-loja-loop[data-produto-id]'
   ).first().innerText();
   assert.doesNotMatch(textoVitrine,/Produto próprio|Fornecedor próprio/);
   // Interface real da restrição regional: a tarja só aparece APÓS CEP.
   // O servidor valida geografia separadamente; este mock prova somente a tela.
   await pagina.locator('#akitemmEntrega summary').click();
   await pagina.route('**/api/loja/entrega/verificar-cep',route=>
    route.fulfill({status:422,contentType:'application/json',
     body:JSON.stringify({
      entregaDisponivel:false,produtosForaDaRegiao:['produto-um'],
      checkoutReal:false,autorizaCobranca:false
     })})
   );
   await pagina.evaluate(()=>{
    const form=document.getElementById('akitemmFormEntrega');
    const campos={
     destinatario:'Pessoa Teste',cep:'20010000',
     logradouro:'Rua Teste',numero:'10',bairro:'Centro',
     cidade:'Rio de Janeiro',uf:'RJ',telefone:'11999999999'
    };
    for(const [nome,valor] of Object.entries(campos)){
     const input=form.elements.namedItem(nome);
     if(input)input.value=valor;
    }
    form.requestSubmit();
   });
   await pagina.locator('#akitemmStatusEntrega.akitemm-alerta-regiao')
    .filter({hasText:'não está disponível para entrega'}).waitFor();
   assert.equal(await pagina.locator('#akitemmStatusEntrega').getAttribute('role'),'alert');
   assert.equal(await pagina.locator('#registrarPedidoLoja').isDisabled(),true);
   await pagina.locator('#akitemmFormEntrega input[name=cep]').fill('27213000');
   assert.equal(await pagina.locator('#akitemmStatusEntrega').evaluate(
    el=>el.classList.contains('akitemm-alerta-regiao')),false);
   await pagina.unroute('**/api/loja/entrega/verificar-cep');
   // Carrinho interno no banco REAL: adicionar, atualizar quantidade,
   // recarregar a loja e esvaziar, sem criar um pedido ou pagamento.
   await pagina.locator('#akitemmProdutoInlineConteudo button[aria-label^="Adicionar "]').click();
   await pagina.locator('#akitemmTotalItens').filter({hasText:'1'})
    .waitFor({state:'visible'});
   assert.equal(await pagina.locator('#itensLojaLoop .item-carrinho-loja').count(),1);
   assert.match(await pagina.locator('#totalLojaLoop').innerText(),/Aguardando cotação/);
   const antes=await pagina.evaluate(()=>fetch('/api/loja/carrinho',{
    credentials:'same-origin',cache:'no-store'
   }).then(r=>r.json()));
   assert.equal(antes.quantidadeTotal,1);
   assert.equal(antes.financeiroReal,false);
   assert.equal(antes.checkoutReal,false);
   await pagina.reload();
   await pagina.locator('#itensLojaLoop .item-carrinho-loja').waitFor({
    state:'visible'
   });
   assert.equal(await pagina.locator('#akitemmTotalItens').innerText(),'1');
   await pagina.locator('#itensLojaLoop [aria-label^="Aumentar quantidade"]').click();
   await pagina.locator('#akitemmTotalItens').filter({hasText:'2'}).waitFor();
   await pagina.locator('#itensLojaLoop [aria-label^="Reduzir quantidade"]').click();
   await pagina.locator('#akitemmTotalItens').filter({hasText:'1'}).waitFor();
   await pagina.locator('#akitemmLimparCarrinho').click();
   await pagina.locator('#akitemmTotalItens').filter({hasText:'0'}).waitFor();
   assert.equal(await pagina.locator('#itensLojaLoop .item-carrinho-loja').count(),0);
   assert.equal(await pagina.locator('#registrarPedidoLoja').isDisabled(),true);
   await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id] button').click();
   await pagina.locator('#akitemmVoltarProdutos').click();
   await pagina.locator('#akitemmBusca').fill('inexistente xyz');
   await pagina.locator('#akitemmResultadoProdutos').filter({
    hasText:/Nenhum produto encontrado/
   }).waitFor();
   assert.equal(await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id]')
    .count(),0);
   await pagina.locator('#akitemmFiltroTodos').click();
   await pagina.locator('[data-akitemm-cor="DOURADO"]').click();
   assert.equal(await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id]')
    .count(),1);
   await pagina.locator('#atualizarCatalogoLoja').click();
   await pagina.locator('#akitemmFiltroTodos').click();
   await pagina.locator('[data-akitemm-categoria="novidades"]').click();
   assert.equal(await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id]').count(),1);
   await pagina.locator('#akitemmFiltroTodos').click();
   await pagina.locator('[data-akitemm-categoria="mais-vendidos"]').click();
   assert.equal(await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id]').count(),1);
   await pagina.locator('#akitemmFiltroTodos').click();
   assert.equal(await pagina.locator('#catalogoLojaLoop .produto-loja-loop[data-produto-id]')
    .count(),1);
   assert.equal(await pagina.locator('#registrarPedidoLoja').isDisabled(),true);
   assert.equal(await pagina.locator('#akitemmBusca').isEnabled(),true);
   await pagina.screenshot({
    path:path.join(pasta,'integrado-loja-'+visual.nome+'.png'),
    fullPage:true
   });
   // Cliente permanece cliente ate que o cookie administrativo seja validado.
   await contexto.addCookies([{
    name:COOKIE_ADMIN,value:admin.token,url:base,
    httpOnly:true,secure:true,sameSite:'Strict'
   }]);
   await pagina.goto(base+'/escritorio');
   await pagina.locator('#loopOperadorAtalhos').waitFor({state:'visible'});
   assert.equal(await pagina.locator('#loop03NickIntegrado').innerText(),'OPERADOR');
   assert.equal(await pagina.locator('#abaFinanceiro').isDisabled(),false);
   assert.equal(await pagina.locator('#loopAcessoAdminMenu').getAttribute('hidden'),null);
   await pagina.goto(base+'/loja?visao=operador');
   await pagina.locator('#akitemmNomeTitular').filter({hasText:'OPERADOR'}).waitFor();
   assert.equal(await pagina.locator('footer .akitemm-acesso-operador').getAttribute('hidden'),null);
   await pagina.goto(base+'/administrador');
   const integrado=pagina.locator('#integracaoQualificadaEstado');
   await integrado.filter({hasText:/Confirmadas: 2/}).waitFor();
   assert.equal(await pagina.locator('#sincronizarComprasLoop').isEnabled(),true);
   await pagina.locator('#sincronizarComprasLoop').click();
   await integrado.filter({hasText:/Sincronizado:/}).waitFor();
   await pagina.locator('#atualizarReservasVencidasAdmin').click();
   await pagina.locator('#estadoReservasVencidasAdmin').filter({
    hasText:/Reservas de pedidos sem posição: 0/
   }).waitFor();
   if(visual.nome==='pc'){
    await pagina.locator('#prepararTabuleiroLoop').click();
    await pagina.waitForFunction(()=>!document.getElementById('prepararTabuleiroLoop').disabled);
    await integrado.filter({hasText:/Eventos: 0\/6/}).waitFor();
    assert.equal(motorLoop.consultar().tabuleiro.eventosNoCiclo,0,
     'preparar centro não executa eventos da Distribuição');
    // O operador autoriza no controle existente; só então o worker consome.
    await pagina.locator('#modoCatracaAdmin').selectOption('MANUAL');
    await pagina.locator('#metaCentrosDiaAdmin').fill('0');
    await pagina.locator('#metaDataAlvoAdmin').fill('');
    await pagina.locator('#limiteCatracaAdmin').fill('');
    await pagina.locator('#inicioCatracaAdmin').fill('00:00');
    await pagina.locator('#fimCatracaAdmin').fill('00:00');
    const salvou=pagina.waitForResponse(r=>r.url().endsWith('/api/admin/loop/controle')&&r.request().method()==='POST');
    await pagina.locator('#salvarCatracaAdmin').click();
    assert.equal((await salvou).status(),200);
    await pagina.locator('#estadoCatracaAdmin').filter({hasText:/Política.*salva/}).waitFor();
    const {OperacaoCatracaAdminSQLite}=require('../src/producao/operacao-catraca-admin-sqlite');
    const executor=new OperacaoCatracaAdminSQLite({banco,motor:motorLoop});
    const executou=integradorComercialEnsaio.processarDistribuicao({controle:executor});
    assert.equal(executou.processado,true,JSON.stringify({resultado:executou,controle:executor.consultar()}));
    await pagina.locator('#atualizarIntegracaoLoop').click();
    await integrado.filter({hasText:/Luzes: 1\/6/}).waitFor();
    await pagina.locator('#pausarCatracaAdmin').click();
    await pagina.waitForFunction(()=>document.getElementById('modoCatracaAdmin').value==='PAUSADA');
    await pagina.locator('#estadoCatracaAdmin').filter({hasText:/Política.*salva/}).waitFor();
    assert.equal(integradorComercialEnsaio.processarDistribuicao({controle:executor}).processado,false);
    assert.equal(motorLoop.consultar().tabuleiro.eventosNoCiclo,1,
     'Pausar mantém evento anterior e bloqueia nova execução');
   }else{
    await pagina.locator('#atualizarLoopAdmin').click();
    await pagina.locator('#loopAdminEstado').filter({hasText:/Fila B:/}).waitFor();
    await pagina.locator('#atualizarJornadaAdmin').click();
    await pagina.locator('#estadoJornadaComercial').filter({
     hasText:/aguardam homologação|AGUARDA_PROVEDORES/
    }).waitFor();
    assert.equal(await pagina.locator('#reprocessarJornadaAdmin').isDisabled(),
     true);
   }
   await conferirLayoutReal(pagina,'admin-'+visual.nome,{mobile:visual.mobile});
   const tamanho=await pagina.evaluate(()=>({
    largura:window.innerWidth,
    conteudo:document.documentElement.scrollWidth,
    corpo:document.body.scrollWidth
   }));
   assert.ok(tamanho.conteudo<=tamanho.largura+1,
    'Painel administrativo sem corte horizontal: '+JSON.stringify(tamanho));
   await pagina.screenshot({
    path:path.join(pasta,'integrado-admin-'+visual.nome+'.png'),
    fullPage:true
   });
   assert.deepEqual(erros,[],
    'Nenhuma excecao JavaScript no navegador aprovado '+visual.nome);
   await contexto.close();
  }
  assert.equal(lotes.verificar().aceitesIndividuaisEnsaio,2);
  assert.equal(motorLoop.consultar().tabuleiro.eventosNoCiclo,1);
  console.log('NAVEGADOR_REAL_INTEGRADO=PC_E_CELULAR_CONTROLES_COM_PSP_ENSAIO');
  assert.equal(banco.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  console.log('NAVEGADOR_IDENTIDADE_REAL=PC_E_CELULAR_APROVADOS_SEM_CHECKOUT');
 }finally{
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(pastaTls,{recursive:true,force:true});
  banco.close();
 }
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1});
