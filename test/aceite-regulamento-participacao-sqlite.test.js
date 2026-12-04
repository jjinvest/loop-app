'use strict';
process.env.NODE_ENV='test';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {createHmac,randomBytes,randomUUID}=require('node:crypto');
const {VERSAO,TEXTO,HASH,documentoParticipacao}=
 require('../src/producao/regulamento-participacao-loop-v1');
const {AceiteRegulamentoParticipacaoSQLite,cpfValido}=
 require('../src/producao/aceite-regulamento-participacao-sqlite');
const {prepararGovernancaTeste}=require('./apoio/governanca-regulamento-fixture');
const {AuditoriaOperacionalSQLite}=require('../src/producao/auditoria-operacional-sqlite');
const chave=Buffer.alloc(32,0x47);
const titulares=[
 {id:'titular-'+randomUUID(),cpf:'52998224725',posicoes:[17]},
 {id:'titular-'+randomUUID(),cpf:'11144477735',posicoes:[21]}
];
function criar(){
 const banco=new DatabaseSync(':memory:');
 banco.exec('PRAGMA foreign_keys=ON; CREATE TABLE loop_real_contas(id TEXT PRIMARY KEY); CREATE TABLE loop_real_contatos_cadastro(titular_id TEXT PRIMARY KEY REFERENCES loop_real_contas(id),cpf_hmac TEXT NOT NULL);');
 const insertConta=banco.prepare('INSERT INTO loop_real_contas(id) VALUES(?)');
 const insertCpf=banco.prepare('INSERT INTO loop_real_contatos_cadastro(titular_id,cpf_hmac) VALUES(?,?)');
 for(const t of titulares){
  insertConta.run(t.id);
  insertCpf.run(t.id,createHmac('sha256',chave).update('CPF-CADASTRO:'+t.cpf).digest('hex'));
 }
 const motor={banco,consultar({titularId}){const t=titulares.find(x=>x.id===titularId);return {minhasPosicoes:t?t.posicoes.map(numero=>({numero})):[]};}};
 let ts=1800000000000;
 const controles=prepararGovernancaTeste(banco,{agora:()=>++ts});
 const auditoria=new AuditoriaOperacionalSQLite({banco,chaveAuditoria:randomBytes(32),agora:()=>++ts});
 const aceite=new AceiteRegulamentoParticipacaoSQLite({banco,motor,chaveCpf:chave,auditoria,
  agora:()=>++ts,aceiteEnsaioAtivo:true,governanca:controles.governanca,
  criteriosComerciaisVersao:controles.criterios.versao,politicaPrivacidadeVersao:controles.privacidade.versao});
 return {banco,motor,aceite,controles,auditoria};
}
function dados(titular=titulares[0],overrides={}){
 return {titularId:titular.id,posicaoId:titular.posicoes[0],cpf:titular.cpf,
  versao:VERSAO,hash:HASH,aceiteExplicito:true,...overrides};
}
test('minuta contém as 35 cláusulas completas e permanece separada dos termos vigentes',()=>{
 assert.match(TEXTO,/^LOOP 3\.0\nTERMOS DE ADESÃO E REGULAMENTO DE PARTICIPAÇÃO/m);
 assert.equal((TEXTO.match(/^\d+\. /gm)||[]).length,35);
 assert.match(TEXTO,/32\. Proteção de dados pessoais[\s\S]*política de privacidade da empresa\./);
 assert.match(TEXTO,/35\. Declaração de aceite[\s\S]*FIM DO TEXTO INTEGRAL\.$/);
 assert.match(HASH,/^[a-f0-9]{64}$/);
 assert.deepEqual(documentoParticipacao(),{versao:VERSAO,texto:TEXTO,hash:HASH,
  rotuloVersao:'Versão 1.0 — Minuta para revisão',
  estado:'EM_REVISAO',aceiteHabilitado:false});
 assert.equal(cpfValido(titulares[0].cpf),true);
 assert.equal(cpfValido('12345678901'),false);
});
test('revisão bloqueia confirmação e não cria registros',()=>{
 const banco=new DatabaseSync(':memory:');
 banco.exec('CREATE TABLE loop_real_contas(id TEXT PRIMARY KEY); CREATE TABLE loop_real_contatos_cadastro(titular_id TEXT PRIMARY KEY,cpf_hmac TEXT NOT NULL);');
 // Construir como revisão, sem adesão liberada.
 const motor={banco,consultar:()=>({minhasPosicoes:[{numero:17}]})};
 const aceite=new AceiteRegulamentoParticipacaoSQLite({banco,motor,chaveCpf:chave,aceiteEnsaioAtivo:false});
 assert.equal(aceite.documento().aceiteHabilitado,false);
 assert.throws(()=>aceite.confirmar(dados()),e=>e.codigo==='PARTICIPACAO_EM_REVISAO');
 assert.equal(banco.prepare('SELECT COUNT(*) AS n FROM loop_real_aceites_participacao_ensaio').get().n,0);
 banco.close();
});
test('aceite autenticado persiste uma única vez, confere titularidade e conserva o texto aceito',()=>{
 const {banco,aceite,auditoria}=criar();
 const primeiro=aceite.confirmar(dados());
 assert.equal(primeiro.repetido,false);
 assert.equal(primeiro.posicaoId,17);
 assert.equal(primeiro.titularId,titulares[0].id);
 assert.equal(primeiro.hash,HASH);
 assert.equal(primeiro.financeiroReal,false);
 assert.equal(primeiro.criterios.versao,'CRITERIOS-TESTE-1');
 assert.equal(primeiro.privacidade.versao,'PRIVACIDADE-TESTE-1');
 const repetido=aceite.confirmar(dados());
 assert.equal(repetido.repetido,true);
 assert.equal(banco.prepare('SELECT COUNT(*) AS n FROM loop_real_aceites_participacao_ensaio').get().n,1);
 const lido=aceite.consultarAceite({titularId:titulares[0].id,posicaoId:17});
 assert.equal(lido.documento.texto,TEXTO);
 assert.equal(lido.aceite_explicito,1);
 assert.equal(lido.criterios_versao,'CRITERIOS-TESTE-1');
 assert.equal(lido.privacidade_versao,'PRIVACIDADE-TESTE-1');
 assert.equal(lido.confirmado_em,primeiro.confirmadoEm);
 assert.equal(aceite.verificar().aceites,1);
 assert.equal(aceite.verificar().auditoriaIntegrada,true);
 assert.equal(auditoria.verificar().total,1);
 assert.equal(banco.prepare("SELECT COUNT(*) AS n FROM loja_real_auditoria_admin WHERE acao='LOOP_REG_ACEITE_PARTICIPACAO_REGISTRADO'").get().n,1);
 assert.doesNotMatch(auditoria.listar().map(x=>JSON.stringify(x)).join(' '),/52998224725|11144477735|cpf/i);
 assert.throws(()=>banco.prepare('UPDATE loop_real_aceites_participacao_ensaio SET hash=? WHERE posicao_id=17').run('0'.repeat(64)),/ACEITE_PARTICIPACAO_IMUTAVEL/);
 assert.throws(()=>banco.prepare('DELETE FROM loop_real_aceites_participacao_ensaio WHERE posicao_id=17').run(),/ACEITE_PARTICIPACAO_IMUTAVEL/);
 banco.close();
});
test('rejeita CPF de terceiro, titular alheio, hash divergente e aceite não explícito',()=>{
 const {banco,aceite}=criar();
 assert.throws(()=>aceite.confirmar(dados(titulares[0],{cpf:titulares[1].cpf})),e=>e.codigo==='PARTICIPACAO_CPF_NAO_CONFERE');
 assert.throws(()=>aceite.confirmar(dados(titulares[0],{posicaoId:21})),e=>e.codigo==='PARTICIPACAO_POSICAO_NAO_PERTENCE_TITULAR');
 assert.throws(()=>aceite.confirmar(dados(titulares[0],{hash:'0'.repeat(64)})),e=>e.codigo==='PARTICIPACAO_DOCUMENTO_DIVERGENTE');
 assert.throws(()=>aceite.confirmar(dados(titulares[0],{aceiteExplicito:false})),e=>e.codigo==='PARTICIPACAO_ACEITE_INVALIDO');
 assert.equal(banco.prepare('SELECT COUNT(*) AS n FROM loop_real_aceites_participacao_ensaio').get().n,0);
 banco.close();
});
test('registro de aceite rejeita replay divergente da mesma posição',()=>{
 const {banco,aceite}=criar();
 aceite.confirmar(dados());
 assert.throws(()=>aceite.confirmar(dados(titulares[0],{versao:'OUTRA-VERSAO'})),e=>e.codigo==='PARTICIPACAO_DOCUMENTO_DIVERGENTE');
 assert.throws(()=>aceite.confirmar(dados(titulares[0],{cpf:titulares[1].cpf})),e=>e.codigo==='PARTICIPACAO_CPF_NAO_CONFERE');
 assert.equal(aceite.consultarAceite({titularId:titulares[1].id,posicaoId:17}),null);
 assert.equal(banco.prepare('SELECT COUNT(*) AS n FROM loop_real_aceites_participacao_ensaio').get().n,1);
 banco.close();
});
