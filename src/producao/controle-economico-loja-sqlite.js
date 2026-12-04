'use strict';
// Custos privados da AKITEMM: venda ao cliente e pagamento ao distribuidor
// são obrigações distintas. Sem alíquotas/tributação presumidos. O catálogo
// público expõe preço de venda, NUNCA custo, margem ou documentos fiscais.
const SKU=/^[A-Za-z0-9_-]{1,80}$/;
function falha(c){const e=new Error(c);e.codigo=c;throw e;}
const inteiro=(v,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=100000000;
const id=v=>typeof v==='string'&&SKU.test(v);
const bruto=(v)=>v===null?'':String(v);
function excelSeguro(v){
 const s=String(v??'');
 const guarded=/^[=+\-@\t\r]/.test(s)?"'"+s:s;
 return '"'+guarded.replaceAll('"','""')+'"';
}
class ControleEconomicoLojaSQLite{
 constructor({banco,auditoria=null,manutencao=null,agora=()=>Date.now()}={}){
  if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function'||
     typeof agora!=='function')falha('CONTROLE_ECONOMICO_NAO_CONFIGURADO');
  if(auditoria!==null&&
     (typeof auditoria.registrar!=='function'||auditoria.db!==banco))
   falha('AUDITORIA_ECONOMICA_NAO_CONFIGURADA');
  if(manutencao!==null&&(!auditoria||manutencao.db!==banco||
     typeof manutencao.garantirOperacaoDisponivel!=='function'))
   falha('MANUTENCAO_ECONOMICA_NAO_CONFIGURADA');
  this.db=banco;this.auditoria=auditoria;
  this.manutencao=manutencao;this.agora=agora;
  banco.exec([
   'CREATE TABLE IF NOT EXISTS loja_real_custos_ofertas(',
   'produto_id TEXT NOT NULL,distribuidor_id TEXT NOT NULL,',
   'sku TEXT NOT NULL,custo_unit_centavos INTEGER NOT NULL',
   'CHECK(custo_unit_centavos>=0),',
   'revisao INTEGER NOT NULL CHECK(revisao>0),',
   'atualizado_em INTEGER NOT NULL,',
   'PRIMARY KEY(produto_id,distribuidor_id));',
   'CREATE TABLE IF NOT EXISTS loja_real_custos_historico(',
   'id INTEGER PRIMARY KEY AUTOINCREMENT,',
   'produto_id TEXT NOT NULL,distribuidor_id TEXT NOT NULL,',
   'sku TEXT NOT NULL,custo_anterior_centavos INTEGER,',
   'custo_novo_centavos INTEGER NOT NULL,revisao INTEGER NOT NULL,',
   'alterado_em INTEGER NOT NULL);',
   'CREATE TRIGGER IF NOT EXISTS loja_real_custos_historico_imutavel_u',
   'BEFORE UPDATE ON loja_real_custos_historico BEGIN',
   "SELECT RAISE(ABORT,'AUDITORIA_IMUTAVEL'); END;",
   'CREATE TRIGGER IF NOT EXISTS loja_real_custos_historico_imutavel_d',
   'BEFORE DELETE ON loja_real_custos_historico BEGIN',
   "SELECT RAISE(ABORT,'AUDITORIA_IMUTAVEL'); END;",
   'CREATE TABLE IF NOT EXISTS loja_real_revisoes_preco(',
   'produto_id TEXT NOT NULL,distribuidor_id TEXT NOT NULL,',
   'revisao INTEGER NOT NULL CHECK(revisao>=1),',
   'PRIMARY KEY(produto_id,distribuidor_id));',
   'CREATE TABLE IF NOT EXISTS loja_real_precos_historico(',
   'id INTEGER PRIMARY KEY AUTOINCREMENT,',
   'produto_id TEXT NOT NULL,distribuidor_id TEXT NOT NULL,',
   'sku TEXT NOT NULL,preco_anterior_centavos INTEGER NOT NULL,',
   'preco_novo_centavos INTEGER NOT NULL,revisao INTEGER NOT NULL,',
   'alterado_em INTEGER NOT NULL);',
   'CREATE TRIGGER IF NOT EXISTS loja_real_precos_historico_imutavel_u',
   'BEFORE UPDATE ON loja_real_precos_historico BEGIN',
   "SELECT RAISE(ABORT,'AUDITORIA_IMUTAVEL'); END;",
   'CREATE TRIGGER IF NOT EXISTS loja_real_precos_historico_imutavel_d',
   'BEFORE DELETE ON loja_real_precos_historico BEGIN',
   "SELECT RAISE(ABORT,'AUDITORIA_IMUTAVEL'); END;",
   'CREATE TABLE IF NOT EXISTS loja_real_estimativas_ofertas(',
   'produto_id TEXT NOT NULL,distribuidor_id TEXT NOT NULL,sku TEXT NOT NULL,',
   'impostos_estimados_centavos INTEGER CHECK(impostos_estimados_centavos IS NULL OR impostos_estimados_centavos BETWEEN 0 AND 100000000),',
   'taxas_estimadas_centavos INTEGER CHECK(taxas_estimadas_centavos IS NULL OR taxas_estimadas_centavos BETWEEN 0 AND 100000000),',
   'orcamento_promocional_centavos INTEGER CHECK(orcamento_promocional_centavos IS NULL OR orcamento_promocional_centavos BETWEEN 0 AND 100000000),',
   'revisao INTEGER NOT NULL CHECK(revisao>0),atualizado_em INTEGER NOT NULL,',
   'PRIMARY KEY(produto_id,distribuidor_id));',
   'CREATE TABLE IF NOT EXISTS loja_real_estimativas_historico(',
   'id INTEGER PRIMARY KEY AUTOINCREMENT,produto_id TEXT NOT NULL,',
   'distribuidor_id TEXT NOT NULL,sku TEXT NOT NULL,',
   'impostos_anteriores_centavos INTEGER,impostos_novos_centavos INTEGER,',
   'taxas_anteriores_centavos INTEGER,taxas_novas_centavos INTEGER,',
   'promocao_anterior_centavos INTEGER,promocao_nova_centavos INTEGER,',
   'revisao INTEGER NOT NULL,alterado_em INTEGER NOT NULL);',
   'CREATE TRIGGER IF NOT EXISTS loja_real_estimativas_historico_imutavel_u',
   'BEFORE UPDATE ON loja_real_estimativas_historico BEGIN',
   "SELECT RAISE(ABORT,'AUDITORIA_IMUTAVEL'); END;",
   'CREATE TRIGGER IF NOT EXISTS loja_real_estimativas_historico_imutavel_d',
   'BEFORE DELETE ON loja_real_estimativas_historico BEGIN',
   "SELECT RAISE(ABORT,'AUDITORIA_IMUTAVEL'); END;"
  ].join(' '));
 }
 _oferta(produtoId,distribuidorId){
  return this.db.prepare([
   'SELECT produto_id,distribuidor_id,sku,preco_centavos,ativo',
   'FROM loja_real_ofertas_distribuidores',
   'WHERE produto_id=? AND distribuidor_id=?'
  ].join(' ')).get(produtoId,distribuidorId);
 }
 definirCusto({produtoId,distribuidorId,custoUnitCentavos,
  revisaoEsperada=0}={}){
  if(!id(produtoId)||!id(distribuidorId)||
     !inteiro(custoUnitCentavos)||!inteiro(revisaoEsperada))
   falha('CUSTO_FORNECEDOR_INVALIDO');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.manutencao)this.manutencao.garantirOperacaoDisponivel();
   const oferta=this._oferta(produtoId,distribuidorId);
   if(!oferta)falha('OFERTA_NAO_EXISTE');
   const atual=this.db.prepare([
    'SELECT custo_unit_centavos,revisao',
    'FROM loja_real_custos_ofertas',
    'WHERE produto_id=? AND distribuidor_id=?'
   ].join(' ')).get(produtoId,distribuidorId);
   if((atual?.revisao||0)!==revisaoEsperada)
    falha('REVISAO_CUSTO_EM_CONFLITO');
   const revisao=revisaoEsperada+1,ts=this.agora();
   this.db.prepare([
    'INSERT INTO loja_real_custos_ofertas(',
    'produto_id,distribuidor_id,sku,custo_unit_centavos,revisao,atualizado_em)',
    'VALUES(?,?,?,?,?,?) ON CONFLICT(produto_id,distribuidor_id)',
    'DO UPDATE SET sku=excluded.sku,custo_unit_centavos=excluded.custo_unit_centavos,',
    'revisao=excluded.revisao,atualizado_em=excluded.atualizado_em'
   ].join(' ')).run(produtoId,distribuidorId,oferta.sku,
    custoUnitCentavos,revisao,ts);
   this.db.prepare([
    'INSERT INTO loja_real_custos_historico(',
    'produto_id,distribuidor_id,sku,custo_anterior_centavos,',
    'custo_novo_centavos,revisao,alterado_em)',
    'VALUES(?,?,?,?,?,?,?)'
   ].join(' ')).run(produtoId,distribuidorId,oferta.sku,
    atual?.custo_unit_centavos??null,custoUnitCentavos,revisao,ts);
   if(this.auditoria)this.auditoria.registrar({
    acao:'CUSTO_FORNECEDOR_ALTERADO',ator:'ADMIN_COMERCIAL',
    entidade:produtoId+'__'+distribuidorId,
    antes:{sku:oferta.sku,custoCentavos:atual?.custo_unit_centavos??null},
    depois:{sku:oferta.sku,custoCentavos:custoUnitCentavos},
    revisaoAnterior:revisaoEsperada,revisaoNova:revisao
   });
   this.db.exec('COMMIT');
   return this.consultarOferta({produtoId,distribuidorId});
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 atualizarPrecoVenda({produtoId,distribuidorId,precoVendaCentavos,
  precoAnteriorCentavos,revisaoPrecoEsperada}={}){
  if(!id(produtoId)||!id(distribuidorId)||
     !inteiro(precoVendaCentavos,1)||
     !inteiro(precoAnteriorCentavos,1)||
     !inteiro(revisaoPrecoEsperada))
   falha('PRECO_VENDA_INVALIDO');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.manutencao)this.manutencao.garantirOperacaoDisponivel();
   const oferta=this._oferta(produtoId,distribuidorId);
   if(!oferta)falha('OFERTA_NAO_EXISTE');
   const atual=this.db.prepare([
    'SELECT revisao FROM loja_real_revisoes_preco',
    'WHERE produto_id=? AND distribuidor_id=?'
   ].join(' ')).get(produtoId,distribuidorId);
   if((atual?.revisao||0)!==revisaoPrecoEsperada||
      oferta.preco_centavos!==precoAnteriorCentavos)
    falha('REVISAO_PRECO_EM_CONFLITO');
   const ts=this.agora(),revisao=revisaoPrecoEsperada+1;
   const mudanca=this.db.prepare([
    'UPDATE loja_real_ofertas_distribuidores',
    'SET preco_centavos=?,atualizado_em=?',
    'WHERE produto_id=? AND distribuidor_id=? AND preco_centavos=?'
   ].join(' ')).run(precoVendaCentavos,ts,produtoId,distribuidorId,
    precoAnteriorCentavos);
   if(mudanca.changes!==1)falha('REVISAO_PRECO_EM_CONFLITO');
   this.db.prepare([
    'INSERT INTO loja_real_revisoes_preco(',
    'produto_id,distribuidor_id,revisao) VALUES(?,?,?)',
    'ON CONFLICT(produto_id,distribuidor_id)',
    'DO UPDATE SET revisao=excluded.revisao'
   ].join(' ')).run(produtoId,distribuidorId,revisao);
   this.db.prepare([
    'INSERT INTO loja_real_precos_historico(',
    'produto_id,distribuidor_id,sku,preco_anterior_centavos,',
    'preco_novo_centavos,revisao,alterado_em)',
    'VALUES(?,?,?,?,?,?,?)'
   ].join(' ')).run(produtoId,distribuidorId,oferta.sku,
    precoAnteriorCentavos,precoVendaCentavos,revisao,ts);
   if(this.auditoria)this.auditoria.registrar({
    acao:'PRECO_VENDA_ALTERADO',ator:'ADMIN_COMERCIAL',
    entidade:produtoId+'__'+distribuidorId,
    antes:{sku:oferta.sku,precoCentavos:precoAnteriorCentavos},
    depois:{sku:oferta.sku,precoCentavos:precoVendaCentavos},
    revisaoAnterior:revisaoPrecoEsperada,revisaoNova:revisao
   });
   this.db.exec('COMMIT');
   return this.consultarOferta({produtoId,distribuidorId});
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 atualizarEstimativas({produtoId,distribuidorId,
  impostosEstimadosCentavos=null,taxasEstimadasCentavos=null,
  orcamentoPromocionalCentavos=null,revisaoEsperada=0}={}){
  const opcionais=[impostosEstimadosCentavos,taxasEstimadasCentavos,
   orcamentoPromocionalCentavos];
  if(!id(produtoId)||!id(distribuidorId)||!inteiro(revisaoEsperada)||
     opcionais.some(v=>v!==null&&!inteiro(v)))
   falha('ESTIMATIVAS_COMERCIAIS_INVALIDAS');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.manutencao)this.manutencao.garantirOperacaoDisponivel();
   const oferta=this._oferta(produtoId,distribuidorId);
   if(!oferta)falha('OFERTA_NAO_EXISTE');
   const anterior=this.db.prepare([
    'SELECT impostos_estimados_centavos,taxas_estimadas_centavos,',
    'orcamento_promocional_centavos,revisao',
    'FROM loja_real_estimativas_ofertas WHERE produto_id=? AND distribuidor_id=?'
   ].join(' ')).get(produtoId,distribuidorId);
   if((anterior?.revisao||0)!==revisaoEsperada)
    falha('REVISAO_ESTIMATIVAS_EM_CONFLITO');
   const revisao=revisaoEsperada+1,ts=this.agora();
   this.db.prepare([
    'INSERT INTO loja_real_estimativas_ofertas(',
    'produto_id,distribuidor_id,sku,impostos_estimados_centavos,',
    'taxas_estimadas_centavos,orcamento_promocional_centavos,revisao,atualizado_em)',
    'VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(produto_id,distribuidor_id)',
    'DO UPDATE SET sku=excluded.sku,',
    'impostos_estimados_centavos=excluded.impostos_estimados_centavos,',
    'taxas_estimadas_centavos=excluded.taxas_estimadas_centavos,',
    'orcamento_promocional_centavos=excluded.orcamento_promocional_centavos,',
    'revisao=excluded.revisao,atualizado_em=excluded.atualizado_em'
   ].join(' ')).run(produtoId,distribuidorId,oferta.sku,
    impostosEstimadosCentavos,taxasEstimadasCentavos,
    orcamentoPromocionalCentavos,revisao,ts);
   this.db.prepare([
    'INSERT INTO loja_real_estimativas_historico(',
    'produto_id,distribuidor_id,sku,impostos_anteriores_centavos,',
    'impostos_novos_centavos,taxas_anteriores_centavos,taxas_novas_centavos,',
    'promocao_anterior_centavos,promocao_nova_centavos,revisao,alterado_em)',
    'VALUES(?,?,?,?,?,?,?,?,?,?,?)'
   ].join(' ')).run(produtoId,distribuidorId,oferta.sku,
    anterior?.impostos_estimados_centavos??null,impostosEstimadosCentavos,
    anterior?.taxas_estimadas_centavos??null,taxasEstimadasCentavos,
    anterior?.orcamento_promocional_centavos??null,
    orcamentoPromocionalCentavos,revisao,ts);
   if(this.auditoria)this.auditoria.registrar({
    acao:'ESTIMATIVAS_COMERCIAIS_ALTERADAS',ator:'ADMIN_COMERCIAL',
    entidade:produtoId+'__'+distribuidorId,
    antes:{impostosCentavos:anterior?.impostos_estimados_centavos??null,
     taxasCentavos:anterior?.taxas_estimadas_centavos??null,
     promocaoCentavos:anterior?.orcamento_promocional_centavos??null},
    depois:{impostosCentavos:impostosEstimadosCentavos,
     taxasCentavos:taxasEstimadasCentavos,
     promocaoCentavos:orcamentoPromocionalCentavos},
    revisaoAnterior:revisaoEsperada,revisaoNova:revisao
   });
   this.db.exec('COMMIT');
   return this.consultarOferta({produtoId,distribuidorId});
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 consultarOferta({produtoId,distribuidorId}={}){
  if(!id(produtoId)||!id(distribuidorId))
   falha('OFERTA_INVALIDA');
  const oferta=this._oferta(produtoId,distribuidorId);
  if(!oferta)return null;
  const custos=this.db.prepare([
   'SELECT custo_unit_centavos,revisao,atualizado_em',
   'FROM loja_real_custos_ofertas',
   'WHERE produto_id=? AND distribuidor_id=?'
  ].join(' ')).get(produtoId,distribuidorId);
  const revisaoPreco=this.db.prepare([
   'SELECT revisao FROM loja_real_revisoes_preco',
   'WHERE produto_id=? AND distribuidor_id=?'
  ].join(' ')).get(produtoId,distribuidorId)?.revisao||0;
  const preco=oferta.preco_centavos;
  const custo=custos?.custo_unit_centavos??null;
  const margemBruta=custo===null?null:preco-custo;
  const est=this.db.prepare([
   'SELECT impostos_estimados_centavos,taxas_estimadas_centavos,',
   'orcamento_promocional_centavos,revisao',
   'FROM loja_real_estimativas_ofertas',
   'WHERE produto_id=? AND distribuidor_id=?'
  ].join(' ')).get(produtoId,distribuidorId);
  const impostos=est?.impostos_estimados_centavos??null;
  const taxas=est?.taxas_estimadas_centavos??null;
  const promocao=est?.orcamento_promocional_centavos??null;
  const componentesPendentes=[];
  if(custo===null)componentesPendentes.push('CUSTO_FORNECEDOR');
  if(impostos===null)componentesPendentes.push('IMPOSTOS');
  if(taxas===null)componentesPendentes.push('TAXAS');
  if(promocao===null)componentesPendentes.push('ORCAMENTO_PROMOCIONAL');
  const margemEstimada=componentesPendentes.length===0?
   preco-custo-impostos-taxas-promocao:null;
  return {produtoId,distribuidorId,sku:oferta.sku,
   precoVendaCentavos:preco,custoFornecedorCentavos:custo,
   diferencaBrutaCentavos:margemBruta,
   impostosEstimadosCentavos:impostos,taxasEstimadasCentavos:taxas,
   orcamentoPromocionalCentavos:promocao,margemEstimadaCentavos:margemEstimada,
   margemEstimativaCompleta:componentesPendentes.length===0,
   componentesEstimativaPendentes:componentesPendentes,
   valoresEfetivamenteApurados:false,
   origemValores:'INFORMACOES_ADMINISTRATIVAS_ESTIMADAS',
   // Este valor NÃO é lucro; não considera frete, PSP, impostos,
   // encargos, estornos, comissões, reserva ou operação do LOOP.
   lucroLiquidoCalculado:false,
   tributosApurados:false,ativo:oferta.ativo===1,
   revisaoCusto:custos?.revisao||0,revisaoPreco,
   revisaoEstimativas:est?.revisao||0};
 }
 listarOfertas({limite=100}={}){
  if(!Number.isInteger(limite)||limite<1||limite>500)
   falha('PAGINACAO_INVALIDA');
  const linhas=this.db.prepare([
   'SELECT produto_id,distribuidor_id FROM loja_real_ofertas_distribuidores',
   'ORDER BY produto_id,distribuidor_id LIMIT ?'
  ].join(' ')).all(limite);
  return linhas.map(x=>this.consultarOferta({
   produtoId:x.produto_id,distribuidorId:x.distribuidor_id
  }));
 }
 csvContador({limite=500}={}){
  const linhas=this.listarOfertas({limite});
  const cabecalho=[
   'Produto_ID','Distribuidor_ID','SKU',
   'Preco_de_venda_R$','Custo_fornecedor_R$',
   'Diferenca_bruta_R$','Tributos_apurados','Lucro_liquido_apurado',
   'Revisao_do_custo','Impostos_estimados_R$','Taxas_estimadas_R$',
   'Orcamento_promocional_R$','Margem_estimada_R$','Estimativa_completa'
  ];
  const dinheiro=n=>n===null?'':(n/100).toFixed(2).replace('.',',');
  return [cabecalho,...linhas.map(x=>[
   x.produtoId,x.distribuidorId,x.sku,
   dinheiro(x.precoVendaCentavos),dinheiro(x.custoFornecedorCentavos),
   dinheiro(x.diferencaBrutaCentavos),
   'NAO','NAO',x.revisaoCusto,
   dinheiro(x.impostosEstimadosCentavos),dinheiro(x.taxasEstimadasCentavos),
   dinheiro(x.orcamentoPromocionalCentavos),dinheiro(x.margemEstimadaCentavos),
   x.margemEstimativaCompleta?'SIM':'NAO'
  ])].map(cols=>cols.map(excelSeguro).join(';')).join('\r\n')+'\r\n';
 }
}
module.exports={ControleEconomicoLojaSQLite};
