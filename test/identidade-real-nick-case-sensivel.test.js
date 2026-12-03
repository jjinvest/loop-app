'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const {IdentidadeClienteLoopReal}=require('../src/producao/identidade-cliente-loop-sqlite');
const {criarAppIdentidadeLoop}=require('../src/producao/servidor-identidade-loop');
const TEXTO='Documento isolado de teste para cadastro e privacidade, sem operação financeira. Este documento é apenas para testes automatizados em banco temporário, sem efeitos comerciais ou financeiros, e detalha o uso de dados de identidade com proteção e finalidade restrita.';
function configurar(banco,chaves={chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32)}){return new IdentidadeClienteLoopReal({banco,
 ...chaves,
 termos:{versao:'LOOP-TERMO-CASE-2026',texto:TEXTO},
 privacidade:{versao:'LOOP-PRIVACIDADE-CASE-2026',texto:TEXTO},
 enviarEmail:async()=>true});}
async function cadastrar(contas,nick,email,cpf='52998224725'){
 const d=contas.documentos();
 return contas.cadastrar({nome:'Pessoa de Teste',nick,email,cpf,telefone:'11999990000',
  senha:'SenhaFicticia2026!',aceiteTermos:true,aceitePrivacidade:true,
  versaoTermos:d.termos.versao,hashTermos:d.termos.hash,
  versaoPrivacidade:d.privacidade.versao,hashPrivacidade:d.privacidade.hash});
}
test('nicks diferenciam maiúsculas e minúsculas e alteração segura preserva o link anterior',async t=>{
 const banco=new DatabaseSync(':memory:');t.after(()=>banco.close());
 const contas=configurar(banco);
 const titular=await cadastrar(contas,'CaseNick','primeiro@example.invalid');
 const variante=await cadastrar(contas,'casenick','variante@example.invalid','11144477735');
 assert.notEqual(titular.titularId,variante.titularId);
 assert.equal(contas.titularPorNick('CaseNick').titularId,titular.titularId);
 assert.equal(contas.titularPorNick('casenick').titularId,variante.titularId);
 await assert.rejects(contas.alterarNick({titularId:titular.titularId,
  novoNick:'NovoNick',senhaAtual:'SenhaFicticia2026!',cpf:'11144477735'}),
  e=>e.codigo==='CONFIRMACAO_TITULAR_INVALIDA');
 assert.equal(contas.dadosTitular(titular.titularId).nick,'CaseNick');
 const troca=await contas.alterarNick({titularId:titular.titularId,
  novoNick:'NovoNick',senhaAtual:'SenhaFicticia2026!',cpf:'52998224725'});
 assert.deepEqual(troca,{nick:'NovoNick',alterado:true,
  linksAnterioresPreservados:true,financeiroReal:false});
 assert.equal(contas.dadosTitular(titular.titularId).nick,'NovoNick');
 assert.deepEqual(contas.titularPorNick('CaseNick'),
  {titularId:titular.titularId,nick:'NovoNick',atual:false});
 await assert.rejects(cadastrar(contas,'CaseNick','terceiro@example.invalid'),
  e=>e.codigo==='NICK_RESERVADO_POR_LINK_ANTERIOR');
});
test('endpoint de alteração exige sessão, CSRF, senha atual e CPF do próprio titular',async t=>{
 const banco=new DatabaseSync(':memory:');const contas=configurar(banco);
 const titular=await cadastrar(contas,'Titular','titular@example.invalid');
 const app=criarAppIdentidadeLoop({contas,origemHttps:'https://contas.example.invalid',permitirCadastro:true});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(async()=>{await new Promise(ok=>server.close(ok));banco.close();});
 const base='http://127.0.0.1:'+server.address().port;
 const req=(path,{method='GET',body,headers={}}={})=>fetch(base+path,{method,
  headers:{...(body?{'Content-Type':'application/json'}:{}),...headers},
  ...(body?{body:JSON.stringify(body)}:{})});
 const anon=await req('/api/contas/nick/trocar',{method:'POST',body:{novoNick:'Outro',senhaAtual:'SenhaFicticia2026!',cpf:'52998224725'},headers:{Origin:'https://contas.example.invalid'}});
 assert.equal(anon.status,401);
 const login=await req('/api/contas/entrar',{method:'POST',
  body:{nick:'Titular',senha:'SenhaFicticia2026!'},headers:{Origin:'https://contas.example.invalid'}});
 assert.equal(login.status,200);const sessao=await login.json();
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const body={novoNick:'Novo',senhaAtual:'SenhaFicticia2026!',cpf:'52998224725'};
 const semCsrf=await req('/api/contas/nick/trocar',{method:'POST',body,headers:{Origin:'https://contas.example.invalid',Cookie:cookie}});
 assert.equal(semCsrf.status,403);
 const ok=await req('/api/contas/nick/trocar',{method:'POST',body,
  headers:{Origin:'https://contas.example.invalid',Cookie:cookie,'X-Loop-CSRF':sessao.csrf}});
 assert.equal(ok.status,200);assert.equal((await ok.json()).nick,'Novo');
 const perfil=await req('/api/contas/me',{headers:{Cookie:cookie}});
 assert.equal((await perfil.json()).nick,'Novo');
 assert.equal(contas.titularPorNick('Titular').titularId,titular.titularId);
});
test('migração NOCASE para BINARY conserva linha, chave externa, índice e integridade',async t=>{
 const banco=new DatabaseSync(':memory:');t.after(()=>banco.close());
 const chaves={chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32)};
 const contas=configurar(banco,chaves);
 const titular=await cadastrar(contas,'Legado','legado@example.invalid','52998224725');
 const sessao=await contas.entrar({nick:'Legado',senha:'SenhaFicticia2026!'});
 const antigo=banco.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='loop_real_contas'").get().sql;
 banco.exec('PRAGMA foreign_keys=OFF');
 banco.exec('BEGIN IMMEDIATE');
 try{
  banco.exec(antigo.replace('CREATE TABLE loop_real_contas','CREATE TABLE contas_temporarias')
   .replace('COLLATE BINARY','COLLATE NOCASE'));
  const cols=banco.prepare('PRAGMA table_info(loop_real_contas)').all().map(c=>'"'+c.name+'"').join(',');
  banco.exec('INSERT INTO contas_temporarias('+cols+') SELECT '+cols+' FROM loop_real_contas');
  banco.exec('DROP TABLE loop_real_contas');
  banco.exec('ALTER TABLE contas_temporarias RENAME TO loop_real_contas');
  banco.exec('CREATE INDEX ix_contas_legado_teste ON loop_real_contas(email_hmac)');
  banco.exec('COMMIT');
 }catch(e){if(banco.isTransaction)banco.exec('ROLLBACK');throw e;}
 banco.exec('PRAGMA foreign_keys=ON');
 const reaberta=configurar(banco,chaves);
 const sql=banco.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='loop_real_contas'").get().sql;
 assert.match(sql,/nick TEXT UNIQUE NOT NULL COLLATE BINARY/);
 assert.equal(reaberta.dadosTitular(titular.titularId).nick,'Legado');
 assert.equal(reaberta.sessao(sessao.token).titularId,titular.titularId);
 assert.ok(banco.prepare("SELECT 1 FROM sqlite_schema WHERE type='index' AND name='ix_contas_legado_teste'").get());
 assert.deepEqual(banco.prepare('PRAGMA foreign_key_check').all(),[]);
 await cadastrar(reaberta,'legado','novo@example.invalid','11144477735');
 assert.equal(banco.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});
