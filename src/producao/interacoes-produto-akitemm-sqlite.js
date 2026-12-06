'use strict';

const ID=/^[A-Za-z0-9_-]{1,80}$/;
function falhar(codigo){const e=new Error(codigo);e.codigo=codigo;throw e;}

class InteracoesProdutoAkitemmSQLite{
 constructor({banco,agora=()=>Date.now()}={}){
  if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function'||
     typeof agora!=='function')falhar('INTERACOES_PRODUTO_BANCO_INVALIDO');
  if(!banco.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='loop_real_contas'").get())
   falhar('INTERACOES_PRODUTO_SEM_IDENTIDADE');
  this.banco=banco;this.agora=agora;
  banco.exec([
   'CREATE TABLE IF NOT EXISTS akitemm_produto_curtidas(',
   'produto_id TEXT NOT NULL CHECK(length(produto_id) BETWEEN 1 AND 80),',
   'titular_id TEXT NOT NULL REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'criado_em INTEGER NOT NULL CHECK(criado_em>0),',
   'PRIMARY KEY(produto_id,titular_id)) WITHOUT ROWID;',
   'CREATE INDEX IF NOT EXISTS idx_akitemm_curtidas_produto',
   'ON akitemm_produto_curtidas(produto_id);'
  ].join(' '));
 }
 _ids(produtoIds){
  if(!Array.isArray(produtoIds)||produtoIds.length>400||
     produtoIds.some(id=>typeof id!=='string'||!ID.test(id))||
     new Set(produtoIds).size!==produtoIds.length)
   falhar('INTERACOES_PRODUTO_IDS_INVALIDOS');
  return produtoIds;
 }
 resumo({produtoIds,titularId=null}={}){
  const ids=this._ids(produtoIds);
  if(titularId!==null&&(typeof titularId!=='string'||!titularId||titularId.length>100))
   falhar('INTERACOES_PRODUTO_TITULAR_INVALIDO');
  const resultado=new Map(ids.map(id=>[id,{
   unidadesConfirmadas:0,curtidas:0,curtidoPeloCliente:false
  }]));
  if(!ids.length)return resultado;
  const tem=nome=>!!this.banco.prepare(
   "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?"
  ).get(nome);
  const pedidos=tem('loja_real_pedidos'),linhas=tem('loja_real_custos_pedido');
  if(pedidos!==linhas)falhar('INTERACOES_PRODUTO_FONTE_VENDAS_INCOMPLETA');
  if(pedidos){
   const vendas=this.banco.prepare([
    'SELECT c.produto_id,SUM(c.quantidade) AS unidades',
    'FROM loja_real_custos_pedido c',
    'JOIN loja_real_pedidos p ON p.pedido_id=c.pedido_id',
    "WHERE p.status='APROVADO_PARA_EXPEDICAO' AND p.pagamento_id IS NOT NULL",
    'AND c.produto_id IN ('+ids.map(()=>'?').join(',')+')',
    'GROUP BY c.produto_id'
   ].join(' ')).all(...ids);
   for(const row of vendas){
    const item=resultado.get(row.produto_id);
    if(!item||!Number.isSafeInteger(row.unidades)||row.unidades<0)
     falhar('INTERACOES_PRODUTO_VENDAS_INVALIDAS');
    item.unidadesConfirmadas=row.unidades;
   }
  }
  const curtidas=this.banco.prepare([
   'SELECT produto_id,COUNT(*) AS total FROM akitemm_produto_curtidas',
   'WHERE produto_id IN ('+ids.map(()=>'?').join(',')+') GROUP BY produto_id'
  ].join(' ')).all(...ids);
  for(const row of curtidas){
   const item=resultado.get(row.produto_id);
   if(!item||!Number.isSafeInteger(row.total)||row.total<0)
    falhar('INTERACOES_PRODUTO_CURTIDAS_INVALIDAS');
   item.curtidas=row.total;
  }
  if(titularId!==null){
   const minhas=this.banco.prepare([
    'SELECT produto_id FROM akitemm_produto_curtidas',
    'WHERE titular_id=? AND produto_id IN ('+ids.map(()=>'?').join(',')+')'
   ].join(' ')).all(titularId,...ids);
   for(const row of minhas){
    const item=resultado.get(row.produto_id);
    if(!item)falhar('INTERACOES_PRODUTO_TITULAR_FORA_DO_CATALOGO');
    item.curtidoPeloCliente=true;
   }
  }
  return resultado;
 }
 definirCurtida({produtoId,titularId,curtido}={}){
  if(typeof produtoId!=='string'||!ID.test(produtoId))
   falhar('INTERACOES_PRODUTO_ID_INVALIDO');
  if(typeof titularId!=='string'||!titularId||titularId.length>100)
   falhar('INTERACOES_PRODUTO_TITULAR_INVALIDO');
  if(typeof curtido!=='boolean')falhar('INTERACOES_PRODUTO_ESTADO_INVALIDO');
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   if(curtido){
    this.banco.prepare([
     'INSERT INTO akitemm_produto_curtidas(produto_id,titular_id,criado_em)',
     'VALUES(?,?,?) ON CONFLICT(produto_id,titular_id) DO NOTHING'
    ].join(' ')).run(produtoId,titularId,this.agora());
   }else{
    this.banco.prepare([
     'DELETE FROM akitemm_produto_curtidas',
     'WHERE produto_id=? AND titular_id=?'
    ].join(' ')).run(produtoId,titularId);
   }
   const linha=this.banco.prepare([
    'SELECT COUNT(*) AS total FROM akitemm_produto_curtidas',
    'WHERE produto_id=?'
   ].join(' ')).get(produtoId);
   this.banco.exec('COMMIT');
   if(!Number.isSafeInteger(linha.total)||linha.total<0)
    falhar('INTERACOES_PRODUTO_CONTAGEM_INVALIDA');
   return {produtoId,curtido,curtidas:linha.total};
  }catch(e){try{this.banco.exec('ROLLBACK');}catch{}throw e;}
 }
}

module.exports={InteracoesProdutoAkitemmSQLite};
