'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {InteracoesProdutoAkitemmSQLite}=require('../src/producao/interacoes-produto-akitemm-sqlite');

test('indicadores usam vendas confirmadas pagas e curtidas persistentes isoladas por titular',()=>{
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 try{
  db.exec([
   'CREATE TABLE loop_real_contas(id TEXT PRIMARY KEY);',
   "INSERT INTO loop_real_contas VALUES('cliente-a'),('cliente-b');",
   'CREATE TABLE loja_real_pedidos(pedido_id TEXT PRIMARY KEY,status TEXT NOT NULL,pagamento_id TEXT);',
   'CREATE TABLE loja_real_custos_pedido(pedido_id TEXT,fornecedor_id TEXT,sku TEXT,produto_id TEXT,quantidade INTEGER,PRIMARY KEY(pedido_id,fornecedor_id,sku));',
   "INSERT INTO loja_real_pedidos VALUES('pago','APROVADO_PARA_EXPEDICAO','pag-1'),('sem-pagamento','APROVADO_PARA_EXPEDICAO',NULL),('cancelado','CANCELADO','pag-2'),('pendente','AGUARDANDO_PAGAMENTO',NULL);",
   "INSERT INTO loja_real_custos_pedido VALUES('pago','forn','sku-1','produto-x',2),('pago','forn','sku-2','produto-x',3),('sem-pagamento','forn','sku-3','produto-x',100),('cancelado','forn','sku-4','produto-x',200),('pendente','forn','sku-5','produto-x',300);"
  ].join(' '));
  let now=100;
  const likes=new InteracoesProdutoAkitemmSQLite({banco:db,agora:()=>++now});
  const inicial=likes.resumo({produtoIds:['produto-x','produto-y'],titularId:'cliente-a'});
  assert.deepEqual(inicial.get('produto-x'),{unidadesConfirmadas:5,curtidas:0,curtidoPeloCliente:false});
  assert.deepEqual(inicial.get('produto-y'),{unidadesConfirmadas:0,curtidas:0,curtidoPeloCliente:false});
  likes.definirCurtida({produtoId:'produto-x',titularId:'cliente-a',curtido:true});
  likes.definirCurtida({produtoId:'produto-x',titularId:'cliente-a',curtido:true});
  assert.deepEqual(likes.definirCurtida({produtoId:'produto-x',titularId:'cliente-b',curtido:true}),
   {produtoId:'produto-x',curtido:true,curtidas:2});
  const reaberta=new InteracoesProdutoAkitemmSQLite({banco:db});
  assert.deepEqual(reaberta.resumo({produtoIds:['produto-x'],titularId:'cliente-a'}).get('produto-x'),
   {unidadesConfirmadas:5,curtidas:2,curtidoPeloCliente:true});
  assert.deepEqual(reaberta.resumo({produtoIds:['produto-x'],titularId:'cliente-b'}).get('produto-x'),
   {unidadesConfirmadas:5,curtidas:2,curtidoPeloCliente:true});
  reaberta.definirCurtida({produtoId:'produto-x',titularId:'cliente-a',curtido:false});
  assert.deepEqual(reaberta.resumo({produtoIds:['produto-x'],titularId:'cliente-a'}).get('produto-x'),
   {unidadesConfirmadas:5,curtidas:1,curtidoPeloCliente:false});
  assert.deepEqual(reaberta.resumo({produtoIds:['produto-x'],titularId:'cliente-b'}).get('produto-x'),
   {unidadesConfirmadas:5,curtidas:1,curtidoPeloCliente:true});
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 }finally{db.close();}
});
