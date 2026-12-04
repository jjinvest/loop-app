'use strict';

// Contratos versionados de fornecedores.
// V1 permanece somente leitura e compatível com conectores anteriores.
// V2 aceita chamadas explicitamente autenticadas por adaptador no Sandbox;
// segredos são fornecidos pelo chamador e nunca guardados neste registro.
// O ambiente de produção bloqueia chamadas operacionais no serviço SQLite.
const CONTRATO_FORNECEDOR = 1;
const CONTRATO_FORNECEDOR_UNIVERSAL = 2;
const ESTADOS_PEDIDO=new Set(['PENDENTE','EM_SEPARACAO','EM_TRANSPORTE',
 'ENTREGUE','FALHA','CANCELADO','DEVOLUCAO_SOLICITADA','DEVOLVIDO']);
const ID=/^[A-Za-z0-9_-]{1,80}$/;
const UFS=new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
function chaveIdempotenciaValida(x){
 return typeof x==='string'&&/^[A-Za-z0-9_-]{16,120}$/.test(x);
}
function objetoSeguro(x){return x&&typeof x==='object'&&!Array.isArray(x);}
function produtoUniversal(x){
 const chaves=['sku','titulo','descricao','precoCentavos','quantidade',
  'disponivel','cobertura'];
 if(!x||typeof x!=='object'||Array.isArray(x)||
  Object.keys(x).sort().join(',')!==chaves.sort().join(',')||
  !ID.test(x.sku)||typeof x.titulo!=='string'||x.titulo.trim().length<2||
  x.titulo.length>150||typeof x.descricao!=='string'||x.descricao.length>2000||
  !Number.isSafeInteger(x.precoCentavos)||x.precoCentavos<1||
  x.precoCentavos>100000000||!Number.isSafeInteger(x.quantidade)||
  x.quantidade<0||x.quantidade>1000000||typeof x.disponivel!=='boolean')
  throw new Error('FORNECEDOR_PRODUTO_INVALIDO');
 const c=x.cobertura;
 if(!c||typeof c!=='object'||Array.isArray(c)||
  Object.keys(c).sort().join(',')!=='ceps,modo,ufs'||
  !['NACIONAL','UFS','CEPS'].includes(c.modo)||
  !Array.isArray(c.ufs)||c.ufs.length>27||
  !Array.isArray(c.ceps)||c.ceps.length>10000||
  c.ufs.some(uf=>typeof uf!=='string'||!UFS.has(uf))||
  new Set(c.ufs).size!==c.ufs.length||
  c.ceps.some(cep=>typeof cep!=='string'||!/^\d{8}$/.test(cep))||
  new Set(c.ceps).size!==c.ceps.length||
  c.modo==='NACIONAL'&&(c.ufs.length||c.ceps.length)||
  c.modo==='UFS'&&(!c.ufs.length||c.ceps.length)||
  c.modo==='CEPS'&&(!c.ceps.length||c.ufs.length))
  throw new Error('FORNECEDOR_COBERTURA_INVALIDA');
 return Object.freeze({...x,titulo:x.titulo.trim(),
  descricao:x.descricao.trim(),
  cobertura:Object.freeze({modo:c.modo,ufs:Object.freeze([...c.ufs]),
   ceps:Object.freeze([...c.ceps])})});
}
function verificarRespostaV2(a){
 if(!ID.test(a?.adaptadorId||''))return false;
 const obrigatorios=['verificarConexao','listarProdutos','consultarDisponibilidade',
  'consultarCobertura','cotarFrete','enviarPedidoIdempotente',
  'consultarPedidoPorChave','consultarStatus','consultarRastreamento',
  'cancelarPedidoIdempotente','solicitarDevolucaoIdempotente'];
 return obrigatorios.every(m=>typeof a?.[m]==='function');
}

function codigo(x, campo) {
  if (typeof x !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(x)) {
    throw new Error(campo + ' invalido');
  }
  return x;
}

class RegistroFornecedores {
  constructor() {
    this.adaptadores = new Map();
  }

