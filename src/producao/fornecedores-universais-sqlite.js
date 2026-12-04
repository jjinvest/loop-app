'use strict';
// Gestao universal AKITEMM. Persiste configuracao nao secreta, snapshots e
// tentativas. Credenciais sao resolvidas por referencia em vault/env; nunca
// persistidas, devolvidas pela API ou escritas em log. Chamadas so Sandbox.
const {createHash,randomUUID}=require('node:crypto');
const {CONTRATO_FORNECEDOR_UNIVERSAL}=require('../integracoes/registro-fornecedores');
const ID=/^[A-Za-z0-9_-]{2,80}$/;
const REF=/^AKITEMM_FORNECEDOR_SANDBOX_[A-Z0-9_]{1,80}$/;
const SAFE=/^[A-Z][A-Z0-9_]{2,79}$/;
function falha(c){const e=new Error(c);e.codigo=c;throw e;}
const sha=s=>createHash('sha256').update(s).digest('hex');
function safeCode(e){
 const c=e?.codigo;
 return typeof c==='string'&&SAFE.test(c)?c:'FALHA_FORNECEDOR';
}
function objeto(o){return o&&typeof o==='object'&&!Array.isArray(o);}
class FornecedoresUniversaisSQLite{
 constructor({banco,registro,resolverCredencial=()=>null,auditoria=null,
  agora=()=>Date.now(),nodeEnv=process.env.NODE_ENV||'development'}={}){
  if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function'||
     typeof registro?.obter!=='function'||typeof resolverCredencial!=='function'||
     typeof agora!=='function'||(auditoria&&auditoria.db!==banco))
   falha('FORNECEDOR_UNIVERSAL_CONFIGURACAO_INVALIDA');
  this.db=banco;this.registro=registro;this.resolverCredencial=resolverCredencial;
  this.auditoria=auditoria;this.agora=agora;this.nodeEnv=nodeEnv;this.timer=null;
  banco.exec([
   'CREATE TABLE IF NOT EXISTS loja_real_fornecedores_api(',
   'fornecedor_id TEXT PRIMARY KEY,nome TEXT NOT NULL,adaptador_id TEXT NOT NULL,',
   "ambiente TEXT NOT NULL CHECK(ambiente='SANDBOX'),",
   'referencia_credencial TEXT NOT NULL,automatico INTEGER NOT NULL DEFAULT 0',
   'CHECK(automatico IN (0,1)),estado TEXT NOT NULL DEFAULT',
   "'AGUARDANDO_CREDENCIAL',conexao_verificada_em INTEGER,",
   'revisao INTEGER NOT NULL CHECK(revisao>=1),criado_em INTEGER NOT NULL,',
   'atualizado_em INTEGER NOT NULL);',
   'CREATE TABLE IF NOT EXISTS loja_real_fornecedor_tentativas(',
   'tentativa_id TEXT PRIMARY KEY,fornecedor_id TEXT NOT NULL,',
   'operacao TEXT NOT NULL,resultado TEXT NOT NULL,',
   'codigo TEXT NOT NULL,ocorrido_em INTEGER NOT NULL);',
   'CREATE INDEX IF NOT EXISTS idx_fornecedor_tentativas_data',
   'ON loja_real_fornecedor_tentativas(fornecedor_id,ocorrido_em DESC);',
   'CREATE TRIGGER IF NOT EXISTS fornecedor_tentativas_immut_u',
   "BEFORE UPDATE ON loja_real_fornecedor_tentativas BEGIN SELECT RAISE(ABORT,'historico fornecedor imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS fornecedor_tentativas_immut_d',
   "BEFORE DELETE ON loja_real_fornecedor_tentativas BEGIN SELECT RAISE(ABORT,'historico fornecedor imutavel'); END;",
   'CREATE TABLE IF NOT EXISTS loja_real_fornecedor_catalogo(',
   'fornecedor_id TEXT NOT NULL,sku TEXT NOT NULL,titulo TEXT NOT NULL,',
   'descricao TEXT NOT NULL,preco_centavos INTEGER NOT NULL,',
   'quantidade INTEGER NOT NULL,disponivel INTEGER NOT NULL,',
   'cobertura_json TEXT NOT NULL,hash_item TEXT NOT NULL,',
   'sincronizado_em INTEGER NOT NULL,PRIMARY KEY(fornecedor_id,sku));',
   'CREATE TABLE IF NOT EXISTS loja_real_fornecedor_catalogo_eventos(',
   'lote_id TEXT NOT NULL,fornecedor_id TEXT NOT NULL,quantidade INTEGER NOT NULL,',
   'sha256 TEXT NOT NULL,ocorrido_em INTEGER NOT NULL,',
   'PRIMARY KEY(lote_id,fornecedor_id));',
   'CREATE TRIGGER IF NOT EXISTS fornecedor_catalogo_eventos_immut_u',
   "BEFORE UPDATE ON loja_real_fornecedor_catalogo_eventos BEGIN SELECT RAISE(ABORT,'snapshot fornecedor imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS fornecedor_catalogo_eventos_immut_d',
   "BEFORE DELETE ON loja_real_fornecedor_catalogo_eventos BEGIN SELECT RAISE(ABORT,'snapshot fornecedor imutavel'); END;",
   'CREATE TABLE IF NOT EXISTS loja_real_fornecedor_operacoes(',
   'fornecedor_id TEXT NOT NULL,operacao TEXT NOT NULL,',
   'chave_idempotencia TEXT NOT NULL,pedido_parceiro_id TEXT NOT NULL,',
   "estado TEXT NOT NULL CHECK(estado IN ('INDETERMINADO','CONFIRMADO')),",
   'referencia_resposta TEXT,payload_hash TEXT NOT NULL,ocorrido_em INTEGER NOT NULL,',
   'PRIMARY KEY(fornecedor_id,operacao,chave_idempotencia));',
   'CREATE TRIGGER IF NOT EXISTS fornecedor_operacoes_confirmadas_immut_u',
   "BEFORE UPDATE ON loja_real_fornecedor_operacoes WHEN OLD.estado='CONFIRMADO' BEGIN SELECT RAISE(ABORT,'operacao fornecedor confirmada imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS fornecedor_operacoes_immut_d',
   "BEFORE DELETE ON loja_real_fornecedor_operacoes BEGIN SELECT RAISE(ABORT,'operacao fornecedor imutavel'); END;"
  ].join(' '));
 }
 _ts(){const n=this.agora();if(!Number.isSafeInteger(n)||n<1)falha('FORNECEDOR_RELOGIO_INVALIDO');return n;}
 _config(id){return this.db.prepare('SELECT * FROM loja_real_fornecedores_api WHERE fornecedor_id=?').get(id);}
 configurar({fornecedorId,nome,adaptadorId,referenciaCredencial,automatico=false}={}){
  if(!ID.test(fornecedorId||'')||typeof nome!=='string'||nome.trim().length<2||
    nome.length>100||!ID.test(adaptadorId||'')||!REF.test(referenciaCredencial||'')||
    typeof automatico!=='boolean')falha('FORNECEDOR_CONFIGURACAO_INVALIDA');
  let adapter;try{adapter=this.registro.obter(fornecedorId);}
  catch{falha('FORNECEDOR_ADAPTADOR_NAO_CADASTRADO');}
  if(adapter.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
   falha('FORNECEDOR_ADAPTADOR_NAO_UNIVERSAL');
  if(adapter.adaptadorId!==adaptadorId)falha('FORNECEDOR_ADAPTADOR_DIVERGENTE');
  const before=this._config(fornecedorId);
  const pendente=this.db.prepare(
   "SELECT 1 FROM loja_real_fornecedor_operacoes WHERE fornecedor_id=? AND estado='INDETERMINADO' LIMIT 1"
  ).get(fornecedorId);
  if(pendente&&before?.adaptador_id!==adaptadorId)
   falha('FORNECEDOR_OPERACOES_INDETERMINADAS');
  const ts=this._ts(),rev=(before?.revisao||0)+1;
  this.db.exec('BEGIN IMMEDIATE');
  try{
   this.db.prepare([
    'INSERT INTO loja_real_fornecedores_api(',
    'fornecedor_id,nome,adaptador_id,ambiente,referencia_credencial,',
    'automatico,estado,conexao_verificada_em,revisao,criado_em,atualizado_em)',
    "VALUES(?,?,?,'SANDBOX',?,?,?,NULL,?,?,?)",
    'ON CONFLICT(fornecedor_id) DO UPDATE SET',
    'nome=excluded.nome,adaptador_id=excluded.adaptador_id,',
    'referencia_credencial=excluded.referencia_credencial,',
    'automatico=excluded.automatico,estado=\'AGUARDANDO_CREDENCIAL\',',
    'conexao_verificada_em=NULL,revisao=excluded.revisao,',
    'atualizado_em=excluded.atualizado_em'
   ].join(' ')).run(fornecedorId,nome.trim(),adaptadorId,
    referenciaCredencial,automatico?1:0,'AGUARDANDO_CREDENCIAL',rev,
    before?.criado_em||ts,ts);
   if(this.auditoria)this.auditoria.registrar({
    acao:'FORNECEDOR_API_CONFIGURADO',ator:'ADMIN_COMERCIAL',
    entidade:'FORNECEDOR_'+fornecedorId,
    antes:{existe:!!before,revisao:before?.revisao||0},
    depois:{adaptadorId,ambiente:'SANDBOX',automatico,
     credencialReferenciada:true,revisao:rev},
    revisaoAnterior:before?.revisao||0,revisaoNova:rev
   });
   this.db.exec('COMMIT');
  }catch(e){this.db.exec('ROLLBACK');throw e;}
  return this.consultarUm(fornecedorId);
 }
 _credencial(row){
  if(!row?.referencia_credencial)falha('CREDENCIAL_SANDBOX_NAO_CONFIGURADA');
  let value;try{value=this.resolverCredencial(row.referencia_credencial);}catch{value=null;}
  if(typeof value!=='string'||value.length<8||value.length>4096||/[\r\n]/.test(value))
   falha('CREDENCIAL_SANDBOX_AUSENTE');
  return value;
 }
 _registrarTentativa(id,op,resultado,codigo){
  const code=SAFE.test(codigo||'')?codigo:'FALHA_FORNECEDOR';
  this.db.prepare([
   'INSERT INTO loja_real_fornecedor_tentativas',
   '(tentativa_id,fornecedor_id,operacao,resultado,codigo,ocorrido_em)',
   'VALUES(?,?,?,?,?,?)'
  ].join(' ')).run(randomUUID(),id,op,resultado,code,this._ts());
 }
 async _executar(id,op,fn){
  if(!ID.test(id||''))falha('FORNECEDOR_ID_INVALIDO');
  if(this.nodeEnv==='production')
   falha('FORNECEDOR_SANDBOX_PROIBIDO_EM_PRODUCAO');
  try{
   const row=this._config(id);if(!row)falha('FORNECEDOR_NAO_CONFIGURADO');
   const a=this.registro.obter(id);
   if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL||
      a.adaptadorId!==row.adaptador_id)
    falha('FORNECEDOR_ADAPTADOR_INDISPONIVEL');
   const credencial=this._credencial(row),res=await fn(a,credencial,row);
   this._registrarTentativa(id,op,'SUCESSO','OPERACAO_VALIDADA');
   return res;
  }catch(e){this._registrarTentativa(id,op,'FALHA',e?.codigo||'FALHA_FORNECEDOR');throw e;}
 }
 async testarConexao({fornecedorId}={}){
  return this._executar(fornecedorId,'TESTAR_CONEXAO',async(a,credencial,row)=>{
   const resposta=await this.registro.verificarConexao({fornecedorId,credencial});
   const ts=this._ts();
   this.db.prepare([
    "UPDATE loja_real_fornecedores_api SET estado='CONECTADO_SANDBOX',",
    'conexao_verificada_em=?,atualizado_em=? WHERE fornecedor_id=?'
   ].join(' ')).run(ts,ts,fornecedorId);
   return {fornecedorId,nome:row.nome,estado:'CONECTADO_SANDBOX',
    ambiente:'SANDBOX',conectado:resposta.conectado,
    checkoutReal:false,apiHomologada:false};
  });
 }
 async sincronizarCatalogo({fornecedorId}={}){
  return this._executar(fornecedorId,'SINCRONIZAR_CATALOGO',async(a,credencial)=>{
   const row=this._config(fornecedorId);
   if(row.estado!=='CONECTADO_SANDBOX')falha('FORNECEDOR_SANDBOX_NAO_VALIDADO');
   const produtos=await this.registro.listarProdutos({fornecedorId,credencial});
   const json=JSON.stringify(produtos);
   if(Buffer.byteLength(json)>8*1024*1024)falha('FORNECEDOR_CATALOGO_EXCESSIVO');
   const ts=this._ts(),lote='SYNC_'+randomUUID().replaceAll('-','');
   const loteHash=sha(json);
   this.db.exec('BEGIN IMMEDIATE');
   try{
    const up=this.db.prepare([
     'INSERT INTO loja_real_fornecedor_catalogo(',
     'fornecedor_id,sku,titulo,descricao,preco_centavos,quantidade,',
     'disponivel,cobertura_json,hash_item,sincronizado_em)',
     'VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(fornecedor_id,sku) DO UPDATE SET',
     'titulo=excluded.titulo,descricao=excluded.descricao,',
     'preco_centavos=excluded.preco_centavos,quantidade=excluded.quantidade,',
     'disponivel=excluded.disponivel,cobertura_json=excluded.cobertura_json,',
     'hash_item=excluded.hash_item,sincronizado_em=excluded.sincronizado_em'
    ].join(' '));
    for(const p of produtos){
     const cov=JSON.stringify(p.cobertura),j=JSON.stringify(p);
     up.run(fornecedorId,p.sku,p.titulo,p.descricao,p.precoCentavos,
      p.quantidade,p.disponivel?1:0,cov,sha(j),ts);
    }
    this.db.prepare([
     'INSERT INTO loja_real_fornecedor_catalogo_eventos',
     '(lote_id,fornecedor_id,quantidade,sha256,ocorrido_em) VALUES(?,?,?,?,?)'
    ].join(' ')).run(lote,fornecedorId,produtos.length,loteHash,ts);
    this.db.exec('COMMIT');
   }catch(e){this.db.exec('ROLLBACK');throw e;}
   return {fornecedorId,loteId:lote,produtos:produtos.length,
    sha256:loteHash,ambiente:'SANDBOX',catalogoPublicado:false,
    checkoutReal:false,estoqueConfirmado:false};
  });
 }
 async consultarEntrega({fornecedorId,itens,cepDestino}={}){
  if(!Array.isArray(itens)||itens.length<1||itens.length>20||
   !itens.every(x=>objeto(x)&&Object.keys(x).sort().join(',')==='produtoId,quantidade,sku'&&
    ID.test(x.produtoId||'')&&ID.test(x.sku||'')&&
    Number.isSafeInteger(x.quantidade)&&x.quantidade>=1&&x.quantidade<=50)||
   new Set(itens.map(x=>x.sku)).size!==itens.length||
   typeof cepDestino!=='string'||!/^\d{5}-?\d{3}$/.test(cepDestino))
   falha('FORNECEDOR_COTACAO_INVALIDA');
  return this._executar(fornecedorId,'CONSULTAR_ENTREGA',async(_a,credencial,row)=>{
   if(row.estado!=='CONECTADO_SANDBOX')falha('FORNECEDOR_SANDBOX_NAO_VALIDADO');
   for(const item of itens){
    const oferta=this.db.prepare([
     'SELECT sku,ativo FROM loja_real_ofertas_distribuidores',
     'WHERE produto_id=? AND distribuidor_id=?'
    ].join(' ')).get(item.produtoId,fornecedorId);
    if(!oferta||oferta.ativo!==1||oferta.sku!==item.sku)
     falha('FORNECEDOR_OFERTA_NAO_VINCULADA_AO_PRODUTO');
    const estoque=await this.registro.consultarDisponibilidade({
     fornecedorId,sku:item.sku,credencial});
    if(!estoque.disponivel||estoque.quantidade<item.quantidade)
     falha('FORNECEDOR_SEM_DISPONIBILIDADE_COMPROVADA');
   }
   const cobertura=await this.registro.consultarCobertura({
    fornecedorId,cepDestino:cepDestino.replace('-',''),credencial});
   if(!cobertura.comprovada||!cobertura.atendida)
    falha('FORNECEDOR_FORA_DA_COBERTURA');
   const frete=await this.registro.cotarFrete({fornecedorId,
    cepDestino,itens,credencial});
   return {fornecedorId,ambiente:'SANDBOX',disponibilidadeComprovada:true,
    coberturaComprovada:true,opcoesFrete:frete.opcoes,
    checkoutReal:false,pedidoEnviado:false};
  });
 }
 async despacharPedido({fornecedorId,pedidoLojaId,chaveIdempotencia,
  itens,enderecoEntrega}={}){
  if(this.nodeEnv==='production')falha('FORNECEDOR_ENVIO_SANDBOX_PROIBIDO_PRODUCAO');
  const config=this._configPublico(fornecedorId);this._credencial(config);
  if(!ID.test(pedidoLojaId||'')||
    typeof chaveIdempotencia!=='string'||
    !/^[A-Za-z0-9_-]{16,120}$/.test(chaveIdempotencia)||
    !Array.isArray(itens)||itens.length<1||itens.length>20||
    !itens.every(x=>objeto(x)&&Object.keys(x).sort().join(',')==='produtoId,quantidade,sku'&&
     ID.test(x.produtoId||'')&&ID.test(x.sku||'')&&
     Number.isSafeInteger(x.quantidade)&&x.quantidade>=1&&x.quantidade<=50)||
    new Set(itens.map(x=>x.sku)).size!==itens.length||!objeto(enderecoEntrega)||
    !Object.keys(enderecoEntrega).every(k=>[
     'cep','logradouro','numero','complemento','bairro','cidade','uf'
    ].includes(k))||typeof enderecoEntrega.cep!=='string'||
    !/^\d{5}-?\d{3}$/.test(enderecoEntrega.cep))
   falha('FORNECEDOR_PEDIDO_INVALIDO');
  const jsonPayload=JSON.stringify({pedidoLojaId,itens,enderecoEntrega});
  if(Buffer.byteLength(jsonPayload)>16384)falha('FORNECEDOR_PEDIDO_EXCESSIVO');
  const hashPayload=sha(jsonPayload);
  const existente=this._operacao(fornecedorId,'ENVIO',chaveIdempotencia);
  if(existente){
   if(existente.payload_hash!==hashPayload||
    existente.pedido_parceiro_id!==pedidoLojaId)
    falha('FORNECEDOR_OPERACAO_IDEMPOTENCIA_CONFLITO');
   if(existente.estado!=='CONFIRMADO')
    falha('FORNECEDOR_OPERACAO_INDETERMINADA_SEM_REENVIO');
   return {fornecedorId,operacao:'ENVIO',estado:'CONFIRMADO_SANDBOX',
    repetida:true,referencia:existente.referencia_resposta};
  }
  const configConectado=this._configPublico(fornecedorId);
  this._credencial(configConectado);
  if(configConectado.estado!=='CONECTADO_SANDBOX')
   falha('FORNECEDOR_SANDBOX_NAO_VALIDADO');
  const entrega=await this.consultarEntrega({fornecedorId,itens,
   cepDestino:enderecoEntrega.cep});
  if(!entrega.disponibilidadeComprovada||!entrega.coberturaComprovada)
   falha('FORNECEDOR_ENTREGA_NAO_COMPROVADA');
  const reservado=this._reservarOperacao({fornecedorId,operacao:'ENVIO',
   chaveIdempotencia,pedidoParceiroId:pedidoLojaId,payloadHash:hashPayload});
  if(reservado.repetida)return reservado;
  return this._executar(fornecedorId,'ENVIAR_PEDIDO',async(_a,credencial)=>{
   try{
    const r=await this.registro.enviarPedidoIdempotente({fornecedorId,
     pedidoLojaId,chaveIdempotencia,itens,enderecoEntrega,credencial});
    this._confirmarOperacao({fornecedorId,operacao:'ENVIO',chaveIdempotencia,
     referencia:r.pedidoParceiroId});
    return {fornecedorId,pedidoLojaId,pedidoParceiroId:r.pedidoParceiroId,
     estado:'ENVIADO_SANDBOX',repetida:false,financeiroReal:false};
   }catch(e){this._registrarTentativa(fornecedorId,'ENVIAR_PEDIDO',
    'INDETERMINADO',e?.codigo||'ENVIO_INDETERMINADO');throw e;}
  });
 }
 async reconciliarEnvio({fornecedorId,chaveIdempotencia}={}){
  return this._executar(fornecedorId,'RECONCILIAR_ENVIO',async(_a,credencial)=>{
   const op=this._operacao(fornecedorId,'ENVIO',chaveIdempotencia);
   if(!op)falha('FORNECEDOR_OPERACAO_NAO_ENCONTRADA');
   if(op.estado==='CONFIRMADO')return {fornecedorId,
    pedidoParceiroId:op.referencia_resposta,estado:'CONFIRMADO',repetida:true};
   const r=await this.registro.consultarPedidoPorChave({fornecedorId,
    chaveIdempotencia,credencial});
   if(r.encontrado){this._confirmarOperacao({fornecedorId,operacao:'ENVIO',
    chaveIdempotencia,referencia:r.pedidoParceiroId});
    return {fornecedorId,pedidoParceiroId:r.pedidoParceiroId,
     estado:'CONFIRMADO',repetida:false};}
   return {fornecedorId,estado:'INDETERMINADO',reenvioAutomatico:false};
  });
 }
 async consultarStatus({fornecedorId,pedidoParceiroId}={}){
  return this._executar(fornecedorId,'CONSULTAR_STATUS',async(_a,credencial)=>
   this.registro.consultarStatus({fornecedorId,pedidoParceiroId,credencial}));
 }
 async consultarRastreamento({fornecedorId,pedidoParceiroId}={}){
  return this._executar(fornecedorId,'CONSULTAR_RASTREAMENTO',async(_a,credencial)=>
   this.registro.consultarRastreamento({fornecedorId,pedidoParceiroId,credencial}));
 }
 async cancelarPedido({fornecedorId,pedidoParceiroId,chaveIdempotencia}={}){
  return this._operarPedido({fornecedorId,pedidoParceiroId,chaveIdempotencia,
   operacao:'CANCELAMENTO',origem:'CANCELAR_PEDIDO',hash:{pedidoParceiroId}});
 }
 async solicitarDevolucao({fornecedorId,pedidoParceiroId,chaveIdempotencia}={}){
  return this._operarPedido({fornecedorId,pedidoParceiroId,chaveIdempotencia,
   operacao:'DEVOLUCAO',origem:'SOLICITAR_DEVOLUCAO',hash:{pedidoParceiroId}});
 }
 async reconciliarOperacaoPedido({fornecedorId,operacao,pedidoParceiroId,
  chaveIdempotencia}={}){
  if(!['CANCELAMENTO','DEVOLUCAO'].includes(operacao))
   falha('FORNECEDOR_OPERACAO_INVALIDA');
  return this._executar(fornecedorId,'RECONCILIAR_'+operacao,
   async(_a,credencial)=>{
    const op=this._operacao(fornecedorId,operacao,chaveIdempotencia);
    if(!op||op.pedido_parceiro_id!==pedidoParceiroId)
     falha('FORNECEDOR_OPERACAO_NAO_ENCONTRADA');
    if(op.estado==='CONFIRMADO')return {fornecedorId,operacao,
     pedidoParceiroId,estado:'CONFIRMADO',repetida:true};
    const status=await this.registro.consultarStatus({fornecedorId,
     pedidoParceiroId,credencial});
    const confirma=operacao==='CANCELAMENTO'?status.status==='CANCELADO':
     ['DEVOLUCAO_SOLICITADA','DEVOLVIDO'].includes(status.status);
    if(!confirma)return {fornecedorId,operacao,pedidoParceiroId,
     estado:'INDETERMINADO',reenvioAutomatico:false};
    this._confirmarOperacao({fornecedorId,operacao,chaveIdempotencia,
     referencia:pedidoParceiroId});
    return {fornecedorId,operacao,pedidoParceiroId,
     estado:'CONFIRMADO',repetida:false};
   });
 }
 async _operarPedido({fornecedorId,pedidoParceiroId,chaveIdempotencia,
  operacao,origem,hash:payload}={}){
  if(this.nodeEnv==='production')falha('FORNECEDOR_PEDIDO_SANDBOX_PROIBIDO_PRODUCAO');
  const config=this._configPublico(fornecedorId);this._credencial(config);
  const h=sha(JSON.stringify(payload));
  const reservado=this._reservarOperacao({fornecedorId,operacao,
   chaveIdempotencia,pedidoParceiroId,payloadHash:h});
  if(reservado.repetida)return reservado;
  return this._executar(fornecedorId,origem,async(_adapter,credencial)=>{
   try{
    const chamada=operacao==='CANCELAMENTO'?
     this.registro.cancelarPedidoIdempotente:
     this.registro.solicitarDevolucaoIdempotente;
    const r=await chamada.call(this.registro,{fornecedorId,pedidoParceiroId,
     chaveIdempotencia,credencial});
    if(r.confirmada)this._confirmarOperacao({fornecedorId,operacao,
     chaveIdempotencia,referencia:pedidoParceiroId});
    return {fornecedorId,pedidoParceiroId,operacao,
     estado:r.confirmada?'CONFIRMADO_SANDBOX':'INDETERMINADO',
     repetida:r.repetida,financeiroReal:false};
   }catch(e){this._registrarTentativa(fornecedorId,origem,
    'INDETERMINADO',e?.codigo||'OPERACAO_INDETERMINADA');throw e;}
  });
 }
 _operacao(fornecedorId,operacao,chaveIdempotencia){
  if(!ID.test(fornecedorId||'')||typeof operacao!=='string'||
   !/^[A-Z_]{3,40}$/.test(operacao)||
   typeof chaveIdempotencia!=='string'||!/^[A-Za-z0-9_-]{16,120}$/.test(chaveIdempotencia))
   falha('FORNECEDOR_OPERACAO_INVALIDA');
  return this.db.prepare([
   'SELECT * FROM loja_real_fornecedor_operacoes',
   'WHERE fornecedor_id=? AND operacao=? AND chave_idempotencia=?'
  ].join(' ')).get(fornecedorId,operacao,chaveIdempotencia)||null;
 }
 _reservarOperacao({fornecedorId,operacao,chaveIdempotencia,
  pedidoParceiroId,payloadHash}={}){
  if(!ID.test(fornecedorId||'')||!['ENVIO','CANCELAMENTO','DEVOLUCAO'].includes(operacao)||
   typeof chaveIdempotencia!=='string'||!/^[A-Za-z0-9_-]{16,120}$/.test(chaveIdempotencia)||
   !ID.test(pedidoParceiroId||'')||!/^[a-f0-9]{64}$/.test(payloadHash||''))
   falha('FORNECEDOR_OPERACAO_INVALIDA');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const anterior=this._operacao(fornecedorId,operacao,chaveIdempotencia);
   if(anterior){
    if(anterior.payload_hash!==payloadHash||
       (operacao!=='ENVIO'&&anterior.pedido_parceiro_id!==pedidoParceiroId))
     falha('FORNECEDOR_OPERACAO_IDEMPOTENCIA_CONFLITO');
    if(anterior.estado!=='CONFIRMADO')
     falha('FORNECEDOR_OPERACAO_INDETERMINADA_SEM_REENVIO');
    this.db.exec('COMMIT');
    return {fornecedorId,operacao,estado:'CONFIRMADO_SANDBOX',
     repetida:true,referencia:anterior.referencia_resposta};
   }
   this.db.prepare([
    'INSERT INTO loja_real_fornecedor_operacoes(',
    'fornecedor_id,operacao,chave_idempotencia,pedido_parceiro_id,estado,',
    'referencia_resposta,payload_hash,ocorrido_em)',
    "VALUES(?,?,?,?,'INDETERMINADO',NULL,?,?)"
   ].join(' ')).run(fornecedorId,operacao,chaveIdempotencia,
    pedidoParceiroId,payloadHash,this._ts());
   this.db.exec('COMMIT');
   return {fornecedorId,operacao,estado:'INDETERMINADO',repetida:false};
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 _confirmarOperacao({fornecedorId,operacao,chaveIdempotencia,referencia}={}){
  if(typeof referencia!=='string'||!ID.test(referencia))
   falha('FORNECEDOR_OPERACAO_REFERENCIA_INVALIDA');
  const x=this.db.prepare([
   "UPDATE loja_real_fornecedor_operacoes SET estado='CONFIRMADO',",
   'referencia_resposta=? WHERE fornecedor_id=? AND operacao=?',
   "AND chave_idempotencia=? AND estado='INDETERMINADO'"
  ].join(' ')).run(referencia,fornecedorId,operacao,chaveIdempotencia);
  if(x.changes!==1)falha('FORNECEDOR_OPERACAO_TRANSICAO_INVALIDA');
 }
 consultarDisponibilidade({fornecedorId,sku}={}){
  const a=this._configPublico(fornecedorId);
  const row=this.db.prepare([
   'SELECT quantidade,disponivel,sincronizado_em FROM loja_real_fornecedor_catalogo',
   'WHERE fornecedor_id=? AND sku=?'
  ].join(' ')).get(fornecedorId,sku);
  return row?{fornecedorId,sku,quantidade:row.quantidade,
   disponivel:row.disponivel===1,sincronizadoEm:row.sincronizado_em,
   fonte:'SNAPSHOT_SANDBOX_NAO_AUTORIZA_VENDA'}:null;
 }
 consultarCatalogo({fornecedorId,limite=200}={}){
  this._configPublico(fornecedorId);
  if(!Number.isSafeInteger(limite)||limite<1||limite>500)
   falha('FORNECEDOR_LIMITE_INVALIDO');
  return this.db.prepare([
   'SELECT sku,titulo,descricao,preco_centavos AS precoCentavos,',
   'quantidade,disponivel,cobertura_json AS coberturaJson,',
   'sincronizado_em AS sincronizadoEm FROM loja_real_fornecedor_catalogo',
   'WHERE fornecedor_id=? ORDER BY sku LIMIT ?'
  ].join(' ')).all(fornecedorId,limite).map(x=>({...x,
   disponivel:x.disponivel===1,cobertura:JSON.parse(x.coberturaJson),
   estoqueConfirmado:false}));
 }
 consultarTentativas({fornecedorId,limite=50}={}){
  if(!ID.test(fornecedorId||'')||!Number.isSafeInteger(limite)||limite<1||limite>200)
   falha('FORNECEDOR_CONSULTA_INVALIDA');
  return this.db.prepare([
   'SELECT operacao,resultado,codigo,ocorrido_em AS ocorridoEm',
   'FROM loja_real_fornecedor_tentativas WHERE fornecedor_id=?',
   'ORDER BY ocorrido_em DESC,tentativa_id DESC LIMIT ?'
  ].join(' ')).all(fornecedorId,limite);
 }
 _configPublico(id){
  if(!ID.test(id||''))falha('FORNECEDOR_ID_INVALIDO');
  const r=this._config(id);if(!r)falha('FORNECEDOR_NAO_CONFIGURADO');
  return r;
 }
 consultarUm(id){
  const r=this._configPublico(id),a=this.registro.adaptadores?.get(id);
  const sync=this.db.prepare([
   'SELECT quantidade,ocorrido_em AS ocorridoEm FROM',
   'loja_real_fornecedor_catalogo_eventos WHERE fornecedor_id=?',
   'ORDER BY ocorrido_em DESC LIMIT 1'
  ].join(' ')).get(id)||null;
  const tentativa=this.db.prepare([
   'SELECT resultado,operacao,ocorrido_em AS ocorridoEm,codigo',
   'FROM loja_real_fornecedor_tentativas WHERE fornecedor_id=?',
   'ORDER BY ocorrido_em DESC,tentativa_id DESC LIMIT 1'
  ].join(' ')).get(id)||null;
  const falhas=this.db.prepare([
   "SELECT COUNT(*) AS total FROM loja_real_fornecedor_tentativas",
   "WHERE fornecedor_id=? AND resultado IN ('FALHA','INDETERMINADO')",
   'AND ocorrido_em>=?'
  ].join(' ')).get(id,this._ts()-24*60*60*1000).total;
  const operacoes=this.db.prepare([
   "SELECT SUM(CASE WHEN estado='INDETERMINADO' THEN 1 ELSE 0 END) AS pendentes,",
   "SUM(CASE WHEN estado='CONFIRMADO' THEN 1 ELSE 0 END) AS confirmadas",
   'FROM loja_real_fornecedor_operacoes WHERE fornecedor_id=?'
  ].join(' ')).get(id);
  return Object.freeze({fornecedorId:id,nome:r.nome,adaptadorId:r.adaptador_id,
   ambiente:'SANDBOX',credencialConfigurada:!!this._resolverStatusCredencial(r),
   adaptadorConectado:!!a,estado:r.estado,
   conexaoVerificadaEm:r.conexao_verificada_em,
   ultimaSincronizacao:sync,ultimaTentativa:tentativa,
   falhasUltimas24h:falhas,
   pedidosPendentes:operacoes.pendentes||0,
   pedidosConfirmados:operacoes.confirmadas||0,
   automatico:r.automatico===1,revisao:r.revisao,
   apiHomologada:false,checkoutReal:false,operacoesReais:false});
 }
 _resolverStatusCredencial(r){
  try{const v=this.resolverCredencial(r.referencia_credencial);
   return typeof v==='string'&&v.length>=8&&v.length<=4096&&!/[\r\n]/.test(v);
  }catch{return false;}
 }
 listar(){
  const rows=this.db.prepare('SELECT fornecedor_id FROM loja_real_fornecedores_api ORDER BY fornecedor_id').all();
  const canais=this.db.prepare(
   "SELECT 1 AS existe FROM sqlite_master WHERE type='table' AND name=?"
  ).get('loja_real_canais_fornecedor');
  const manuais=canais?this.db.prepare([
   'SELECT fornecedor_nome AS nome,COUNT(*) AS produtos',
   'FROM loja_real_canais_fornecedor WHERE fornecedor_nome<>? GROUP BY fornecedor_nome',
   'ORDER BY fornecedor_nome LIMIT 500'
  ].join(' ')).all('').map(x=>({...x,origem:'MANUAL_OU_CSV',
   apiConectada:false,checkoutReal:false})):[];

  return {ambiente:'SANDBOX',integracoes:rows.map(r=>this.consultarUm(r.fornecedor_id)),
   fornecedoresManuais:manuais,totalIntegracoes:rows.length,
   operacoesReais:false,checkoutReal:false};
 }
 async executarSincronizacoesAutomaticas(){
  if(this.nodeEnv==='production')return {executadas:0,bloqueadas:'MODO_PRODUCAO'};
  const ids=this.db.prepare([
   "SELECT fornecedor_id FROM loja_real_fornecedores_api WHERE automatico=1 AND ambiente='SANDBOX'",
   "AND estado='CONECTADO_SANDBOX' ORDER BY fornecedor_id"
  ].join(' ')).all().map(x=>x.fornecedor_id);
  const resultados=[];
  for(const fornecedorId of ids){
   try{resultados.push(await this.sincronizarCatalogo({fornecedorId}));}
   catch(e){resultados.push({fornecedorId,erro:safeCode(e)});}
  }
  return {executadas:resultados.length,resultados,ambiente:'SANDBOX',
   checkoutReal:false};
 }
 iniciarAgendador({intervaloMs=15*60*1000}={}){
  if(this.nodeEnv==='production')falha('FORNECEDOR_AGENDADOR_SANDBOX_PROIBIDO_PRODUCAO');
  if(this.timer)falha('FORNECEDOR_AGENDADOR_JA_ATIVO');
  if(!Number.isSafeInteger(intervaloMs)||intervaloMs<60000||intervaloMs>86400000)
   falha('FORNECEDOR_INTERVALO_INVALIDO');
  const timer=setInterval(()=>{void this.executarSincronizacoesAutomaticas();},intervaloMs);
  timer.unref?.();this.timer=timer;
  return ()=>{clearInterval(timer);if(this.timer===timer)this.timer=null;};
 }
}
module.exports={FornecedoresUniversaisSQLite};
