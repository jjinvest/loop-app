'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes}=require('node:crypto');
const {once}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {IdentidadeClienteLoopReal}=require('../src/producao/identidade-cliente-loop-sqlite');
const {MotorLoopIntegradoSQLite}=require('../src/producao/motor-loop-integrado-sqlite');
const {OperacaoCatracaAdminSQLite}=require('../src/producao/operacao-catraca-admin-sqlite');
const {validarIdentidade}=require('../src/producao/backup-identidade-real');
const {criarAppIdentidadeLoop}=require('../src/producao/servidor-identidade-loop');
const {CatalogoMultiDistribuidoresSQLite}=require('../src/producao/catalogo-multidistribuidores-sqlite');
const {ControleEconomicoLojaSQLite}=require('../src/producao/controle-economico-loja-sqlite');
const {SessaoAdminComercialSQLite}=require('../src/producao/sessao-admin-comercial-sqlite');
const {AuditoriaOperacionalSQLite}=require('../src/producao/auditoria-operacional-sqlite');
const {ManutencaoComercialSQLite}=require('../src/producao/manutencao-comercial-sqlite');
const ORIGEM='https://contas.example.invalid';
const DOC='Termos técnicos para ensaio isolado da Loja AKITEMM e Escritório LOOP. '+
 'Nenhuma transação financeira, posição remunerada ou promessa de ganho real existe aqui.';
