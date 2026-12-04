'use strict';
process.env.NODE_ENV='test';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const {DatabaseSync}=require('node:sqlite');
const {IdentidadeClienteLoopReal,COOKIE}=
 require('../src/producao/identidade-cliente-loop-sqlite');
const {criarAppIdentidadeLoop}=
 require('../src/producao/servidor-identidade-loop');
const {VERSAO,HASH,TEXTO}=
 require('../src/producao/regulamento-participacao-loop-v1');
const {AceiteRegulamentoParticipacaoSQLite}=
 require('../src/producao/aceite-regulamento-participacao-sqlite');
const {prepararGovernancaTeste}=require('./apoio/governanca-regulamento-fixture');
const {AuditoriaOperacionalSQLite}=require('../src/producao/auditoria-operacional-sqlite');
const {MotorLoopIntegradoSQLite}=
 require('../src/producao/motor-loop-integrado-sqlite');
const ORIGEM='https://participacao.example.invalid';
const doc='Documento de teste suficientemente completo para validar a leitura de termos vigentes da conta e a preservação dos documentos originais.';
test('minuta autenticada fica em revisão e não substitui nem aceita os termos vigentes',async t=>{
 const banco=new DatabaseSync(':memory:');
 const contas=new IdentidadeClienteLoopReal({banco,
  chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32),
  termos:{versao:'LOOP-CADASTRO-VIGENTE-1',texto:doc},
  privacidade:{versao:'LOOP-PRIVACIDADE-VIGENTE-1',texto:doc},
  enviarEmail:async()=>true
 });
 const app=criarAppIdentidadeLoop({contas,origemHttps:ORIGEM,permitirCadastro:true});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{await new Promise(ok=>server.close(ok));banco.close();});
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,{method='GET',body,headers={}}={})=>fetch(base+path,{method,
  headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},
  ...(body?{body:JSON.stringify(body)}:{})});
 const leituraPublica=await req('/api/loop/termos-participacao');
 assert.equal(leituraPublica.status,200);
 assert.match(leituraPublica.headers.get('cache-control'),/public/);
 const minutaPublica=await leituraPublica.json();
 assert.equal(minutaPublica.texto,TEXTO);
 assert.equal(minutaPublica.aceiteHabilitado,false);
 assert.equal(minutaPublica.financeiroReal,false);
 const escritaAnonima=await req('/api/loop/posicoes/1/participacao',{method:'POST',body:{
  cpf:'52998224725',versao:minutaPublica.versao,hash:minutaPublica.hash,aceiteExplicito:true
 },headers:{Origin:ORIGEM,'X-Loop-Csrf':'nao-autenticado'}});
 assert.equal(escritaAnonima.status,401);
 const d=(await (await req('/api/contas/documentos')).json());
 const body={nome:'Titular Teste',nick:'Teste',email:'teste@example.invalid',
  senha:'SenhaDeTeste2026!',aceiteTermos:true,aceitePrivacidade:true,
  versaoTermos:d.termos.versao,hashTermos:d.termos.hash,
  versaoPrivacidade:d.privacidade.versao,hashPrivacidade:d.privacidade.hash};
 assert.equal((await req('/api/contas/cadastrar',{method:'POST',body,
  headers:{Origin:ORIGEM}})).status,201);
 const login=await req('/api/contas/entrar',{method:'POST',
  body:{nick:body.nick,senha:body.senha},headers:{Origin:ORIGEM}});
 assert.equal(login.status,200);
 const sessao=await login.json();
 const cookie=login.headers.get('set-cookie').split(';')[0];
 assert.ok(cookie.startsWith(COOKIE+'='));
 const termos=await req('/api/loop/termos-participacao',{headers:{Cookie:cookie}});
 assert.equal(termos.status,200);
 const minuta=await termos.json();
 assert.equal(minuta.versao,VERSAO);assert.equal(minuta.hash,HASH);
 assert.equal(minuta.texto,TEXTO);assert.equal(minuta.aceiteHabilitado,false);
 assert.equal(minuta.revisaoJuridicaPendente,true);
 const post=await req('/api/loop/posicoes/1/participacao',{method:'POST',
  body:{cpf:'52998224725',versao:VERSAO,hash:HASH,aceiteExplicito:true},
  headers:{Cookie:cookie,Origin:ORIGEM,'X-Loop-Csrf':sessao.csrf}});
 assert.equal(post.status,503);
 assert.equal((await post.json()).erro,'PARTICIPACAO_EM_REVISAO');
 const docsVigentes=await (await req('/api/contas/documentos',{headers:{Cookie:cookie}})).json();
 assert.equal(docsVigentes.termos.versao,'LOOP-CADASTRO-VIGENTE-1');
 assert.equal(docsVigentes.privacidade.versao,'LOOP-PRIVACIDADE-VIGENTE-1');
 assert.equal(banco.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE type='table' AND name LIKE 'loop_real_%participacao%'").get().n,0);
});


