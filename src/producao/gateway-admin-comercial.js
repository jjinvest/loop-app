'use strict';
const express=require('express');
const {createHash}=require('node:crypto');
const {chaveTitularConferencia}=require('./bancada-modulos-loop-sqlite');
const {validar:validarFotoOperador}=require('../domain/akitemm-midia-avaliacoes-demo');
const {COOKIE_ADMIN}=require('./sessao-admin-comercial-sqlite');
const {OperacaoCatracaAdminSQLite}=require('./operacao-catraca-admin-sqlite');
const {projetarAgendaTabuleiroCompartilhada}=
 require('./projecao-agenda-tabuleiro-compartilhada');
const {diagnosticarCadeiaPedidosFilas}=
 require('./diagnostico-cadeia-pedidos-filas');
const {analisarQualificacaoPedidosReal}=
 require('./avaliador-qualificacao-pedidos-real');
const {montarAdminComercialAprovado}=
 require('./interface-admin-comercial-aprovada');
const {montarRotasCatalogoMidiaOperador}=
 require('./rotas-catalogo-midia-operador');
const {montarRotasFornecedoresUniversais}=
 require('./rotas-fornecedores-universais');
const {BannersLojaAkitemmRealSQLite}=
 require('./banners-loja-akitemm-real-sqlite');
const {consultarCofresOperador}=
 require('./cofres-operador-readonly');
const {DouradasOperadorSQLite}=require('./douradas-operador-sqlite');
const {ClassificacaoComercialLoopSQLite}=
 require('./classificacao-comercial-loop-sqlite');
const {criarRelatorioClientesProdutosOperador}=
 require('./relatorio-clientes-produtos-operador');