  registrar({ fornecedorId, adaptador } = {}) {
    codigo(fornecedorId,'fornecedorId');
    if (!adaptador || ![CONTRATO_FORNECEDOR,
        CONTRATO_FORNECEDOR_UNIVERSAL].includes(adaptador.versaoContrato) ||
        typeof adaptador.consultarEstoque !== 'function' ||
        typeof adaptador.consultarStatus !== 'function' ||
        adaptador.versaoContrato===CONTRATO_FORNECEDOR_UNIVERSAL&&
         !verificarRespostaV2(adaptador)) {
      throw new Error('Adaptador nao atende ao contrato v1');
    }
    if (this.adaptadores.has(fornecedorId)) {
      throw new Error('Fornecedor ja cadastrado; use substituir de forma explicita');
    }
    this.adaptadores.set(fornecedorId, adaptador);
  }

  substituir({ fornecedorId, adaptador } = {}) {
    codigo(fornecedorId,'fornecedorId');
    if (!this.adaptadores.has(fornecedorId)) throw new Error('Fornecedor nao encontrado');
    if (!adaptador || ![CONTRATO_FORNECEDOR,
        CONTRATO_FORNECEDOR_UNIVERSAL].includes(adaptador.versaoContrato) ||
        typeof adaptador.consultarEstoque !== 'function' ||
        typeof adaptador.consultarStatus !== 'function' ||
        adaptador.versaoContrato===CONTRATO_FORNECEDOR_UNIVERSAL&&
         !verificarRespostaV2(adaptador)) {
      throw new Error('Adaptador nao atende ao contrato v1');
    }
    this.adaptadores.set(fornecedorId, adaptador);
  }

  obter(fornecedorId) {
    codigo(fornecedorId,'fornecedorId');
    const adapter = this.adaptadores.get(fornecedorId);
    if (!adapter) throw new Error('Fornecedor nao cadastrado');
    return adapter;
  }

  // Diagnostico de encaixe tecnico; nao executa chamadas externas nem
  // afirma que um parceiro fisico inexiste. O fornecedor pode ja estar
  // contratado e apenas nao ter sido conectado a plataforma AKITEMM.
  diagnosticarIntegracao({fornecedorId}={}){
    codigo(fornecedorId,'fornecedorId');
    const adaptador=this.adaptadores.get(fornecedorId);
    if(!adaptador)return {
      fornecedorId,adaptadorConectado:false,apiHomologada:false,
      freteRealDisponivel:false,pedidosExternosDisponiveis:false,
      consultaStatusDisponivel:false,checkoutHabilitado:false,
      pendencias:['ADAPTADOR_API_FORNECEDOR_NAO_CONECTADO']
    };
    const recursos={
      consultarEstoque:typeof adaptador.consultarEstoque==='function',
      consultarStatus:typeof adaptador.consultarStatus==='function',
      cotarFrete:typeof adaptador.cotarFrete==='function',
      enviarPedidoIdempotente:
        typeof adaptador.enviarPedidoIdempotente==='function',
      consultarPedidoPorChave:
        typeof adaptador.consultarPedidoPorChave==='function'
    };
    const pendencias=Object.entries(recursos).filter(([,ok])=>!ok)
      .map(([nome])=>'API_SEM_'+nome.toUpperCase());
    return {fornecedorId,adaptadorConectado:true,
      apiHomologada:false,
      freteRealDisponivel:recursos.cotarFrete,
      pedidosExternosDisponiveis:recursos.enviarPedidoIdempotente,
      consultaStatusDisponivel:recursos.consultarStatus,
      checkoutHabilitado:false,
      pendencias};
  }

  async consultarEstoque({ fornecedorId, sku } = {}) {
    codigo(sku,'sku');
    const resposta = await this.obter(fornecedorId).consultarEstoque({ sku });
    if (!resposta || typeof resposta !== 'object' ||
        !Number.isSafeInteger(resposta.quantidade) || resposta.quantidade < 0) {
      throw new Error('Fornecedor retornou estoque invalido');
    }
    return {
      fornecedorId,
      sku,
      quantidade: resposta.quantidade,
      disponivel: resposta.quantidade > 0
    };
  }

