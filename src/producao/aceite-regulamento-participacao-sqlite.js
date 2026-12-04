'use strict';
const {createHmac,createHash,timingSafeEqual}=require('node:crypto');
const {VERSAO,TEXTO,HASH,documentoParticipacao}=require('./regulamento-participacao-loop-v1');
const TITULAR=/^titular-[a-f0-9-]{36}$/;
function falha(c){const e=new Error(c);e.codigo=c;throw e;}
function cpfValido(cpf){
 if(typeof cpf!=='string'||!/^[0-9]{11}$/.test(cpf)||/^(.)\1{10}$/.test(cpf))return false;
 const d=[...cpf].map(Number);
 for(let n=9;n<=10;n++){
  const soma=d.slice(0,n).reduce((a,v,i)=>a+v*(n+1-i),0);
  const x=(soma*10)%11;
  if(d[n]!==((x===10)?0:x))return false;
 }
 return true;
}
function igualHex(a,b){
 if(typeof a!=='string'||typeof b!=='string'||!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b))return false;
 return timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
}
class AceiteRegulamentoParticipacaoSQLite{
 static TABELAS=Object.freeze([
  'loop_real_documentos_participacao_ensaio',
  'loop_real_aceites_participacao_ensaio'
 ]);
 constructor({banco,motor,chaveCpf,agora=()=>Date.now(),aceiteEnsaioAtivo=false,governanca=null,criteriosComerciaisVersao=null,politicaPrivacidadeVersao=null,auditoria=null}={}){
  if(process.env.NODE_ENV!=='test')falha('PARTICIPACAO_ENSAIO_SOMENTE_TESTE');
  if(!banco||typeof banco.prepare!=='function'||typeof banco.exec!=='function'||
     !motor||motor.banco!==banco||typeof motor.consultar!=='function'||
     !Buffer.isBuffer(chaveCpf)||chaveCpf.length!==32||typeof agora!=='function'||
     typeof aceiteEnsaioAtivo!=='boolean'||(governanca!==null&&(governanca.db!==banco||typeof governanca.prontidao!=='function'))||
     (auditoria!==null&&(auditoria.db!==banco||typeof auditoria.registrar!=='function'||typeof auditoria.verificar!=='function'))||
     (aceiteEnsaioAtivo&&(!governanca||typeof criteriosComerciaisVersao!=='string'||typeof politicaPrivacidadeVersao!=='string'||!auditoria)))falha('PARTICIPACAO_CUSTODIA_INVALIDA');
  this.db=banco;this.motor=motor;this.chave=Buffer.from(chaveCpf);
  this.agora=agora;this.aceiteEnsaioSolicitado=aceiteEnsaioAtivo;
  this.governanca=governanca;this.auditoria=auditoria;this.criteriosComerciaisVersao=criteriosComerciaisVersao;
  this.politicaPrivacidadeVersao=politicaPrivacidadeVersao;
  banco.exec([
   'PRAGMA foreign_keys=ON;',
   'CREATE TABLE IF NOT EXISTS loop_real_documentos_participacao_ensaio(',
   'versao TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE CHECK(length(hash)=64),texto TEXT NOT NULL,',
   'registrado_em INTEGER NOT NULL CHECK(registrado_em>0),UNIQUE(versao,hash));',
   'CREATE TRIGGER IF NOT EXISTS loop_participacao_documento_sem_update',
   'BEFORE UPDATE ON loop_real_documentos_participacao_ensaio',
   "BEGIN SELECT RAISE(ABORT,'DOCUMENTO_PARTICIPACAO_IMUTAVEL'); END;",
   'CREATE TRIGGER IF NOT EXISTS loop_participacao_documento_sem_delete',
   'BEFORE DELETE ON loop_real_documentos_participacao_ensaio',
   "BEGIN SELECT RAISE(ABORT,'DOCUMENTO_PARTICIPACAO_IMUTAVEL'); END;",
   'CREATE TABLE IF NOT EXISTS loop_real_aceites_participacao_ensaio(',
   'posicao_id INTEGER NOT NULL CHECK(posicao_id>0),',
   'titular_id TEXT NOT NULL REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'cpf_hmac TEXT NOT NULL CHECK(length(cpf_hmac)=64),versao TEXT NOT NULL,hash TEXT NOT NULL,',
   'aceite_explicito INTEGER NOT NULL CHECK(aceite_explicito=1),',
   'confirmado_em INTEGER NOT NULL CHECK(confirmado_em>0),',
   'criterios_versao TEXT NOT NULL,criterios_hash TEXT NOT NULL CHECK(length(criterios_hash)=64),',
   'privacidade_versao TEXT NOT NULL,privacidade_hash TEXT NOT NULL CHECK(length(privacidade_hash)=64),',
   'FOREIGN KEY(versao,hash) REFERENCES loop_real_documentos_participacao_ensaio(versao,hash) ON DELETE RESTRICT,',
   'PRIMARY KEY(posicao_id,versao),',
   'FOREIGN KEY(criterios_versao,criterios_hash) REFERENCES loop_real_reg_criterios_ensaio(versao,hash) ON DELETE RESTRICT,',
   'FOREIGN KEY(privacidade_versao,privacidade_hash) REFERENCES loop_real_reg_privacidade_ensaio(versao,hash) ON DELETE RESTRICT);',
   'CREATE TRIGGER IF NOT EXISTS loop_participacao_aceite_sem_update',
   'BEFORE UPDATE ON loop_real_aceites_participacao_ensaio',
   "BEGIN SELECT RAISE(ABORT,'ACEITE_PARTICIPACAO_IMUTAVEL'); END;",
   'CREATE TRIGGER IF NOT EXISTS loop_participacao_aceite_sem_delete',
   'BEFORE DELETE ON loop_real_aceites_participacao_ensaio',
   "BEGIN SELECT RAISE(ABORT,'ACEITE_PARTICIPACAO_IMUTAVEL'); END;"
  ].join(' '));
  const ts=this._agora();
  banco.prepare([
   'INSERT INTO loop_real_documentos_participacao_ensaio(versao,hash,texto,registrado_em)',
   'VALUES(?,?,?,?) ON CONFLICT(versao) DO NOTHING'
  ].join(' ')).run(VERSAO,HASH,TEXTO,ts);
  const salvo=banco.prepare([
   'SELECT texto FROM loop_real_documentos_participacao_ensaio WHERE versao=? AND hash=?'
  ].join(' ')).get(VERSAO,HASH);
  if(salvo?.texto!==TEXTO)falha('DOCUMENTO_PARTICIPACAO_HASH_DIVERGENTE');
 }
 get aceiteEnsaioAtivo(){
  if(!this.aceiteEnsaioSolicitado||!this.governanca)return false;
  return this.governanca.prontidao({criteriosVersao:this.criteriosComerciaisVersao,
   privacidadeVersao:this.politicaPrivacidadeVersao}).podeAceitar===true;
 }
 _requisitos(){
  if(!this.aceiteEnsaioAtivo)falha('PARTICIPACAO_EM_REVISAO');
  const p=this.governanca.prontidao({criteriosVersao:this.criteriosComerciaisVersao,
   privacidadeVersao:this.politicaPrivacidadeVersao});
  if(!p.podeAceitar||!p.criterios||!p.privacidade)falha('PARTICIPACAO_CONTROLES_EXTERNOS_PENDENTES');
  return p;
 }
 _agora(){const n=this.agora();if(!Number.isSafeInteger(n)||n<=0)falha('PARTICIPACAO_RELOGIO_INVALIDO');return n;}
 documento(versao=VERSAO){
  if(typeof versao!=='string'||versao.length>80)falha('VERSAO_PARTICIPACAO_INVALIDA');
  const d=this.db.prepare([
   'SELECT versao,hash,texto FROM loop_real_documentos_participacao_ensaio WHERE versao=?'
  ].join(' ')).get(versao);
  if(!d)falha('VERSAO_PARTICIPACAO_NAO_ENCONTRADA');
  const atual=versao===VERSAO&&d.hash===HASH;
  return {versao:d.versao,rotuloVersao:d.texto.split('\n')[2]||d.versao,
   hash:d.hash,texto:d.texto,estado:atual?'EM_REVISAO':'ARQUIVADO',
   aceiteHabilitado:atual&&this.aceiteEnsaioAtivo};
 }
 confirmar({titularId,posicaoId,cpf,versao,hash,aceiteExplicito=false}={}){
  const prontidao=this._requisitos();
  if(!TITULAR.test(titularId||'')||!Number.isSafeInteger(posicaoId)||posicaoId<1||
     !cpfValido(cpf)||aceiteExplicito!==true||typeof versao!=='string'||
     typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))
   falha('PARTICIPACAO_ACEITE_INVALIDO');
  if(this.db.isTransaction)falha('PARTICIPACAO_TRANSACAO_EXTERNA');
  const documento=this.db.prepare([
   'SELECT texto FROM loop_real_documentos_participacao_ensaio WHERE versao=? AND hash=?'
  ].join(' ')).get(versao,hash);
  if(!documento)falha('PARTICIPACAO_DOCUMENTO_DIVERGENTE');
  const doc=this.documento(versao);
  if(doc.estado!=='EM_REVISAO')falha('PARTICIPACAO_DOCUMENTO_NAO_VIGENTE');
  if(doc.hash!==hash||doc.texto!==documento.texto)falha('PARTICIPACAO_DOCUMENTO_DIVERGENTE');
  const pos=this.motor.consultar({titularId}).minhasPosicoes;
  if(!Array.isArray(pos)||!pos.some(p=>p.numero===posicaoId))
   falha('PARTICIPACAO_POSICAO_NAO_PERTENCE_TITULAR');
  const cpfHmac=createHmac('sha256',this.chave)
   .update('CPF-CADASTRO:'+cpf).digest('hex');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const contato=this.db.prepare(
    'SELECT cpf_hmac FROM loop_real_contatos_cadastro WHERE titular_id=?'
   ).get(titularId);
   if(!contato||!igualHex(contato.cpf_hmac,cpfHmac))falha('PARTICIPACAO_CPF_NAO_CONFERE');
   const anterior=this.db.prepare(
    'SELECT titular_id,cpf_hmac,versao,hash,criterios_versao,criterios_hash,privacidade_versao,privacidade_hash FROM loop_real_aceites_participacao_ensaio WHERE posicao_id=? AND versao=?'
   ).get(posicaoId,versao);
   if(anterior){
    if(anterior.titular_id!==titularId||!igualHex(anterior.cpf_hmac,cpfHmac)||
       anterior.versao!==versao||anterior.hash!==hash||
       anterior.criterios_versao!==prontidao.criterios.versao||anterior.criterios_hash!==prontidao.criterios.hash||
       anterior.privacidade_versao!==prontidao.privacidade.versao||anterior.privacidade_hash!==prontidao.privacidade.hash)
     falha('PARTICIPACAO_ACEITE_REPLAY_DIVERGENTE');
    this.db.exec('COMMIT');
    return {repetido:true,titularId,posicaoId,versao,hash,
     criterios:prontidao.criterios,privacidade:prontidao.privacidade,
     financeiroReal:false,estado:'ACEITE_ENSAIO'};
   }
   const confirmadoEm=this._agora();
   this.db.prepare([
    'INSERT INTO loop_real_aceites_participacao_ensaio',
    '(posicao_id,titular_id,cpf_hmac,versao,hash,aceite_explicito,confirmado_em,',
    'criterios_versao,criterios_hash,privacidade_versao,privacidade_hash)',
    'VALUES(?,?,?,?,?,1,?,?,?,?,?)'
   ].join(' ')).run(posicaoId,titularId,cpfHmac,versao,hash,confirmadoEm,
    prontidao.criterios.versao,prontidao.criterios.hash,
    prontidao.privacidade.versao,prontidao.privacidade.hash);
   this.auditoria.registrar({
    acao:'LOOP_REG_ACEITE_PARTICIPACAO_REGISTRADO',
    ator:'titular-'+createHash('sha256').update(titularId).digest('hex').slice(0,32),
    entidade:'reg-aceite-posicao-'+posicaoId,
    antes:{estado:'AUSENTE',posicaoId,versao},
    depois:{estado:'ACEITE_ENSAIO',posicaoId,versao,hash,
     criteriosVersao:prontidao.criterios.versao,criteriosHash:prontidao.criterios.hash,
     privacidadeVersao:prontidao.privacidade.versao,
     privacidadeHash:prontidao.privacidade.hash,confirmadoEm}
   });
   this.db.exec('COMMIT');
   return {repetido:false,titularId,posicaoId,versao,hash,confirmadoEm,
    criterios:prontidao.criterios,privacidade:prontidao.privacidade,
    financeiroReal:false,estado:'ACEITE_ENSAIO'};
  }catch(e){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw e;}
 }
 consultarAceite({titularId,posicaoId}={}){
  if(!TITULAR.test(titularId||'')||!Number.isSafeInteger(posicaoId)||posicaoId<1)
   falha('PARTICIPACAO_CONSULTA_INVALIDA');
  const a=this.db.prepare([
   'SELECT titular_id,posicao_id,versao,hash,aceite_explicito,confirmado_em,',
   'criterios_versao,criterios_hash,privacidade_versao,privacidade_hash',
   'FROM loop_real_aceites_participacao_ensaio WHERE titular_id=? AND posicao_id=?',
   'ORDER BY confirmado_em DESC LIMIT 1'
  ].join(' ')).get(titularId,posicaoId);
  if(!a)return null;
  const d=this.db.prepare([
   'SELECT versao,hash,texto FROM loop_real_documentos_participacao_ensaio',
   'WHERE versao=? AND hash=?'
  ].join(' ')).get(a.versao,a.hash);
  if(!d)falha('PARTICIPACAO_DOCUMENTO_ACEITO_AUSENTE');
  return {...a,documento:d,financeiroReal:false};
 }
 verificar(){
  const documentos=this.db.prepare('SELECT versao,hash,texto FROM loop_real_documentos_participacao_ensaio').all();
  const aceites=this.db.prepare([
   'SELECT a.*,d.texto FROM loop_real_aceites_participacao_ensaio a',
   'JOIN loop_real_documentos_participacao_ensaio d ON d.versao=a.versao AND d.hash=a.hash'
  ].join(' ')).all();
  if(!documentos.some(d=>d.versao===VERSAO&&d.hash===HASH&&d.texto===TEXTO)||
     aceites.some(a=>a.aceite_explicito!==1||a.confirmado_em<=0||
      typeof a.criterios_versao!=='string'||!/^[a-f0-9]{64}$/.test(a.criterios_hash)||
      typeof a.privacidade_versao!=='string'||!/^[a-f0-9]{64}$/.test(a.privacidade_hash)))
   falha('PARTICIPACAO_AUDITORIA_DIVERGENTE');
  if(this.auditoria)this.auditoria.verificar();
  return {documentos:documentos.length,aceites:aceites.length,
   auditoriaIntegrada:Boolean(this.auditoria),financeiroReal:false};
 }
}
module.exports={AceiteRegulamentoParticipacaoSQLite,cpfValido,documentoParticipacao};