const SENHA='SenhaDeEnsaioReal2026!';
const config=()=>({
 chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),
 chaveCodigo:randomBytes(32),
 termos:{versao:'LOOP-TERMOS-2026',texto:DOC},
 privacidade:{versao:'LOOP-PRIV-2026',texto:DOC},
 enviarEmail:async()=>true
});
async function criarTitulares(contas,total,{vincularSegundoAoPrimeiro=false}={}){
 const doc=contas.documentos(),ids=[];
 for(let i=0;i<total;i++){
  const nick='User'+String.fromCharCode(65+i);
  const r=await contas.cadastrar({
   nome:'Pessoa de Ensaio',nick,email:'user'+i+'@example.invalid',
   ...(vincularSegundoAoPrimeiro&&i===1?{indicadorNick:'UserA'}:{}),
   senha:SENHA,aceiteTermos:true,aceitePrivacidade:true,
   versaoTermos:doc.termos.versao,hashTermos:doc.termos.hash,
   versaoPrivacidade:doc.privacidade.versao,
   hashPrivacidade:doc.privacidade.hash
  });
  ids.push({...r,nick});
 }
 return ids;
}
test('compra, indicação, seis eventos e giro sobrevivem ao reinício, sem dinheiro',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'loop-motor-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'clientes.sqlite'),cfg=config();
 let db=new DatabaseSync(file);
 db.exec('PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL');
 let contas=new IdentidadeClienteLoopReal({...cfg,banco:db});
 let motor=new MotorLoopIntegradoSQLite({banco:db});
 const ids=await criarTitulares(contas,8,{vincularSegundoAoPrimeiro:true});
 for(let i=0;i<8;i++){
  assert.equal(motor.registrarCompraEnsaio({
   titularId:ids[i].titularId,pedidoId:'pedido-'+(i+1)
  }).repetida,false);
 }
 assert.equal(motor.registrarCompraEnsaio({
  titularId:ids[0].titularId,pedidoId:'pedido-1'
 }).repetida,true);
 assert.throws(()=>motor.registrarCompraEnsaio({
  titularId:ids[1].titularId,pedidoId:'pedido-1'
 }),/LOOP_PEDIDO_DIVERGENTE/);
 const convite={indicadorId:ids[0].titularId,indicadoId:ids[1].titularId,
  posicaoId:1,pedidoIndicado:'pedido-2',eventoId:'convite-1'};
 assert.equal(motor.registrarIndicacaoEnsaio(convite).repetida,false);
 assert.equal(motor.registrarIndicacaoEnsaio(convite).repetida,true);
 const clienteEstado=motor.consultar({titularId:ids[0].titularId});
 const operadorEstado=motor.consultar();
 assert.equal(clienteEstado.revisao,operadorEstado.revisao);
 for(const fila of ['A','B']){
  const clienteFila=motor.consultarFilaPaginada({
   titularId:ids[0].titularId,fila,desdeInicio:true
  });
  const operadorFila=motor.consultarFilaOperador({fila});
  assert.equal(clienteFila.revisao,clienteEstado.revisao);
  assert.equal(operadorFila.revisao,operadorEstado.revisao);
  assert.equal(clienteFila.somenteLeitura,true);
  assert.equal(operadorFila.somenteLeitura,true);
  assert.equal(clienteFila.total,operadorFila.total);
  const dadosPublicos=itens=>itens.map(p=>({
   numero:p.numero,ordem:p.ordem,dourada:p.dourada,pendente:p.pendente,
   nickVisual:p.nickVisual,indicacoesVinculadas:p.indicacoesVinculadas
  }));
  assert.deepEqual(dadosPublicos(clienteFila.pagina),
   dadosPublicos(operadorFila.pagina),fila+' tem a mesma projeção pública');
 }
 assert.equal(motor.consultar({titularId:ids[0].titularId}).filaA,1);
 motor.prepararTabuleiroEnsaio();
 const espelhoCliente=motor.consultar({titularId:ids[0].titularId});
 const bolas=[espelhoCliente.tabuleiro.centro,...espelhoCliente.tabuleiro.vagas];
 const propria=bolas.find(p=>p?.numero===1);
 assert.equal(propria.nickVisual,'UserA');
 assert.ok(['A','B'].includes(propria.origemFila));
 assert.equal('participanteId' in propria,false);
 assert.equal('nome' in propria,false);
 assert.equal('cpf' in propria,false);
 const espelhoOperador=motor.consultar();
 assert.equal(espelhoOperador.tabuleiro.centro.nickVisual,
  bolas.find(p=>p?.numero===espelhoOperador.tabuleiro.centro.numero)?.nickVisual);
 for(let i=1;i<=5;i++){
  assert.equal(motor.registrarEventoEnsaio({pedidoId:'pedido-'+i}).eventosNoCiclo,i);
 }
 assert.equal(motor.registrarEventoEnsaio({pedidoId:'pedido-1'}).repetida,true);
 assert.equal(motor.controlarCatracaEnsaio({acao:'GIRAR'}).girou,false);
 assert.equal(motor.verificar().eventos,5);
 const instante=Date.now();
 const contagem=motor.consultar({agoraMs:instante}).contadores;
 assert.equal(contagem.eventosHoje,5);
 assert.equal(contagem.eventosHistorico,5);
 assert.equal(contagem.ciclosHoje,0);
 assert.deepEqual(motor.consultar({titularId:ids[0].titularId,agoraMs:instante}).contadores,contagem);

 db.close();
 db=new DatabaseSync(file);
 db.exec('PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL');
 contas=new IdentidadeClienteLoopReal({...cfg,banco:db});
 motor=new MotorLoopIntegradoSQLite({banco:db});
 assert.equal(motor.consultar().tabuleiro.eventosNoCiclo,5);
 assert.deepEqual(motor.consultar({agoraMs:instante}).contadores,contagem);
 const amanha=motor.consultar({agoraMs:instante+86400000});
 assert.equal(amanha.contadores.eventosHoje,0);
 assert.equal(amanha.contadores.eventosHistorico,5);
 assert.equal(amanha.tabuleiro.eventosNoCiclo,5);

 motor.registrarEventoEnsaio({pedidoId:'pedido-6'});
 motor.controlarCatracaEnsaio({acao:'ABRIR'});
 assert.equal(motor.controlarCatracaEnsaio({acao:'GIRAR'}).girou,true);
 assert.equal(motor.verificar().giros,1);
 assert.equal(motor.consultar().contadores.eventosHistorico,6);
 assert.equal(motor.consultar().contadores.ciclosHoje,1);

 assert.equal(motor.registrarEventoEnsaio({pedidoId:'pedido-6'}).repetida,true);
 assert.equal(motor.consultar().tabuleiro.eventosNoCiclo,0);
 assert.equal(validarIdentidade(file).integridade,'ok');
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare(
  "SELECT COUNT(*) AS n FROM sqlite_master WHERE name LIKE 'akitemm_%'"
 ).get().n,0);
 const env=process.env.NODE_ENV;
 try{
  process.env.NODE_ENV='production';
  assert.throws(()=>motor.registrarCompraEnsaio({
   titularId:ids[0].titularId,pedidoId:'pedido-produ'
  }),/LOOP_MOTOR_SEM_COMPROVANTE_PRODUTIVO/);
  assert.throws(()=>motor.verificar(),/LOOP_MOTOR_ENSAIO_PROIBIDO_PRODUCAO/);
 }finally{
  if(env===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=env;
 }
 db.close();
});
test('três contas e administrador veem o mesmo motor, sem acesso cruzado',async t=>{
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON');
 t.after(()=>db.close());
 const contas=new IdentidadeClienteLoopReal({...config(),banco:db});
 const motor=new MotorLoopIntegradoSQLite({banco:db});
 const ids=await criarTitulares(contas,3);
 for(let i=0;i<3;i++)motor.registrarCompraEnsaio({
  titularId:ids[i].titularId,pedidoId:'pedido-'+(i+1)
 });
 const auditoria=new AuditoriaOperacionalSQLite({banco:db,
  chaveAuditoria:randomBytes(32)});
 const manutencao=new ManutencaoComercialSQLite({banco:db,auditoria});
 const catalogo=new CatalogoMultiDistribuidoresSQLite({
  banco:db,distribuidorHomologado:()=>false,auditoria,manutencao
 });
 const controle=new ControleEconomicoLojaSQLite({banco:db,auditoria,manutencao});
 const senhaAdmin='CredencialSeparadaSomenteTeste2026!segura';
 const sessoes=new SessaoAdminComercialSQLite({banco:db,
  chaveAdmin:randomBytes(32),credencialAdmin:senhaAdmin});
 const app=criarAppIdentidadeLoop({
  contas,motorLoop:motor,origemHttps:ORIGEM,permitirCadastro:true,
  adminComercial:{catalogo,controle,sessoes,auditoria,manutencao,
   operacaoCatraca:new OperacaoCatracaAdminSQLite({banco:db,motor})}
 });
 const server=app.listen(0,'127.0.0.1');
 await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(base+'/api/loop/estado')).status,401);
 assert.equal((await fetch(base+'/api/admin/loop/estado')).status,401);
 const cookies=[];
 for(const id of ids){
  const r=await fetch(base+'/api/contas/entrar',{method:'POST',headers:{
   Origin:ORIGEM,'Content-Type':'application/json'
  },body:JSON.stringify({nick:id.nick,senha:SENHA})});
  assert.equal(r.status,200);
  assert.equal((await r.json()).motorLoopInterno,true);
  cookies.push(r.headers.get('set-cookie').split(';')[0]);
 }
 for(let i=0;i<3;i++){
  const headers={Cookie:cookies[i]};
  const r=await fetch(base+'/api/loop/estado?titularId='+ids[(i+1)%3].titularId,{headers});
  assert.equal(r.status,200);
  const m=await r.json();
  assert.equal(m.fonte,'IDENTIDADE_E_MOTOR_MESMO_SQLITE');
  assert.equal(m.minhasPosicoes.length,1);
  assert.equal(m.minhasPosicoes[0].numero,i+1);
  assert.equal(m.posicoesReais,0);
  assert.equal((await fetch(base+'/loja',{headers})).status,200);
  assert.equal((await fetch(base+'/api/admin/loop/estado',{headers})).status,401);
  assert.equal((await fetch(base+'/api/loop/registrar-compra',{
   method:'POST',headers:{...headers,Origin:ORIGEM,'Content-Type':'application/json'},
   body:JSON.stringify({pedidoId:'forjado'})
  })).status,404);
  assert.equal((await fetch(base+'/api/checkout/finalizar',{headers})).status,503);
 }
 const r=await fetch(base+'/administrador/entrar',{
  method:'POST',redirect:'manual',headers:{Origin:ORIGEM,
   'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({senha:senhaAdmin})
 });
 assert.equal(r.status,303);
 const adminCookie=r.headers.get('set-cookie').split(';')[0];
 const total=await fetch(base+'/api/admin/loop/estado',{headers:{Cookie:adminCookie}});
 assert.equal(total.status,200);
 assert.equal((await total.json()).filaB,3);
 assert.equal((await fetch(base+'/api/loop/estado',{
  headers:{Cookie:adminCookie}})).status,401);
 const html=await fetch(base+'/administrador',{headers:{Cookie:adminCookie}});
 const pagina=await html.text();
 assert.match(pagina,/id="loopAdminEstado"/);
 for(const id of ['modoCatracaAdmin','limiteCatracaAdmin','inicioCatracaAdmin',
  'fimCatracaAdmin','pausarCatracaAdmin','liberarCatracaAdmin',
  'salvarCatracaAdmin','girarCatracaAdmin','estadoCatracaAdmin'])
  assert.match(pagina,new RegExp('id="'+id+'"'));
 const ctrl='/api/admin/loop/controle';
 assert.equal((await fetch(base+ctrl)).status,401);
 assert.equal((await fetch(base+ctrl,{headers:{Cookie:cookies[0]}})).status,401);
 const inicial=await fetch(base+ctrl,{headers:{Cookie:adminCookie}});
 assert.equal(inicial.status,200);
 const estado=await inicial.json();
 assert.equal(estado.modo,'PAUSADA');
 assert.equal(estado.financeiroReal,false);
 const ses=await (await fetch(base+'/api/admin/comercial/sessao',{
  headers:{Cookie:adminCookie}
 })).json();
 const requisicao={acao:'CONFIGURAR',modo:'MANUAL',janelaInicio:'00:00',
  janelaFim:'00:00',limiteDiario:3,revisaoEsperada:estado.revisao,
  motivo:'CONTROLE_EXCLUSIVO_DO_OPERADOR'};
 const url=base+ctrl;
 const chamada=(body,headers)=>fetch(url,{method:'POST',headers,
  body:JSON.stringify(body)});
 assert.equal((await chamada(requisicao,{Cookie:adminCookie,
  Origin:ORIGEM,'Content-Type':'application/json'})).status,403);
 assert.equal((await chamada(requisicao,{Cookie:cookies[0],
  Origin:ORIGEM,'Content-Type':'application/json',
  'X-Loop-Admin-Csrf':ses.csrfToken})).status,401);
 const cab={Cookie:adminCookie,Origin:ORIGEM,
  'Content-Type':'application/json','X-Loop-Admin-Csrf':ses.csrfToken};
 const mudou=await chamada(requisicao,cab);
 assert.equal(mudou.status,200);
 assert.equal((await mudou.json()).modo,'MANUAL');
 assert.equal((await chamada(requisicao,cab)).status,409);
 const naoGira=await chamada({acao:'GIRAR'},cab);
 assert.equal(naoGira.status,200);
 assert.equal((await naoGira.json()).girou,false);
 assert.equal(motor.consultar().catraca.giros,0);
 assert.equal(motor.verificar().compras,3);
 // Mesmo POST do botão Salvar, seguido das leituras dos dois perfis.
 const programacao={acao:'CONFIGURAR',modo:'AUTOMATICA',
  janelaInicio:'09:00',janelaFim:'18:00',metaCentrosDia:5,
  metaDataAlvo:null,limiteDiario:null,revisaoEsperada:estado.revisao+1,
  motivo:'CONFERIR_RELOGIO_DUAS_VISOES'};
 assert.equal((await chamada(programacao,cab)).status,200);
 const operador=await (await fetch(base+ctrl,{headers:{Cookie:adminCookie}})).json();
 const cliente=await (await fetch(base+'/api/loop/estado',{
  headers:{Cookie:cookies[0]}})).json();
 assert.deepEqual(operador.agenda.contadores,cliente.agenda.contadores);
 assert.deepEqual(cliente.contadores,cliente.agenda.contadores);
 for(const agenda of [operador.agenda,cliente.agenda]){
  assert.equal(agenda.abertura,'09:00');
  assert.equal(agenda.fechamento,'18:00');
  assert.equal(agenda.metaLotes.quantidade,5);
  assert.equal(agenda.metaLotes.intervaloLuzSegundos,1080);
  assert.equal(agenda.metaLotes.proximaLuzPrevistaEmMs,
   operador.proximaLuzPrevistaEmMs);
 }
 assert.equal(motor.consultar().catraca.giros,0);
});