  // Contrato OPCIONAL de cotacao de frete direto com o fornecedor.
  // Nao existe tarifa padrao nem fallback inventado: ate conectar a
  // API autorizada da franquia, nenhuma cotacao sera exibida no checkout.
  async cotarFrete({ fornecedorId, cepDestino, itens, credencial } = {}) {
    codigo(fornecedorId,'fornecedorId');
    if (typeof cepDestino !== 'string' ||
        !/^[0-9]{5}-?[0-9]{3}$/.test(cepDestino)) {
      throw new Error('CEP de destino invalido');
    }
    if (!Array.isArray(itens) || itens.length < 1 || itens.length > 20) {
      throw new Error('Itens de cotacao invalidos');
    }
    const vistos=new Set();
    const validados=itens.map(item=>{
      if(!item || typeof item!=='object' || Array.isArray(item)) {
        throw new Error('Item de cotacao invalido');
      }
      const sku=codigo(item.sku,'sku');
      if(!Number.isSafeInteger(item.quantidade) ||
         item.quantidade<1 || item.quantidade>50 ||
         vistos.has(sku)) {
        throw new Error('Quantidade ou SKU de frete invalido');
      }
      vistos.add(sku);
      return {sku,quantidade:item.quantidade};
    });
    const adaptador=this.obter(fornecedorId);
    if(typeof adaptador.cotarFrete!=='function'){
      throw new Error('FRETE_FORNECEDOR_NAO_INTEGRADO');
    }
    if(adaptador.versaoContrato===CONTRATO_FORNECEDOR_UNIVERSAL){
      const cobertura=await this.consultarCobertura({fornecedorId,
       cepDestino:cepDestino.replace('-',''),credencial});
      if(!cobertura.comprovada||!cobertura.atendida)
       throw new Error('FORNECEDOR_FORA_DA_COBERTURA');
    }
    // Somente CEP e SKUs, sem nome, CPF ou endereco completo.
    const resposta=await adaptador.cotarFrete({
      cepDestino:cepDestino.replace('-',''),itens:validados,
      ...(adaptador.versaoContrato===CONTRATO_FORNECEDOR_UNIVERSAL?
       {credencial}:{})
    });
    if(!resposta || !Array.isArray(resposta.opcoes) ||
       resposta.opcoes.length<1 || resposta.opcoes.length>10) {
      throw new Error('FRETE_FORNECEDOR_RESPOSTA_INVALIDA');
    }
    const servicos=new Set();
    const opcoes=resposta.opcoes.map(x=>{
      if(!x || typeof x!=='object' ||
         typeof x.servicoId!=='string' ||
         !/^[A-Za-z0-9_-]{1,80}$/.test(x.servicoId) ||
         typeof x.cotacaoId!=='string' ||
         !/^[A-Za-z0-9_-]{1,120}$/.test(x.cotacaoId) ||
         servicos.has(x.servicoId) ||
         !Number.isSafeInteger(x.valorCentavos) ||
         x.valorCentavos<0 || x.valorCentavos>10000000 ||
         !Number.isSafeInteger(x.prazoDiasUteis) ||
         x.prazoDiasUteis<0 || x.prazoDiasUteis>120 ||
         typeof x.expiraEm!=='string' ||
         !Number.isFinite(Date.parse(x.expiraEm)) ||
         Date.parse(x.expiraEm)<=Date.now()) {
        throw new Error('FRETE_FORNECEDOR_RESPOSTA_INVALIDA');
      }
      servicos.add(x.servicoId);
      return {servicoId:x.servicoId,cotacaoId:x.cotacaoId,
        valorCentavos:x.valorCentavos,
        prazoDiasUteis:x.prazoDiasUteis,expiraEm:x.expiraEm};
    });
    return {
      fornecedorId,cepDestino:cepDestino.replace('-',''),opcoes,
      origem:'API_DO_FORNECEDOR',consultaRealizadaNoServidor:true,
      naoEhPagamento:true,
      // A confirmacao de preco/prazo continua dependente da API contratada.
      pedidoEnviadoAoFornecedor:false
    };
  }

