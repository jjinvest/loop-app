'use strict';
// Validação Chromium isolada da Central real; banco em memória, sem serviços reais.
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const {DatabaseSync}=require('node:sqlite');
const {chromium}=require('playwright');
const {IdentidadeClienteLoopReal}=require('../src/producao/identidade-cliente-loop-sqlite');
const {SessaoAdminComercialSQLite,COOKIE_ADMIN}=require('../src/producao/sessao-admin-comercial-sqlite');
const {CatalogoMultiDistribuidoresSQLite}=require('../src/producao/catalogo-multidistribuidores-sqlite');
const {ControleEconomicoLojaSQLite}=require('../src/producao/controle-economico-loja-sqlite');
const {AuditoriaOperacionalSQLite}=require('../src/producao/auditoria-operacional-sqlite');
const {ManutencaoComercialSQLite}=require('../src/producao/manutencao-comercial-sqlite');
const {PedidosComerciaisSQLite}=require('../src/producao/pedidos-comerciais-sqlite');
const {ClassificacaoComercialLoopSQLite}=require('../src/producao/classificacao-comercial-loop-sqlite');
const {criarAppIdentidadeLoop}=require('../src/producao/servidor-identidade-loop');
const password='CredencialAdministrativaIsolada2026!Teste';
async function main(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 const terms={versao:'LOOP-BROWSER-TEST',texto:'Este documento descreve exclusivamente um ambiente fictício de ensaio da Central Administrativa. Nenhum cadastro, pedido, saldo, pagamento ou operação real é criado, autorizado ou movimentado durante a validação automatizada.'};
 const contas=new IdentidadeClienteLoopReal({banco:db,chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32),termos:terms,privacidade:terms,enviarEmail:async()=>true});
 const auditoria=new AuditoriaOperacionalSQLite({banco:db,chaveAuditoria:randomBytes(32)});
 const manutencao=new ManutencaoComercialSQLite({banco:db,auditoria});
 const catalogo=new CatalogoMultiDistribuidoresSQLite({banco:db,distribuidorHomologado:()=>false,auditoria,manutencao});
 const controle=new ControleEconomicoLojaSQLite({banco:db,auditoria,manutencao});
 const sessoes=new SessaoAdminComercialSQLite({banco:db,chaveAdmin:randomBytes(32),credencialAdmin:password});
 new PedidosComerciaisSQLite({banco:db,chavePedidos:randomBytes(32),consultarCotacaoConfiavel:async()=>null,consultarPagamentoPsp:async()=>null});
 const classificacaoLoop=new ClassificacaoComercialLoopSQLite({banco:db,auditoria,manutencao});
 const app=criarAppIdentidadeLoop({contas,origemHttps:'https://central-browser.invalid',permitirCadastro:true,adminComercial:{catalogo,controle,sessoes,auditoria,manutencao,classificacaoLoop}});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 let browser;
 try{
  const base='http://127.0.0.1:'+server.address().port;
  // Token de sessão emitido pelo mesmo provedor autenticado; nunca é uma conta de produção.
  const {token}=sessoes.autenticar(password);
  browser=await chromium.launch({headless:true});
  for(const viewport of [{width:1440,height:900,label:'desktop'},{width:390,height:844,label:'mobile'}]){
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height}});
   await context.addCookies([{name:COOKIE_ADMIN,value:token,url:base,httpOnly:true,sameSite:'Strict'}]);
   const page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'/administrador');
   await page.getByRole('navigation',{name:'Áreas da Central do Administrador'}).waitFor();
   for(const [label,anchor] of [['Catálogo e estoque','central-catalogo'],['Vitrine e banners','central-vitrine'],['LOOP e distribuição','central-loop'],['Relatórios e acessos','central-relatorios']]){
    const link=page.getByRole('link',{name:label,exact:true});await link.click();
    assert.equal(new URL(page.url()).hash,'#'+anchor);
    assert.equal(await page.locator('#'+anchor).count(),1,'seção '+anchor+' única');
   }
   assert.equal(await page.getByRole('link',{name:'Abrir gestão operacional'}).getAttribute('href'),'/escritorio?visao=operador');
   const dimensions=await page.evaluate(()=>({width:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth}));
   assert.ok(dimensions.doc<=dimensions.width+1&&dimensions.body<=dimensions.width+1,viewport.label+' sem corte horizontal: '+JSON.stringify(dimensions));
   assert.deepEqual(errors,[],viewport.label+' sem erros JS');
   await page.screenshot({path:'artifacts/central-admin-'+viewport.label+'.png',fullPage:true});
   await context.close();
   console.log('Chromium '+viewport.label+': navegação, atalhos, ausência de overflow e erros JS aprovados.');
  }
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));db.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
