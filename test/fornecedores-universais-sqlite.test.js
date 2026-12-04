'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {RegistroFornecedores,CONTRATO_FORNECEDOR_UNIVERSAL}=require('../src/integracoes/registro-fornecedores');
const {FornecedoresUniversaisSQLite}=require('../src/producao/fornecedores-universais-sqlite');
const SECRET_A='segredo-sandbox-A-001';
const SECRET_B='segredo-sandbox-B-002';
const now=()=>Date.now();
function produto(sku,uf='RJ'){
 return {sku,titulo:'Produto '+sku,descricao:'Item ficticio de teste',
  precoCentavos:12500,quantidade:8,disponivel:true,
  cobertura:{modo:'UFS',ufs:[uf],ceps:[]}};
}
function adaptador(id,secret,{fora=false,timeout=false,semEstoque=false,cancelAmbiguo=false}={}){
 let enviado=0,frete=0,status='EM_SEPARACAO';
 const a={
  versaoContrato:CONTRATO_FORNECEDOR_UNIVERSAL,adaptadorId:id,
  async consultarEstoque(){return {quantidade:8};},
  async consultarStatus(){return {status};},
  async verificarConexao({credencial}){assert.equal(credencial,secret);return {conectado:true,ambiente:'SANDBOX'};},
  async listarProdutos({credencial}){assert.equal(credencial,secret);return [produto('SKU-'+id)];},
  async consultarDisponibilidade(){return {quantidade:semEstoque?0:8,disponivel:!semEstoque,consultadoEm:now()};},
  async consultarCobertura(){return {atendida:!fora,regiaoId:'RJ01'};},
  async cotarFrete(){frete++;return {opcoes:[{servicoId:'PADRAO',cotacaoId:'COT-'+id,
   valorCentavos:1200,prazoDiasUteis:4,expiraEm:new Date(Date.now()+600000).toISOString()}]};},
  async enviarPedidoIdempotente({chaveIdempotencia}){enviado++;if(timeout)throw Object.assign(Error(secret),{codigo:'TIMEOUT_SANDBOX'});return {pedidoParceiroId:'PED-'+id,repetida:false,chaveIdempotencia};},
  async consultarPedidoPorChave(){return {encontrado:true,pedidoParceiroId:'PED-'+id};},
  async consultarRastreamento(){return {status:'EM_TRANSPORTE',codigoRastreamento:'TRACK-001',urlRastreamento:'https://rastreio.example/objeto'};},
  async cancelarPedidoIdempotente({pedidoParceiroId}){status='CANCELADO';return {pedidoParceiroId,operacao:'PEDIDO_CANCELAMENTO',confirmada:!cancelAmbiguo,repetida:false};},
  async solicitarDevolucaoIdempotente({pedidoParceiroId}){return {pedidoParceiroId,operacao:'PEDIDO_DEVOLUCAO',confirmada:true,repetida:false};}
 };
 return {a,estatisticas:()=>({enviado,frete})};
}
function setup({nodeEnv='test',timeoutA=false,foraA=false,semEstoqueA=false,cancelAmbiguo=false}={}){
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON');
 db.exec([
  'CREATE TABLE loja_real_produtos(produto_id TEXT PRIMARY KEY,titulo TEXT NOT NULL,',
  'descricao TEXT NOT NULL,tipo TEXT NOT NULL,ativo INTEGER NOT NULL,',
  'arquivado_em INTEGER,criado_em INTEGER NOT NULL,atualizado_em INTEGER NOT NULL);',
  'CREATE TABLE loja_real_ofertas_distribuidores(produto_id TEXT NOT NULL,',
  'distribuidor_id TEXT NOT NULL,sku TEXT NOT NULL,preco_centavos INTEGER NOT NULL,',
  'prioridade INTEGER NOT NULL,ativo INTEGER NOT NULL,atualizado_em INTEGER NOT NULL,',
  'PRIMARY KEY(produto_id,distribuidor_id));',
  "INSERT INTO loja_real_produtos VALUES('produto-A','Produto A','Fixture','FISICO',1,NULL,1,1),('produto-B','Produto B','Fixture','FISICO',1,NULL,1,1);",
  "INSERT INTO loja_real_ofertas_distribuidores VALUES('produto-A','fornecedor-A','SKU-adapt-A',12500,1,1,1),('produto-B','fornecedor-B','SKU-adapt-B',13000,1,1,1);"
 ].join(' '));
 const registro=new RegistroFornecedores();
 const aa=adaptador('adapt-A',SECRET_A,{timeout:timeoutA,fora:foraA,semEstoque:semEstoqueA,cancelAmbiguo});
 const ab=adaptador('adapt-B',SECRET_B);
 registro.registrar({fornecedorId:'fornecedor-A',adaptador:aa.a});
 registro.registrar({fornecedorId:'fornecedor-B',adaptador:ab.a});
 const s=new Map([['AKITEMM_FORNECEDOR_SANDBOX_A',SECRET_A],['AKITEMM_FORNECEDOR_SANDBOX_B',SECRET_B]]);
 const make=()=>new FornecedoresUniversaisSQLite({banco:db,registro,
  resolverCredencial:k=>s.get(k)||null,agora:now,nodeEnv});
 const manager=make();
 manager.configurar({fornecedorId:'fornecedor-A',nome:'Fornecedor A',
  adaptadorId:'adapt-A',referenciaCredencial:'AKITEMM_FORNECEDOR_SANDBOX_A',automatico:true});
 manager.configurar({fornecedorId:'fornecedor-B',nome:'Fornecedor B',
  adaptadorId:'adapt-B',referenciaCredencial:'AKITEMM_FORNECEDOR_SANDBOX_B'});
 return {db,registro,manager,make,aa,ab};
}
test('dois adaptadores independentes sincronizam catálogos isolados e persistentes sem publicar venda',async()=>{
 const {db,manager,make}=setup();
 try{
  for(const id of ['fornecedor-A','fornecedor-B']){
   const c=await manager.testarConexao({fornecedorId:id});
   assert.equal(c.ambiente,'SANDBOX');assert.equal(c.apiHomologada,false);
   const sync=await manager.sincronizarCatalogo({fornecedorId:id});
   assert.equal(sync.catalogoPublicado,false);assert.equal(sync.estoqueConfirmado,false);
  }
  let list=manager.listar();
  assert.equal(list.integracoes.length,2);
  assert.equal(JSON.stringify(list).includes(SECRET_A),false);
  assert.equal(JSON.stringify(list).includes('AKITEMM_FORNECEDOR_SANDBOX_A'),false);
  assert.equal(manager.consultarCatalogo({fornecedorId:'fornecedor-A'})[0].sku,'SKU-adapt-A');
  assert.equal(manager.consultarCatalogo({fornecedorId:'fornecedor-A'})[0].estoqueConfirmado,false);
  assert.equal(manager.consultarCatalogo({fornecedorId:'fornecedor-B'})[0].sku,'SKU-adapt-B');
  assert.equal(manager.consultarTentativas({fornecedorId:'fornecedor-A'}).filter(x=>x.resultado==='SUCESSO').length,2);
  const reaberto=make();
  assert.equal(reaberto.consultarCatalogo({fornecedorId:'fornecedor-A'})[0].titulo,'Produto SKU-adapt-A');
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 }finally{db.close();}
});
test('cobertura regional negativa bloqueia frete antes de cotar',async()=>{
 const {db,registro,manager,aa}=setup({foraA:true});
 try{
  await manager.testarConexao({fornecedorId:'fornecedor-A'});
  await assert.rejects(registro.cotarFrete({fornecedorId:'fornecedor-A',
   cepDestino:'27250-010',itens:[{produtoId:'produto-A',sku:'SKU-adapt-A',quantidade:1}],
   credencial:SECRET_A}),/FORNECEDOR_FORA_DA_COBERTURA/);
  assert.equal(aa.estatisticas().frete,0);
 }finally{db.close();}
});
test('envio Sandbox é idempotente, auditável e não permite reenvio ambíguo',async()=>{
 const {db,manager,make,aa}=setup();
 try{
  await manager.testarConexao({fornecedorId:'fornecedor-A'});
  const args={fornecedorId:'fornecedor-A',pedidoLojaId:'pedido-001',
   chaveIdempotencia:'chave-idempotencia-0001',
   itens:[{produtoId:'produto-A',sku:'SKU-adapt-A',quantidade:1}],
   enderecoEntrega:{cep:'27250010',logradouro:'Rua Ficticia'}};
  const primeiro=await manager.despacharPedido(args);
  assert.equal(primeiro.estado,'ENVIADO_SANDBOX');
  assert.equal(primeiro.financeiroReal,false);
  const repetido=await manager.despacharPedido(args);
  assert.equal(repetido.repetida,true);
  assert.equal(aa.estatisticas().enviado,1);
  await assert.rejects(manager.despacharPedido({...args,
   enderecoEntrega:{cep:'27250-011',logradouro:'Rua Ficticia'}}),
   /IDEMPOTENCIA_CONFLITO/);
  assert.equal((await manager.consultarStatus({fornecedorId:'fornecedor-A',
   pedidoParceiroId:'PED-adapt-A'})).status,'EM_SEPARACAO');
  assert.equal((await manager.consultarRastreamento({fornecedorId:'fornecedor-A',
   pedidoParceiroId:'PED-adapt-A'})).status,'EM_TRANSPORTE');
  const cancelado=await manager.cancelarPedido({fornecedorId:'fornecedor-A',
   pedidoParceiroId:'PED-adapt-A',chaveIdempotencia:'chave-cancelamento-0001'});
  assert.equal(cancelado.estado,'CONFIRMADO_SANDBOX');
  const devolucao=await manager.solicitarDevolucao({fornecedorId:'fornecedor-A',
   pedidoParceiroId:'PED-adapt-A',chaveIdempotencia:'chave-devolucao-0001'});
  assert.equal(devolucao.estado,'CONFIRMADO_SANDBOX');
  const reiniciado=make();
  assert.equal((await reiniciado.despacharPedido(args)).repetida,true);
 }finally{db.close();}
});
test('timeout conserva operação indeterminada e oculta a credencial de tentativas',async()=>{
 const {db,manager,aa}=setup({timeoutA:true});
 try{
  await manager.testarConexao({fornecedorId:'fornecedor-A'});
  const args={fornecedorId:'fornecedor-A',pedidoLojaId:'pedido-002',
   chaveIdempotencia:'chave-indeterminada-0001',
   itens:[{produtoId:'produto-A',sku:'SKU-adapt-A',quantidade:1}],enderecoEntrega:{cep:'27250010'}};
  await assert.rejects(manager.despacharPedido(args),/segredo-sandbox-A-001/);
  assert.equal(db.prepare('SELECT estado FROM loja_real_fornecedor_operacoes').get().estado,'INDETERMINADO');
  assert.equal(JSON.stringify(manager.consultarTentativas({fornecedorId:'fornecedor-A'})).includes(SECRET_A),false);
  await assert.rejects(manager.despacharPedido(args),/INDETERMINADA_SEM_REENVIO/);
  assert.equal(aa.estatisticas().enviado,1);
 }finally{db.close();}
});
test('sem estoque atual ou cobertura comprovada não há cotação nem reserva de pedido',async()=>{
 const {db,manager}=setup({semEstoqueA:true});
 try{
  await manager.testarConexao({fornecedorId:'fornecedor-A'});
  const itens=[{produtoId:'produto-A',sku:'SKU-adapt-A',quantidade:1}];
  await assert.rejects(manager.consultarEntrega({fornecedorId:'fornecedor-A',
   itens,cepDestino:'27250-010'}),/SEM_DISPONIBILIDADE_COMPROVADA/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM loja_real_fornecedor_operacoes').get().n,0);
  await assert.rejects(manager.despacharPedido({fornecedorId:'fornecedor-A',
   pedidoLojaId:'pedido-sem-estoque',chaveIdempotencia:'chave-sem-estoque-0001',
   itens,enderecoEntrega:{cep:'27250-010'}}),/SEM_DISPONIBILIDADE_COMPROVADA/);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM loja_real_fornecedor_operacoes').get().n,0);
 }finally{db.close();}
});
test('cancelamento ambíguo reconcilia por estado do pedido sem reenviar',async()=>{
 const {db,manager}=setup({cancelAmbiguo:true});
 try{
  await manager.testarConexao({fornecedorId:'fornecedor-A'});
  const args={fornecedorId:'fornecedor-A',pedidoParceiroId:'PED-adapt-A',
   chaveIdempotencia:'chave-cancelamento-amb-01'};
  const cancel=await manager.cancelarPedido(args);
  assert.equal(cancel.estado,'INDETERMINADO');
  const conciliado=await manager.reconciliarOperacaoPedido({
   ...args,operacao:'CANCELAMENTO'});
  assert.equal(conciliado.estado,'CONFIRMADO');
  assert.equal((await manager.cancelarPedido(args)).repetida,true);
 }finally{db.close();}
});
test('agendamento executa somente fornecedores Sandbox habilitados',async()=>{
 const {db,manager}=setup();
 try{
  await manager.testarConexao({fornecedorId:'fornecedor-A'});
  const r=await manager.executarSincronizacoesAutomaticas();
  assert.equal(r.executadas,1);
  assert.equal(r.resultados[0].fornecedorId,'fornecedor-A');
  assert.equal(r.resultados[0].catalogoPublicado,false);
  assert.equal(manager.consultarUm('fornecedor-A').ultimaSincronizacao.quantidade,1);
 }finally{db.close();}
});
test('operações externas ficam bloqueadas em production sem chamar adaptadores',async()=>{
 const {db,registro,aa}=setup({nodeEnv:'production'});
 try{
  const manager=new FornecedoresUniversaisSQLite({banco:db,registro,
   resolverCredencial:()=>SECRET_A,nodeEnv:'production'});
  await assert.rejects(manager.sincronizarCatalogo({fornecedorId:'fornecedor-A'}),
   /PROIBIDO_EM_PRODUCAO/);
  await assert.rejects(manager.despacharPedido({fornecedorId:'fornecedor-A'}),
   /PROIBIDO_PRODUCAO/);
  assert.equal(aa.estatisticas().enviado,0);
 }finally{db.close();}
});