function erro(c){const e=new Error(c);e.codigo=c;throw e;}
function montarGatewayAdminComercial(app,{
 sessoes,controle,catalogo,auditoria=null,manutencao=null,
 catalogoMidia=null,posicoesVitrine=null,anunciosManuais=null,
 contas=null,atendimento=null,
 entregaLocal=null,
 pedidosComerciais=null,
 motorLoop=null,operacaoCatraca=null,consultarSaldosCofres=null,
 integradorComercialEnsaio=null,jornadaComercialEnsaio=null,
 recuperacaoReservas=null,classificacaoLoop=null,bancadaOperacional=null,
 governancaRegulamento=null,origemHttps
}={}){
 if(typeof sessoes?.autenticar!=='function'||
    typeof sessoes?.sessao!=='function'||
    typeof sessoes?.sair!=='function'||
    !controle||!catalogo||typeof origemHttps!=='string'||
    (auditoria!==null&&typeof auditoria.verificar!=='function')||
    (consultarSaldosCofres!==null&&(
     typeof consultarSaldosCofres?.consultarSaldosConciliados!=='function'||
     typeof consultarSaldosCofres?.comprovarSaldo!=='function'))||
    (process.env.NODE_ENV==='production'&&
     (auditoria===null||manutencao===null)))
  erro('ADMIN_REAL_SEM_CUSTODIA');
 // A classificação da vitrine acompanha o catálogo no mesmo SQLite. Não
 // criar regra para produto algum: sem linha explícita, a publicação segue
 // bloqueada até o operador escolher e salvar uma classificação.
 const classificacaoProdutos=classificacaoLoop||(
  catalogo?.db?new ClassificacaoComercialLoopSQLite({
   banco:catalogo.db,auditoria,manutencao,somenteCatalogo:true
  }):null);
 if(classificacaoProdutos&&catalogo?.db&&
    classificacaoProdutos.db!==catalogo.db)
  erro('CLASSIFICACAO_ADMIN_BANCO_DIVERGENTE');
 let origem;
 try{
  const u=new URL(origemHttps);
  if(u.protocol!=='https:'||u.pathname!=='/'||u.search||u.hash)
   erro('ADMIN_REAL_ORIGEM_INVALIDA');
  origem=u.origin;
 }catch{erro('ADMIN_REAL_ORIGEM_INVALIDA');}
 const catraca=motorLoop===null?null:(operacaoCatraca||
  new OperacaoCatracaAdminSQLite({banco:motorLoop.banco,motor:motorLoop}));
 if(catraca&&catraca.motor!==motorLoop)erro('CATRACA_ADMIN_NAO_E_O_MESMO_MOTOR');
 if(integradorComercialEnsaio!==null&&(
   integradorComercialEnsaio.motor!==motorLoop||
   integradorComercialEnsaio.db!==motorLoop?.banco))
  erro('INTEGRACAO_ADMIN_NAO_E_O_MESMO_MOTOR');
 if(governancaRegulamento!==null&&(
   process.env.NODE_ENV==='production'||
   governancaRegulamento.db!==contas?.banco||
   (motorLoop!==null&&governancaRegulamento.db!==motorLoop.banco)||
   auditoria?.db!==governancaRegulamento.db||
   typeof governancaRegulamento.registrarCriterios!=='function'||
   typeof governancaRegulamento.registrarPoliticaPrivacidade!=='function'||
   typeof governancaRegulamento.registrarEvidenciaOrigem!=='function'||
   typeof governancaRegulamento.registrarRevisaoExterna!=='function'||
   typeof governancaRegulamento.registrarObrigacaoConstituida!=='function'||
   typeof governancaRegulamento.prontidao!=='function'||
   typeof governancaRegulamento.verificar!=='function'||
   typeof governancaRegulamento.consultarCriterios!=='function'||
   typeof governancaRegulamento.consultarPoliticaPrivacidade!=='function'||
   typeof governancaRegulamento.evidenciasOrigem!=='function'||
   typeof governancaRegulamento.revisoesExternas!=='function'||
   typeof governancaRegulamento.obrigacoes!=='function'))
  erro('ADMIN_GOVERNANCA_REGULAMENTO_BANCO_DIVERGENTE');
 if(jornadaComercialEnsaio!==null&&(
   process.env.NODE_ENV==='production'||
   jornadaComercialEnsaio.db!==motorLoop?.banco||
   jornadaComercialEnsaio.integracao!==integradorComercialEnsaio||
   typeof jornadaComercialEnsaio.consultarStatus!=='function'||
   typeof jornadaComercialEnsaio.reprocessarRemessas!=='function'))
  erro('JORNADA_ADMIN_NAO_E_O_MESMO_MOTOR_DE_ENSAIO');
 if(recuperacaoReservas!==null&&(
   recuperacaoReservas.db!==motorLoop?.banco||
   typeof recuperacaoReservas.consultar!=='function'||
   typeof recuperacaoReservas.reconsultarVencidas!=='function'))
  erro('ADMIN_RECUPERACAO_RESERVAS_MOTOR_DIVERGENTE');
 // Relatorios do operador apenas sobre o mesmo banco e a leitura comercial
 // ja autorizada. Nao instanciam checkout nem manipulam posicoes.
 const douradas=motorLoop?new DouradasOperadorSQLite({motor:motorLoop}):null;
 const relatorioComercial=contas&&motorLoop&&
  contas.banco===motorLoop.banco?
  criarRelatorioClientesProdutosOperador({banco:contas.banco}):null;
 const cookieValor=req=>{
  const raw=req.get('cookie')||'';
  if(raw.length>4096)return null;
  const encontrados=raw.split(';').map(x=>x.trim())
   .filter(x=>x.startsWith(COOKIE_ADMIN+'='));
  if(encontrados.length!==1)return null;
  const valor=encontrados[0].slice(COOKIE_ADMIN.length+1);
  return /^[a-f0-9]{64}$/.test(valor)?valor:null;
 };
 const cookie=(token,apagar=false)=>[
  COOKIE_ADMIN+'='+token,'HttpOnly','Secure','SameSite=Strict',
  'Path=/','Max-Age='+(apagar?'0':'7200')
 ].join('; ');
 const proteger=(req,res,next)=>{
  const token=cookieValor(req),sessao=sessoes.sessao(token);
  if(!sessao){
   if(req.method==='GET'&&req.path==='/administrador')
    return res.redirect(303,'/administrador/entrar');
   return res.status(401).json({erro:'OPERADOR_NAO_AUTENTICADO'});
  }
  req.operador=sessao;req.tokenOperador=token;
  next();
 };
 // A loja e o Escritorio consultam a MESMA sessao de operador real.
 // Nunca promove a sessao do cliente a privilegio administrativo.
 app.get('/api/operador/estado',(req,res)=>{
  res.set('Cache-Control','no-store');
  return res.json({operador:Boolean(sessoes.sessao(cookieValor(req)))});
 });
 // Entrada única: o login do escritório usa a mesma sessão administrativa
 // que /administrador/entrar; nunca cria operador numa conta de cliente.
 app.post('/api/operador/entrar',(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('origin')!==origem)
   return res.status(403).json({erro:'ORIGEM_ADMIN_INVALIDA'});
  if(!req.is('application/json')||
     !req.body||Array.isArray(req.body)||
     Object.keys(req.body).sort().join(',')!=='nick,senha'||
     typeof req.body.nick!=='string'||
     req.body.nick!=='OPERADOR'||
     typeof req.body.senha!=='string')
   return res.status(400).json({erro:'CAMPOS_OPERADOR_INVALIDOS'});
  try{
   const sessao=sessoes.autenticar(req.body.senha);
   res.set('Set-Cookie',cookie(sessao.token));
   return res.json({operador:true});
  }catch(e){
   const bloqueado=e.codigo==='LOGIN_ADMIN_TEMPORARIAMENTE_BLOQUEADO';
   return res.status(bloqueado?429:401).json({
    erro:bloqueado?'LOGIN_ADMIN_TEMPORARIAMENTE_BLOQUEADO':
     'CREDENCIAIS_INVALIDAS'
   });
  }
 });
 // O cliente encerra sessão de operador de forma idempotente durante login
 // e logout. Exigir origem para impedir logout CSRF em navegador externo.
 app.post('/api/operador/sair',(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('origin')!==origem)
   return res.status(403).json({erro:'ORIGEM_ADMIN_INVALIDA'});
  const token=cookieValor(req);
  if(token&&sessoes.sessao(token))sessoes.sair(token);
  res.set('Set-Cookie',cookie('',true));
  return res.json({operador:false});
 });
 const validarCsrf=(req,res,next)=>{
  if(req.get('origin')!==origem||
     typeof req.operador?.csrf!=='string'||
     req.get('x-loop-admin-csrf')!==req.operador.csrf)
   return res.status(403).json({erro:'CSRF_ADMIN_INVALIDO'});
  next();
 };

 // Quatro banners da AKITEMM no SQLite REAL. O público lê apenas fotos
 // publicadas; gravação, ordenação e enquadramento exigem operador+CSRF.
 if(motorLoop?.banco){
  const banners=new BannersLojaAkitemmRealSQLite({banco:motorLoop.banco});
  const slot=req=>/^[1-9][0-9]{0,3}$/.test(req.params.slot||'')?
   Number(req.params.slot):null;
  const responderErro=(res,e)=>{
   const codigo=e?.codigo||'BANNER_LOJA_INDISPONIVEL';
   return res.status(codigo.includes('CONFLITO')?409:
    codigo.includes('SEM_IMAGEM')?404:
    codigo.includes('INVALID')?400:503).json({erro:codigo});
  };
  app.get('/api/loja/banners',(_req,res)=>{
   try{return res.set('Cache-Control','no-store').json(banners.listar());}
   catch{return res.status(503).json({erro:'BANNER_LOJA_INDISPONIVEL'});}
  });
  app.get('/api/loja/banners/:slot/imagem',(req,res)=>{
   if(slot(req)===null)return res.status(404).end();
   try{
    const f=banners.imagem(slot(req));
    return res.set('Cache-Control','no-store')
     .set('X-Content-Type-Options','nosniff').type(f.mime).send(f.bytes);
   }catch{return res.status(404).end();}
  });
  app.get('/api/loja/banners/:slot/foto/:posicao',(req,res)=>{
   const n=slot(req),pos=Number(req.params.posicao);
   if(n===null||![1,2,3].includes(pos))return res.status(404).end();
   try{
    const img=pos===1?banners.imagem(n):
     banners.imagemMosaico({slot:n,posicao:pos});
    return res.set('Cache-Control','no-store')
     .set('X-Content-Type-Options','nosniff').type(img.mime).send(img.bytes);
   }catch(e){return responderErro(res,e);}
  });
  app.post('/api/admin/akitemm/banners/:slot/layout',
   proteger,validarCsrf,(req,res)=>{
    if(slot(req)===null)return res.status(404).end();
    if(!req.is('application/json')||!req.body||
       Object.keys(req.body).sort().join(',')!=='colunas,modo,revisaoEsperada')
     return res.status(400).json({erro:'BANNER_MOSAICO_CAMPOS_INVALIDOS'});
    try{return res.json(banners.configurarMosaico({
     slot:slot(req),colunas:req.body.colunas,modo:req.body.modo,
     revisaoEsperada:req.body.revisaoEsperada
    }));}catch(e){return responderErro(res,e);}
   });
  app.put('/api/admin/akitemm/banners/:slot/foto/:posicao',
   proteger,validarCsrf,express.raw({
    type:['image/jpeg','image/png','image/webp'],limit:'4mb',inflate:false
   }),(req,res)=>{
    const n=slot(req),pos=Number(req.params.posicao);
    if(n===null||![2,3].includes(pos))return res.status(404).end();
    try{return res.json(banners.salvarFotoMosaico({
     slot:n,posicao:pos,bytes:req.body,
     mime:req.get('content-type')?.split(';')[0],
     revisaoEsperada:Number(req.get('x-banner-revisao-esperada'))
    }));}catch(e){return responderErro(res,e);}
   });
  app.delete('/api/admin/akitemm/banners/:slot/foto/:posicao',
   proteger,validarCsrf,(req,res)=>{
    const n=slot(req),pos=Number(req.params.posicao);
    if(n===null||![2,3].includes(pos))return res.status(404).end();
    try{return res.json(banners.removerFotoMosaico({
     slot:n,posicao:pos,
     revisaoEsperada:Number(req.get('x-banner-revisao-esperada'))
    }));}catch(e){return responderErro(res,e);}
   });
  const corpoBanner=express.raw({
   type:['image/jpeg','image/png','image/webp'],limit:'4mb',inflate:false
  });
  app.post('/api/admin/akitemm/banners/adicionar',proteger,validarCsrf,
   (req,res)=>{
    try{return res.set('Cache-Control','no-store').json(banners.adicionar());}
    catch(e){return responderErro(res,e);}
   });
    app.put('/api/admin/akitemm/banners/:slot/imagem',
   proteger,validarCsrf,corpoBanner,(req,res)=>{
    if(slot(req)===null)return res.status(404).json({erro:'BANNER_LOJA_SLOT_INVALIDO'});
    if(!['image/jpeg','image/png','image/webp'].includes(req.get('content-type')))
     return res.status(415).json({erro:'BANNER_LOJA_TIPO_INVALIDO'});
    try{return res.set('Cache-Control','no-store').json(banners.salvar({
     slot:slot(req),mime:req.get('content-type'),bytes:req.body,
     revisaoEsperada:Number(req.get('x-banner-revisao-esperada')),
     enquadramento:req.get('x-banner-enquadramento')||'PREENCHER'
    }));}
    catch(e){return responderErro(res,e);}
   });
  app.delete('/api/admin/akitemm/banners/:slot/imagem',
   proteger,validarCsrf,(req,res)=>{
    if(slot(req)===null)return res.status(404).json({erro:'BANNER_LOJA_SLOT_INVALIDO'});
    try{return res.set('Cache-Control','no-store').json(banners.remover({
     slot:slot(req),
     revisaoEsperada:Number(req.get('x-banner-revisao-esperada'))
    }));}
    catch(e){return responderErro(res,e);}
   });
  app.post('/api/admin/akitemm/banners/:slot/enquadramento',
   proteger,validarCsrf,(req,res)=>{
    if(slot(req)===null||!req.is('application/json')||!req.body||
       Array.isArray(req.body)||Object.keys(req.body).sort().join(',')!==
       'enquadramento,revisaoEsperada')
     return res.status(400).json({erro:'BANNER_LOJA_CAMPOS_INVALIDOS'});
    try{return res.set('Cache-Control','no-store').json(banners.enquadrar({
     slot:slot(req),...req.body
    }));}
    catch(e){return responderErro(res,e);}
   });
  app.post('/api/admin/akitemm/banners/trocar',
   proteger,validarCsrf,(req,res)=>{
    if(!req.is('application/json')||!req.body||Array.isArray(req.body)||
       Object.keys(req.body).sort().join(',')!==
       'destino,origem,revisaoDestino,revisaoOrigem')
     return res.status(400).json({erro:'BANNER_LOJA_CAMPOS_INVALIDOS'});
    try{return res.set('Cache-Control','no-store').json(banners.trocar(req.body));}
    catch(e){return responderErro(res,e);}
   });
 }

 // Caixa de entrada do atendimento AKITEMM, independente de marketplaces.
 if(atendimento){
  app.get('/api/admin/akitemm/atendimentos',proteger,(_req,res)=>{
   try{return res.json({atendimentos:atendimento.pendentes()});}
   catch{return res.status(503).json({
    erro:'ATENDIMENTO_OPERADOR_INDISPONIVEL'
   });}
  });
  app.post('/api/admin/akitemm/atendimentos/:protocolo/responder',
   proteger,validarCsrf,(req,res)=>{
    if(!req.is('application/json')||!req.body||
       Array.isArray(req.body)||Object.keys(req.body).join(',')!=='resposta')
     return res.status(400).json({erro:'ATENDIMENTO_RESPOSTA_INVALIDA'});
    try{return res.json(atendimento.responder({
     protocolo:req.params.protocolo,resposta:req.body.resposta
    }));}
    catch(e){
     const cod=e.codigo||'ATENDIMENTO_RESPOSTA_INDISPONIVEL';
     return res.status(cod==='ATENDIMENTO_NAO_ENCONTRADO'?404:
      cod==='ATENDIMENTO_JA_RESPONDIDO'?409:
      cod.includes('INVALID')?400:503).json({erro:cod});
    }
   });
 }
 // Gestao de cadastro: somente o operador autenticado pode consultar.
 // Pesquisa sensivel usa POST com CSRF para evitar nome/telefone/CPF na URL.
 if(contas){
  app.post('/api/admin/contas/pesquisar',proteger,validarCsrf,(req,res)=>{
   res.set('Cache-Control','private, no-store');
   if(!req.is('application/json')||!req.body||Array.isArray(req.body)||
      Object.keys(req.body).join(',')!=='termo')
    return res.status(400).json({erro:'BUSCA_CADASTRO_INVALIDA'});
   try{return res.json(contas.buscarCadastrosOperador({termo:req.body.termo}));}
   catch(e){return res.status(e.codigo==='BUSCA_CADASTRO_INVALIDA'?400:503)
    .json({erro:e.codigo||'BUSCA_CADASTRO_INDISPONIVEL'});}
  });
  app.get('/api/admin/contas/cadastro',proteger,(req,res)=>{
   res.set('Cache-Control','private, no-store');
   if(Object.keys(req.query).join(',')!=='nick'||
      typeof req.query.nick!=='string'||
      !/^[A-Za-z]{1,12}$/.test(req.query.nick))
    return res.status(400).json({erro:'NICK_INVALIDO'});
   try{
    const cadastro=contas.consultarCadastroOperador({nick:req.query.nick});
    let posicoesAtivas=null;
    if(motorLoop&&motorLoop.banco===contas.banco){
     const titular=contas.banco.prepare(
      'SELECT id FROM loop_real_contas WHERE nick=? COLLATE BINARY'
     ).get(cadastro.nick);
     if(!titular)erro('CADASTRO_NAO_LOCALIZADO');
     const estado=motorLoop.consultar({titularId:titular.id});
     if(!Array.isArray(estado.minhasPosicoes))
      erro('POSICOES_CADASTRO_INDISPONIVEIS');
     posicoesAtivas=estado.minhasPosicoes.length;
    }
    return res.json({cadastro:{...cadastro,posicoesAtivas}});
   }catch(e){
    return res.status(e.codigo==='CADASTRO_NAO_LOCALIZADO'?404:503)
     .json({erro:e.codigo||'CONSULTA_CADASTRO_INDISPONIVEL'});
   }
  });
  // Consulta privada, paginada e de somente leitura para as compras
  // aprovadas do cadastro localizado pelo operador.
  app.get('/api/admin/contas/compras',proteger,(req,res)=>{
   res.set('Cache-Control','private, no-store');
   const ks=Object.keys(req.query).sort().join(',');
   const nick=req.query.nick,offsetBruto=req.query.offset;
   if(!['nick','nick,offset'].includes(ks)||
      typeof nick!=='string'||!/^[A-Za-z]{1,12}$/.test(nick)||
      (offsetBruto!==undefined&&(typeof offsetBruto!=='string'||
       !/^(0|[1-9][0-9]*)$/.test(offsetBruto)||
       !Number.isSafeInteger(Number(offsetBruto)))))
    return res.status(400).json({erro:'RELATORIO_COMERCIAL_PARAMETRO_INVALIDO'});
   if(!relatorioComercial)return res.status(503).json({
    erro:'RELATORIO_COMERCIAL_NAO_DISPONIVEL'
   });
   try{return res.json(relatorioComercial.comprasDoCadastro({
    nick,offset:offsetBruto===undefined?0:Number(offsetBruto)
   }));}
   catch(e){return res.status(e.codigo==='CADASTRO_NAO_LOCALIZADO'?404:503)
    .json({erro:e.codigo||'COMPRAS_CADASTRO_INDISPONIVEIS'});}
  });
  // Avulsas: consulta somente leitura protegida. Classificacao CINZA
  // historica, capturada no pedido; nunca usar cor atual do catalogo.
  app.get('/api/admin/contas/compras-avulsas',proteger,(req,res)=>{
   res.set('Cache-Control','private, no-store');
   const ks=Object.keys(req.query).sort().join(',');
   const nick=req.query.nick,offsetBruto=req.query.offset;
   if(!['nick','nick,offset'].includes(ks)||
      typeof nick!=='string'||!/^[A-Za-z]{1,12}$/.test(nick)||
      (offsetBruto!==undefined&&(typeof offsetBruto!=='string'||
       !/^(0|[1-9][0-9]*)$/.test(offsetBruto)||
       !Number.isSafeInteger(Number(offsetBruto)))))
    return res.status(400).json({erro:'RELATORIO_COMERCIAL_PARAMETRO_INVALIDO'});
   if(!relatorioComercial)return res.status(503).json({
    erro:'RELATORIO_COMERCIAL_NAO_DISPONIVEL'
   });
   try{return res.json(relatorioComercial.comprasAvulsasDoCadastro({
    nick,offset:offsetBruto===undefined?0:Number(offsetBruto)
   }));}
   catch(e){return res.status(e.codigo==='CADASTRO_NAO_LOCALIZADO'?404:503)
    .json({erro:e.codigo||'COMPRAS_AVULSAS_INDISPONIVEIS'});}
  });
  app.post('/api/admin/contas/cadastro/corrigir',proteger,validarCsrf,(req,res)=>{
   res.set('Cache-Control','private, no-store');
   if(!req.is('application/json')||!req.body||
      Array.isArray(req.body)||
      Object.keys(req.body).sort().join(',')!=='motivo,nick,nome,telefone')
    return res.status(400).json({erro:'DADOS_CORRECAO_INVALIDOS'});
   try{return res.json(contas.corrigirCadastroOperador(req.body));}
   catch(e){
    const cod=e.codigo||'CORRECAO_CADASTRO_INDISPONIVEL';
    const invalido=['NOME_INVALIDO','TELEFONE_INVALIDO','NICK_INVALIDO',
     'MOTIVO_CORRECAO_OBRIGATORIO','TELEFONE_SEM_CADASTRO_ORIGINAL',
     'NENHUMA_ALTERACAO'].includes(cod);
    return res.status(invalido?400:cod==='CADASTRO_NAO_LOCALIZADO'?404:503)
     .json({erro:cod});
   }
  });
 }
 // Avatar exclusivo da sessao OPERADOR, guardado no mesmo SQLite real.
 // Nao le, escolhe, copia ou altera foto privada de qualquer titular.
 if(motorLoop){
  const db=motorLoop.banco;
  db.exec([
   'CREATE TABLE IF NOT EXISTS loop_real_operador_foto_perfil(',
   'id INTEGER PRIMARY KEY CHECK(id=1),',
   "mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp')),",
   'dados BLOB NOT NULL CHECK(length(dados)>0 AND length(dados)<=3145728),',
   'sha256 TEXT NOT NULL CHECK(length(sha256)=64),',
   'atualizado_em INTEGER NOT NULL CHECK(atualizado_em>0));'
  ].join(' '));
  app.get('/api/admin/operador/foto-perfil',proteger,(_req,res)=>{
   try{
    const f=db.prepare('SELECT mime,dados,sha256 FROM loop_real_operador_foto_perfil WHERE id=1').get();
    if(!f)return res.status(404).json({erro:'FOTO_OPERADOR_AINDA_NAO_CADASTRADA'});
    const dados=Buffer.from(f.dados);
    if(dados.length<1||dados.length>3145728||
       createHash('sha256').update(dados).digest('hex')!==f.sha256)
     return res.status(503).json({erro:'FOTO_OPERADOR_INTEGRIDADE_INVALIDA'});
    return res.set('Cache-Control','private, no-store').type(f.mime).send(dados);
   }catch{return res.status(503).json({erro:'FOTO_OPERADOR_INDISPONIVEL'});}
  });
  app.post('/api/admin/operador/foto-perfil',proteger,validarCsrf,
   (req,res,next)=>{
    if(!['image/jpeg','image/png','image/webp'].includes(req.get('content-type')))
     return res.status(415).json({erro:'TIPO_FOTO_NAO_PERMITIDO'});
    next();
   },express.raw({type:['image/jpeg','image/png','image/webp'],limit:'3mb'}),
   (req,res)=>{
    try{
     if(!Buffer.isBuffer(req.body)||req.body.length===0||req.body.length>3145728)
      return res.status(400).json({erro:'FOTO_INVALIDA'});
     const limpa=validarFotoOperador({
      tipo:'FOTO',mime:req.get('content-type'),dados:req.body
     }).dados;
     if(!Buffer.isBuffer(limpa)||limpa.length<1||limpa.length>3145728)
      return res.status(400).json({erro:'FOTO_INVALIDA'});
     const hash=createHash('sha256').update(limpa).digest('hex');
     db.prepare([
      'INSERT INTO loop_real_operador_foto_perfil',
      '(id,mime,dados,sha256,atualizado_em) VALUES(1,?,?,?,?)',
      'ON CONFLICT(id) DO UPDATE SET mime=excluded.mime,',
      'dados=excluded.dados,sha256=excluded.sha256,',
      'atualizado_em=excluded.atualizado_em'
     ].join(' ')).run(req.get('content-type'),limpa,hash,Date.now());
     return res.status(201).json({fotoSalva:true});
    }catch(e){
     const ruim=['FOTO_INVALIDA','FOTO_DIMENSOES_INVALIDAS','FOTO_GRANDE_DEMAIS'].includes(e?.codigo);
     return res.status(ruim?400:503).json({
      erro:ruim?'FOTO_INVALIDA':'FOTO_OPERADOR_INDISPONIVEL'
     });
    }
   }
  );
 }
 // O mesmo login administrativo da loja e do escritorio grava fotos na
 // fonte comercial persistente, sem criar permissao paralela ou pagina nova.
 if(catalogoMidia!==null)montarRotasCatalogoMidiaOperador({
  app,catalogoMidia,catalogoPrincipal:catalogo,posicoesVitrine,
  anunciosManuais,entregaLocal,classificacaoLoop:classificacaoProdutos,
  autorizarOperador:proteger,validarCsrf
 });
 montarRotasFornecedoresUniversais({app,anunciosManuais,
  autorizarOperador:proteger,validarCsrf});
 app.get('/administrador/entrar',(req,res)=>{
  if(sessoes.sessao(cookieValor(req)))
   return res.redirect(303,'/administrador');
  res.set('Cache-Control','no-store');
  res.set('Content-Security-Policy',
   "default-src 'none'; style-src 'self'; form-action 'self'; "+
   "frame-ancestors 'none'; base-uri 'none'");
  const html=[
   '<!doctype html><html lang="pt-BR">',
   '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
   '<meta name="robots" content="noindex,nofollow"><title>AKITEMM · Administrador</title>',
   '<link rel="stylesheet" href="/identidade/assets/cliente.css"></head>',
   '<body><header class="cabecalho"><div><span class="marca">AKITEMM</span>',
   '<span class="submarca">LOOP 3.0 · Escritório Administrador</span></div></header>',
   '<main><h1>Acesso do administrador</h1>',
   '<section class="painel"><form method="post" action="/administrador/entrar">',
   '<label for="senhaAdmin">Credencial do administrador</label>',
   '<input id="senhaAdmin" name="senha" type="password" autocomplete="current-password" required minlength="24">',
   '<button class="primario" type="submit">Entrar no escritório</button>',
   '</form><p class="subtexto">Acesso privado. Não use sua senha de cliente.</p>',
   '</section></main></body></html>'
  ].join('\n');
  return res.type('html').send(html);
 });
 app.post('/administrador/entrar',express.urlencoded({
  extended:false,limit:'2kb',parameterLimit:2
 }), (req,res)=>{
  if(req.get('origin')!==origem||
     !req.is('application/x-www-form-urlencoded'))
   return res.status(403).json({erro:'ORIGEM_ADMIN_INVALIDA'});
  if(!req.body||Object.keys(req.body).join(',')!=='senha')
   return res.status(400).json({erro:'CAMPOS_ADMIN_INVALIDOS'});
  try{
   const s=sessoes.autenticar(req.body.senha);
   res.set('Cache-Control','no-store');
   res.set('Set-Cookie',cookie(s.token));
   return res.redirect(303,'/administrador');
  }catch(e){
   const limite=e.codigo==='LOGIN_ADMIN_TEMPORARIAMENTE_BLOQUEADO';
   res.set('Cache-Control','no-store');
   res.set('Content-Security-Policy',
    "default-src 'none'; style-src 'self'; form-action 'self'; "+
    "frame-ancestors 'none'; base-uri 'none'");
   return res.status(limite?429:401).type('html').send(
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="robots" content="noindex,nofollow">'+
    '<title>Acesso não autorizado · AKITEMM</title>'+
    '<link rel="stylesheet" href="/identidade/assets/cliente.css"></head>'+
    '<body><header class="cabecalho"><div><span class="marca">AKITEMM</span>'+
    '<span class="submarca">LOOP 3.0 · Escritório Administrador</span>'+
    '</div></header><main><h1>Acesso do administrador</h1>'+
    '<section class="painel"><p role="alert">'+
    'Credencial inválida ou acesso temporariamente bloqueado.</p>'+
    '<a href="/administrador/entrar">Voltar ao login</a>'+
    '</section></main></body></html>'
   );
  }
 });
 // Mesmo motor interno que a sessão do cliente; somente consulta agregada.
 app.get('/api/admin/loop/estado',proteger,(req,res)=>{
  if(!motorLoop)return res.status(503).json({
   erro:'MOTOR_INTERNO_INDISPONIVEL'
  });
  try{
   if(req.query.comControle==='1'){
    if(!catraca)throw Error('CATRACA_INDISPONIVEL');
    const {estadoMotor,...controle}=catraca.consultar({incluirMotor:true});
    return res.set('Cache-Control','private, no-store').json({
     ...estadoMotor,
     controle:{...controle,agenda:projetarAgendaTabuleiroCompartilhada(controle)}
    });
   }
   return res.json(motorLoop.consultar());
  }
  catch{return res.status(503).json({erro:'MOTOR_INTERNO_INDISPONIVEL'});}
 });
 // Contadores independentes da fila: um cadastro = um cliente,
 // uma unidade de item aprovado = um produto vendido.
 app.get('/api/admin/loop/indicadores-comerciais',proteger,(_req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!relatorioComercial)return res.status(503).json({
   erro:'RELATORIO_COMERCIAL_NAO_DISPONIVEL'
  });
  try{return res.json(relatorioComercial.indicadores());}
  catch(e){return res.status(503).json({
   erro:e.codigo||'RELATORIO_COMERCIAL_INDISPONIVEL'
  });}
 });
 // Prova da ligação entre pedido, evento de pagamento, outbox e fila.
 // Somente leitura agregada; NÃO processa nem cria crédito ou posição.
 app.get('/api/admin/loop/cadeia-comercial',proteger,(_req,res)=>{
  res.set('Cache-Control','no-store');
  if(!motorLoop)return res.status(503).json({erro:'MOTOR_INTERNO_INDISPONIVEL'});
  try{return res.json(diagnosticarCadeiaPedidosFilas({
   banco:motorLoop.banco,motorLoop
  }));}
  catch{return res.status(503).json({erro:'CADEIA_COMERCIAL_CONSULTA_INDISPONIVEL'});}
 });
 // A lista da fila é EXCLUSIVA do operador e limitada a números públicos
 // das posições: nunca inclui CPF, nick, telefone ou vínculo de titular.
 app.get('/api/admin/loop/filas',proteger,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const keys=Object.keys(req.query);
  const fila=req.query.fila,pagina=req.query.pagina??'0';
  if(keys.some(k=>!['fila','pagina'].includes(k))||
     !['A','B'].includes(fila)||
     typeof pagina!=='string'||!/^(0|[1-9][0-9]*)$/.test(pagina)||
     !Number.isSafeInteger(Number(pagina))||Number(pagina)>1000000)
   return res.status(400).json({erro:'PARAMETROS_FILA_INVALIDOS'});
  if(!motorLoop)return res.status(503).json({erro:'MOTOR_INTERNO_INDISPONIVEL'});
  try{return res.json(motorLoop.consultarFilaOperador({
   fila,pagina:Number(pagina)
  }));}
  catch{return res.status(503).json({erro:'FILA_OPERADOR_INDISPONIVEL'});}
 });
 // Qualificação de compras no banco REAL. O operador consulta a pendência,
 // mas esta API nunca transforma pedido em posição ou saldo.
 app.get('/api/admin/loop/qualificacao-pedidos',proteger,(_req,res)=>{
  res.set('Cache-Control','no-store');
  if(!motorLoop)return res.status(503).json({erro:'MOTOR_INTERNO_INDISPONIVEL'});
  try{return res.json(analisarQualificacaoPedidosReal({
   banco:motorLoop.banco,motorLoop,classificacaoLoop:classificacaoProdutos
  }));}
  catch{return res.status(503).json({erro:'QUALIFICACAO_REAL_CONSULTA_INDISPONIVEL'});}
 });
 // Douradas operacionais: posição real do LOOP e auditoria SQLite, SEM
 // venda, aporte, débito em caixa, bônus ou saldo para saque.
 app.get('/api/admin/loop/douradas',proteger,(_req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!douradas)return res.status(503).json({erro:'DOURADAS_MOTOR_INDISPONIVEL'});
  try{return res.json(douradas.consultar());}
  catch(e){return res.status(503).json({erro:e.codigo||'DOURADAS_CONSULTA_INDISPONIVEL'});}
 });
 app.post('/api/admin/loop/douradas',proteger,validarCsrf,(req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!douradas)return res.status(503).json({erro:'DOURADAS_MOTOR_INDISPONIVEL'});
  if(!req.is('application/json')||!req.body||
      Array.isArray(req.body)||typeof req.body!=='object'||
      Object.keys(req.body).sort().join(',')!=='idOperacao,motivo')
   return res.status(400).json({erro:'DOURADAS_COMANDO_INVALIDO'});
  try{
   const criado=douradas.criar(req.body);
   return res.status(criado.repetida?200:201).json({
    ...criado,...douradas.consultar()
   });
  }catch(e){
   const codigo=e.codigo||'DOURADAS_OPERACAO_INDISPONIVEL';
   return res.status(codigo==='DOURADAS_COMANDO_INVALIDO'?400:
    codigo==='DOURADAS_REPLAY_DIVERGENTE'?409:503).json({erro:codigo});
  }
 });
 // Projeção financeira administrativa: totalizações do livro imutável,
 // nunca da previsão do relógio nem de posições sem contemplação.
 app.get('/api/admin/loop/distribuicao-financeira',proteger,async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const nick=req.query.nick;
  if(Object.keys(req.query).some(k=>k!=='nick')||
     (nick!==undefined&&(typeof nick!=='string'||!/^[A-Za-z]{1,12}$/.test(nick))))
   return res.status(400).json({erro:'NICK_INVALIDO'});
  if(!contas||!motorLoop||contas.banco!==motorLoop.banco)
   return res.status(503).json({erro:'LIVRO_FINANCEIRO_NAO_CONECTADO'});
  try{
   const banco=contas.banco;
   let titular=null;
   if(nick!==undefined){
    titular=banco.prepare('SELECT id FROM loop_real_contas WHERE nick=? COLLATE BINARY').get(nick);
    if(!titular)return res.status(404).json({erro:'CADASTRO_NAO_LOCALIZADO'});
   }
   const total=banco.prepare([
    "SELECT COALESCE(SUM(CASE WHEN grupo='POSICAO' AND movimento='CREDITO' THEN valor_centavos ELSE 0 END),0) AS contempladoCentavos,",
    "COALESCE(SUM(CASE WHEN grupo='BONUS' AND movimento='CREDITO' THEN valor_centavos ELSE 0 END),0) AS bonusCentavos,",
    "COALESCE(SUM(CASE WHEN movimento='DEBITO' THEN valor_centavos ELSE 0 END),0) AS pagoCentavos,",
    "COUNT(DISTINCT CASE WHEN grupo='POSICAO' AND movimento='CREDITO' THEN titular_id END) AS titularesContemplados",
    'FROM loop_real_fin_lancamentos',titular?'WHERE titular_id=?':''
   ].join(' '));
   const x=titular?total.get(titular.id):total.get();
   const saldo=x.contempladoCentavos+x.bonusCentavos-x.pagoCentavos;
   if(Object.values(x).some(n=>!Number.isSafeInteger(n)||n<0)||
      !Number.isSafeInteger(saldo)||saldo<0)erro('RELATORIO_FINANCEIRO_DIVERGENTE');
   const dados={fonte:'LIVRO_FINANCEIRO_REAL',somenteLeitura:true,
    ...x,saldoRegistradoCentavos:saldo,saqueRealHabilitado:false,
    financeiroReal:false};
   if(titular){
    const {consultarComissoesDivulgacao}=require('./direitos-divulgacao-loop-sqlite');
    const bonus=consultarComissoesDivulgacao({banco,titularId:titular.id});
    return res.json({...dados,comissoesAConferirCentavos:bonus.fonteCompleta?
     bonus.comissaoAConferirCentavos:null,ganhosFuturosGarantidos:false});
   }
   const cofres=await consultarCofresOperador({adaptador:consultarSaldosCofres});
   const ouro=douradas?.consultar()?.cofreDouradas;
   return res.json({...dados,cofres:cofres.cofres,
    cofreDouradas:{saldoCentavos:ouro?.saldoCentavos??null,
     estado:ouro?.estado||'AGUARDANDO_CONCILIACAO_BANCARIA'}});
  }catch(e){return res.status(503).json({erro:e.codigo||'DISTRIBUICAO_FINANCEIRA_INDISPONIVEL'});}
 });
 // Cofres exclusivamente do operador: apenas saldos com prova externa.
 // A ausência da integração retorna valores desconhecidos, não R$ 0 fictício.
 // Não expõe comandos de criação, depósito, saída ou saque.
 app.get('/api/admin/loop/cofres',proteger,async(_req,res)=>{
  res.set('Cache-Control','private, no-store');
  try{return res.json(await consultarCofresOperador({
   adaptador:consultarSaldosCofres
  }));}
  catch{return res.status(503).json({erro:'COFRES_CONCILIACAO_INDISPONIVEL'});}
 });
 // Controles de operacao da catraca: mesma sessao administrativa, motor e SQLite.
 // Nunca recebem titularId, pedidoId nem eventos inventados do navegador.
 app.get('/api/admin/loop/controle',proteger,(_req,res)=>{
  if(!catraca)return res.status(503).json({erro:'CATRACA_MOTOR_INDISPONIVEL'});
  try{
   const controle=catraca.consultar();
   let caixaConferencia=null,estadoConferencia=null;
   try{
    const estado=bancadaOperacional?.consultar()?.catraca;
    const financeiroConferencia=estado?.financeiro;
    if(financeiroConferencia?.origem==='RECEBIMENTOS_FICTICIOS_SQLITE'&&
       financeiroConferencia.financeiroReal===false&&
       Number.isSafeInteger(financeiroConferencia.saldoCentavos)&&
       financeiroConferencia.saldoCentavos>=0&&
       Number.isSafeInteger(financeiroConferencia.valorEventoCentavos)&&
       financeiroConferencia.valorEventoCentavos>0){
     const eventosCobertos=Math.floor(financeiroConferencia.saldoCentavos/
      financeiroConferencia.valorEventoCentavos);
     caixaConferencia={saldoCentavos:financeiroConferencia.saldoCentavos,
      eventosCobertos,ciclosCobertos:Math.floor(eventosCobertos/6),
      fonte:'CONFERENCIA_ISOLADA',somenteLeitura:true,
      autorizaGiros:false,financeiroReal:false};
     const eventosHoje=financeiroConferencia.contadores?.eventosHoje;
     const ciclosHoje=financeiroConferencia.contadores?.ciclosHoje;
     if(Number.isSafeInteger(eventosHoje)&&Number.isSafeInteger(ciclosHoje)&&
        eventosHoje>=0&&ciclosHoje>=0&&eventosHoje%6===0&&eventosHoje/6===ciclosHoje)
      estadoConferencia={modo:estado.catracaAtiva?estado.relogio.modo:'PAUSADA',
       girosHoje:ciclosHoje,metaCentrosDia:estado.relogio.metaCentrosDia,
       eventosHoje,origem:'CONFERENCIA_ISOLADA',financeiroReal:false};
    }
   }catch{/* A indisponibilidade da conferência não interrompe a leitura do controle. */}
   return res.set('Cache-Control','private, no-store').json({
    ...controle,caixaConferencia,estadoConferencia,
    agenda:projetarAgendaTabuleiroCompartilhada(controle)
   });
  }catch{return res.status(503).json({erro:'CATRACA_CONSULTA_INDISPONIVEL'});}
 });
 app.post('/api/admin/loop/controle',proteger,validarCsrf,(req,res)=>{
  if(!catraca)return res.status(503).json({erro:'CATRACA_MOTOR_INDISPONIVEL'});
  if(!req.is('application/json')||!req.body||
     Array.isArray(req.body)||typeof req.body!=='object')
   return res.status(415).json({erro:'CATRACA_JSON_OBRIGATORIO'});
  const b=req.body;
  const permitidos=b.acao==='CONFIGURAR'?
   ['acao','modo','janelaInicio','janelaFim','limiteDiario',
    'metaCentrosDia','metaDataAlvo','revisaoEsperada','motivo','conferencia']:
   b.acao==='GIRAR'?['acao']:null;
  if(!permitidos||Object.keys(b).some(k=>!permitidos.includes(k))||
     (b.conferencia!==undefined&&typeof b.conferencia!=='boolean'))
   return res.status(400).json({erro:'CATRACA_ACAO_OU_CAMPOS_INVALIDOS'});
  try{
   if(b.conferencia===true){
    const f=bancadaOperacional?.consultar()?.catraca?.financeiro;
    if(f?.origem!=='RECEBIMENTOS_FICTICIOS_SQLITE'||f.financeiroReal!==false)
     return res.status(409).json({erro:'CONFERENCIA_LOTE_NAO_PREPARADO'});
   }
   const resultado=b.acao==='CONFIGURAR'?
    catraca.configurar({modo:b.modo,janelaInicio:b.janelaInicio,
     janelaFim:b.janelaFim,limiteDiario:b.limiteDiario,
     metaCentrosDia:b.metaCentrosDia,metaDataAlvo:b.metaDataAlvo,
     revisaoEsperada:b.revisaoEsperada,motivo:b.motivo}):
    catraca.executarGiro({origem:'OPERADOR'});
   const proximos=resultado.girou&&integradorComercialEnsaio?
    integradorComercialEnsaio.sincronizar():null;
   // Agenda válida e botão START pedem o mesmo comando geral da
   // conferência. STOP pausa apenas a distribuição; nenhuma operação real.
   let conferencia=null;
   if(b.conferencia===true&&b.acao==='CONFIGURAR'){
    try{
     const acao=resultado.modo==='PAUSADA'||(resultado.modo==='AUTOMATICA'&&resultado.metaCentrosDia<1)?
      'CATRACA_STOP_LOOP':'CATRACA_START_LOOP';
     if(acao)bancadaOperacional.comandar({acao,idOperacao:'agenda-conferencia-'+resultado.revisao});
     const c=bancadaOperacional.consultar().catraca;
     conferencia={confirmada:true,financeiroReal:false,
      catracaAtiva:c.catracaAtiva,porteiraAberta:c.porteiraAberta,
      motivo:c.financeiro.execucao?.motivo??null};
    }catch(e){
     // A política foi persistida; informar falha da ativação sem
     // declarar o relógio operacional quando o segundo registro falhou.
     conferencia={confirmada:false,financeiroReal:false,erro:e.codigo||'CONFERENCIA_RELOGIO_INDISPONIVEL'};
    }
   }
   return res.json({...resultado,financeiroReal:false,
    ...(conferencia?{conferencia}:{}),
    ...(proximos?{eventosReabastecidos:proximos.novosEventos}:{})});
  }catch(e){
   const codigo=e.codigo||'CATRACA_OPERACAO_INDISPONIVEL';
   const http=codigo==='CATRACA_ADMIN_REVISAO_DESATUALIZADA'?409:
    codigo.includes('INVALID')?400:
    codigo==='CATRACA_MOTOR_PRODUTIVO_NAO_HOMOLOGADO'?423:503;
   return res.status(http).json({erro:codigo});
  }
 });
 // Bancada de teste de movimentos: mesmo motor de dominio, snapshots
 // independentes, operador autenticado, CSRF e historico transacional.
 // A porteira pode estar fechada durante o giro da catraca; as filas
 // continuam recebendo posicoes sem acionar eventos do tabuleiro.
 app.get('/api/admin/loop/testes-modulos',proteger,(_req,res)=>{
  if(!bancadaOperacional)
   return res.status(503).json({erro:'BANCADA_NAO_CONFIGURADA'});
  try{
   const d=bancadaOperacional.consultar();
   return res.set('Cache-Control','private, no-store').json({
    ...d,distribuicao:bancadaOperacional.projetarDistribuicao(d.catraca)
   });
  }
  catch(e){return res.status(503).json({erro:e.codigo||'BANCADA_INDISPONIVEL'});}
 });
 app.post('/api/admin/loop/testes-modulos',proteger,validarCsrf,(req,res)=>{
  if(!bancadaOperacional)
   return res.status(503).json({erro:'BANCADA_NAO_CONFIGURADA'});
  if(!req.is('application/json')||!req.body||Array.isArray(req.body)||
     typeof req.body!=='object'||
     Object.keys(req.body).some(k=>
      !['acao','idOperacao','nome','posicaoId'].includes(k)))
   return res.status(400).json({erro:'BANCADA_COMANDO_INVALIDO'});
  try{
   if(req.body.acao==='CATRACA_VINCULAR_TITULAR'){
    const {nome:nick,posicaoId,idOperacao}=req.body;
    if(!contas||typeof nick!=='string'||!/^[A-Za-z]{1,12}$/.test(nick))
     erro('CONFERENCIA_NICK_INVALIDO');
    const titular=contas.titularPorNick(nick);
    if(!titular)erro('CONFERENCIA_TITULAR_NAO_ENCONTRADO');
    return res.set('Cache-Control','private, no-store').json(bancadaOperacional.vincularTitularConferencia({
     idOperacao,posicaoId,chaveTitular:chaveTitularConferencia(contas.keyCodigo,titular.titularId)
    }));
   }
   return res.set('Cache-Control','private, no-store').json(bancadaOperacional.comandar(req.body));}
  catch(e){const codigo=e.codigo||'BANCADA_OPERACAO_INDISPONIVEL';
   return res.status(/INVALID|OPERACAO_INVALIDA/.test(codigo)?400:409)
    .json({erro:codigo});}
 });
 // Projecao real do livro de vendas; comandos de ensaio so com sessao
 // administrativa, CSRF, e jamais em NODE_ENV=production.
 app.get('/api/admin/loop/integracao',proteger,(_req,res)=>{
  if(!integradorComercialEnsaio)
   return res.status(503).json({erro:'INTEGRACAO_AGUARDANDO_HOMOLOGACAO'});
  try{return res.json(integradorComercialEnsaio.consultar());}
  catch{return res.status(503).json({erro:'INTEGRACAO_INDISPONIVEL'});}
 });
 app.post('/api/admin/loop/integracao',proteger,validarCsrf,(req,res)=>{
  if(!integradorComercialEnsaio||process.env.NODE_ENV==='production')
   return res.status(423).json({erro:'INTEGRACAO_PRODUTIVA_NAO_HOMOLOGADA'});
  if(!req.is('application/json')||!req.body||
    Object.keys(req.body).length!==1||
    !['SINCRONIZAR','PREPARAR_TABULEIRO'].includes(req.body.acao))
   return res.status(400).json({erro:'INTEGRACAO_ADMIN_ACAO_INVALIDA'});
  try{
   const x=req.body.acao==='SINCRONIZAR'?
    integradorComercialEnsaio.sincronizar():
    integradorComercialEnsaio.prepararTabuleiro();
   return res.json(x);
  }catch(e){
   return res.status(503).json({erro:e.codigo||'INTEGRACAO_INDISPONIVEL'});
  }
 });
 // Governanca e evidencias da minuta: somente sandbox, sob a mesma sessao
 // administrativa e CSRF do gateway. Em producao a dependencia e rejeitada.
 if(governancaRegulamento){
  const regBase='/api/admin/loop/regulamento/governanca';
  const falhaGovernanca=(res,e)=>{
   const codigo=e?.codigo||'GOVERNANCA_REGULAMENTO_INDISPONIVEL';
   const conflito=/NAO_VERIFICADA|DIVERGENTE|REUTILIZADA|COBERTURA|PENDENTES|TRANSACAO/.test(codigo);
   const status=conflito?409:(/INVALIDO|INCOMPLETO/.test(codigo)?400:503);
   return res.status(status).json({erro:codigo});
  };
  const corpoExato=(req,chaves)=>req.is('application/json')&&req.body&&
   !Array.isArray(req.body)&&Object.keys(req.body).sort().join(',')===chaves&&
   Buffer.byteLength(JSON.stringify(req.body))<=12000;
  const registrarComAuditoria=(req,{acao,entidade,antes={},depois},operacao)=>{
   const db=governancaRegulamento.db;
   if(db.isTransaction)erro('GOVERNANCA_TRANSACAO_JA_ABERTA');
   db.exec('BEGIN IMMEDIATE');
   try{
    const resultado=operacao();
    auditoria.registrar({acao,ator:req.tokenOperador,entidade,antes,depois});
    db.exec('COMMIT');
    return resultado;
   }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e;}
  };
  app.get(regBase,proteger,(req,res)=>{
   const criteriosVersao=req.query.criteriosVersao;
   const privacidadeVersao=req.query.privacidadeVersao;
   try{
    auditoria.verificar();
    const estado=governancaRegulamento.verificar();
    const pronto=governancaRegulamento.prontidao({criteriosVersao,privacidadeVersao});
    const criterios=criteriosVersao?governancaRegulamento.consultarCriterios(criteriosVersao):null;
    const privacidade=privacidadeVersao?governancaRegulamento.consultarPoliticaPrivacidade(privacidadeVersao):null;
    const evidencias=governancaRegulamento.evidenciasOrigem().map(e=>({
     referencia:e.referencia,tipo:e.origem_tipo,natureza:e.natureza,
     comercialRef:e.comercial_ref,valorCentavos:e.valor_centavos,
     ocorridoEm:e.ocorrido_em,evidenciaSha256:e.evidencia_sha256,
     documentoRef:e.documento_ref,verificacao:e.verificacao
    }));
    return res.set('Cache-Control','no-store').json({
     estado,prontidao:pronto,criterios:criterios&&{versao:criterios.versao,hash:criterios.hash,snapshot:criterios.snapshot},
     privacidade:privacidade&&{versao:privacidade.versao,hash:privacidade.hash,snapshot:privacidade.snapshot},
     evidencias,revisoes:governancaRegulamento.revisoesExternas(),
     obrigacoes:governancaRegulamento.obrigacoes().map(o=>({
      id:o.id,lancamentoId:o.lancamento_id,titularId:o.titular_id,
      valorCentavos:o.valor_centavos,origemFinanceiraRef:o.origem_financeira_ref,
      origemEvidenciaRef:o.origem_evidencia_ref,criteriosVersao:o.criterios_versao,
      privacidadeVersao:o.privacidade_versao,regulamentoVersao:o.regulamento_versao,
      constituidaEm:o.constituida_em,trilhaSha256:o.trilha_sha256
     })),financeiroReal:false,aceiteDefinitivoHabilitado:false
    });
   }catch(e){return falhaGovernanca(res,e);}
  });
  const postar=(sufixo,chaves,acao,extrair,operacao)=>app.post(regBase+sufixo,
   proteger,validarCsrf,(req,res)=>{
    if(process.env.NODE_ENV==='production')return res.status(423).json({erro:'GOVERNANCA_APENAS_SANDBOX'});
    if(!corpoExato(req,chaves))return res.status(400).json({erro:'GOVERNANCA_CAMPOS_INVALIDOS'});
    try{
     const dados=extrair(req.body);
     const resultado=registrarComAuditoria(req,{acao,entidade:dados.entidade,
      antes:{estado:'AUSENTE'},depois:dados.auditoria},()=>operacao(req.body));
     return res.status(201).json({resultado,financeiroReal:false,aceiteDefinitivoHabilitado:false});
    }catch(e){return falhaGovernanca(res,e);}
   });
  postar('/criterios','criterios,versao','LOOP_REG_CRITERIOS_VERSIONADOS',b=>({
   entidade:'reg-criterios-'+b.versao,auditoria:{versao:b.versao,hash:require('./governanca-regulamento-participacao-ensaio-sqlite').sha(JSON.stringify(b.criterios))}
  }),b=>governancaRegulamento.registrarCriterios({versao:b.versao,criterios:b.criterios}));
  postar('/privacidade','politica,versao','LOOP_REG_PRIVACIDADE_VERSIONADA',b=>({
   entidade:'reg-privacidade-'+b.versao,auditoria:{versao:b.versao,hash:require('./governanca-regulamento-participacao-ensaio-sqlite').sha(JSON.stringify(b.politica))}
  }),b=>governancaRegulamento.registrarPoliticaPrivacidade({versao:b.versao,politica:b.politica}));
  postar('/evidencias-origem','comercialRef,documentoRef,evidenciaSha256,natureza,ocorridoEm,referencia,tipo,valorCentavos','LOOP_REG_EVIDENCIA_ORIGEM_REGISTRADA',b=>({
   entidade:'reg-evidencia-'+createHash('sha256').update(b.referencia).digest('hex').slice(0,24),auditoria:{referencia:b.referencia,hash:b.evidenciaSha256,valorCentavos:b.valorCentavos,natureza:b.natureza}
  }),b=>governancaRegulamento.registrarEvidenciaOrigem(b));
  postar('/revisoes-externas','alvoHash,relatorioRef,relatorioSha256,resultado,revisorRef,tipo,versao','LOOP_REG_REVISAO_EXTERNA_REGISTRADA',b=>({
   entidade:'reg-revisao-'+b.tipo.toLowerCase(),auditoria:{tipo:b.tipo,versao:b.versao,alvoHash:b.alvoHash,relatorioSha256:b.relatorioSha256,resultado:b.resultado}
  }),b=>governancaRegulamento.registrarRevisaoExterna(b));
  postar('/obrigacoes','criteriosVersao,evidenciaRef,lancamentoId,privacidadeVersao','LOOP_REG_OBRIGACAO_CONSTITUIDA',b=>({
   entidade:'reg-obrigacao-'+b.lancamentoId,auditoria:{lancamentoId:b.lancamentoId,evidenciaRef:b.evidenciaRef,criteriosVersao:b.criteriosVersao,privacidadeVersao:b.privacidadeVersao}
  }),b=>governancaRegulamento.registrarObrigacaoConstituida({
   lancamentoId:b.lancamentoId,evidenciaRef:b.evidenciaRef,
   criteriosVersao:b.criteriosVersao,privacidadeVersao:b.privacidadeVersao
  }));
 }
 // Status real do SQLite: nao inventa um PSP ou fornecedor homologado.
 app.get('/api/admin/comercial/jornada',proteger,(_req,res)=>{
  if(!jornadaComercialEnsaio)return res.status(503).json({
   erro:'JORNADA_COMERCIAL_AGUARDA_PROVEDORES'
  });
  try{return res.json(jornadaComercialEnsaio.consultarStatus());}
  catch{return res.status(503).json({erro:'JORNADA_COMERCIAL_INDISPONIVEL'});}
 });
 // Reprocessar exclusivamente a outbox de um pedido JA aprovado.
 // Nao gera cobranca, nao realiza giro e nao envia pedido ao fornecedor.
 app.post('/api/admin/comercial/jornada/reprocessar',
  proteger,validarCsrf,async(req,res)=>{
   if(!jornadaComercialEnsaio||process.env.NODE_ENV==='production')
    return res.status(423).json({erro:'JORNADA_PRODUTIVA_NAO_HOMOLOGADA'});
   if(!req.is('application/json')||!req.body||
      Object.keys(req.body).sort().join(',')!=='pedidoId'||
      typeof req.body.pedidoId!=='string'||
      !/^[A-Za-z0-9_-]{3,120}$/.test(req.body.pedidoId))
    return res.status(400).json({erro:'JORNADA_PEDIDO_INVALIDO'});
   try{return res.json(await jornadaComercialEnsaio.reprocessarRemessas({
    pedidoId:req.body.pedidoId
   }));}
   catch(e){return res.status(409).json({
    erro:e.codigo||'JORNADA_RECONCILIACAO_INDISPONIVEL'
   });}
  });
 // Reservas antigas sao visiveis no admin. A idade nao cancela PSP.
 app.get('/api/admin/comercial/reservas-vencidas',proteger,(_req,res)=>{
  if(!recuperacaoReservas)return res.status(503).json({
   erro:'RECUPERACAO_RESERVAS_NAO_CONFIGURADA'
  });
  try{return res.json(recuperacaoReservas.consultar());}
  catch{return res.status(503).json({erro:'RECUPERACAO_RESERVAS_INDISPONIVEL'});}
 });
 app.post('/api/admin/comercial/reservas-vencidas/reconsultar',
  proteger,validarCsrf,async(req,res)=>{
   if(!recuperacaoReservas||process.env.NODE_ENV==='production')
    return res.status(423).json({erro:'RECONSULTA_PSP_NAO_HOMOLOGADA'});
   if(!req.is('application/json')||!req.body||
      Object.keys(req.body).sort().join(',')!=='limite'||
      !Number.isSafeInteger(req.body.limite)||req.body.limite<1||
      req.body.limite>50)
    return res.status(400).json({erro:'RECONSULTA_RESERVAS_LIMITE_INVALIDO'});
   try{return res.json(await recuperacaoReservas.reconsultarVencidas({
    limite:req.body.limite,autorizadoEnsaio:true
   }));}
   catch(e){return res.status(503).json({
    erro:e.codigo||'RECONSULTA_RESERVAS_INDISPONIVEL'
   });}
  });
 app.post('/api/admin/sair',proteger,validarCsrf,(req,res)=>{
  sessoes.sair(req.tokenOperador);
  res.set('Set-Cookie',cookie('',true));
  return res.json({sessaoAdminEncerrada:true});
 });
 montarAdminComercialAprovado(app,{
  controle,catalogo,auditoria,manutencao,pedidosComerciais,
  classificacaoLoop:classificacaoProdutos,
  autorizarAdministrador:proteger,
  validarCsrfAdmin:validarCsrf,
  obterCsrfAdmin:req=>req.operador?.csrf,
  origemHttps
 });
 return {operadorProtegido:true,financeiroRealHabilitado:false};
}
module.exports={montarGatewayAdminComercial};