test('API isolada registra aceite autenticado, idempotente e por posição, sem alterar o motor',async t=>{
 const banco=new DatabaseSync(':memory:');
 const chaveEmail=randomBytes(32);
 const contas=new IdentidadeClienteLoopReal({banco,chaveEmail,
  chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32),
  termos:{versao:'LOOP-CADASTRO-VIGENTE-1',texto:doc},
  privacidade:{versao:'LOOP-PRIVACIDADE-VIGENTE-1',texto:doc},
  enviarEmail:async()=>true
 });
 const d=contas.documentos();
 const senha='SenhaDeTeste2026!';
 const a=await contas.cadastrar({nome:'Ana Teste',nick:'Ana',email:'ana@example.invalid',senha,
  cpf:'52998224725',telefone:'11987654321',aceiteTermos:true,aceitePrivacidade:true,
  versaoTermos:d.termos.versao,hashTermos:d.termos.hash,
  versaoPrivacidade:d.privacidade.versao,hashPrivacidade:d.privacidade.hash});
 const b=await contas.cadastrar({nome:'Bia Teste',nick:'Bia',email:'bia@example.invalid',senha,
  cpf:'11144477735',telefone:'11987654322',aceiteTermos:true,aceitePrivacidade:true,
  versaoTermos:d.termos.versao,hashTermos:d.termos.hash,
  versaoPrivacidade:d.privacidade.versao,hashPrivacidade:d.privacidade.hash});
 const motor=new MotorLoopIntegradoSQLite({banco});
 const posicaoAna=motor.registrarCompraEnsaio({titularId:a.titularId,pedidoId:'pedido-ana-17'}).posicaoId;
 const posicaoBia=motor.registrarCompraEnsaio({titularId:b.titularId,pedidoId:'pedido-bia-21'}).posicaoId;
 const positions=new Map([[a.titularId,[posicaoAna]],[b.titularId,[posicaoBia]]]);
 const controles=prepararGovernancaTeste(banco,{criarLivro:false});
 const auditoria=new AuditoriaOperacionalSQLite({banco,chaveAuditoria:randomBytes(32)});
 const servico=new AceiteRegulamentoParticipacaoSQLite({banco,motor,chaveCpf:chaveEmail,auditoria,aceiteEnsaioAtivo:true,
  governanca:controles.governanca,criteriosComerciaisVersao:controles.criterios.versao,
  politicaPrivacidadeVersao:controles.privacidade.versao});
 const app=criarAppIdentidadeLoop({contas,motorLoop:motor,
  aceiteRegulamentoParticipacao:servico,origemHttps:ORIGEM});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{await new Promise(ok=>server.close(ok));banco.close();});
 const base='http://127.0.0.1:'+server.address().port;
 const entrar=async nick=>{
  const r=await fetch(base+'/api/contas/entrar',{method:'POST',
   headers:{'Content-Type':'application/json',Origin:ORIGEM},
   body:JSON.stringify({nick,senha})});
  assert.equal(r.status,200);const body=await r.json();
  return {cookie:r.headers.get('set-cookie').split(';')[0],csrf:body.csrf};
 };
 const ana=await entrar('Ana'),bia=await entrar('Bia');
 const post=(session,posicaoId,cpf,token=session.csrf)=>fetch(base+
  '/api/loop/posicoes/'+posicaoId+'/participacao',{method:'POST',
   headers:{'Content-Type':'application/json',Origin:ORIGEM,Cookie:session.cookie,'X-Loop-Csrf':token},
   body:JSON.stringify({cpf,versao:VERSAO,hash:HASH,aceiteExplicito:true})});
 assert.equal((await post(ana,posicaoAna,'52998224725','csrf-invalido')).status,403);
 const term=await (await fetch(base+'/api/loop/termos-participacao',
  {headers:{Cookie:ana.cookie}})).json();
 assert.equal(term.aceiteHabilitado,true);
 assert.equal(term.revisaoJuridicaPendente,false);
 const criado=await post(ana,posicaoAna,'52998224725');assert.equal(criado.status,200);
 const primeira=await criado.json();assert.equal(primeira.repetido,false);
 assert.equal(primeira.financeiroReal,false);assert.equal(primeira.posicaoId,posicaoAna);
 assert.equal((await (await post(ana,posicaoAna,'52998224725')).json()).repetido,true);
 const terceiro=await post(bia,posicaoAna,'11144477735');assert.equal(terceiro.status,409);
 const lido=await fetch(base+'/api/loop/posicoes/'+posicaoAna+'/participacao',
  {headers:{Cookie:ana.cookie}});assert.equal(lido.status,200);
 const registro=(await lido.json()).aceite;
 assert.equal(registro.documento.texto,TEXTO);
 assert.equal(registro.hash,HASH);
 assert.equal(registro.aceite_explicito,1);
 assert.equal(registro.criterios_versao,'CRITERIOS-TESTE-1');
 assert.equal(registro.privacidade_versao,'PRIVACIDADE-TESTE-1');
 const semAcesso=await fetch(base+'/api/loop/posicoes/'+posicaoAna+'/participacao',
  {headers:{Cookie:bia.cookie}});assert.equal((await semAcesso.json()).aceite,null);
 assert.deepEqual(positions.get(a.titularId),[posicaoAna]);
 assert.equal(motor.consultar({titularId:a.titularId}).minhasPosicoes[0].numero,posicaoAna);
 assert.equal(banco.prepare('SELECT COUNT(*) AS n FROM loop_real_aceites_participacao_ensaio').get().n,1);
 assert.equal(banco.prepare('SELECT cpf_hmac FROM loop_real_aceites_participacao_ensaio').get().cpf_hmac.length,64);
 assert.equal(auditoria.verificar().total,1);
 assert.equal(banco.prepare("SELECT COUNT(*) AS n FROM loja_real_auditoria_admin WHERE acao='LOOP_REG_ACEITE_PARTICIPACAO_REGISTRADO'").get().n,1);
});