test('agenda, limite diario e pausas controlam giros; filas entram mesmo pausada e resistem ao reinicio',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'loop-catraca-admin-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const arquivo=path.join(dir,'contas.sqlite');
 let banco=new DatabaseSync(arquivo);
 banco.exec('PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL');
 const contas=new IdentidadeClienteLoopReal({...config(),banco});
 let motor=new MotorLoopIntegradoSQLite({banco});
 const ids=await criarTitulares(contas,12);
 let agora=new Date('2026-11-10T12:00:00Z'); // 09:00 America/Sao_Paulo
 let catraca=new OperacaoCatracaAdminSQLite({banco,motor,agora:()=>agora});
 assert.equal(catraca.consultar().modo,'PAUSADA');
 for(let i=0;i<12;i++){
  motor.registrarCompraEnsaio({titularId:ids[i].titularId,pedidoId:'compra-'+i});
 }
 assert.equal(motor.consultar().filaB,12);
 assert.equal(catraca.consultar().filaB,12,'a fila nao depende da catraca');
 motor.prepararTabuleiroEnsaio();
 for(let i=0;i<6;i++)
  assert.equal(motor.registrarEventoEnsaio({pedidoId:'compra-'+i}).eventosNoCiclo,i+1);
 assert.equal(catraca.executarGiro().motivo,'PAUSADA_PELO_ADMINISTRADOR');
 assert.equal(motor.consultar().tabuleiro.eventosNoCiclo,6);
 const atual=catraca.consultar();
 assert.throws(()=>catraca.configurar({modo:'MANUAL',
  janelaInicio:'08:00',janelaFim:'10:00',limiteDiario:1,
  revisaoEsperada:999,motivo:'CONFLITO_ESPERADO'}),
  {codigo:'CATRACA_ADMIN_REVISAO_DESATUALIZADA'});
 assert.equal(catraca.consultar().revisao,atual.revisao);
 catraca.configurar({modo:'MANUAL',janelaInicio:'08:00',janelaFim:'10:00',
  limiteDiario:1,revisaoEsperada:atual.revisao,motivo:'LIBERAR_GIROS_DO_DIA'});
 assert.equal(catraca.executarGiro().girou,true);
 assert.equal(motor.consultar().catraca.giros,1);
 for(let i=6;i<12;i++)
  assert.equal(motor.registrarEventoEnsaio({pedidoId:'compra-'+i}).eventosNoCiclo,i-5);
 assert.equal(catraca.executarGiro().motivo,'LIMITE_DIARIO_DEFINIDO_PELO_ADMINISTRADOR');
 assert.equal(motor.consultar().tabuleiro.eventosNoCiclo,6);
 assert.equal(catraca.verificar().integridade,'OK');
 assert.equal(validarIdentidade(arquivo).integridade,'ok');
 catraca.configurar({modo:'AUTOMATICA',janelaInicio:'08:00',janelaFim:'10:00',
  limiteDiario:1,metaCentrosDia:1,metaDataAlvo:null,
  revisaoEsperada:2,motivo:'AGENDA_SEM_GIRO_FORA_DO_LIMITE'});
 assert.equal(catraca.processarAgenda().girou,false);
 agora=new Date('2026-11-11T12:00:00Z');
 assert.equal(catraca.consultar().girosHoje,0);
 assert.equal(catraca.processarAgenda().girou,true);
 assert.equal(catraca.consultar().girosHoje,1);
 assert.equal(catraca.processarAgenda().girou,false);
 assert.equal(motor.verificar().giros,2);
 banco.close();
 banco=new DatabaseSync(arquivo);banco.exec('PRAGMA foreign_keys=ON');
 t.after(()=>banco.close());
 motor=new MotorLoopIntegradoSQLite({banco});
 catraca=new OperacaoCatracaAdminSQLite({banco,motor,agora:()=>agora});
 assert.equal(catraca.consultar().modo,'AUTOMATICA');
 assert.equal(catraca.consultar().girosHoje,1);
 assert.equal(catraca.verificar().girosAuditados,2);
 assert.equal(validarIdentidade(arquivo).integridade,'ok');
});

