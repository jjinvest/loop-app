'use strict';
// Contrato visual do administrador AKITEMM: sem dados falsos, sem funções LAB.
// Todos os preços em centavos no servidor; na tela, reais com vírgula.
(()=>{
 const $=id=>document.getElementById(id);
 const api='/api/admin/comercial';
 const formatar=v=>Number.isSafeInteger(v)?
  new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v/100):
  'Não cadastrado';
 const validarDinheiro=(input,permiteZero=false)=>{
  const valor=String(input||'').trim().replace(/^R\$\s*/,'');
  if(!/^(?:0|[1-9]\d{0,6})(?:[,.]\d{1,2})?$/.test(valor))
   throw Error('Digite o valor em reais, por exemplo 149,90.');
  const [inteiro,decimal='']=valor.replace(',','.').split('.');
  const centavos=Number(inteiro)*100+Number((decimal+'00').slice(0,2));
  if(!Number.isSafeInteger(centavos)||centavos>100000000||
     (!permiteZero&&centavos===0))
   throw Error('Valor fora do limite permitido.');
  return centavos;
 };
 let csrf=null,selecionado=null,ofertas=[],produtos=[],manutencao=null;
 let regrasCores=[],classificacaoDisponivel=false;
 const status=msg=>{$('resultadoProdutoAdmin').textContent=msg;};
 function travar(bloqueado){
  const seguro=manutencao?.suspensa===true;
  $('salvarPrecoAdmin').disabled=bloqueado||seguro||!selecionado;
  $('salvarCustoAdmin').disabled=bloqueado||seguro||!selecionado;
  $('salvarEstimativasAdmin').disabled=bloqueado||seguro||!selecionado||!csrf;
  $('recarregarProdutos').disabled=bloqueado;
  $('salvarNovoProduto').disabled=bloqueado||seguro||!csrf;
  $('salvarNovaOferta').disabled=bloqueado||seguro||!csrf;
  $('salvarCorAdmin').disabled=bloqueado||seguro||!csrf||!classificacaoDisponivel||!$('corProdutoAdmin').value;
 }
 function atualizarPreviaMargem(){
  if(!selecionado)return;
  let custo=selecionado.custoFornecedorCentavos;
  if(Number.isSafeInteger(custo)){
   const texto=$('produtoCustoAdmin').value.trim();
   if(texto)custo=validarDinheiro(texto,true);
  }
  if(!Number.isSafeInteger(custo)){
   $('margemEstimadaAdmin').textContent='Margem estimada indisponível até cadastrar o custo do fornecedor.';
   return;
  }
  const campos=[['impostosEstimadosAdmin','IMPOSTOS'],
   ['taxasEstimadasAdmin','TAXAS'],['orcamentoPromocionalAdmin','ORCAMENTO_PROMOCIONAL']];
  let margem=validarDinheiro($('produtoPrecoAdmin').value)-custo;
  const pendentes=[];
  for(const [campo,nome] of campos){
   const texto=$(campo).value.trim();
   if(!texto){pendentes.push(nome);continue;}
   margem-=validarDinheiro(texto,true);
  }
  margem=Math.round(margem);
  $('margemEstimadaAdmin').textContent=pendentes.length?
   'Margem não calculada; informe todos os componentes para evitar presumir valores ausentes: '+pendentes.join(', ')+'.':
   'Margem estimada com todos os componentes informados: '+formatar(margem)+' · valor não apurado.';
 }
 function limparSelecao(){
  selecionado=null;
  for(const id of ['produtoIdAdmin','distribuidorIdAdmin','skuAdmin',
   'produtoPrecoAdmin','produtoCustoAdmin','impostosEstimadosAdmin',
   'taxasEstimadasAdmin','orcamentoPromocionalAdmin'])$(id).value='';
  $('diferencaBrutaAdmin').textContent='Diferença bruta: selecione um produto.';
  $('margemEstimadaAdmin').textContent='Margem estimada: selecione um produto.';
  travar(false);
 }
 function selecionar(oferta){
  selecionado={...oferta};
  $('produtoIdAdmin').value=oferta.produtoId;
  $('distribuidorIdAdmin').value=oferta.distribuidorId;
  $('skuAdmin').value=oferta.sku;
  $('produtoPrecoAdmin').value=(oferta.precoVendaCentavos/100).toFixed(2).replace('.',',');
  $('produtoCustoAdmin').value=Number.isSafeInteger(oferta.custoFornecedorCentavos)?
   (oferta.custoFornecedorCentavos/100).toFixed(2).replace('.',','):'';
  $('diferencaBrutaAdmin').textContent='Diferença bruta estimada: '+
   formatar(oferta.diferencaBrutaCentavos)+
   ' (antes de frete, tarifas e impostos)';
  const preencher=(id,valor)=>$(id).value=Number.isSafeInteger(valor)?
   (valor/100).toFixed(2).replace('.',','):'';
  preencher('impostosEstimadosAdmin',oferta.impostosEstimadosCentavos);
  preencher('taxasEstimadasAdmin',oferta.taxasEstimadasCentavos);
  preencher('orcamentoPromocionalAdmin',oferta.orcamentoPromocionalCentavos);
  const pendentes=oferta.componentesEstimativaPendentes||[];
  $('margemEstimadaAdmin').textContent=oferta.margemEstimadaCentavos===null?
   'Margem não calculada; informe os componentes estimados ausentes: '+pendentes.join(', ')+'.':
   'Margem estimada com todos os componentes informados: '+
   formatar(oferta.margemEstimadaCentavos)+' · valor não apurado.';
  travar(false);
  status('Produto '+oferta.produtoId+' · distribuidor '+oferta.distribuidorId+
   ' selecionado. Informe os valores e clique em Salvar.');
 }
 function exibir(lista){
  const area=$('listaProdutosAdmin');
  area.replaceChildren();
  if(lista.length===0){
   area.textContent='Nenhum produto comercial cadastrado ou conectado ainda.';
   limparSelecao();return;
  }
  for(const oferta of lista){
   const bloco=document.createElement('div');
   bloco.className='produto-admin-item';
   const info=document.createElement('div');
   const titulo=document.createElement('strong');
   titulo.textContent=oferta.produtoId+' · '+oferta.distribuidorId;
   const detalhes=document.createElement('small');
   detalhes.textContent='SKU '+oferta.sku+' | Venda '+formatar(oferta.precoVendaCentavos)+
    ' | Custo '+formatar(oferta.custoFornecedorCentavos)+
    ' | Diferença '+formatar(oferta.diferencaBrutaCentavos);
   info.append(titulo,detalhes);
   const botao=document.createElement('button');
   botao.type='button';
   botao.textContent='Editar valores';
   botao.addEventListener('click',()=>selecionar(oferta));
   bloco.append(info,botao);
   area.appendChild(bloco);
  }
 }
 async function pedir(caminho,{method='GET',body}={}){
  const resp=await fetch(api+caminho,{
   method,credentials:'same-origin',cache:'no-store',
   headers:{...(body?{'Content-Type':'application/json',
    'X-Loop-Admin-Csrf':csrf}:{} )},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  const data=await resp.json().catch(()=>({}));
  if(resp.status===401)throw Error('Sessão administrativa necessária.');
  if(resp.status===403)throw Error('Sessão expirada ou autorização negada.');
  if(resp.status===409)throw Error('Dados alterados em outra sessão. Atualize e tente de novo.');
  if(resp.status===423)throw Error('Operações comerciais pausadas para manutenção.');
  if(!resp.ok)throw Error('Operação não concluída ('+(data.erro||resp.status)+').');
  return data;
 }
 function exibirProdutosCadastrados(lista){
  const destino=$('listaProdutosCadastrados');
  destino.replaceChildren();
  const escolha=$('ofertaProdutoId');
  const antes=escolha.value;
  escolha.replaceChildren();
  if(lista.length===0){
   destino.textContent='Nenhum produto comercial cadastrado.';
   return;
  }
  for(const p of lista){
   const item=document.createElement('p');
   item.textContent=p.produtoId+' · '+p.titulo+
    ' · '+p.quantidadeDistribuidores+' distribuidores'+
    (p.ativo?' · ativo':' · rascunho');
   destino.appendChild(item);
   const option=document.createElement('option');
   option.value=p.produtoId;
   option.textContent=p.titulo+' ('+p.produtoId+')';
   escolha.appendChild(option);
  }
  if(lista.some(x=>x.produtoId===antes))escolha.value=antes;
 }
 function mostrarCorSelecionada(){
  const r=regrasCores.find(x=>x.produtoId===$('corProdutoAdmin').value);
  if(!r)return;
  $('corTipoAdmin').value=r.cor;
  $('corMinimoAdmin').value=String(r.minimo);
  $('corRoxoAdmin').value=String(r.roxasPorUnidade);
  $('estadoCorAdmin').textContent='Regra atual: '+r.cor+' · revisão '+r.revisao+
   (r.regraExplicita?'':' · sem classificação configurada');
 }
 async function carregarCores(){
  try{
   const d=await pedir('/classificacoes');
   if(!Array.isArray(d.produtos)||d.ativacaoFinanceira!==false)
    throw Error('Classificação indisponível.');
   regrasCores=d.produtos;classificacaoDisponivel=true;
   const sel=$('corProdutoAdmin'),anterior=sel.value;
   sel.replaceChildren();
   for(const r of regrasCores){
    const opt=document.createElement('option');
    opt.value=r.produtoId;opt.textContent=r.titulo+' ('+r.produtoId+')';
    sel.appendChild(opt);
   }
   if(regrasCores.some(x=>x.produtoId===anterior))sel.value=anterior;
   if(regrasCores.length)mostrarCorSelecionada();
   else $('estadoCorAdmin').textContent='Cadastre um produto antes de definir a cor.';
  }catch{
   classificacaoDisponivel=false;
   $('estadoCorAdmin').textContent='Classificação não habilitada neste ambiente.';
  }finally{travar(false);}
 }
 $('corProdutoAdmin').addEventListener('change',mostrarCorSelecionada);
 $('salvarCorAdmin').addEventListener('click',()=>{
  const produtoId=$('corProdutoAdmin').value;
  const anterior=regrasCores.find(x=>x.produtoId===produtoId);
  if(!anterior||!csrf)return;
  const body={cor:$('corTipoAdmin').value,
   minimo:Number($('corMinimoAdmin').value),
   roxasPorUnidade:Number($('corRoxoAdmin').value),
   revisaoEsperada:anterior.revisao};
  if(!Number.isSafeInteger(body.minimo)||body.minimo<1||body.minimo>50||
     !Number.isSafeInteger(body.roxasPorUnidade)||
     body.roxasPorUnidade<0||body.roxasPorUnidade>10){
   $('estadoCorAdmin').textContent='Confira as quantidades permitidas.';return;
  }
  $('salvarCorAdmin').disabled=true;
  void (async()=>{
   const result=await pedir('/classificacoes/'+encodeURIComponent(produtoId),{
    method:'POST',body
   });
   if(result.produtoId!==produtoId||result.revisao!==anterior.revisao+1)
    throw Error('Confirmação da classificação inválida.');
   await carregarCores();await consultarAuditoria();
   $('estadoCorAdmin').textContent='Regra salva e auditada. Compras antigas preservadas.';
  })().catch(async e=>{
   $('estadoCorAdmin').textContent=e.message;
   if(e.message.includes('Dados alterados'))await carregarCores();
  }).finally(()=>travar(false));
 });
 async function atualizar(){
  const dados=await pedir('/produtos-valores');
  if(dados.dadosPrivados!==true||!Array.isArray(dados.ofertas))
   throw Error('Resposta de administração inválida.');
  ofertas=dados.ofertas;
  exibir(ofertas);
  const catalogo=await pedir('/produtos-cadastrados');
  if(!Array.isArray(catalogo.produtos)||
     catalogo.nenhumProdutoPublicadoPorEstaRota!==true)
   throw Error('Resposta do catálogo administrativo inválida.');
  produtos=catalogo.produtos;
  exibirProdutosCadastrados(produtos);
  await carregarCores();
  if(selecionado){
   const atualizado=ofertas.find(x=>x.produtoId===selecionado.produtoId&&
    x.distribuidorId===selecionado.distribuidorId);
   if(atualizado)selecionar(atualizado);else limparSelecao();
  }
  $('estadoAdminComercial').textContent='Catálogo comercial atualizado. '+
   ofertas.length+' ofertas com preços e custos privados.';
 }
 async function salvar(tipo){
  if(!selecionado)throw Error('Selecione um produto para alterar.');
  if(!csrf)throw Error('Sessão administrativa não habilitada.');
  const anterior={...selecionado};
  const idProd=encodeURIComponent(anterior.produtoId);
  const idDist=encodeURIComponent(anterior.distribuidorId);
  let caminho,body;
  if(tipo==='estimativas'){
   const opcional=id=>{const v=$(id).value.trim();return v===''?null:validarDinheiro(v,true);};
   caminho='/produtos-estimativas/'+idProd+'/'+idDist;
   body={impostosEstimadosCentavos:opcional('impostosEstimadosAdmin'),
    taxasEstimadasCentavos:opcional('taxasEstimadasAdmin'),
    orcamentoPromocionalCentavos:opcional('orcamentoPromocionalAdmin'),
    revisaoEsperada:anterior.revisaoEstimativas||0};
  }else if(tipo==='preco'){
   caminho='/produtos-preco/'+idProd+'/'+idDist;
   body={
    precoVendaCentavos:validarDinheiro($('produtoPrecoAdmin').value),
    precoAnteriorCentavos:anterior.precoVendaCentavos,
    revisaoPrecoEsperada:anterior.revisaoPreco
   };
  }else{
   caminho='/produtos-valores/'+idProd+'/'+idDist;
   body={
    custoUnitCentavos:validarDinheiro($('produtoCustoAdmin').value,true),
    revisaoEsperada:anterior.revisaoCusto
   };
  }
  travar(true);
  try{
   const result=await pedir(caminho,{method:'POST',body});
   if(result.produtoId!==anterior.produtoId||
      result.distribuidorId!==anterior.distribuidorId)
    throw Error('Produto da resposta não corresponde ao selecionado.');
   await atualizar();
   await consultarAuditoria();
   status((tipo==='preco'?'Preço de venda':tipo==='custo'?'Custo do fornecedor':'Estimativas comerciais')+
    ' salvo com sucesso e histórico de revisão registrado.');
  }catch(e){
   if(e.message.includes('Dados alterados'))await atualizar();
   throw e;
  }finally{travar(false);}
 }

 // Valida o cadastro na propria tela, apontando o campo que falta.
 function criarGuiaCadastro(id){
  const form=$(id);form.noValidate=true;
  const resumo=document.createElement('div');
  resumo.hidden=true;resumo.setAttribute('role','alert');
  resumo.setAttribute('aria-live','assertive');
  resumo.style.cssText='border:1px solid #c78a68;border-radius:12px;padding:12px;'+
   'margin:10px 0 16px;color:#ffe0bd;background:rgba(95,31,25,.28)';
  form.prepend(resumo);
  let marcados=[];
  const limpar=()=>{
   for(const campo of marcados){
    campo.removeAttribute('aria-invalid');
    campo.style.removeProperty('outline');
   }
   form.querySelectorAll('.akitemm-erro-campo-operador').forEach(x=>x.remove());
   marcados=[];resumo.replaceChildren();resumo.hidden=true;
  };
  const apontar=(focar=true)=>{
   const erros=[],adicionar=(nome,mensagem)=>erros.push({campo:$(nome),mensagem});
   const valor=nome=>$(nome).value.trim();
   const codigo=/^[A-Za-z0-9_-]{1,80}$/;
   if(id==='formNovoProduto'){
    if(!codigo.test(valor('novoProdutoId')))
     adicionar('novoProdutoId','Informe um código com 1 a 80 letras, números, traços ou sublinhados.');
    if(valor('novoProdutoTitulo').length<2||valor('novoProdutoTitulo').length>150)
     adicionar('novoProdutoTitulo','Informe o nome do produto com 2 a 150 caracteres.');
    if(valor('novoProdutoDescricao').length>2000)
     adicionar('novoProdutoDescricao','Descrição: máximo de 2.000 caracteres.');
   }else{
    if(!valor('ofertaProdutoId'))
     adicionar('ofertaProdutoId','Selecione um produto. Cadastre-o primeiro se a lista estiver vazia.');
    if(!codigo.test(valor('ofertaDistribuidorId')))
     adicionar('ofertaDistribuidorId','Informe o código válido do distribuidor.');
    if(!codigo.test(valor('ofertaSku')))
     adicionar('ofertaSku','Informe o SKU válido do distribuidor.');
    try{validarDinheiro(valor('ofertaPreco'));}
    catch{adicionar('ofertaPreco','Informe o preço de venda válido (ex.: 149,90).');}
    const p=Number(valor('ofertaPrioridade'));
    if(!valor('ofertaPrioridade')||!Number.isSafeInteger(p)||p<1||p>9999)
     adicionar('ofertaPrioridade','Informe prioridade inteira de 1 a 9.999.');
   }
   limpar();
   if(!erros.length)return true;
   const titulo=document.createElement('strong');
   titulo.textContent='Corrija '+erros.length+' campo(s) para salvar:';
   const lista=document.createElement('ol');resumo.append(titulo,lista);
   for(const {campo,mensagem} of erros){
    campo.setAttribute('aria-invalid','true');
    campo.style.outline='2px solid #ff8c74';
    const detalhe=document.createElement('small');
    detalhe.className='akitemm-erro-campo-operador';
    detalhe.style.cssText='display:block;color:#ffbc9e;margin:5px 0 12px;font-weight:700';
    detalhe.textContent=mensagem;campo.insertAdjacentElement('afterend',detalhe);
    const item=document.createElement('li'),atalho=document.createElement('button');
    atalho.type='button';atalho.textContent='Corrigir: '+mensagem;
    atalho.style.cssText='white-space:normal;text-align:left;padding:6px';
    atalho.addEventListener('click',()=>{
     campo.scrollIntoView({block:'center',behavior:'smooth'});
     try{campo.focus({preventScroll:true});}catch{campo.focus();}
    });
    item.append(atalho);lista.append(item);marcados.push(campo);
   }
   resumo.hidden=false;
   $('resultadoCadastroAdmin').textContent='Corrija os campos marcados em vermelho antes de salvar.';
   if(focar){
    erros[0].campo.scrollIntoView({block:'center',behavior:'smooth'});
    try{erros[0].campo.focus({preventScroll:true});}
    catch{erros[0].campo.focus();}
   }
   return false;
  };
  form.addEventListener('input',()=>{if(!resumo.hidden)apontar(false);});
  form.addEventListener('change',()=>{if(!resumo.hidden)apontar(false);});
  return {validar:()=>apontar(true),limpar};
 }
 const guiaProdutoNovo=criarGuiaCadastro('formNovoProduto');
 const guiaOfertaNova=criarGuiaCadastro('formNovaOferta');

 $('formNovoProduto').addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.currentTarget;
  if(!guiaProdutoNovo.validar())return;
  const botao=$('salvarNovoProduto');
  botao.disabled=true;
  void (async()=>{
   const produtoId=$('novoProdutoId').value.trim();
   const titulo=$('novoProdutoTitulo').value.trim();
   const descricao=$('novoProdutoDescricao').value.trim();
   const criado=await pedir('/produtos-cadastrar',{
    method:'POST',body:{produtoId,titulo,descricao}
   });
   if(criado.produtoId!==produtoId||criado.ativo!==false)
    throw Error('Não foi possível confirmar o cadastro de rascunho.');
   form.reset();
   await atualizar();
   $('ofertaProdutoId').value=produtoId;
   $('resultadoCadastroAdmin').textContent=
    'Produto '+produtoId+' cadastrado como rascunho. Adicione o distribuidor.';
  })().catch(err=>{
   $('resultadoCadastroAdmin').textContent=err.message;
  }).finally(()=>{botao.disabled=!csrf;});
 });
 $('formNovaOferta').addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.currentTarget;
  if(!guiaOfertaNova.validar())return;
  const botao=$('salvarNovaOferta');
  botao.disabled=true;
  void (async()=>{
   const novo={
    produtoId:$('ofertaProdutoId').value,
    distribuidorId:$('ofertaDistribuidorId').value.trim(),
    sku:$('ofertaSku').value.trim(),
    precoUnitCentavos:validarDinheiro($('ofertaPreco').value),
    prioridade:Number($('ofertaPrioridade').value)
   };
   if(!Number.isSafeInteger(novo.prioridade)||
      novo.prioridade<1||novo.prioridade>9999)
    throw Error('Prioridade inválida.');
   const salvo=await pedir('/ofertas-cadastrar',{method:'POST',body:novo});
   if(salvo.produtoId!==novo.produtoId||salvo.ofertaAtiva!==false)
    throw Error('O distribuidor não foi registrado corretamente.');
   form.reset();$('ofertaPrioridade').value='100';
   await atualizar();
   $('resultadoCadastroAdmin').textContent=
    'Distribuidor vinculado como rascunho. Venda ainda bloqueada.';
  })().catch(err=>{
   $('resultadoCadastroAdmin').textContent=err.message;
  }).finally(()=>{botao.disabled=!csrf;});
 });
 async function consultarAuditoria(){
  const r=await pedir('/auditoria');
  if(r.auditoriaIntegra!==true||r.somenteLeitura!==true||
     !Array.isArray(r.eventos))throw Error('Auditoria indisponível.');
  const div=$('listaAuditoriaAdmin');
  div.replaceChildren();
  $('estadoAuditoriaAdmin').textContent='Histórico verificado: '+
   r.totalHistorico+' operações registradas.';
  for(const evento of r.eventos){
   const item=document.createElement('p');
   const data=new Date(evento.ocorridoEm);
   item.textContent='#'+evento.eventoId+' · '+
    (Number.isFinite(data.getTime())?data.toLocaleString('pt-BR'):'Data indisponível')+
    ' · '+evento.acao+' · '+evento.entidade;
   div.appendChild(item);
  }
 }
 async function atualizarManutencao(){
  try{
   const d=await pedir('/manutencao');
   if(typeof d.suspensa!=='boolean'||
      !Number.isSafeInteger(d.revisao))throw Error('Estado inválido');
   manutencao=d;
   $('estadoManutencaoAdmin').textContent=d.suspensa?
    'Novas operações suspensas. Contas e entregas já pagas continuam.':
    'Operações comerciais sem suspensão administrativa.';
   $('suspenderComercialAdmin').disabled=d.suspensa||!csrf;
   $('retomarComercialAdmin').disabled=!d.suspensa||!csrf;
   travar(false);
  }catch(e){
   manutencao=null;
   $('estadoManutencaoAdmin').textContent=
    'Controle de manutenção indisponível: '+e.message;
   $('suspenderComercialAdmin').disabled=true;
   $('retomarComercialAdmin').disabled=true;
  }
 }
 async function alterarManutencao(suspensa){
  if(!manutencao||!csrf)throw Error('Controle indisponível.');
  const motivo=$('motivoManutencaoAdmin').value;
  $('suspenderComercialAdmin').disabled=true;
  $('retomarComercialAdmin').disabled=true;
  try{
   const mudou=await pedir('/manutencao',{method:'POST',body:{
    suspensa,revisaoEsperada:manutencao.revisao,motivo
   }});
   if(mudou.suspensa!==suspensa)throw Error('Confirmação inválida');
   await atualizarManutencao();
   await consultarAuditoria();
  }catch(e){await atualizarManutencao();throw e;}
 }
 $('suspenderComercialAdmin').addEventListener('click',()=>{
  void alterarManutencao(true).catch(e=>{
   $('estadoManutencaoAdmin').textContent=e.message;
  });
 });
 $('retomarComercialAdmin').addEventListener('click',()=>{
  void alterarManutencao(false).catch(e=>{
   $('estadoManutencaoAdmin').textContent=e.message;
  });
 });
 $('atualizarManutencaoAdmin').addEventListener('click',()=>{
  void atualizarManutencao();
 });
 $('recarregarAuditoriaAdmin').addEventListener('click',()=>{
  void consultarAuditoria().catch(e=>{
   $('estadoAuditoriaAdmin').textContent=e.message;
  });
 });
 $('recarregarProdutos').addEventListener('click',()=>{
  void atualizar().catch(e=>status(e.message));
 });
 $('salvarPrecoAdmin').addEventListener('click',()=>{
  void salvar('preco').catch(e=>status(e.message));
 });
 $('salvarCustoAdmin').addEventListener('click',()=>{
  void salvar('custo').catch(e=>status(e.message));
 });
 $('salvarEstimativasAdmin').addEventListener('click',()=>{
  void salvar('estimativas').catch(e=>status(e.message));
 });
 for(const campo of ['produtoPrecoAdmin','produtoCustoAdmin',
  'impostosEstimadosAdmin','taxasEstimadasAdmin','orcamentoPromocionalAdmin'])
  $(campo).addEventListener('input',()=>{
   try{atualizarPreviaMargem();}catch{
    $('margemEstimadaAdmin').textContent='Revise os valores informados para calcular a estimativa.';
   }
  });
 $('formEconomiaProduto').addEventListener('submit',e=>e.preventDefault());
 for(const nome of ['exportarCatalogoAdmin','exportarPedidosAdmin']){
  $(nome).addEventListener('click',e=>{
   if(!csrf){
    e.preventDefault();status('Sessão administrativa não validada.');
   }
  });
 }

 let reservasDisponiveis=false,reservasOcupadas=false;
 function botoesReservasVencidas(){
  $('reconsultarReservasVencidasAdmin').disabled=
   !reservasDisponiveis||reservasOcupadas||!csrf;
 }
 async function atualizarReservasVencidas(){
  try{
   const r=await fetch('/api/admin/comercial/reservas-vencidas',{
    method:'GET',credentials:'same-origin',cache:'no-store'
   });
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(d.erro||'RECONSULTA_RESERVAS_INDISPONIVEL');
   if(d.checkoutReal!==false||d.liberacaoPorTempo!==false||
      !Number.isSafeInteger(d.reservasEmAberto)||
      !Number.isSafeInteger(d.posicoesReservadas)||
      !Number.isSafeInteger(d.elegiveisParaReconsulta))
    throw Error('Informações de reservas inconsistentes.');
   reservasDisponiveis=d.proximaAcao==='RECONSULTAR_PSP';
   $('estadoReservasVencidasAdmin').textContent=
    'Reservas de pedidos sem posição: '+d.reservasEmAberto+
    ' · Pagos aguardando posição: '+d.reservasConfirmadasSemPosicao+
    ' · Vagas reservadas: '+d.posicoesReservadas+
    ' · Reservas com prazo vencido: '+d.reservasVencidasNaPagina+
    ' · Podem ser reconsultadas: '+d.elegiveisParaReconsulta+
    ' · Ação: '+(reservasDisponiveis?'Reconsultar PSP em ensaio':
     'Aguardar PSP homologado. Não liberar vagas sem prova bancária.');
  }catch(e){
   reservasDisponiveis=false;
   $('estadoReservasVencidasAdmin').textContent=e.message;
  }finally{botoesReservasVencidas();}
 }
 $('atualizarReservasVencidasAdmin').addEventListener('click',
  ()=>void atualizarReservasVencidas());
 $('reconsultarReservasVencidasAdmin').addEventListener('click',()=>{
  if(!csrf||!reservasDisponiveis||reservasOcupadas)return;
  reservasOcupadas=true;botoesReservasVencidas();
  void (async()=>{
   const r=await fetch('/api/admin/comercial/reservas-vencidas/reconsultar',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Loop-Admin-Csrf':csrf},
    body:JSON.stringify({limite:20})
   });
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(d.erro||'RECONSULTA_PSP_INDISPONIVEL');
   if(d.financeiroReal!==false||d.liberacoesPeloRelogio!==0||
      !Number.isSafeInteger(d.reconsultadas))
    throw Error('Reconsulta PSP sem comprovação.');
   await atualizarReservasVencidas();
   $('estadoReservasVencidasAdmin').textContent=
    'Reconsultados: '+d.reconsultadas+
    ' · Vagas liberadas com PSP cancelado: '+d.liberadas+
    ' · Reservas convertidas em posições: '+d.consumidas+
    ' · Pagamentos incertos mantidos: '+(d.pendentes+d.erros)+
    ' · Aguardando posição: '+d.aguardamPosicao+
    '. Nenhum cancelamento automático por tempo.';
  })().catch(e=>{
   $('estadoReservasVencidasAdmin').textContent=e.message;
  }).finally(()=>{reservasOcupadas=false;botoesReservasVencidas();});
 });

 let politicaCatraca=null,catracaOcupada=false;
 let integracaoDisponivel=false,integracaoOcupada=false;
 async function requisitarIntegracao(body){
  const escrita=body!==undefined;
  const r=await fetch('/api/admin/loop/integracao',{
   method:escrita?'POST':'GET',credentials:'same-origin',cache:'no-store',
   headers:escrita?{'Content-Type':'application/json',
    'X-Loop-Admin-Csrf':csrf}:{},
   ...(escrita?{body:JSON.stringify(body)}:{})
  });
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.erro||'INTEGRACAO_LOOP_INDISPONIVEL');
  return d;
 }
 function botoesIntegracao(){
  const ativo=!!csrf&&integracaoDisponivel&&!integracaoOcupada;
  $('sincronizarComprasLoop').disabled=!ativo;
  $('prepararTabuleiroLoop').disabled=!ativo;
 }
 async function atualizarIntegracaoLoop(){
  try{
   const d=await requisitarIntegracao();
   if(d.status!=='INTEGRACAO_INTERNA_ENSAIO'||
      !Number.isSafeInteger(d.enfileiradas)||d.financeiroReal!==false)
    throw Error('Resposta de integração inválida.');
   integracaoDisponivel=true;
   $('integracaoQualificadaEstado').textContent=
    'Confirmadas: '+d.confirmadas+
    ' · Compras encaminhadas ao LOOP: '+d.enfileiradas+
    ' · Posições douradas/roxas e mistas: '+d.posicoesEspeciaisEnfileiradas+
    ' · Verdes aguardando posição: '+d.aguardandoPromocao+
    ' · Luzes: '+d.eventosNoCiclo+'/6'+
    ' · Eventos aguardando ciclo: '+d.esperandoSeisEventos+
    ' · Cinzas sem posição: '+d.naoQualificadas+
    ' · Regras especiais pendentes: '+d.regrasEspeciaisPendentes+
    ' · Estornos: '+d.estornadas+
    '';
  }catch(e){
   integracaoDisponivel=false;
   $('integracaoQualificadaEstado').textContent=
    'Integração não liberada: '+e.message;
  }finally{botoesIntegracao();}
 }
 async function executarIntegracaoLoop(acao){
  if(integracaoOcupada||!csrf||!integracaoDisponivel)
   throw Error('Ação administrativa indisponível.');
  integracaoOcupada=true;botoesIntegracao();
  try{
   const d=await requisitarIntegracao({acao});
   if(d.financeiroReal!==false)throw Error('Resposta insegura da integração.');
   await atualizarIntegracaoLoop();
   await atualizarMotorAdministrativo();
   await atualizarCatracaAdmin();
   $('integracaoQualificadaEstado').textContent=
    'Sincronizado: '+(d.novasPosicoes||0)+' posição(ões), '+
    (d.novosEventos||0)+' luz(es) nova(s). '+
    'Filas: '+d.filaA+'/'+d.filaB+
    ' · Eventos: '+d.eventosNoCiclo+'/6.';
  }finally{integracaoOcupada=false;botoesIntegracao();}
 }
 for(const [id,acao] of [
  ['sincronizarComprasLoop','SINCRONIZAR'],
  ['prepararTabuleiroLoop','PREPARAR_TABULEIRO']
 ]){
  $(id).addEventListener('click',()=>{
   void executarIntegracaoLoop(acao).catch(e=>{
    $('integracaoQualificadaEstado').textContent=e.message;
   });
  });
 }
 $('atualizarIntegracaoLoop').addEventListener('click',()=>void atualizarIntegracaoLoop());

 let jornadaDisponivel=false,jornadaOcupada=false;
 function botoesJornada(){
  const liberado=!!csrf&&jornadaDisponivel&&!jornadaOcupada;
  $('pedidoJornadaAdmin').disabled=!liberado;
  $('reprocessarJornadaAdmin').disabled=!liberado||
   !/^[A-Za-z0-9_-]{3,120}$/.test($('pedidoJornadaAdmin').value.trim());
 }
 async function atualizarJornadaAdmin(){
  try{
   const r=await fetch('/api/admin/comercial/jornada',{
    method:'GET',credentials:'same-origin',cache:'no-store'
   });
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(d.erro||'INTEGRACAO_AINDA_NAO_HOMOLOGADA');
   if(d.estado!=='PONTE_OPERACIONAL_ENSAIO'||d.dinheiroReal!==false||
      !Number.isSafeInteger(d.pedidos?.total)||
      !Number.isSafeInteger(d.remessas?.pendentes))
    throw Error('Estado dos distribuidores inválido.');
   jornadaDisponivel=true;
   $('estadoJornadaComercial').textContent=
    'Pedidos no SQLite: '+d.pedidos.total+
    ' · PSP confirmado no ensaio: '+d.pedidos.aprovados+
    ' · Aguardando PSP: '+d.pedidos.aguardando+
    ' · Cancelados: '+d.pedidos.cancelados+
    ' · Remessas preparadas: '+d.remessas.pendentes+
    ' · Exigem revisão: '+d.remessas.revisar+
    ' · Enviadas: '+d.remessas.enviadas+
    ' · Fornecedores e pagamentos reais aguardam homologação.';
  }catch(e){
   jornadaDisponivel=false;
   $('estadoJornadaComercial').textContent=
    'Ponte PSP e distribuidores indisponível: '+e.message;
  }finally{botoesJornada();}
 }
 $('pedidoJornadaAdmin').addEventListener('input',botoesJornada);
 $('atualizarJornadaAdmin').addEventListener('click',
  ()=>void atualizarJornadaAdmin());
 $('reprocessarJornadaAdmin').addEventListener('click',()=>{
  const pedidoId=$('pedidoJornadaAdmin').value.trim();
  if(!csrf||!jornadaDisponivel||jornadaOcupada||
     !/^[A-Za-z0-9_-]{3,120}$/.test(pedidoId))return;
  jornadaOcupada=true;botoesJornada();
  void (async()=>{
   const r=await fetch('/api/admin/comercial/jornada/reprocessar',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Loop-Admin-Csrf':csrf},
    body:JSON.stringify({pedidoId})
   });
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(d.erro||'RECONCILIACAO_INDISPONIVEL');
   if(d.financeiroReal!==false||d.remessasEnviadas!==0||
      !Number.isSafeInteger(d.remessasPreparadas))
    throw Error('Conferência administrativa inconsistente.');
   await atualizarJornadaAdmin();
   $('estadoJornadaComercial').textContent=
    'Pedido '+pedidoId+' · Remessas preparadas: '+d.remessasPreparadas+
    ' · Repetidas sem novo envio: '+d.remessasJaPreparadas+
    ' · Pendentes de revisão: '+d.pendentes.length+
    ' · Nenhum envio ou cobrança efetuado.';
  })().catch(e=>{
   $('estadoJornadaComercial').textContent=e.message;
  }).finally(()=>{jornadaOcupada=false;botoesJornada();});
 });


 async function apiCatraca(body){
  const escrita=body!==undefined;
  const res=await fetch('/api/admin/loop/controle',{
   method:escrita?'POST':'GET',cache:'no-store',credentials:'same-origin',
   headers:escrita?{'Content-Type':'application/json','X-Loop-Admin-Csrf':csrf}:{},
   ...(escrita?{body:JSON.stringify(body)}:{})
  });
  const dados=await res.json().catch(()=>({}));
  if(!res.ok)throw Error(dados.erro||'CATRACA_INDISPONIVEL');
  return dados;
 }
 let rascunhoCatracaSujo=false;
 for(const id of ['modoCatracaAdmin','limiteCatracaAdmin','inicioCatracaAdmin',
  'fimCatracaAdmin','metaCentrosDiaAdmin','metaDataAlvoAdmin'])
  for(const evento of ['input','change'])
   $(id).addEventListener(evento,()=>{rascunhoCatracaSujo=true;});
 function botoesCatraca(){
  const ativo=!!csrf&&!!politicaCatraca&&
   politicaCatraca.politicaOperacionalConfiguravel===true&&!catracaOcupada;
  for(const id of ['modoCatracaAdmin','limiteCatracaAdmin','inicioCatracaAdmin',
   'fimCatracaAdmin','metaCentrosDiaAdmin','metaDataAlvoAdmin',
   'motivoCatracaAdmin','salvarCatracaAdmin'])
   $(id).disabled=!ativo;
  $('pausarCatracaAdmin').disabled=!ativo||politicaCatraca.modo==='PAUSADA';
  $('liberarCatracaAdmin').disabled=!ativo||politicaCatraca.modo==='MANUAL';
  $('girarCatracaAdmin').disabled=!ativo||
   politicaCatraca.habilitadoSomenteEnsaio!==true||!politicaCatraca.podeGirar;
 }
 function atualizarPrevisaoLuzesAdmin(){
  // Prévia local: não depende de cadastro, posição, vendas, saldo nem gravação.
  const texto=$('metaCentrosDiaAdmin').value.trim();
  const abre=$('inicioCatracaAdmin').value;
  const fecha=$('fimCatracaAdmin').value;
  const saida=$('previsaoLuzesAdmin');
  const transformar=h=>/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(h)?
   Number(h.slice(0,2))*60+Number(h.slice(3)):null;
  const a=transformar(abre),b=transformar(fecha);
  if(a===null||b===null){
   saida.textContent='Preencha o horário de início e fim para ver a previsão antes de salvar.';
   return false;
  }
  if(texto===''||texto==='0'){
   saida.textContent='Informe o número de pessoas contempladas no dia para ver o intervalo automaticamente, antes de salvar.';
   return texto==='0';
  }
  if(!/^[1-9][0-9]*$/.test(texto)||!Number.isSafeInteger(Number(texto))||
     Number(texto)>1000000){
   saida.textContent='Informe uma quantidade inteira válida de 1 a 1.000.000.';
   return false;
  }
  const n=Number(texto);
  const minutos=((b-a+1440)%1440)||1440;
  const duracao=Math.floor(minutos/60)+'h'+
   (minutos%60?String(minutos%60).padStart(2,'0'):'');
  const segundos=Math.max(1,Math.round(minutos*60/(n*6)));
  const porCentro=Math.max(1,Math.round(minutos*60/n));
  const tempo=seg=>seg>=3600?
   Math.floor(seg/3600)+'h '+Math.floor(seg%3600/60)+'min'+
   (seg%60?' '+(seg%60)+'s':''):
   Math.floor(seg/60)+'min'+(seg%60?' '+(seg%60)+'s':'');
  saida.textContent='PRÉVIA ANTES DE SALVAR · '+n+
   ' pessoa(s) contemplada(s) por dia · Horário '+abre+' às '+fecha+
   ' ('+duracao+') · '+(n*6)+' luzes (6 por pessoa) · '+
   'Intervalo médio: '+tempo(segundos)+' por luz · '+
   tempo(porCentro)+' por pessoa. Esta é apenas uma previsão; não realiza giro nem pagamento.';
  return true;
 }
 for(const id of ['metaCentrosDiaAdmin','inicioCatracaAdmin','fimCatracaAdmin']){
  $(id).addEventListener('input',atualizarPrevisaoLuzesAdmin);
  $(id).addEventListener('change',atualizarPrevisaoLuzesAdmin);
 }
 async function atualizarCatracaAdmin({forcar=false}={}){
  try{
   const d=await apiCatraca();
   if(!Number.isSafeInteger(d.revisao)||
      !['PAUSADA','MANUAL','AUTOMATICA'].includes(d.modo)||
      d.financeiroReal!==false)throw Error('Estado administrativo inválido.');
   if(forcar||!rascunhoCatracaSujo){
   politicaCatraca=d;
   $('modoCatracaAdmin').value=d.modo;
   // Base legada sem agenda salva: sugerir 09–18 apenas na tela, sem
   // alterar a política real até o operador pressionar Salvar.
   const semHorarioConfigurado=d.revisao===1&&
    d.janelaInicio==='00:00'&&d.janelaFim==='00:00';
   $('inicioCatracaAdmin').value=semHorarioConfigurado?'09:00':d.janelaInicio;
   $('fimCatracaAdmin').value=semHorarioConfigurado?'18:00':d.janelaFim;
   $('limiteCatracaAdmin').value=d.limiteDiario===null?'':String(d.limiteDiario);
   $('metaCentrosDiaAdmin').value=String(d.metaCentrosDia||0);
   $('metaDataAlvoAdmin').value=d.metaDataAlvo||'';
   rascunhoCatracaSujo=false;
   }
   atualizarPrevisaoLuzesAdmin();
   $('estadoCatracaAdmin').textContent='Modo: '+d.modo+
    ' · Horário: '+d.horaLocal+' · Giros hoje: '+d.girosHoje+
    (d.limiteDiario===null?' (livre)':' / '+d.limiteDiario)+
    ' · Meta: '+(d.metaCentrosDia||0)+' centros, '+(d.luzesPlanejadas||0)+' luzes'+
    (d.caixaConciliadoParaMeta?' · Caixa segregado comprovado':
     ' · Sem reserva bancária comprovada para esta meta')+
    ' · Eventos: '+d.eventosNoCiclo+'/6 · Filas: '+d.filaA+'/'+d.filaB+
    (d.habilitadoSomenteEnsaio?' · Motor conectado em ensaio':
     ' · Comandos aguardando homologação produtiva');
  }catch(e){
   politicaCatraca=null;
   $('estadoCatracaAdmin').textContent='Controle indisponível: '+e.message;
  }finally{botoesCatraca();}
 }
 function configurarCatraca(modo){
  if(!politicaCatraca)throw Error('Atualize a catraca.');
  const raw=$('limiteCatracaAdmin').value.trim();
  if(raw!==''&&(!/^[1-9]\d*$/.test(raw)||Number(raw)>1000000))
   throw Error('Limite diário inválido.');
  if(!atualizarPrevisaoLuzesAdmin())throw Error('Meta ou horário inválido.');
  const meta=$('metaCentrosDiaAdmin').value.trim();
  if(!/^\d+$/.test(meta)||Number(meta)>1000000)
   throw Error('Meta diária inválida.');
  return {acao:'CONFIGURAR',modo,janelaInicio:$('inicioCatracaAdmin').value,
   janelaFim:$('fimCatracaAdmin').value,
   limiteDiario:raw===''?null:Number(raw),
   metaCentrosDia:Number(meta),
   metaDataAlvo:$('metaDataAlvoAdmin').value||null,
   revisaoEsperada:politicaCatraca.revisao,
   motivo:$('motivoCatracaAdmin').value.trim()||'AJUSTE_OPERACIONAL'};
 }
 async function alterarCatraca(body){
  if(!csrf||catracaOcupada)throw Error('Comando indisponível.');
  catracaOcupada=true;botoesCatraca();
  $('estadoCatracaAdmin').textContent=body.acao==='GIRAR'?
   'Enviando comando…':'Salvando programação…';
  try{
   const resultado=await apiCatraca(body);
   await atualizarCatracaAdmin({forcar:true});await atualizarMotorAdministrativo();
   if(body.acao==='CONFIGURAR'&&(!politicaCatraca||
      ['modo','janelaInicio','janelaFim','limiteDiario','metaCentrosDia','metaDataAlvo']
       .some(k=>(politicaCatraca[k]??null)!==(body[k]??null))))
    throw Error('Programação não confirmada na leitura do servidor.');
   $('estadoCatracaAdmin').textContent=body.acao==='GIRAR'?
    (resultado.girou?'Giro efetuado no mesmo motor.':
     'Giro não efetuado: '+resultado.motivo):
    (politicaCatraca?.habilitadoSomenteEnsaio?
     'Política salva e aplicada ao motor de ensaio.':
     'Política administrativa salva. Giro produtivo ainda bloqueado.');
  }finally{catracaOcupada=false;botoesCatraca();}
 }
 for(const [id,acao] of [
  ['salvarCatracaAdmin',()=>configurarCatraca($('modoCatracaAdmin').value)],
  ['pausarCatracaAdmin',()=>configurarCatraca('PAUSADA')],
  ['liberarCatracaAdmin',()=>configurarCatraca('MANUAL')],
  ['girarCatracaAdmin',()=>({acao:'GIRAR'})]
 ]){
  $(id).addEventListener('click',()=>{
   try{void alterarCatraca(acao()).catch(e=>{
    $('estadoCatracaAdmin').textContent=e.message;
   });}catch(e){$('estadoCatracaAdmin').textContent=e.message;}
  });
 }
 $('atualizarCatracaAdmin').addEventListener('click',()=>void atualizarCatracaAdmin({forcar:true}));
 async function atualizarMotorAdministrativo(){
  const area=$('loopAdminEstado');
  try{
   const r=await fetch('/api/admin/loop/estado',{
    credentials:'same-origin',cache:'no-store'
   });
   if(!r.ok)throw Error('Sem leitura do motor.');
   const m=await r.json();
   if(m.fonte!=='IDENTIDADE_E_MOTOR_MESMO_SQLITE'||
      m.financeiroReal!==false)throw Error('Estado inválido.');
   area.textContent='Fila A: '+m.filaA+' · Fila B: '+m.filaB+
    ' · Eventos: '+m.tabuleiro.eventosNoCiclo+'/6'+
    ' · Giros: '+m.catraca.giros+
    ' · Pedidos comerciais pendentes: '+
    (m.eventosComerciais?.aguardandoConciliacao??0)+
    ' · Operação financeira não habilitada.';
  }catch{
   area.textContent='Motor interno indisponível. Sem giro financeiro liberado.';
  }
 }
 // Bancada operacional isolada foi movida do Escritório para a CENTRAL.
 // Uma operação desta bancada não grava compra, cliente, Pix nem saldo.
 let tipoEntradaCatraca=null;
 async function consultarBancadaCentral(){
  const painel=$('centralTestesOperacionais');
  if(!painel||!csrf)return;
  try{
   const r=await fetch('/api/admin/loop/testes-modulos',{
    credentials:'same-origin',cache:'no-store'
   });
   if(!r.ok)throw Error('BANCADA_INDISPONIVEL');
   const d=await r.json();
   if(d.fonte!=='MOTOR_LOOP_ISOLADO_COM_SNAPSHOTS_SQLITE'||
      !Array.isArray(d.catraca?.filaA)||
      !Array.isArray(d.catraca?.filaB)||
      !Array.isArray(d.fila?.filaA)||
      !Array.isArray(d.fila?.filaB))
    throw Error('BANCADA_FONTE_INVALIDA');
   const c=d.catraca,x=d.fila;
   tipoEntradaCatraca=c.financeiro?.origem==='RECEBIMENTOS_FICTICIOS_SQLITE'&&c.financeiro.financeiroReal===false?
    'CATRACA_PDF_PAGO':'CATRACA_ENTRAR';
   const botaoEntrada=$('adminTesteFormCatracaFila')?.querySelector('button[type="submit"]');
   if(botaoEntrada)botaoEntrada.textContent=tipoEntradaCatraca==='CATRACA_PDF_PAGO'?
    'Registrar PDF pago fictício · R$ 250':'Adicionar à fila conectada';
   $('adminTesteEstadoCatraca').textContent=
    'Catraca: '+(c.catracaAtiva?'ATIVA':'PARADA')+
    ' · Porteira '+(c.porteiraAberta?'ABERTA':'FECHADA')+
    ' · Eventos '+c.tabuleiro.eventosNoCiclo+'/6'+
    ' · Ciclos '+c.tabuleiro.centrosConcluidos+
    ' · Giros '+c.tabuleiro.giros+
    ' · Fila A '+c.filaA.length+' · Fila B '+c.filaB.length;
   $('adminTesteEstadoFila').textContent=
    'Porteira da fila: '+(x.porteiraAberta?'ABERTA':'FECHADA')+
    ' · Fila A '+x.filaA.length+' · Fila B '+x.filaB.length+
    ' · Giros de teste '+x.tabuleiro.giros;
  }catch(e){tipoEntradaCatraca=null;$('adminTesteMensagem').textContent=
   'Leitura da bancada indisponível: '+e.message;}
 }
 async function acionarBancadaCentral(acao,extra={}){
  const estado=$('adminTesteMensagem');
  if(!csrf){estado.textContent='Sessão administrativa não validada.';return;}
  estado.textContent='Conferindo comando '+acao+'…';
  try{
   const r=await fetch('/api/admin/loop/testes-modulos',{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Loop-Admin-Csrf':csrf},
    body:JSON.stringify({acao,idOperacao:crypto.randomUUID(),...extra})
   });
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(d.erro||'COMANDO_NAO_CONFIRMADO');
   estado.textContent='Comando '+acao+' confirmado na bancada isolada.'+
    (Number.isSafeInteger(d.posicaoId)?' Posição #'+d.posicaoId:'');
   await consultarBancadaCentral();
  }catch(e){estado.textContent='Comando não efetuado: '+e.message;}
 }
 for(const [id,acao] of [
  ['adminTesteCarregarCatraca','CATRACA_CARREGAR'],
  ['adminTesteIniciarCatraca','CATRACA_INICIAR'],
  ['adminTestePausarCatraca','CATRACA_PAUSAR'],
  ['adminTestePulsoCatraca','CATRACA_PULSO'],
  ['adminTesteReiniciarCatraca','CATRACA_REINICIAR'],
  ['adminTesteAbrirPorteiraCatraca','CATRACA_ABRIR_PORTEIRA'],
  ['adminTesteFecharPorteiraCatraca','CATRACA_FECHAR_PORTEIRA'],
  ['adminTesteAbrirPorteira','FILA_ABRIR_PORTEIRA'],
  ['adminTesteFecharPorteira','FILA_FECHAR_PORTEIRA'],
  ['adminTestePreencherFila','FILA_PREENCHER_TABULEIRO'],
  ['adminTesteReiniciarFila','FILA_REINICIAR']])
  $(id)?.addEventListener('click',()=>void acionarBancadaCentral(acao));
 for(const [id,tipo] of [
  ['adminTesteVerCatraca','Catraca'],
  ['adminTesteVerFilas','Fila']])
  $(id)?.addEventListener('click',()=>{
   $('adminTesteMensagem').textContent='Visão da '+tipo+
    ' atualizada na Central, sem trocar o motor real.';
   void consultarBancadaCentral();
   $(tipo==='Catraca'?'adminTesteEstadoCatraca':'adminTesteEstadoFila')
    ?.scrollIntoView({behavior:'smooth',block:'center'});
  });
 $('adminTesteFormCatracaFila')?.addEventListener('submit',e=>{
  e.preventDefault();
  if(!tipoEntradaCatraca){$('adminTesteMensagem').textContent='Consulte o estado da conferência antes de registrar.';return;}
  void acionarBancadaCentral(tipoEntradaCatraca,{
   nome:$('adminTesteNomeCatraca').value.trim()
  });
 });
 $('adminTesteVincularTitular')?.addEventListener('click',()=>{
  const posicaoId=Number($('adminTestePosicaoCatraca').value);
  const nome=$('adminTesteNickTitular').value.trim();
  if(!Number.isSafeInteger(posicaoId)||posicaoId<1||!/^[A-Za-z]{1,12}$/.test(nome)){
   $('adminTesteMensagem').textContent='Informe o número da posição e o nick exato da conta.';return;
  }
  void acionarBancadaCentral('CATRACA_VINCULAR_TITULAR',{posicaoId,nome});
 });
 $('adminTesteFormFila')?.addEventListener('submit',e=>{
  e.preventDefault();
  void acionarBancadaCentral('FILA_ENTRAR',{
   nome:$('adminTesteNomeFila').value.trim()
  });
 });
 for(const [id,acao,entrada] of [
  ['adminTestePromoverCatracaFila','CATRACA_PROMOVER','adminTestePosicaoCatraca'],
  ['adminTestePromoverFila','FILA_PROMOVER','adminTestePosicaoPromover']])
  $(id)?.addEventListener('click',()=>{
   const posicaoId=Number($(entrada).value);
   if(!Number.isSafeInteger(posicaoId)||posicaoId<1){
    $('adminTesteMensagem').textContent='Informe posição válida.';return;
   }
   void acionarBancadaCentral(acao,{posicaoId});
  });
 $('atualizarLoopAdmin').addEventListener('click',()=>void atualizarMotorAdministrativo());
 async function pedirFornecedorUniversal(caminho,{method='GET',body}={}){
  const resp=await fetch('/api/admin/catalogo-midia/fornecedores/universais'+caminho,{
   method,credentials:'same-origin',cache:'no-store',
   headers:{...(body?{'Content-Type':'application/json',
    'X-Loop-Admin-Csrf':csrf}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  });
  const d=await resp.json().catch(()=>({}));
  if(!resp.ok)throw Error(d.erro||('HTTP_'+resp.status));
  return d;
 }
 async function atualizarFornecedoresUniversais(){
  const area=$('listaFornecedoresUniversais');
  if(!area)return;
  area.textContent='Consultando fornecedores e integrações...';
  try{
   const d=await pedirFornecedorUniversal('');
   area.replaceChildren();
   const itens=[
    ...d.fornecedoresManuais.map(x=>({nome:x.nome,estado:'Cadastro manual/CSV',
     detalhe:x.produtos+' produto(s) · API desconectada'})),
    ...d.integracoes.map(x=>({nome:x.nome,estado:x.estado,
     detalhe:'Sandbox · catálogo '+(x.apiHomologada?'homologado':'não homologado')+
      ' · checkout real '+(x.checkoutReal?'liberado':'bloqueado')+
      ' · credencial '+(x.credencialConfigurada?'referenciada':'ausente')+
      ' · pedidos pendentes '+x.pedidosPendentes+
      ' · falhas 24h '+x.falhasUltimas24h+
      ' · última sincronização '+(x.ultimaSincronizacao?
       new Date(x.ultimaSincronizacao.ocorridoEm).toLocaleString('pt-BR'):
       'não realizada'),
     id:x.fornecedorId}))
   ];
   if(!itens.length){area.textContent='Nenhum fornecedor conectado por API. Cadastros manuais e CSV permanecem independentes.';return;}
   for(const item of itens){
    const bloco=document.createElement('div');bloco.className='produto-admin-item';
    const info=document.createElement('div');
    const titulo=document.createElement('strong');titulo.textContent=item.nome;
    const detalhe=document.createElement('small');detalhe.textContent=item.estado+' · '+item.detalhe;
    info.append(titulo,detalhe);bloco.append(info);
    if(item.id){
     for(const [acao,rotulo] of [['conexao','Validar Sandbox'],['catalogo','Sincronizar catálogo']]){
      const b=document.createElement('button');b.type='button';b.textContent=rotulo;
      b.dataset.fornecedorId=item.id;b.dataset.fornecedorAcao=acao;bloco.append(b);
     }
    }
    area.append(bloco);
   }
  }catch(e){area.textContent='Situação indisponível: '+e.message;}
 }
 $('formFornecedorUniversal')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const estado=$('estadoFornecedoresUniversais');
  if(!csrf){estado.textContent='Sessão administrativa não validada.';return;}
  estado.textContent='Salvando referência Sandbox...';
  try{
   const d=await pedirFornecedorUniversal('',{method:'POST',body:{
    fornecedorId:$('fornecedorUniversalId').value.trim(),
    nome:$('fornecedorUniversalNome').value.trim(),
    adaptadorId:$('fornecedorAdaptadorId').value.trim(),
    referenciaCredencial:$('fornecedorCredencialRef').value.trim(),
    automatico:$('fornecedorSyncAutomatico').checked
   }});
   estado.textContent='Configuração '+d.fornecedorId+' salva. O valor secreto não foi enviado nem gravado.';
   e.currentTarget.reset();await atualizarFornecedoresUniversais();
  }catch(err){estado.textContent='Configuração não salva: '+err.message;}
 });
 $('listaFornecedoresUniversais')?.addEventListener('click',async e=>{
  const botao=e.target.closest('button[data-fornecedor-acao]');
  if(!botao)return;
  const area=$('estadoFornecedoresUniversais');
  botao.disabled=true;area.textContent='Executando operação Sandbox...';
  try{
   const id=encodeURIComponent(botao.dataset.fornecedorId);
   const d=await pedirFornecedorUniversal('/'+id+'/'+botao.dataset.fornecedorAcao,
    {method:'POST',body:{}});
   area.textContent=botao.dataset.fornecedorAcao==='conexao'?
    'Conexão comprovada no Sandbox; nenhum fornecedor real homologado.':
    'Catálogo Sandbox sincronizado ('+d.produtos+' item(ns)); permanece em rascunho e não vendável.';
   await atualizarFornecedoresUniversais();
  }catch(err){area.textContent='Operação não executada: '+err.message;}
  finally{botao.disabled=false;}
 });
 (async()=>{
  try{
   const dados=await pedir('/sessao');
   if(dados.area!=='ADMIN_COMERCIAL'||
      typeof dados.csrfToken!=='string'||
      !/^[A-Za-z0-9_-]{24,256}$/.test(dados.csrfToken))
    throw Error('Não foi possível validar a sessão do administrador.');
   csrf=dados.csrfToken;
   await consultarBancadaCentral();
   await atualizar();
   await atualizarManutencao();
   await consultarAuditoria();
   await atualizarMotorAdministrativo();
   await atualizarCatracaAdmin();
   await atualizarIntegracaoLoop();
   await atualizarJornadaAdmin();
   await atualizarReservasVencidas();
  }catch(e){travar(true);status(e.message);}
 })();
})();