'use strict';
function montarRotasFornecedoresUniversais({app,anunciosManuais,
 autorizarOperador,validarCsrf}={}){
 if(typeof app?.get!=='function'||typeof app?.post!=='function'||
  typeof autorizarOperador!=='function'||typeof validarCsrf!=='function')
  throw Error('ROTAS_FORNECEDORES_UNIVERSAIS_INVALIDAS');
 // Integracoes universais: adaptadores precisam estar registrados no processo;
 // configuracao guarda apenas referencia a segredo gerido fora do SQLite.
 if(anunciosManuais?.fornecedores){
  const universais=anunciosManuais.fornecedores;
  app.get('/api/admin/catalogo-midia/fornecedores/universais',
   autorizarOperador,(_req,res)=>{
    try{return res.set('Cache-Control','private, no-store').json(universais.listar());}
    catch{return res.status(503).json({erro:'FORNECEDOR_LISTA_INDISPONIVEL'});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais',
   autorizarOperador,validarCsrf,(req,res)=>{
    const b=req.body;
    if(!req.is('application/json')||!b||Array.isArray(b)||
     Object.keys(b).sort().join(',')!==
     'adaptadorId,automatico,fornecedorId,nome,referenciaCredencial')
     return res.status(400).json({erro:'FORNECEDOR_CONFIGURACAO_INVALIDA'});
    try{return res.status(201).json(universais.configurar(b));}
    catch(e){const codigo=e?.codigo||'FORNECEDOR_CONFIGURACAO_INDISPONIVEL';
     return res.status(codigo.includes('NAO_CADASTRADO')||codigo.includes('NAO_UNIVERSAL')||codigo.includes('DIVERGENTE')?409:
      codigo.includes('INVALIDA')||codigo.includes('INVALIDO')?400:503)
      .json({erro:codigo});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/conexao',
   autorizarOperador,validarCsrf,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||''))
     return res.status(400).json({erro:'FORNECEDOR_ID_INVALIDO'});
    try{return res.json(await universais.testarConexao({fornecedorId:req.params.id}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_CONEXAO_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:503).json({erro:c});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/entrega',
   autorizarOperador,validarCsrf,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||'')||
     !req.is('application/json')||!req.body||
     Object.keys(req.body).sort().join(',')!=='cepDestino,itens')
     return res.status(400).json({erro:'FORNECEDOR_COTACAO_INVALIDA'});
    try{return res.json(await universais.consultarEntrega({
     fornecedorId:req.params.id,...req.body}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_COTACAO_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:
      c.includes('INVALID')||c.includes('COBERTURA')||
      c.includes('DISPONIBILIDADE')?400:503).json({erro:c});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/pedidos',
   autorizarOperador,validarCsrf,async(req,res)=>{
    const campos='chaveIdempotencia,enderecoEntrega,itens,pedidoLojaId';
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||'')||
     !req.is('application/json')||!req.body||Array.isArray(req.body)||
     Object.keys(req.body).sort().join(',')!==campos)
     return res.status(400).json({erro:'FORNECEDOR_PEDIDO_INVALIDO'});
    try{return res.status(202).json(await universais.despacharPedido({
     fornecedorId:req.params.id,...req.body}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_PEDIDO_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:
      c.includes('INVALIDO')||c.includes('DISPONIBILIDADE')||
      c.includes('COBERTURA')||c.includes('IDEMPOTENCIA')?400:503)
      .json({erro:c});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/pedidos/:pedido/status',
   autorizarOperador,validarCsrf,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||'')||
     !/^[A-Za-z0-9_-]{1,80}$/.test(req.params.pedido||''))
     return res.status(400).json({erro:'FORNECEDOR_PEDIDO_INVALIDO'});
    try{return res.json(await universais.consultarStatus({
     fornecedorId:req.params.id,pedidoParceiroId:req.params.pedido}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_STATUS_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:503).json({erro:c});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/pedidos/:pedido/rastreamento',
   autorizarOperador,validarCsrf,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||'')||
     !/^[A-Za-z0-9_-]{1,80}$/.test(req.params.pedido||''))
     return res.status(400).json({erro:'FORNECEDOR_PEDIDO_INVALIDO'});
    try{return res.json(await universais.consultarRastreamento({
     fornecedorId:req.params.id,pedidoParceiroId:req.params.pedido}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_RASTREAMENTO_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:503).json({erro:c});}
   });
  for(const [acao,metodo] of [
   ['cancelar','cancelarPedido'],['devolver','solicitarDevolucao']]){
   app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/pedidos/:pedido/'+acao,
    autorizarOperador,validarCsrf,async(req,res)=>{
     if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||'')||
      !/^[A-Za-z0-9_-]{1,80}$/.test(req.params.pedido||'')||
      !req.is('application/json')||!req.body||
      Object.keys(req.body).sort().join(',')!=='chaveIdempotencia')
      return res.status(400).json({erro:'FORNECEDOR_OPERACAO_INVALIDA'});
     try{return res.json(await universais[metodo]({
      fornecedorId:req.params.id,pedidoParceiroId:req.params.pedido,
      chaveIdempotencia:req.body.chaveIdempotencia}));}
     catch(e){const c=e?.codigo||'FORNECEDOR_OPERACAO_INDISPONIVEL';
      return res.status(c.includes('NAO_CONFIGURADO')?404:
       c.includes('PRODUCAO')?423:
       c.includes('INVALIDA')||c.includes('IDEMPOTENCIA')?400:503)
       .json({erro:c});}
    });
  }
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/pedidos/:pedido/reconciliar',
   autorizarOperador,validarCsrf,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||'')||
     !/^[A-Za-z0-9_-]{1,80}$/.test(req.params.pedido||'')||
     !req.is('application/json')||!req.body||
     Object.keys(req.body).sort().join(',')!=='chaveIdempotencia,operacao'||
     !['CANCELAMENTO','DEVOLUCAO'].includes(req.body.operacao))
     return res.status(400).json({erro:'FORNECEDOR_OPERACAO_INVALIDA'});
    try{return res.json(await universais.reconciliarOperacaoPedido({
     fornecedorId:req.params.id,pedidoParceiroId:req.params.pedido,
     ...req.body}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_RECONCILIACAO_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:
      c.includes('INVALIDA')||c.includes('IDEMPOTENCIA')?400:503)
      .json({erro:c});}
   });
  app.post('/api/admin/catalogo-midia/fornecedores/universais/:id/catalogo',
   autorizarOperador,validarCsrf,async(req,res)=>{
    if(!/^[A-Za-z0-9_-]{2,80}$/.test(req.params.id||''))
     return res.status(400).json({erro:'FORNECEDOR_ID_INVALIDO'});
    try{return res.json(await universais.sincronizarCatalogo({fornecedorId:req.params.id}));}
    catch(e){const c=e?.codigo||'FORNECEDOR_SINCRONIZACAO_INDISPONIVEL';
     return res.status(c.includes('NAO_CONFIGURADO')?404:
      c.includes('PRODUCAO')?423:503).json({erro:c});}
   });
 }
}
module.exports={montarRotasFornecedoresUniversais};
