'use strict';
process.env.NODE_ENV='test';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const express=require('express');
const {GovernancaRegulamentoParticipacaoEnsaioSQLite,sha}=require('../src/producao/governanca-regulamento-participacao-ensaio-sqlite');
const {AuditoriaOperacionalSQLite}=require('../src/producao/auditoria-operacional-sqlite');
const {SessaoAdminComercialSQLite,COOKIE_ADMIN}=require('../src/producao/sessao-admin-comercial-sqlite');
const {montarGatewayAdminComercial}=require('../src/producao/gateway-admin-comercial');
const ORIGEM='https://admin.example.invalid';

test('governanca do regulamento integra sessão admin, CSRF, SQLite e auditoria append-only',async t=>{
 const pasta=fs.mkdtempSync(path.join(os.tmpdir(),'loop-gov-api-'));
 const arquivo=path.join(pasta,'identidade.sqlite');
 let db=new DatabaseSync(arquivo),server;
 t.after(()=>{if(server)server.close();if(db)db.close();fs.rmSync(pasta,{recursive:true,force:true});});
 db.exec('PRAGMA foreign_keys=ON; CREATE TABLE loop_real_contas(id TEXT PRIMARY KEY); CREATE TABLE loop_real_fin_lancamentos(id INTEGER PRIMARY KEY,origem TEXT UNIQUE,titular_id TEXT,grupo TEXT,movimento TEXT,valor_centavos INTEGER,comprovante_id TEXT,criado_em INTEGER);');
 const gov=new GovernancaRegulamentoParticipacaoEnsaioSQLite({banco:db,verificarRevisaoExterna:()=>true});
 const audit=new AuditoriaOperacionalSQLite({banco:db,chaveAuditoria:randomBytes(32)});
 const sessoes=new SessaoAdminComercialSQLite({banco:db,chaveAdmin:randomBytes(32),credencialAdmin:'credencial-administrativa-de-teste'});
 const sessao=sessoes.autenticar('credencial-administrativa-de-teste');
 const app=express();app.use(express.json({limit:'32kb'}));
 montarGatewayAdminComercial(app,{sessoes,controle:{
  listarOfertas:()=>[],definirCusto:()=>{},atualizarPrecoVenda:()=>{},csvContador:()=>''
 },catalogo:{criarProduto:()=>{},vincularOferta:()=>{},listarProdutosAdministrativos:()=>[]},auditoria:audit,
  contas:{banco:db},governancaRegulamento:gov,origemHttps:ORIGEM});
 server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 const rota='/api/admin/loop/regulamento/governanca';
 const cookie=`${COOKIE_ADMIN}=${sessao.token}`;
 const semLogin=await fetch(base+rota);
 assert.equal(semLogin.status,401);
 const semCsrf=await fetch(base+rota+'/criterios',{method:'POST',headers:{Cookie:cookie,Origin:ORIGEM,'Content-Type':'application/json'},body:'{}'});
 assert.equal(semCsrf.status,403);
 const criterios={vigenciaDe:'2026-12-04',produtosElegiveis:[{produtoId:'produto-teste',regra:'PEDIDO_CONFIRMADO'}],
  regrasBonus:[{codigo:'BONUS_INDICACAO',condicao:'venda teste confirmada'}],
  divulgacaoPublicaRef:'fixture:criterios:publicados',divulgacaoPublicaSha256:'a'.repeat(64)};
 const enviar=async(sufixo,body)=>fetch(base+rota+sufixo,{method:'POST',headers:{Cookie:cookie,Origin:ORIGEM,
  'Content-Type':'application/json','x-loop-admin-csrf':sessao.csrf},body:JSON.stringify(body)});
 const salvo=await enviar('/criterios',{versao:'CRITERIOS-API-TESTE-1',criterios});
 assert.equal(salvo.status,201,await salvo.text());
 const consulta=await fetch(base+rota+'?criteriosVersao=CRITERIOS-API-TESTE-1',{headers:{Cookie:cookie}});
 assert.equal(consulta.status,200);
 const estado=await consulta.json();
 assert.equal(estado.criterios.snapshot.vigenciaDe,'2026-12-04');
 assert.equal(estado.financeiroReal,false);
 assert.equal(estado.aceiteDefinitivoHabilitado,false);
 const politica={documentoSha256:'b'.repeat(64),finalidades:['COMPROVACAO_ACEITE_LOOP'],
  dadosMinimizados:['CPF_HMAC'],retencaoRef:'fixture:retencao:api',
  direitosTitularRef:'fixture:direitos:api',retencao:{criterios:['ACEITES','OBRIGACOES']}};
 const politicaResp=await enviar('/privacidade',{versao:'PRIVACIDADE-API-TESTE-1',politica});
 assert.equal(politicaResp.status,201,await politicaResp.text());
 const evidenciaResp=await enviar('/evidencias-origem',{referencia:'origem:api:lote1',tipo:'EXTRATO_BANCARIO',
  natureza:'APORTE_PROPRIO',comercialRef:'comprovante:aporte-teste',valorCentavos:10000,
  ocorridoEm:1800000000000,evidenciaSha256:'c'.repeat(64),documentoRef:'doc:aporte:api'});
 assert.equal(evidenciaResp.status,201,await evidenciaResp.text());
 const revisar=async(tipo,versao,alvoHash,relatorioSha256)=>{
  const r=await enviar('/revisoes-externas',{tipo,versao,alvoHash,
   relatorioRef:'fixture:relatorio:'+tipo.toLowerCase(),relatorioSha256,
   revisorRef:'fixture:revisor:teste',resultado:'APROVADO'});
  assert.equal(r.status,201,await r.text());
 };
 await revisar('CRITERIOS_COMERCIAIS','CRITERIOS-API-TESTE-1',estado.criterios.hash,'d'.repeat(64));
 const privConsulta=await (await fetch(base+rota+'?criteriosVersao=CRITERIOS-API-TESTE-1&privacidadeVersao=PRIVACIDADE-API-TESTE-1',{headers:{Cookie:cookie}})).json();
 await revisar('PRIVACIDADE','PRIVACIDADE-API-TESTE-1',privConsulta.privacidade.hash,'e'.repeat(64));
 const {HASH:hashRegulamento}=require('../src/producao/regulamento-participacao-loop-v1');
 await revisar('JURIDICA_REGULAMENTO','LOOP-PARTICIPACAO-1.0-MINUTA',hashRegulamento,'f'.repeat(64));
 await revisar('ORIGEM_RECURSOS','origem:api:lote1','c'.repeat(64),'1'.repeat(64));
 db.exec("INSERT INTO loop_real_contas(id) VALUES('titular-teste'); INSERT INTO loop_real_fin_lancamentos(id,origem,titular_id,grupo,movimento,valor_centavos,comprovante_id,criado_em) VALUES(41,'bonus:api-teste','titular-teste','BONUS','CREDITO',5000,'doc:aporte:api',1800000000000);");
 const obrigacao=await enviar('/obrigacoes',{lancamentoId:41,evidenciaRef:'origem:api:lote1',
  criteriosVersao:'CRITERIOS-API-TESTE-1',privacidadeVersao:'PRIVACIDADE-API-TESTE-1'});
 assert.equal(obrigacao.status,201,await obrigacao.text());
 const final=await (await fetch(base+rota+'?criteriosVersao=CRITERIOS-API-TESTE-1&privacidadeVersao=PRIVACIDADE-API-TESTE-1',{headers:{Cookie:cookie}})).json();
 assert.equal(final.obrigacoes.length,1);
 assert.equal(final.obrigacoes[0].lancamentoId,41);
 assert.equal(final.obrigacoes[0].valorCentavos,5000);
 assert.equal(final.aceiteDefinitivoHabilitado,false);
 assert.equal(audit.verificar().integra,true);
 for(const acao of ['LOOP_REG_CRITERIOS_VERSIONADOS','LOOP_REG_PRIVACIDADE_VERSIONADA',
  'LOOP_REG_EVIDENCIA_ORIGEM_REGISTRADA','LOOP_REG_REVISAO_EXTERNA_REGISTRADA','LOOP_REG_OBRIGACAO_CONSTITUIDA'])
  assert.ok(db.prepare('SELECT 1 FROM loja_real_auditoria_admin WHERE acao=?').get(acao),acao);
 assert.throws(()=>db.prepare('DELETE FROM loop_real_reg_criterios_ensaio WHERE versao=?').run('CRITERIOS-API-TESTE-1'));
 await new Promise(resolve=>server.close(resolve));server=null;db.close();db=null;
 db=new DatabaseSync(arquivo);db.exec('PRAGMA foreign_keys=ON');
 const recuperada=new GovernancaRegulamentoParticipacaoEnsaioSQLite({banco:db});
 assert.equal(recuperada.consultarCriterios('CRITERIOS-API-TESTE-1').snapshot.vigenciaDe,'2026-12-04');
 assert.equal(recuperada.obrigacoes().length,1);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM loja_real_auditoria_admin WHERE acao='LOOP_REG_CRITERIOS_VERSIONADOS'").get().n,1);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});

test('servidor de identidade recusa governanca de ensaio em production',()=>{
 const {criarAppIdentidadeLoop}=require('../src/producao/servidor-identidade-loop');
 const original=process.env.NODE_ENV;process.env.NODE_ENV='production';
 try{
  const banco={prepare(){return {get(){return {x:1};}};},exec(){}};
  const gov={db:banco,registrarCriterios(){},registrarPoliticaPrivacidade(){},
   registrarEvidenciaOrigem(){},registrarRevisaoExterna(){},registrarObrigacaoConstituida(){},
   prontidao(){},verificar(){},consultarCriterios(){},consultarPoliticaPrivacidade(){},
   evidenciasOrigem(){},revisoesExternas(){},obrigacoes(){}};
  assert.throws(()=>criarAppIdentidadeLoop({contas:{banco,entrar(){},sessao(){}},
   origemHttps:ORIGEM,motorLoop:{banco,consultar(){},verificar(){}},
   governancaRegulamento:gov,adminComercial:{auditoria:{db:banco}}}),
   /GOVERNANCA_REGULAMENTO_NAO_PODE_SER_PRODUCAO/);
 }finally{if(original===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=original;}
});