  // Contrato v2 universal: respostas são normalizadas e nunca incluem
  // credenciais, cabeçalhos, payload bruto ou mensagens externas.
  async verificarConexao({fornecedorId,credencial}={}){
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL||
       typeof a.verificarConexao!=='function')
      throw new Error('FORNECEDOR_VERIFICACAO_NAO_INTEGRADA');
    const r=await a.verificarConexao({credencial});
    if(r?.conectado!==true||r?.ambiente!=='SANDBOX')
      throw new Error('FORNECEDOR_SANDBOX_NAO_COMPROVADO');
    return Object.freeze({fornecedorId,conectado:true,ambiente:'SANDBOX'});
  }

  async listarProdutos({fornecedorId,credencial}={}){
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
      throw new Error('FORNECEDOR_CATALOGO_NAO_INTEGRADO');
    const r=await a.listarProdutos({credencial});
    if(!Array.isArray(r)||r.length>5000)
      throw new Error('FORNECEDOR_CATALOGO_INVALIDO');
    const vistos=new Set();
    return r.map(x=>{
      const item=produtoUniversal(x);
      if(vistos.has(item.sku))throw new Error('FORNECEDOR_SKU_DUPLICADO');
      vistos.add(item.sku);return item;
    });
  }

  async consultarDisponibilidade({fornecedorId,sku,credencial}={}){
    if(!ID.test(sku||''))throw new Error('FORNECEDOR_SKU_INVALIDO');
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
      return this.consultarEstoque({fornecedorId,sku});
    const r=await a.consultarDisponibilidade({sku,credencial});
    if(!r||typeof r.disponivel!=='boolean'||
       !Number.isSafeInteger(r.quantidade)||r.quantidade<0||
       r.quantidade>1000000||!Number.isSafeInteger(r.consultadoEm)||
       r.consultadoEm<1||r.disponivel!==(r.quantidade>0))
      throw new Error('FORNECEDOR_DISPONIBILIDADE_INVALIDA');
    return Object.freeze({fornecedorId,sku,...r});
  }

  async consultarCobertura({fornecedorId,cepDestino,credencial}={}){
    if(typeof cepDestino!=='string'||!/^\d{8}$/.test(cepDestino.replace('-','')))
      throw new Error('CEP_INVALIDO');
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
      return Object.freeze({fornecedorId,atendida:null,comprovada:false});
    const r=await a.consultarCobertura({cepDestino:cepDestino.replace('-',''),credencial});
    if(!r||typeof r.atendida!=='boolean'||
       (r.regiaoId!==null&&r.regiaoId!==undefined&&!ID.test(r.regiaoId)))
      throw new Error('FORNECEDOR_COBERTURA_RESPOSTA_INVALIDA');
    return Object.freeze({fornecedorId,atendida:r.atendida,
      regiaoId:r.regiaoId||null,comprovada:true});
  }

  async consultarRastreamento({fornecedorId,pedidoParceiroId,credencial}={}){
    if(!ID.test(pedidoParceiroId||''))
      throw new Error('PEDIDO_PARCEIRO_INVALIDO');
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
      throw new Error('FORNECEDOR_RASTREAMENTO_NAO_INTEGRADO');
    const r=await a.consultarRastreamento({pedidoParceiroId,credencial});
    if(!r||!ESTADOS_PEDIDO.has(r.status)||
       (r.codigoRastreamento!==null&&r.codigoRastreamento!==undefined&&
        (typeof r.codigoRastreamento!=='string'||r.codigoRastreamento.length>120||
         !/^[A-Za-z0-9_-]+$/.test(r.codigoRastreamento)))||
       (r.urlRastreamento!==null&&r.urlRastreamento!==undefined&&
        !urlRastreamentoValida(r.urlRastreamento)))
      throw new Error('FORNECEDOR_RASTREAMENTO_INVALIDO');
    return Object.freeze({fornecedorId,pedidoParceiroId,status:r.status,
      codigoRastreamento:r.codigoRastreamento||null,
      urlRastreamento:r.urlRastreamento||null});
  }

  async cancelarPedidoIdempotente({fornecedorId,pedidoParceiroId,
   chaveIdempotencia,credencial}={}){
    return this._operacaoPedidoUniversal('cancelarPedidoIdempotente',
      {fornecedorId,pedidoParceiroId,chaveIdempotencia,credencial},
      'PEDIDO_CANCELAMENTO');
  }

  async solicitarDevolucaoIdempotente({fornecedorId,pedidoParceiroId,
   chaveIdempotencia,credencial}={}){
    return this._operacaoPedidoUniversal('solicitarDevolucaoIdempotente',
      {fornecedorId,pedidoParceiroId,chaveIdempotencia,credencial},
      'PEDIDO_DEVOLUCAO');
  }

  async enviarPedidoIdempotente({fornecedorId,pedidoLojaId,
   chaveIdempotencia,itens,enderecoEntrega,credencial}={}){
    if(!ID.test(pedidoLojaId||'')||!chaveIdempotenciaValida(chaveIdempotencia)||
       !Array.isArray(itens)||itens.length<1||itens.length>20||
       !itens.every(x=>objetoSeguro(x)))
      throw new Error('PEDIDO_FORNECEDOR_INVALIDO');
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
      throw new Error('FORNECEDOR_ENVIO_UNIVERSAL_NAO_INTEGRADO');
    const r=await a.enviarPedidoIdempotente({pedidoLojaId,chaveIdempotencia,
      itens,enderecoEntrega,credencial});
    if(!r||!ID.test(r.pedidoParceiroId||''))
      throw new Error('FORNECEDOR_ENVIO_RESPOSTA_INVALIDA');
    return Object.freeze({pedidoParceiroId:r.pedidoParceiroId,
      repetida:r.repetida===true});
  }

  async consultarPedidoPorChave({fornecedorId,chaveIdempotencia,credencial}={}){
    if(!chaveIdempotenciaValida(chaveIdempotencia))
      throw new Error('PEDIDO_CHAVE_IDEMPOTENCIA_INVALIDA');
    const a=this.obter(fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL)
      throw new Error('FORNECEDOR_CONSULTA_UNIVERSAL_NAO_INTEGRADA');
    const r=await a.consultarPedidoPorChave({chaveIdempotencia,credencial});
    if(!r||typeof r.encontrado!=='boolean'||
       (r.encontrado&&!ID.test(r.pedidoParceiroId||'')))
      throw new Error('FORNECEDOR_CONSULTA_RESPOSTA_INVALIDA');
    return Object.freeze({encontrado:r.encontrado,
      pedidoParceiroId:r.encontrado?r.pedidoParceiroId:null});
  }

  async _operacaoPedidoUniversal(metodo,args,operacao){
    if(!ID.test(args.pedidoParceiroId||'')||
       !chaveIdempotenciaValida(args.chaveIdempotencia))
      throw new Error('PEDIDO_OPERACAO_INVALIDA');
    const a=this.obter(args.fornecedorId);
    if(a.versaoContrato!==CONTRATO_FORNECEDOR_UNIVERSAL||
       typeof a[metodo]!=='function')
      throw new Error('FORNECEDOR_OPERACAO_NAO_INTEGRADA');
    const r=await a[metodo]({pedidoParceiroId:args.pedidoParceiroId,
      chaveIdempotencia:args.chaveIdempotencia,credencial:args.credencial});
    if(!r||r.pedidoParceiroId!==args.pedidoParceiroId||
       r.operacao!==operacao||typeof r.confirmada!=='boolean')
      throw new Error('FORNECEDOR_OPERACAO_RESPOSTA_INVALIDA');
    return Object.freeze({pedidoParceiroId:r.pedidoParceiroId,
      operacao,confirmada:r.confirmada,repetida:r.repetida===true});
  }

  async consultarStatus({ fornecedorId, pedidoParceiroId,credencial } = {}) {
    codigo(pedidoParceiroId,'pedidoParceiroId');
    const adaptador=this.obter(fornecedorId);
    const resposta = await adaptador.consultarStatus({
      pedidoParceiroId,
      ...(adaptador.versaoContrato===CONTRATO_FORNECEDOR_UNIVERSAL?
       {credencial}:{})
    });
    const permitidos = ['PENDENTE','EM_SEPARACAO','EM_TRANSPORTE','ENTREGUE','FALHA','CANCELADO','DEVOLUCAO_SOLICITADA','DEVOLVIDO'];
    if (!resposta || !permitidos.includes(resposta.status)) {
      throw new Error('Fornecedor retornou status invalido');
    }
    return { fornecedorId, pedidoParceiroId, status: resposta.status };
  }
}

function urlRastreamentoValida(valor){
  try{const u=new URL(valor);return u.protocol==='https:'&&
    u.username===''&&u.password===''&&u.search===''&&u.hash===''&&
    u.href.length<=300;}catch{return false;}
}
module.exports = { RegistroFornecedores, CONTRATO_FORNECEDOR,
  CONTRATO_FORNECEDOR_UNIVERSAL,produtoUniversal,urlRastreamentoValida };
