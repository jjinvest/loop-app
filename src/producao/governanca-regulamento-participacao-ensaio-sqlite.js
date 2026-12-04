'use strict';
const {createHash,randomUUID}=require('node:crypto');
const {VERSAO:VERSAO_REGULAMENTO,HASH:HASH_REGULAMENTO}=require('./regulamento-participacao-loop-v1');
const HEX=/^[a-f0-9]{64}$/;
const VERSAO=/^[A-Z0-9][A-Z0-9._-]{2,79}$/;
const REF=/^[A-Za-z0-9:_./-]{3,160}$/;
function falha(codigo){const e=new Error(codigo);e.codigo=codigo;throw e;}
function canonico(v){
 if(Array.isArray(v))return '['+v.map(canonico).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonico(v[k])).join(',')+'}';
 if(v===null||typeof v==='string'||typeof v==='boolean'||Number.isSafeInteger(v))return JSON.stringify(v);
 falha('GOV_DADO_NAO_CANONICO');
}
function sha(v){return createHash('sha256').update(v).digest('hex');}
class GovernancaRegulamentoParticipacaoEnsaioSQLite{
 constructor({banco,agora=()=>Date.now(),verificarRevisaoExterna=null}={}){
  if(process.env.NODE_ENV!=='test')falha('GOV_REGULAMENTO_SOMENTE_ENSAIO');
  if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function'||
     typeof agora!=='function'||(verificarRevisaoExterna!==null&&typeof verificarRevisaoExterna!=='function'))
   falha('GOV_CONFIGURACAO_INVALIDA');
  this.db=banco;this.agora=agora;this.verificarRevisaoExterna=verificarRevisaoExterna;
  banco.exec(`
   CREATE TABLE IF NOT EXISTS loop_real_reg_criterios_ensaio(
    versao TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE CHECK(length(hash)=64),
    snapshot_json TEXT NOT NULL,registrado_em INTEGER NOT NULL CHECK(registrado_em>0),UNIQUE(versao,hash));
   CREATE TABLE IF NOT EXISTS loop_real_reg_privacidade_ensaio(
    versao TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE CHECK(length(hash)=64),
    snapshot_json TEXT NOT NULL,registrado_em INTEGER NOT NULL CHECK(registrado_em>0),UNIQUE(versao,hash));
   CREATE TABLE IF NOT EXISTS loop_real_reg_evidencias_origem_ensaio(
    referencia TEXT PRIMARY KEY,origem_tipo TEXT NOT NULL CHECK(origem_tipo IN ('EXTRATO_BANCARIO','LIQUIDACAO_PSP')),
    natureza TEXT NOT NULL CHECK(natureza IN ('VENDA_COMERCIAL','APORTE_PROPRIO')),comercial_ref TEXT NOT NULL,
    valor_centavos INTEGER NOT NULL CHECK(valor_centavos>0),ocorrido_em INTEGER NOT NULL CHECK(ocorrido_em>0),
    evidencia_sha256 TEXT NOT NULL UNIQUE CHECK(length(evidencia_sha256)=64),documento_ref TEXT NOT NULL,
    registrado_em INTEGER NOT NULL CHECK(registrado_em>0),UNIQUE(referencia,evidencia_sha256));
   CREATE TABLE IF NOT EXISTS loop_real_reg_revisoes_externas_ensaio(
    tipo TEXT NOT NULL CHECK(tipo IN ('CRITERIOS_COMERCIAIS','PRIVACIDADE','JURIDICA_REGULAMENTO','ORIGEM_RECURSOS')),
    versao TEXT NOT NULL,alvo_hash TEXT NOT NULL CHECK(length(alvo_hash)=64),
    relatorio_ref TEXT NOT NULL,relatorio_sha256 TEXT NOT NULL CHECK(length(relatorio_sha256)=64),
    revisor_ref TEXT NOT NULL,resultado TEXT NOT NULL CHECK(resultado IN ('APROVADO','REJEITADO')),
    registrado_em INTEGER NOT NULL CHECK(registrado_em>0),PRIMARY KEY(tipo,versao,relatorio_sha256));
   CREATE TABLE IF NOT EXISTS loop_real_reg_obrigacoes_ensaio(
    id TEXT PRIMARY KEY,lancamento_id INTEGER NOT NULL UNIQUE,
    titular_id TEXT NOT NULL,valor_centavos INTEGER NOT NULL CHECK(valor_centavos>0),
    origem_financeira_ref TEXT NOT NULL,origem_evidencia_ref TEXT NOT NULL,origem_evidencia_hash TEXT NOT NULL CHECK(length(origem_evidencia_hash)=64),
    criterios_versao TEXT NOT NULL,criterios_hash TEXT NOT NULL CHECK(length(criterios_hash)=64),
    privacidade_versao TEXT NOT NULL,privacidade_hash TEXT NOT NULL CHECK(length(privacidade_hash)=64),
    regulamento_versao TEXT NOT NULL,regulamento_hash TEXT NOT NULL CHECK(length(regulamento_hash)=64),
    constituida_em INTEGER NOT NULL CHECK(constituida_em>0),trilha_sha256 TEXT NOT NULL CHECK(length(trilha_sha256)=64),
    FOREIGN KEY(lancamento_id) REFERENCES loop_real_fin_lancamentos(id) ON DELETE RESTRICT,
    FOREIGN KEY(titular_id) REFERENCES loop_real_contas(id) ON DELETE RESTRICT,
    FOREIGN KEY(criterios_versao,criterios_hash) REFERENCES loop_real_reg_criterios_ensaio(versao,hash) ON DELETE RESTRICT,
    FOREIGN KEY(privacidade_versao,privacidade_hash) REFERENCES loop_real_reg_privacidade_ensaio(versao,hash) ON DELETE RESTRICT,
    FOREIGN KEY(origem_evidencia_ref,origem_evidencia_hash) REFERENCES loop_real_reg_evidencias_origem_ensaio(referencia,evidencia_sha256) ON DELETE RESTRICT);
   CREATE TRIGGER IF NOT EXISTS loop_reg_criterios_no_update BEFORE UPDATE ON loop_real_reg_criterios_ensaio BEGIN SELECT RAISE(ABORT,'CRITERIOS_IMUTAVEIS'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_criterios_no_delete BEFORE DELETE ON loop_real_reg_criterios_ensaio BEGIN SELECT RAISE(ABORT,'CRITERIOS_IMUTAVEIS'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_privacidade_no_update BEFORE UPDATE ON loop_real_reg_privacidade_ensaio BEGIN SELECT RAISE(ABORT,'PRIVACIDADE_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_privacidade_no_delete BEFORE DELETE ON loop_real_reg_privacidade_ensaio BEGIN SELECT RAISE(ABORT,'PRIVACIDADE_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_evidencia_no_update BEFORE UPDATE ON loop_real_reg_evidencias_origem_ensaio BEGIN SELECT RAISE(ABORT,'EVIDENCIA_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_evidencia_no_delete BEFORE DELETE ON loop_real_reg_evidencias_origem_ensaio BEGIN SELECT RAISE(ABORT,'EVIDENCIA_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_revisao_no_update BEFORE UPDATE ON loop_real_reg_revisoes_externas_ensaio BEGIN SELECT RAISE(ABORT,'REVISAO_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_revisao_no_delete BEFORE DELETE ON loop_real_reg_revisoes_externas_ensaio BEGIN SELECT RAISE(ABORT,'REVISAO_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_obrigacao_no_update BEFORE UPDATE ON loop_real_reg_obrigacoes_ensaio BEGIN SELECT RAISE(ABORT,'OBRIGACAO_IMUTAVEL'); END;
   CREATE TRIGGER IF NOT EXISTS loop_reg_obrigacao_no_delete BEFORE DELETE ON loop_real_reg_obrigacoes_ensaio BEGIN SELECT RAISE(ABORT,'OBRIGACAO_IMUTAVEL'); END;
  `);
 }
 _agora(){const n=this.agora();if(!Number.isSafeInteger(n)||n<1)falha('GOV_RELOGIO_INVALIDO');return n;}
 _guardar(tabela,versao,snapshot){
  if(!VERSAO.test(versao||'')||!snapshot||Array.isArray(snapshot)||typeof snapshot!=='object')falha('GOV_VERSAO_INVALIDA');
  const json=canonico(snapshot),hash=sha(json);
  this.db.prepare(`INSERT INTO ${tabela}(versao,hash,snapshot_json,registrado_em) VALUES(?,?,?,?) ON CONFLICT(versao) DO NOTHING`)
   .run(versao,hash,json,this._agora());
  const salvo=this.db.prepare(`SELECT hash,snapshot_json FROM ${tabela} WHERE versao=?`).get(versao);
  if(!salvo||salvo.hash!==hash||salvo.snapshot_json!==json)falha('GOV_VERSAO_REUTILIZADA_COM_OUTRO_CONTEUDO');
  return {versao,hash,snapshot:JSON.parse(json)};
 }
 registrarCriterios({versao,criterios}={}){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(criterios?.vigenciaDe||'')||
     !Array.isArray(criterios?.produtosElegiveis)||!criterios.produtosElegiveis.length||
     criterios.produtosElegiveis.some(p=>!REF.test(p?.produtoId||'')||typeof p.regra!=='string'||!p.regra.trim())||
     new Set(criterios.produtosElegiveis.map(p=>p.produtoId)).size!==criterios.produtosElegiveis.length||
     !Array.isArray(criterios?.regrasBonus)||!criterios.regrasBonus.length||
     criterios.regrasBonus.some(r=>!REF.test(r?.codigo||'')||typeof r.condicao!=='string'||!r.condicao.trim())||
     typeof criterios?.divulgacaoPublicaRef!=='string'||!REF.test(criterios.divulgacaoPublicaRef)||
     !HEX.test(criterios?.divulgacaoPublicaSha256||''))falha('GOV_CRITERIOS_INCOMPLETOS');
  return this._guardar('loop_real_reg_criterios_ensaio',versao,criterios);
 }
 registrarPoliticaPrivacidade({versao,politica}={}){
  if(!Array.isArray(politica?.finalidades)||!politica.finalidades.length||
     !Array.isArray(politica?.dadosMinimizados)||!politica.dadosMinimizados.length||
     typeof politica?.retencaoRef!=='string'||!REF.test(politica.retencaoRef)||
     typeof politica?.direitosTitularRef!=='string'||!REF.test(politica.direitosTitularRef)||
     !HEX.test(politica?.documentoSha256||''))falha('GOV_POLITICA_PRIVACIDADE_INCOMPLETA');
  return this._guardar('loop_real_reg_privacidade_ensaio',versao,politica);
 }
 registrarEvidenciaOrigem({referencia,tipo,natureza,comercialRef,valorCentavos,ocorridoEm,evidenciaSha256,documentoRef}={}){
  if(!REF.test(referencia||'')||!['EXTRATO_BANCARIO','LIQUIDACAO_PSP'].includes(tipo)||
     !['VENDA_COMERCIAL','APORTE_PROPRIO'].includes(natureza)||!REF.test(comercialRef||'')||
     !Number.isSafeInteger(valorCentavos)||valorCentavos<1||!Number.isSafeInteger(ocorridoEm)||ocorridoEm<1||
     !HEX.test(evidenciaSha256||'')||!REF.test(documentoRef||''))falha('GOV_EVIDENCIA_ORIGEM_INVALIDA');
  this.db.prepare(`INSERT INTO loop_real_reg_evidencias_origem_ensaio
   (referencia,origem_tipo,natureza,comercial_ref,valor_centavos,ocorrido_em,evidencia_sha256,documento_ref,registrado_em)
   VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(referencia) DO NOTHING`)
   .run(referencia,tipo,natureza,comercialRef,valorCentavos,ocorridoEm,evidenciaSha256,documentoRef,this._agora());
  const salvo=this.db.prepare('SELECT * FROM loop_real_reg_evidencias_origem_ensaio WHERE referencia=?').get(referencia);
  if(salvo.evidencia_sha256!==evidenciaSha256||salvo.valor_centavos!==valorCentavos||salvo.documento_ref!==documentoRef||salvo.natureza!==natureza||salvo.comercial_ref!==comercialRef)
   falha('GOV_EVIDENCIA_REFERENCIA_REUTILIZADA');
  return {...salvo,verificacao:'PENDENTE_EVIDENCIA_EXTERNA'};
 }
 registrarRevisaoExterna({tipo,versao,alvoHash,relatorioRef,relatorioSha256,revisorRef,resultado}={}){
  const tipos=['CRITERIOS_COMERCIAIS','PRIVACIDADE','JURIDICA_REGULAMENTO','ORIGEM_RECURSOS'];
  const versaoValida=tipo==='ORIGEM_RECURSOS'?REF.test(versao||''):VERSAO.test(versao||'');
  if(!tipos.includes(tipo)||!versaoValida||!HEX.test(alvoHash||'')||
     !REF.test(relatorioRef||'')||!HEX.test(relatorioSha256||'')||!REF.test(revisorRef||'')||
     !['APROVADO','REJEITADO'].includes(resultado))falha('GOV_REVISAO_EXTERNA_INVALIDA');
  let conteudoAlvo;
  if(tipo==='CRITERIOS_COMERCIAIS'){
   const r=this.consultarCriterios(versao);if(r?.hash!==alvoHash)falha('GOV_REVISAO_ALVO_DIVERGENTE');
   conteudoAlvo=r.snapshot;
  }else if(tipo==='PRIVACIDADE'){
   const r=this.consultarPoliticaPrivacidade(versao);if(r?.hash!==alvoHash)falha('GOV_REVISAO_ALVO_DIVERGENTE');
   conteudoAlvo=r.snapshot;
  }else if(tipo==='JURIDICA_REGULAMENTO'){
   if(alvoHash!==HASH_REGULAMENTO)falha('GOV_REVISAO_ALVO_DIVERGENTE');
   conteudoAlvo={versao:VERSAO_REGULAMENTO,hash:HASH_REGULAMENTO};
  }else{
   conteudoAlvo=this.db.prepare('SELECT referencia,origem_tipo,natureza,comercial_ref,valor_centavos,ocorrido_em,evidencia_sha256,documento_ref FROM loop_real_reg_evidencias_origem_ensaio WHERE referencia=?').get(versao);
   if(conteudoAlvo?.evidencia_sha256!==alvoHash)falha('GOV_REVISAO_ALVO_DIVERGENTE');
  }
  if(typeof this.verificarRevisaoExterna!=='function'||
     this.verificarRevisaoExterna({tipo,versao,alvoHash,conteudoAlvo,relatorioRef,relatorioSha256,revisorRef,resultado})!==true)
   falha('GOV_REVISAO_EXTERNA_NAO_VERIFICADA');
  this.db.prepare(`INSERT INTO loop_real_reg_revisoes_externas_ensaio
   (tipo,versao,alvo_hash,relatorio_ref,relatorio_sha256,revisor_ref,resultado,registrado_em)
   VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(tipo,versao,relatorio_sha256) DO NOTHING`)
   .run(tipo,versao,alvoHash,relatorioRef,relatorioSha256,revisorRef,resultado,this._agora());
  return {tipo,versao,resultado};
 }
 prontidao({criteriosVersao,privacidadeVersao,exigirOrigem=true,exigirObrigacoesRegistradas=true}={}){
  const c=this.db.prepare('SELECT hash FROM loop_real_reg_criterios_ensaio WHERE versao=?').get(criteriosVersao||'');
  const p=this.db.prepare('SELECT hash FROM loop_real_reg_privacidade_ensaio WHERE versao=?').get(privacidadeVersao||'');
  const tem=(tipo,versao,hash)=>this.db.prepare(`SELECT resultado FROM loop_real_reg_revisoes_externas_ensaio WHERE tipo=? AND versao=? AND alvo_hash=? ORDER BY registrado_em DESC,rowid DESC LIMIT 1`).get(tipo,versao,hash)?.resultado==='APROVADO';
  const pendencias=[];
  if(!c||!tem('CRITERIOS_COMERCIAIS',criteriosVersao,c.hash))pendencias.push('CRITERIOS_COMERCIAIS_SEM_VALIDACAO_EXTERNA');
  if(!p||!tem('PRIVACIDADE',privacidadeVersao,p.hash))pendencias.push('PRIVACIDADE_SEM_VALIDACAO_EXTERNA');
  if(!tem('JURIDICA_REGULAMENTO','LOOP-PARTICIPACAO-1.0-MINUTA',HASH_REGULAMENTO))pendencias.push('REGULAMENTO_SEM_PARECER_JURIDICO');
  if(exigirOrigem){
   const r=this.db.prepare(`SELECT COUNT(*) AS n FROM loop_real_reg_evidencias_origem_ensaio e WHERE (SELECT v.resultado FROM loop_real_reg_revisoes_externas_ensaio v WHERE v.tipo='ORIGEM_RECURSOS' AND v.versao=e.referencia AND v.alvo_hash=e.evidencia_sha256 ORDER BY v.registrado_em DESC,v.rowid DESC LIMIT 1)='APROVADO'`).get().n;
   if(!r)pendencias.push('ORIGEM_RECURSOS_SEM_CONCILIACAO_EXTERNA');
  }
  if(exigirObrigacoesRegistradas){
   const livro=this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='loop_real_fin_lancamentos'").get();
   if(!livro)pendencias.push('LIVRO_FINANCEIRO_NAO_DISPONIVEL');
   else{
    if(this.db.prepare(`SELECT COUNT(*) AS n FROM loop_real_fin_lancamentos l LEFT JOIN loop_real_reg_obrigacoes_ensaio o ON o.lancamento_id=l.id WHERE l.grupo='BONUS' AND l.movimento='CREDITO' AND o.id IS NULL`).get().n>0)
     pendencias.push('BONUS_EXISTENTES_SEM_REGISTRO_DE_OBRIGACAO');
    if(this.db.prepare(`SELECT COUNT(*) AS n FROM loop_real_reg_obrigacoes_ensaio o LEFT JOIN loop_real_reg_evidencias_origem_ensaio e ON e.referencia=o.origem_evidencia_ref WHERE e.referencia IS NULL OR (SELECT v.resultado FROM loop_real_reg_revisoes_externas_ensaio v WHERE v.tipo='ORIGEM_RECURSOS' AND v.versao=e.referencia AND v.alvo_hash=e.evidencia_sha256 ORDER BY v.registrado_em DESC,v.rowid DESC LIMIT 1)<>'APROVADO'`).get().n>0)
     pendencias.push('OBRIGACOES_SEM_ORIGEM_VALIDADA');
   }
  }
  return {podeAceitar:pendencias.length===0,pendencias,criterios:c?{versao:criteriosVersao,hash:c.hash}:null,
   privacidade:p?{versao:privacidadeVersao,hash:p.hash}:null,financeiroReal:false};
 }
 registrarObrigacaoConstituida(args={}){
  if(this.db.isTransaction)return this._registrarObrigacao(args);
  this.db.exec('BEGIN IMMEDIATE');
  try{const resultado=this._registrarObrigacao(args);this.db.exec('COMMIT');return resultado;}
  catch(e){if(this.db.isTransaction)this.db.exec('ROLLBACK');throw e;}
 }
 _registrarObrigacao({lancamentoId,evidenciaRef,criteriosVersao,privacidadeVersao}={}){
  if(!Number.isSafeInteger(lancamentoId)||lancamentoId<1||!REF.test(evidenciaRef||''))falha('GOV_OBRIGACAO_INVALIDA');
  const pronto=this.prontidao({criteriosVersao,privacidadeVersao,exigirObrigacoesRegistradas:false});
  if(!pronto.podeAceitar)falha('GOV_CONTROLES_EXTERNOS_PENDENTES');
  const l=this.db.prepare(`SELECT id,origem,titular_id,grupo,movimento,valor_centavos,comprovante_id,criado_em FROM loop_real_fin_lancamentos WHERE id=?`).get(lancamentoId);
  const e=this.db.prepare('SELECT * FROM loop_real_reg_evidencias_origem_ensaio WHERE referencia=?').get(evidenciaRef);
  const c=pronto.criterios,p=pronto.privacidade;
  const criteriosDoc=JSON.parse(this.db.prepare('SELECT snapshot_json FROM loop_real_reg_criterios_ensaio WHERE versao=?').get(c.versao).snapshot_json);
  if(!criteriosDoc.regrasBonus.some(r=>r.codigo==='BONUS_INDICACAO'))falha('GOV_BONUS_FORA_DOS_CRITERIOS_VERSIONADOS');
  if(e?.natureza==='VENDA_COMERCIAL'){
   const tabela=this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='loop_real_indicacoes_validas_financeiro'").get();
   const indicado=l?.origem?.startsWith('bonus:')?l.origem.slice('bonus:'.length):'';
   const venda=tabela&&this.db.prepare('SELECT pedido_id,indicador_id,indicado_id FROM loop_real_indicacoes_validas_financeiro WHERE pedido_id=? AND indicado_id=?').get(e.comercial_ref,indicado);
   if(!venda||venda.indicador_id!==l?.titular_id)falha('GOV_ORIGEM_COMERCIAL_SEM_VINCULO_VALIDADO');
  }
  if(!l||l.grupo!=='BONUS'||l.movimento!=='CREDITO'||l.valor_centavos<1||!e||
     !['VENDA_COMERCIAL','APORTE_PROPRIO'].includes(e.natureza)||!REF.test(e.comercial_ref||'')||
     l.comprovante_id!==e.documento_ref||
     this.db.prepare("SELECT resultado FROM loop_real_reg_revisoes_externas_ensaio WHERE tipo='ORIGEM_RECURSOS' AND versao=? AND alvo_hash=? ORDER BY registrado_em DESC,rowid DESC LIMIT 1").get(evidenciaRef,e.evidencia_sha256)?.resultado!=='APROVADO')
   falha('GOV_ORIGEM_OU_BONUS_NAO_CONCILIADO');
  const anterior=this.db.prepare('SELECT * FROM loop_real_reg_obrigacoes_ensaio WHERE lancamento_id=?').get(lancamentoId);
  if(anterior){
   if(anterior.titular_id!==l.titular_id||anterior.valor_centavos!==l.valor_centavos||
      anterior.origem_financeira_ref!==l.origem||anterior.origem_evidencia_ref!==evidenciaRef||anterior.origem_evidencia_hash!==e.evidencia_sha256||
      anterior.criterios_versao!==c.versao||anterior.criterios_hash!==c.hash||
      anterior.privacidade_versao!==p.versao||anterior.privacidade_hash!==p.hash||
      anterior.regulamento_versao!==VERSAO_REGULAMENTO||anterior.regulamento_hash!==HASH_REGULAMENTO)
    falha('GOV_OBRIGACAO_DUPLICADA_DIVERGENTE');
   return {...anterior,estado:'OBRIGACAO_CONSTITUIDA',financeiroReal:false};
  }
  const comprometido=this.db.prepare('SELECT COALESCE(SUM(valor_centavos),0) AS total FROM loop_real_reg_obrigacoes_ensaio WHERE origem_evidencia_ref=?').get(evidenciaRef).total;
  if(comprometido+l.valor_centavos>e.valor_centavos)falha('GOV_EVIDENCIA_ORIGEM_SEM_COBERTURA');
  const canonical=canonico({lancamentoId,origemFinanceira:l.origem,titularId:l.titular_id,valorCentavos:l.valor_centavos,
   evidenciaRef,evidenciaSha256:e.evidencia_sha256,criterios:c,privacidade:p,regulamento:{versao:VERSAO_REGULAMENTO,hash:HASH_REGULAMENTO},constituidaEm:l.criado_em});
  const trace=sha(canonical);
  this.db.prepare(`INSERT INTO loop_real_reg_obrigacoes_ensaio
   (id,lancamento_id,titular_id,valor_centavos,origem_financeira_ref,origem_evidencia_ref,origem_evidencia_hash,
    criterios_versao,criterios_hash,privacidade_versao,privacidade_hash,regulamento_versao,regulamento_hash,constituida_em,trilha_sha256)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(lancamento_id) DO NOTHING`)
   .run(randomUUID(),lancamentoId,l.titular_id,l.valor_centavos,l.origem,evidenciaRef,e.evidencia_sha256,
    c.versao,c.hash,p.versao,p.hash,VERSAO_REGULAMENTO,HASH_REGULAMENTO,l.criado_em,trace);
  const row=this.db.prepare('SELECT * FROM loop_real_reg_obrigacoes_ensaio WHERE lancamento_id=?').get(lancamentoId);
  if(row.trilha_sha256!==trace)falha('GOV_OBRIGACAO_DUPLICADA_DIVERGENTE');
  return {...row,estado:'OBRIGACAO_CONSTITUIDA',financeiroReal:false};
 }
 consultarCriterios(versao){
  const r=this.db.prepare('SELECT versao,hash,snapshot_json,registrado_em FROM loop_real_reg_criterios_ensaio WHERE versao=?').get(versao);
  if(!r)return null;
  const snapshot=JSON.parse(r.snapshot_json);
  if(sha(canonico(snapshot))!==r.hash)falha('GOV_CRITERIOS_HASH_DIVERGENTE');
  return {...r,snapshot};
 }
 consultarPoliticaPrivacidade(versao){
  const r=this.db.prepare('SELECT versao,hash,snapshot_json,registrado_em FROM loop_real_reg_privacidade_ensaio WHERE versao=?').get(versao);
  if(!r)return null;
  const snapshot=JSON.parse(r.snapshot_json);
  if(sha(canonico(snapshot))!==r.hash)falha('GOV_PRIVACIDADE_HASH_DIVERGENTE');
  return {...r,snapshot};
 }
 evidenciasOrigem(){
  return this.db.prepare(`SELECT e.*,(SELECT CASE WHEN v.resultado='APROVADO' THEN 'VALIDADA_POR_REVISAO_EXTERNA'
   WHEN v.resultado='REJEITADO' THEN 'REJEITADA_POR_REVISAO_EXTERNA' ELSE 'PENDENTE_EVIDENCIA_EXTERNA' END
   FROM loop_real_reg_revisoes_externas_ensaio v WHERE v.tipo='ORIGEM_RECURSOS'
   AND v.versao=e.referencia AND v.alvo_hash=e.evidencia_sha256
   ORDER BY v.registrado_em DESC,v.rowid DESC LIMIT 1) AS verificacao
   FROM loop_real_reg_evidencias_origem_ensaio e ORDER BY e.registrado_em,e.referencia`).all();
 }
 revisoesExternas(){return this.db.prepare('SELECT * FROM loop_real_reg_revisoes_externas_ensaio ORDER BY registrado_em,tipo,versao').all();}
 obrigacoes(){return this.db.prepare('SELECT * FROM loop_real_reg_obrigacoes_ensaio ORDER BY constituida_em,id').all();}
 verificar(){
  const criterios=this.db.prepare('SELECT versao FROM loop_real_reg_criterios_ensaio').all();
  const privacidade=this.db.prepare('SELECT versao FROM loop_real_reg_privacidade_ensaio').all();
  for(const r of criterios) this.consultarCriterios(r.versao);
  for(const r of privacidade) this.consultarPoliticaPrivacidade(r.versao);
  const obrigacoes=this.obrigacoes();
  for(const o of obrigacoes){
   const l=this.db.prepare('SELECT origem,titular_id,grupo,movimento,valor_centavos,comprovante_id,criado_em FROM loop_real_fin_lancamentos WHERE id=?').get(o.lancamento_id);
   const e=this.db.prepare('SELECT evidencia_sha256,documento_ref FROM loop_real_reg_evidencias_origem_ensaio WHERE referencia=?').get(o.origem_evidencia_ref);
   const canonical=canonico({lancamentoId:o.lancamento_id,origemFinanceira:o.origem_financeira_ref,
    titularId:o.titular_id,valorCentavos:o.valor_centavos,evidenciaRef:o.origem_evidencia_ref,evidenciaSha256:o.origem_evidencia_hash,
    criterios:{versao:o.criterios_versao,hash:o.criterios_hash},
    privacidade:{versao:o.privacidade_versao,hash:o.privacidade_hash},
    regulamento:{versao:o.regulamento_versao,hash:o.regulamento_hash},constituidaEm:o.constituida_em});
   if(!l||!e||e.evidencia_sha256!==o.origem_evidencia_hash||l.comprovante_id!==e.documento_ref||l.origem!==o.origem_financeira_ref||l.titular_id!==o.titular_id||l.grupo!=='BONUS'||
      l.movimento!=='CREDITO'||l.valor_centavos!==o.valor_centavos||l.criado_em!==o.constituida_em||
      o.regulamento_versao!==VERSAO_REGULAMENTO||o.regulamento_hash!==HASH_REGULAMENTO||sha(canonical)!==o.trilha_sha256)
    falha('GOV_OBRIGACAO_TRILHA_DIVERGENTE');
  }
  return {criterios:criterios.length,politicasPrivacidade:privacidade.length,
   evidencias:this.evidenciasOrigem().length,revisoesExternas:this.revisoesExternas().length,
   obrigacoes:obrigacoes.length,aceitesImutaveis:true,financeiroReal:false};
 }
}
module.exports={GovernancaRegulamentoParticipacaoEnsaioSQLite,canonico,sha};