test('admin em modo produtivo salva horario e teto sem habilitar giro nao homologado',t=>{
 const banco=new DatabaseSync(':memory:');
 t.after(()=>banco.close());
 new IdentidadeClienteLoopReal({...config(),banco});
 const motor=new MotorLoopIntegradoSQLite({banco});
 const catraca=new OperacaoCatracaAdminSQLite({banco,motor,
  agora:()=>new Date('2026-11-10T12:00:00Z')});
 const anterior=process.env.NODE_ENV;
 try{
  process.env.NODE_ENV='production';
  const result=catraca.configurar({modo:'AUTOMATICA',
   janelaInicio:'09:00',janelaFim:'17:00',limiteDiario:75,
   revisaoEsperada:1,motivo:'PARAMETROS_ADMIN_PARA_HOMOLOGACAO'});
  assert.equal(result.modo,'AUTOMATICA');
  assert.equal(result.limiteDiario,75);
  assert.equal(result.habilitadoSomenteEnsaio,false);
  assert.equal(result.politicaOperacionalConfiguravel,true);
  assert.equal(result.podeGirar,false);
  assert.equal(motor.consultar().catraca.estado,'PAUSADA');
  assert.throws(()=>catraca.executarGiro(),
   {codigo:'CATRACA_MOTOR_PRODUTIVO_NAO_HOMOLOGADO'});
  assert.equal(catraca.processarAgenda().girou,false);
  assert.equal(banco.prepare(
   'SELECT COUNT(*) AS n FROM loop_real_catraca_admin_giros'
  ).get().n,0);
 }finally{
  if(anterior===undefined)delete process.env.NODE_ENV;
  else process.env.NODE_ENV=anterior;
 }
 assert.equal(catraca.verificar().integridade,'OK');
});
