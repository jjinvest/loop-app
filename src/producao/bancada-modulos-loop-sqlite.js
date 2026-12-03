'use strict';
// Bancada operacional persistente e ISOLADA: usa exatamente o motor de
// filas/tabuleiro do LOOP, mas apenas tabelas loop_teste_*.
// A porteira da fila e o andamento da catraca sao comandos separados.
// Nunca importar contas, pedidos, saldos ou posicoes de clientes.
const {SimuladorLoop}=require('../domain/simulador-loop');
const {avaliarExecucaoDistribuicao}=require('../domain/politica-execucao-distribuicao-loop');
const {agoraLocal,minutos}=require('../domain/agenda-catraca-loop');
const {createHash,createHmac}=require('node:crypto');
const MODULOS=Object.freeze(['FILA','CATRACA']);
const OPERACAO=/^[a-zA-Z0-9:_-]{8,120}$/;
function falha(codigo){const e=new Error(codigo);e.codigo=codigo;throw e;}
function diaAnterior(d){return new Date(Date.parse(d+'T12:00:00Z')-86400000)
 .toISOString().slice(0,10);}
// Identificador opaco e exclusivo da conferência; nunca guarda nick/CPF da conta.
function chaveTitularConferencia(chave,titularId){
 if(!Buffer.isBuffer(chave)||chave.length!==32||typeof titularId!=='string'||!titularId)
  falha('CONFERENCIA_TITULAR_INVALIDO');
 return createHmac('sha256',chave).update('LOOP-CONFERENCIA-TITULAR-V1:'+titularId).digest('hex');
}
class BancadaModulosLoopSQLite{
 constructor({banco,consultarAgenda,agora=()=>Date.now()}={}){
  if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function'||
     typeof consultarAgenda!=='function'||typeof agora!=='function')
   falha('BANCADA_CONFIGURACAO_INVALIDA');
  this.db=banco;this.consultarAgenda=consultarAgenda;this.agora=agora;
  this.db.exec([
   'CREATE TABLE IF NOT EXISTS loop_teste_modulos_estado(',
   "modulo TEXT PRIMARY KEY CHECK(modulo IN ('FILA','CATRACA')),",
   'snapshot TEXT NOT NULL,porteira_aberta INTEGER NOT NULL DEFAULT 0',
   'CHECK(porteira_aberta IN (0,1)),',
   'catraca_ativa INTEGER NOT NULL DEFAULT 0 CHECK(catraca_ativa IN (0,1)),',
   'geracao INTEGER NOT NULL DEFAULT 0 CHECK(geracao>=0),',
   'cursor_dia TEXT,cursor_luz INTEGER NOT NULL DEFAULT 0 CHECK(cursor_luz>=0),',
   'atualizado_em INTEGER NOT NULL);',
   'CREATE TABLE IF NOT EXISTS loop_teste_modulos_operacoes(',
   'id TEXT PRIMARY KEY,modulo TEXT NOT NULL,',
   'payload_hash TEXT NOT NULL,resultado TEXT NOT NULL,',
   'registrado_em INTEGER NOT NULL);',
   'CREATE INDEX IF NOT EXISTS loop_teste_modulos_operacoes_ordem',
   'ON loop_teste_modulos_operacoes(modulo,registrado_em);'
  ].join(' '));
  // Livro exclusivo do SQLite de testes. Nenhuma tabela de identidade/PSP.
  this.db.exec([
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_lotes(geracao INTEGER PRIMARY KEY,preparado_em INTEGER NOT NULL);',
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_execucao(geracao INTEGER PRIMARY KEY,programacao TEXT NOT NULL,marco INTEGER NOT NULL,ultimo_evento INTEGER);',
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_arquivo(geracao INTEGER PRIMARY KEY,snapshot TEXT NOT NULL,registrado_em INTEGER NOT NULL);',
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_recebimentos(geracao INTEGER NOT NULL,numero INTEGER NOT NULL,',
   'pedido TEXT NOT NULL UNIQUE,valor INTEGER NOT NULL CHECK(valor=25000),recebido_em INTEGER NOT NULL,',
   "tipo TEXT NOT NULL CHECK(tipo IN ('DOURADA','AZUL','CONFIRMADA')),PRIMARY KEY(geracao,numero));",
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_indicacoes(geracao INTEGER NOT NULL,referencia TEXT NOT NULL,',
   'indicador INTEGER NOT NULL,indicado INTEGER NOT NULL,PRIMARY KEY(geracao,referencia),UNIQUE(geracao,indicado));',
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_titulares(geracao INTEGER NOT NULL,posicao INTEGER NOT NULL,chave TEXT NOT NULL,registrado_em INTEGER NOT NULL,PRIMARY KEY(geracao,posicao));',
   'CREATE INDEX IF NOT EXISTS loop_teste_fluxo_titulares_chave ON loop_teste_fluxo_titulares(geracao,chave);',
   'CREATE TRIGGER IF NOT EXISTS loop_teste_fluxo_titular_sem_update BEFORE UPDATE ON loop_teste_fluxo_titulares BEGIN SELECT RAISE(ABORT,\'vinculo imutavel\'); END;',
   'CREATE TRIGGER IF NOT EXISTS loop_teste_fluxo_titular_sem_delete BEFORE DELETE ON loop_teste_fluxo_titulares BEGIN SELECT RAISE(ABORT,\'vinculo imutavel\'); END;',
   'CREATE TABLE IF NOT EXISTS loop_teste_fluxo_lancamentos(geracao INTEGER NOT NULL,referencia TEXT NOT NULL,',
   'destino TEXT NOT NULL,valor INTEGER NOT NULL CHECK(valor>0),posicao INTEGER NOT NULL,',
   'registrado_em INTEGER NOT NULL,PRIMARY KEY(geracao,referencia));',
   'CREATE TRIGGER IF NOT EXISTS loop_teste_fluxo_lanc_sem_update BEFORE UPDATE ON loop_teste_fluxo_lancamentos BEGIN SELECT RAISE(ABORT,\'lancamento imutavel\'); END;',
   'CREATE TRIGGER IF NOT EXISTS loop_teste_fluxo_lanc_sem_delete BEFORE DELETE ON loop_teste_fluxo_lancamentos BEGIN SELECT RAISE(ABORT,\'lancamento imutavel\'); END;'
  ].join(' '));
  for(const modulo of MODULOS)this.db.prepare([
   'INSERT OR IGNORE INTO loop_teste_modulos_estado',
   '(modulo,snapshot,atualizado_em) VALUES(?,?,?)'
  ].join(' ')).run(modulo,JSON.stringify(this._novo().exportarSnapshot()),this.agora());
 }
 _novo(){const sim=new SimuladorLoop({relogio:()=>new Date(this.agora()).toISOString()});
  sim.filas.travaPromocaoAtiva=true;return sim;}
 _linha(modulo){
  if(!MODULOS.includes(modulo))falha('BANCADA_MODULO_INVALIDO');
  const row=this.db.prepare(
   'SELECT * FROM loop_teste_modulos_estado WHERE modulo=?'
  ).get(modulo);
  if(!row)falha('BANCADA_ESTADO_INDISPONIVEL');
  return row;
 }
 _restaurar(row){
  const sim=SimuladorLoop.restaurarSnapshot(JSON.parse(row.snapshot),
   {relogio:()=>new Date(this.agora()).toISOString()});
  sim.filas.travaPromocaoAtiva=true;
  // A fronteira permanece FECHADA por padrao: nem mesmo o giro da
  // catraca pode retirar automaticamente uma posicao da fila.
  sim.tabuleiro.proximoDaFila=opcoes=>
   row.porteira_aberta===1?sim.filas.proximoDaFila(opcoes):null;
  return sim;
 }
 _transacao(modulo,idOperacao,payload,executar){
  if(!OPERACAO.test(idOperacao||''))
   falha('BANCADA_OPERACAO_INVALIDA');
  const hash=createHash('sha256').update(JSON.stringify({modulo,...payload}))
   .digest('hex');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const anterior=this.db.prepare(
    'SELECT modulo,payload_hash,resultado FROM loop_teste_modulos_operacoes WHERE id=?'
   ).get(idOperacao);
   if(anterior){
    if(anterior.modulo!==modulo||anterior.payload_hash!==hash)
     falha('BANCADA_REPLAY_DIVERGENTE');
    this.db.exec('COMMIT');
    return {...JSON.parse(anterior.resultado),repetida:true};
   }
   const row=this._linha(modulo),sim=this._restaurar(row);
   const resultado=executar({row,sim})||{};
   if(resultado.persistirOperacao===false){this.db.exec('COMMIT');return resultado;}
   const ts=this.agora();
   if(!Number.isSafeInteger(ts)||ts<1)
    falha('BANCADA_HORARIO_INVALIDO');
   this.db.prepare([
    'UPDATE loop_teste_modulos_estado SET snapshot=?,porteira_aberta=?,',
    'catraca_ativa=?,geracao=?,cursor_dia=?,cursor_luz=?,atualizado_em=?',
    'WHERE modulo=?'
   ].join(' ')).run(JSON.stringify(sim.exportarSnapshot()),
    row.porteira_aberta,row.catraca_ativa,row.geracao,row.cursor_dia,
    row.cursor_luz,ts,modulo);
   if(resultado.persistirOperacao!==false)this.db.prepare([
    'INSERT INTO loop_teste_modulos_operacoes',
    '(id,modulo,payload_hash,resultado,registrado_em) VALUES(?,?,?,?,?)'
   ].join(' ')).run(idOperacao,modulo,hash,JSON.stringify(resultado),ts);
   this.db.exec('COMMIT');
   return {...resultado,repetida:false};
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 _fluxo(geracao){
  if(!this.db.prepare('SELECT 1 FROM loop_teste_fluxo_lotes WHERE geracao=?').get(geracao))return null;
  const receb=this.db.prepare('SELECT COUNT(*) AS quantidade,COALESCE(SUM(valor),0) AS total FROM loop_teste_fluxo_recebimentos WHERE geracao=?').get(geracao);
  const destinos={LOOP_CENTRO:0,LOOP_ESQUERDA:0,LOOP_DIREITA:0,LOOP_DOURADAS:0,BONUS:0};
  const linhas=this.db.prepare('SELECT destino,SUM(valor) AS total FROM loop_teste_fluxo_lancamentos WHERE geracao=? GROUP BY destino').all(geracao);
  for(const x of linhas){
   if(!Object.hasOwn(destinos,x.destino))falha('FLUXO_DESTINO_INVALIDO');
   destinos[x.destino]=x.total;
  }
  // O direito nasce na confirmação. Pagamento consome apenas a reserva disponível.
  destinos.LOOP_DIREITA-=destinos.BONUS;
  if(destinos.LOOP_DIREITA<0)falha('FLUXO_RESERVA_NEGATIVA');
  const distribuido=Object.values(destinos).reduce((n,v)=>n+v,0),saldo=receb.total-distribuido;
  if(!Number.isSafeInteger(saldo)||saldo<0)falha('FLUXO_CAIXA_DIVERGENTE');
  const eventos=this.db.prepare("SELECT COUNT(*) AS n FROM loop_teste_fluxo_lancamentos WHERE geracao=? AND destino!='BONUS'").get(geracao).n;
  const ultimos=this.db.prepare('SELECT referencia,destino,valor,posicao,registrado_em FROM loop_teste_fluxo_lancamentos WHERE geracao=? ORDER BY rowid DESC LIMIT 12').all(geracao);
  const indicacoes=this.db.prepare('SELECT COUNT(*) AS n FROM loop_teste_fluxo_indicacoes WHERE geracao=?').get(geracao).n;
  const row=this._linha('CATRACA'),agenda=this.consultarAgenda();
  const cadencia=this.db.prepare('SELECT * FROM loop_teste_fluxo_execucao WHERE geracao=?').get(geracao);
  const agora=this.agora(),hoje=agoraLocal(agora).dia;
  const tabuleiro=JSON.parse(row.snapshot).tabuleiro;
  const ciclos=tabuleiro.ciclosConcluidos;
  const tempos=ciclos.map(c=>Date.parse(c.concluidoEm||c.registradoEm||''));
  const inicioDia=Date.parse(hoje+'T00:00:00-03:00');
  const inicio24h=agora-86400000;
  const contagem=this.db.prepare("SELECT SUM(CASE WHEN registrado_em>=? THEN 1 ELSE 0 END) hoje,SUM(CASE WHEN registrado_em>? THEN 1 ELSE 0 END) ultimas24h FROM loop_teste_fluxo_lancamentos WHERE geracao=? AND destino!='BONUS' AND registrado_em<=?").get(inicioDia,inicio24h,geracao,agora);
  const contadores={eventosHistorico:eventos,eventosHoje:contagem.hoje||0,eventos24h:contagem.ultimas24h||0,
   ciclosHoje:tempos.filter(em=>em>=inicioDia&&em<=agora).length,
   ciclos24h:tempos.filter(em=>em>inicio24h&&em<=agora).length,
   ciclosHistorico:ciclos.length};
  let execucao=avaliarExecucaoDistribuicao({agenda,agoraMs:agora,girosHoje:contadores.ciclosHoje,
   ativa:row.catraca_ativa===1,ultimoEventoEm:cadencia?.ultimo_evento??null,
   marcoExecucaoEm:cadencia?.marco??this.agora()});
  const diaMeta=agenda.metaDataAlvo;
  const turnoNoturnoAindaValido=diaMeta===execucao.dia&&agora<=execucao.fechamentoEmMs;
  const metaDiaria=agenda.modo==='AUTOMATICA'&&
   (!diaMeta||diaMeta===hoje||turnoNoturnoAindaValido)?agenda.metaCentrosDia:0;
  // A ausência de centro não substitui o estado de uma meta vencida.
  if(row.catraca_ativa===1&&!tabuleiro.centro&&agenda.modo!=='PAUSADA'&&
     (!diaMeta||diaMeta===hoje||turnoNoturnoAindaValido))
   execucao={...execucao,podeExecutar:false,motivo:row.porteira_aberta===1?'AGUARDANDO_CENTRO':'AGUARDANDO_PORTEIRA'};
  const relogioDiario={dataHoje:hoje,metaCentrosDia:metaDiaria,
   metaDataAlvo:metaDiaria>0?(diaMeta||hoje):null,
   abertura:agenda.janelaInicio,fechamento:agenda.janelaFim,
   proximoEmMs:execucao.proximaLuzPrevistaEmMs??null};
  return {financeiroReal:false,origem:'RECEBIMENTOS_FICTICIOS_SQLITE',execucao,contadores,relogioDiario,
   // Este lote persistido contém exclusivamente vendas de PDFs.
   // Cursos e físicos não fazem parte deste cenário; não inferir vendas reais.
   vendasPorTipo:{pdfs:receb.quantidade,cursos:0,fisicos:0},
   produtos:receb.quantidade,agoraServidorMs:agora,recebidoCentavos:receb.total,distribuidoCentavos:distribuido,
   saldoCentavos:saldo,destinos,eventos,ultimos,
   comissoesDevidasCentavos:indicacoes*2500,
   bonusPorPosicao:this.db.prepare("SELECT i.indicador AS posicaoId,COUNT(*) AS indicacoes,COUNT(*)*2500 AS devidoCentavos,COALESCE(SUM(l.valor),0) AS bonusCentavos,COUNT(*)*2500-COALESCE(SUM(l.valor),0) AS pendenteCentavos FROM loop_teste_fluxo_indicacoes i LEFT JOIN loop_teste_fluxo_lancamentos l ON l.geracao=i.geracao AND l.referencia=i.referencia AND l.destino='BONUS' WHERE i.geracao=? GROUP BY i.indicador ORDER BY i.indicador").all(geracao),
   intervaloSegundos:metaDiaria>0?execucao.intervaloMs/1000:null,
   comissoes:indicacoes,comissoesPendentesCentavos:indicacoes*2500-destinos.BONUS,indicadores:this.db.prepare('SELECT COUNT(DISTINCT indicador) AS n FROM loop_teste_fluxo_indicacoes WHERE geracao=?').get(geracao).n,valorEventoCentavos:25000};
 }
 _lancamento(geracao,referencia,destino,valor,posicao){
  this.db.prepare('INSERT INTO loop_teste_fluxo_lancamentos VALUES(?,?,?,?,?,?)')
   .run(geracao,referencia,destino,valor,posicao,this.agora());
 }
 _vincularIndicacaoConfirmada(row,sim,indicadorId,indicadoId){
  const receb=this.db.prepare('SELECT tipo FROM loop_teste_fluxo_recebimentos WHERE geracao=? AND numero=?');
  const posicoes=[...sim.filas.vendasRegistradas.values()];
  const indicador=posicoes.find(p=>p.id===indicadorId),indicado=posicoes.find(p=>p.id===indicadoId);
  if(!indicador||!indicado||indicador.participanteId===indicado.participanteId||
     indicador.empresa===true||indicado.empresa===true||
     indicador.statusAdesao==='PENDENTE'||indicado.statusAdesao==='PENDENTE'||
     receb.get(row.geracao,indicadorId)?.tipo!=='CONFIRMADA'||
     receb.get(row.geracao,indicadoId)?.tipo!=='CONFIRMADA')
   falha('FLUXO_INDICACAO_NAO_CONFIRMADA');
  const ref='indicacao-'+row.geracao+'-'+indicadoId;
  const anterior=this.db.prepare('SELECT indicador FROM loop_teste_fluxo_indicacoes WHERE geracao=? AND indicado=?').get(row.geracao,indicadoId);
  if(anterior){
   if(anterior.indicador!==indicadorId)falha('FLUXO_INDICACAO_TITULAR_DIVERGENTE');
   return {referencia:ref,repetida:true};
  }
  sim.registrarIndicacaoSimulada({indicadorId:indicador.participanteId,
   posicaoAlvoId:indicadorId,eventoId:ref,convidouEm:indicado.entrouEm});
  this.db.prepare('INSERT INTO loop_teste_fluxo_indicacoes VALUES(?,?,?,?)')
   .run(row.geracao,ref,indicadorId,indicadoId);
  return {referencia:ref,repetida:false};
 }
 _creditarBonusConfirmados(row){
  const f=this._fluxo(row.geracao);
  if(!f)falha('FLUXO_LOTE_NAO_PREPARADO');
  let reserva=f.destinos.LOOP_DIREITA,creditados=0;
  const pendentes=this.db.prepare([
   'SELECT i.referencia,i.indicador FROM loop_teste_fluxo_indicacoes i',
   'JOIN loop_teste_fluxo_recebimentos r ON r.geracao=i.geracao AND r.numero=i.indicado',
   'JOIN loop_teste_fluxo_recebimentos autor ON autor.geracao=i.geracao AND autor.numero=i.indicador',
   'LEFT JOIN loop_teste_fluxo_lancamentos l ON l.geracao=i.geracao AND l.referencia=i.referencia',
   "WHERE i.geracao=? AND r.tipo='CONFIRMADA' AND autor.tipo='CONFIRMADA' AND i.indicador!=i.indicado AND l.referencia IS NULL ORDER BY i.indicado"
  ].join(' ')).all(row.geracao);
  for(const p of pendentes){
   if(reserva<2500)break;
   this._lancamento(row.geracao,p.referencia,'BONUS',2500,p.indicador);
   reserva-=2500;creditados++;
  }
  return {creditados,financeiro:this._fluxo(row.geracao)};
 }
 registrarIndicacaoConfirmada({idOperacao,indicadorPosicaoId,indicadoPosicaoId}={}){
  return this._transacao('CATRACA',idOperacao,{acao:'INDICACAO_CONFIRMADA',indicadorPosicaoId,indicadoPosicaoId},({row,sim})=>{
   const vinculo=this._vincularIndicacaoConfirmada(row,sim,indicadorPosicaoId,indicadoPosicaoId);
   return {...vinculo,...this._creditarBonusConfirmados(row)};
  });
 }
 vincularTitularConferencia({idOperacao,posicaoId,chaveTitular}={}){
  if(!Number.isSafeInteger(posicaoId)||posicaoId<1||! /^[a-f0-9]{64}$/.test(chaveTitular||''))
   falha('CONFERENCIA_VINCULO_INVALIDO');
  return this._transacao('CATRACA',idOperacao,{acao:'VINCULAR_TITULAR_CONFERENCIA',posicaoId,chaveTitular},({row,sim})=>{
   const receb=this.db.prepare('SELECT tipo FROM loop_teste_fluxo_recebimentos WHERE geracao=? AND numero=?').get(row.geracao,posicaoId);
   const p=[...sim.filas.filaA,...sim.filas.filaB,sim.tabuleiro.centro,...sim.tabuleiro.vagas].find(x=>x?.id===posicaoId);
   const anterior=this.db.prepare('SELECT chave FROM loop_teste_fluxo_titulares WHERE geracao=? AND posicao=?').get(row.geracao,posicaoId);
   if(anterior){
    if(anterior.chave!==chaveTitular)falha('CONFERENCIA_VINCULO_JA_DEFINIDO');
    return {posicaoId,vinculado:true,financeiroReal:false,jaVinculado:true};
   }
   if(row.catraca_ativa===1||!receb||receb.tipo==='DOURADA'||!p||p.empresa===true)
    falha('CONFERENCIA_POSICAO_NAO_VINCULAVEL');
   if(this.db.prepare("SELECT 1 FROM loop_teste_fluxo_lancamentos WHERE geracao=? AND posicao=? AND destino IN ('LOOP_CENTRO','BONUS')").get(row.geracao,posicaoId))
    falha('CONFERENCIA_POSICAO_JA_CREDITADA');
   if(this.db.prepare('SELECT COUNT(*) n FROM loop_teste_fluxo_titulares WHERE geracao=? AND chave=?').get(row.geracao,chaveTitular).n>=10)
    falha('CONFERENCIA_LIMITE_TITULAR');
   this.db.prepare('INSERT INTO loop_teste_fluxo_titulares VALUES(?,?,?,?)').run(row.geracao,posicaoId,chaveTitular,this.agora());
   return {posicaoId,vinculado:true,financeiroReal:false};
  });
 }
 consultarTitularConferencia(chaveTitular){
  if(!/^[a-f0-9]{64}$/.test(chaveTitular||''))falha('CONFERENCIA_TITULAR_INVALIDO');
  const {geracao}=this._linha('CATRACA');
  const posicoes=this.db.prepare([
   "SELECT v.posicao AS numero,v.registrado_em AS vinculadoEm,COALESCE(SUM(CASE WHEN l.destino='LOOP_CENTRO' THEN l.valor ELSE 0 END),0) AS participacaoCentavos,",
   "COALESCE(SUM(CASE WHEN l.destino='BONUS' THEN l.valor ELSE 0 END),0) AS bonusCentavos",
   'FROM loop_teste_fluxo_titulares v LEFT JOIN loop_teste_fluxo_lancamentos l ON l.geracao=v.geracao AND l.posicao=v.posicao',
   'WHERE v.geracao=? AND v.chave=? GROUP BY v.posicao ORDER BY v.posicao'
  ].join(' ')).all(geracao,chaveTitular);
  const participacaoCentavos=posicoes.reduce((n,p)=>n+p.participacaoCentavos,0);
  const bonusCentavos=posicoes.reduce((n,p)=>n+p.bonusCentavos,0);
  if(![participacaoCentavos,bonusCentavos].every(n=>Number.isSafeInteger(n)&&n>=0)||
     posicoes.some(p=>![p.vinculadoEm,p.participacaoCentavos,p.bonusCentavos]
      .every(n=>Number.isSafeInteger(n)&&n>=0)))
   falha('CONFERENCIA_LANCAMENTO_DIVERGENTE');
  return {origem:'LIVRO_CONFERENCIA_ISOLADO',financeiroReal:false,sacavel:false,
   geracao,posicoes,participacaoCentavos,bonusCentavos};
 }
 _prepararFluxo(row,sim,total=100){
  if(row.catraca_ativa===1)falha('BANCADA_CATRACA_ATIVA');
  const anterior=this._fluxo(row.geracao);
  if(anterior&&(anterior.produtos===total||total===100))
   return {preparado:true,jaPreparado:true,posicoes:anterior.produtos};
  if(anterior)this.db.prepare('INSERT INTO loop_teste_fluxo_arquivo VALUES(?,?,?)')
   .run(row.geracao,JSON.stringify(sim.exportarSnapshot()),this.agora());
  Object.assign(sim,this._novo());
  row.geracao++;row.porteira_aberta=0;row.catraca_ativa=0;
  row.cursor_dia=null;row.cursor_luz=0;
  sim.tabuleiro.proximoDaFila=()=>null;
  this.db.prepare('INSERT INTO loop_teste_fluxo_lotes VALUES(?,?)').run(row.geracao,this.agora());
  const azuis=new Set([2,8,12,18,22]),douradas=new Set([4,14,24,34,44,54,64,74,84,94]);
  const confirmadas=[];
  for(let i=1;i<=total;i++){
   const indice=(i-1)%100+1;
   const tipo=douradas.has(indice)?'DOURADA':azuis.has(indice)?'AZUL':'CONFIRMADA';
   const id='pdf-teste-'+row.geracao+'-'+i;
   const recebidoEm=this.agora()-30*86400000+Math.floor((i-1)*30*86400000/total);
   const p=sim.registrarPosicaoSimulada({nome:tipo==='DOURADA'?'LOOP':'P'+String(i).padStart(3,'0'),
    participanteId:tipo==='DOURADA'?'LOOP_EMPRESA':'participante-teste-'+i,
    vendaId:id,adesaoPendente:tipo==='AZUL'});
   const pos=sim.filas.filaB.find(x=>x.id===p.posicao.id);
   pos.entrouEm=new Date(recebidoEm).toISOString();
   if(tipo==='DOURADA')Object.assign(pos,{empresa:true,titularOperacional:'LOOP_EMPRESA',statusAdesao:'POSICAO_LOOP'});
   if(tipo==='CONFIRMADA')confirmadas.push(pos);
   this.db.prepare('INSERT INTO loop_teste_fluxo_recebimentos VALUES(?,?,?,?,?,?)')
    .run(row.geracao,pos.id,id,25000,recebidoEm,tipo);
  }
  // Dez indicadores a cada 100 posições dividem os demais confirmados; convite único.
  const indicadores=total/10;
  // Cada confirmação gera um direito; o pagamento sai uma única vez da reserva disponível.
  for(let i=indicadores;i<confirmadas.length;i++){
   const indicador=confirmadas[(i-indicadores)%indicadores],indicado=confirmadas[i];
   this._vincularIndicacaoConfirmada(row,sim,indicador.id,indicado.id);
  }
  this._creditarBonusConfirmados(row);
  return {preparado:true,posicoes:total,douradas:total/10,azuis:total/20,confirmadas:total*85/100,
   filaA:sim.filas.filaA.length,filaB:sim.filas.filaB.length,financeiro:this._fluxo(row.geracao)};
 }
 _pulsoFluxo(row,sim){
  const f=this._fluxo(row.geracao);
  if(!f||f.saldoCentavos<25000||!sim.tabuleiro.centro){
   row.catraca_ativa=0;
   return {processado:false,motivo:'CAIXA_INSUFICIENTE_OU_SEM_CENTRO'};
  }
  const recebimento=this.db.prepare('SELECT pedido FROM loop_teste_fluxo_recebimentos WHERE geracao=? ORDER BY numero LIMIT 1 OFFSET ?').get(row.geracao,f.eventos);
  if(!recebimento)falha('FLUXO_RECEBIMENTO_AUSENTE');
  const id=recebimento.pedido;
  const luz=sim.registrarVendaNoCicloSimulada({vendaId:id});
  this._lancamento(row.geracao,id,luz.venda.destinoCofre,25000,luz.venda.posicaoCentroId);
  this._creditarBonusConfirmados(row);
  let giro=null;
  if(luz.estado.vendasNoCiclo===6){
   sim.abrirCatraca();giro=sim.tentarGiro();sim.pausarCatraca();
   if(!giro.girou)falha('BANCADA_CATRACA_MOVIMENTO_NEGADO');
  }
  const depois=this._fluxo(row.geracao);
  if(depois.saldoCentavos<25000||!sim.tabuleiro.centro)row.catraca_ativa=0;
  return {processado:true,ordem:luz.venda.ordem,girou:giro?.girou===true,
   destino:luz.venda.destinoCofre,financeiro:depois};
 }
 _pulso(sim,id,porteiraAberta=false){
  if(!sim.tabuleiro.centro)falha('BANCADA_CATRACA_SEM_CENTRO');
  const luz=sim.registrarVendaNoCicloSimulada({vendaId:id});
  let giro=null;
  if(luz.estado.vendasNoCiclo===6){
   sim.abrirCatraca();
   giro=sim.tentarGiro();
   sim.pausarCatraca();
   if(giro.girou!==true)falha('BANCADA_CATRACA_MOVIMENTO_NEGADO');
  }
  return {luzExecutada:true,ordem:luz.venda.ordem,
   girou:giro?.girou===true,
   centroConcluido:giro?.centroConcluido?.nome||null,
   novaPosicao6:giro?.novaPosicao6?.nome||null,
   centrosConcluidos:sim.tabuleiro.ciclosConcluidos.length,
   semCentroAposGiro:giro?.girou===true&&!sim.tabuleiro.centro,
   eventosNoCiclo:sim.tabuleiro.vendasDoCiclo.length,
   porta:porteiraAberta?'ABERTA':'FECHADA'};
 }
 _progresso(agenda,ms){
  if(agenda?.modo!=='AUTOMATICA'||agenda.metaCentrosDia<1||
     !Number.isSafeInteger(agenda.metaCentrosDia)||
     agenda.metaCentrosDia>1000000)return null;
  const agora=agoraLocal(ms),inicio=minutos(agenda.janelaInicio),
   fim=minutos(agenda.janelaFim);
  const duracao=((fim-inicio+1440)%1440)||1440;
  let decorrido=agora.minuto-inicio;
  let dia=agora.dia;
  if(decorrido<0&&fim<=inicio){decorrido+=1440;dia=diaAnterior(dia);}
  if(decorrido<0||decorrido>duracao||
     (agenda.metaDataAlvo&&agenda.metaDataAlvo!==dia))return null;
  const total=agenda.metaCentrosDia*6;
  const luz=Math.min(total,Math.floor(
   (decorrido*60000+ms%60000)*total/(duracao*60000)));
  return {dia,luz,total};
 }
 consultar(){
  const result={fonte:'MOTOR_LOOP_ISOLADO_COM_SNAPSHOTS_SQLITE',
   testandoModulosSeparados:true};
  for(const modulo of MODULOS){
   const row=this._linha(modulo),sim=this._restaurar(row);
   const visualFila=(p,i)=>({
    id:p.id,numero:p.id,ordem:i+1,nome:p.nome,titular:p.participanteId,
    nickVisual:p.nome,empresa:p.empresa===true,dourada:p.empresa===true,
    pendente:p.statusAdesao==='PENDENTE',aceiteEnsaio:p.statusAdesao==='ACEITE_ENSAIO',
    origemFila:p.origemFila||p.fila,indicacoesVinculadas:p.indicacoesVinculadas||0
   });
   // Somente projeção de leitura: a posição carrega os dados que já
   // existiam na fila; não altera o snapshot, a catraca ou a contabilidade.
   const visualVaga=p=>p?{
    numero:p.id,nickVisual:/^[A-Za-z]{1,12}$/.test(p.nome)?p.nome:null,
    nome:p.nome,nomeVisualTeste:true,dourada:p.empresa===true,
    origemFila:p.origemFila||p.fila,
    pendente:p.statusAdesao==='PENDENTE',
    aceiteEnsaio:p.statusAdesao==='ACEITE_ENSAIO',
    indicacoesVinculadas:p.indicacoesVinculadas||0
   }:null;
   const financeiro=modulo==='CATRACA'?this._fluxo(row.geracao):null;
   let indicadoresComerciais=null;
   if(financeiro){
    const recebimentos=this.db.prepare('SELECT numero,pedido,tipo FROM loop_teste_fluxo_recebimentos WHERE geracao=?').all(row.geracao);
    const titulares=new Set();
    for(const r of recebimentos){
     const p=sim.filas.vendasRegistradas.get(r.pedido);
     if(!p||p.id!==r.numero)falha('FLUXO_RECEBIMENTO_POSICAO_DIVERGENTE');
     if(r.tipo!=='DOURADA')titulares.add(p.participanteId);
    }
    indicadoresComerciais={fonte:'SQLITE_COMERCIAL_CONFERENCIA',financeiroReal:false,
     totalClientes:titulares.size,totalProdutosVendidos:recebimentos.length};
   }
   result[modulo.toLowerCase()]={
    ...(modulo==='CATRACA'?{financeiro,indicadoresComerciais}:{}),
    porteiraAberta:row.porteira_aberta===1,
    catracaAtiva:row.catraca_ativa===1,
    filaA:sim.filas.filaA.map(visualFila),
    filaB:sim.filas.filaB.map(visualFila),
    tabuleiro:{centro:sim.tabuleiro.centro?.nome||null,
     centroPosicao:visualVaga(sim.tabuleiro.centro),
     vagas:sim.tabuleiro.vagas.map(p=>p?.nome||null),
     vagasPosicoes:sim.tabuleiro.vagas.map(visualVaga),
     eventosNoCiclo:sim.tabuleiro.vendasDoCiclo.length,
     centrosConcluidos:sim.tabuleiro.ciclosConcluidos.length,
     giros:sim.giros},
    cursorDia:row.cursor_dia,cursorLuz:row.cursor_luz,
    historico:this.db.prepare([
     'SELECT id,resultado,registrado_em FROM loop_teste_modulos_operacoes',
     'WHERE modulo=? ORDER BY registrado_em DESC,rowid DESC LIMIT 12'
    ].join(' ')).all(modulo).map(x=>({
     id:x.id,...JSON.parse(x.resultado),em:x.registrado_em
    }))
   };
  }
  const agenda=this.consultarAgenda();
  result.catraca.relogio={
   modo:agenda.modo,janelaInicio:agenda.janelaInicio,
   janelaFim:agenda.janelaFim,metaCentrosDia:agenda.metaCentrosDia
  };
  return result;
 }
 projetarDistribuicao(x){
  const f=x?.financeiro;
  if(f?.origem!=='RECEBIMENTOS_FICTICIOS_SQLITE'||f.financeiroReal!==false)return null;
  const bola=(p,i)=>p?{
   numero:p.numero,ordem:i+1,
   nome:p.dourada?'':'P'+String(p.numero).padStart(3,'0'),
   nomeVisualTeste:true,dourada:p.dourada===true,empresa:p.dourada===true,
   pendente:p.pendente===true,aceiteEnsaio:p.aceiteEnsaio===true,
   origemFila:p.origemFila,
   indicacoesVinculadas:p.indicacoesVinculadas||0
  }:null;
  return {
   fonte:'CONFERENCIA_ISOLADA_COMPARTILHADA',
   somenteLeitura:true,financeiroReal:false,sacavel:false,
   filaA:x.filaA.map(bola),filaB:x.filaB.map(bola),
   centro:bola(x.tabuleiro.centroPosicao,0),
   vagas:x.tabuleiro.vagasPosicoes.map(bola),
   giros:x.tabuleiro.giros,eventos:x.tabuleiro.eventosNoCiclo,
   agenda:{fluxoControlado:{
    ...f.relogioDiario,ativa:x.catracaAtiva,modo:f.execucao.modo,
    contadores:f.contadores,motivo:f.execucao.motivo,
    eventos:x.tabuleiro.eventosNoCiclo,total:f.eventos,limite:f.produtos,
    encerrado:f.saldoCentavos<25000,agoraServidorMs:f.agoraServidorMs
   }}
  };
 }
 comandar({idOperacao,acao,nome,posicaoId}={}){
  const fila=acao?.startsWith('FILA_'),catraca=acao?.startsWith('CATRACA_');
  if(!fila&&!catraca)falha('BANCADA_ACAO_INVALIDA');
  const modulo=fila?'FILA':'CATRACA';
  const agenda=catraca?this.consultarAgenda():null;
  return this._transacao(modulo,idOperacao,{acao,nome,posicaoId},({row,sim})=>{
   if(acao==='CATRACA_PREPARAR_100')return this._prepararFluxo(row,sim);
   if(acao==='CATRACA_PREPARAR_1000')return this._prepararFluxo(row,sim,1000);
   if(acao==='CATRACA_CONCILIAR_BONUS')return this._creditarBonusConfirmados(row);
   const fluxo=modulo==='CATRACA'?this._fluxo(row.geracao):null;
   if(['CATRACA_PDF_PAGO','CATRACA_START_LOOP','CATRACA_STOP_LOOP'].includes(acao)&&!fluxo)
    falha('FLUXO_LOTE_NAO_PREPARADO');
   if(fluxo){
    // Comandos gerais do lote fictício: uma transação, um estado.
    // Os comandos de diagnóstico independentes permanecem disponíveis.
    if(acao==='CATRACA_START_LOOP'){
     if(agenda?.modo==='PAUSADA')falha('BANCADA_RELOGIO_PAUSADO');
     if(agenda?.modo==='AUTOMATICA'&&agenda.metaCentrosDia<1)
      falha('BANCADA_META_NAO_PROGRAMADA');
     if(fluxo.saldoCentavos<25000)falha('FLUXO_CAIXA_INSUFICIENTE');
     const retomada=row.catraca_ativa!==1||!sim.tabuleiro.centro;
     row.porteira_aberta=1;
     row.catraca_ativa=1;
     if(!sim.tabuleiro.centro&&!sim.tabuleiro.iniciado)
      sim.prepararTabuleiro();
     this._marcarProgramacaoFluxo(row,agenda,retomada);
     return {acao,financeiroReal:false,catracaAtiva:true,porteiraAberta:true,
      aguardandoCentro:!sim.tabuleiro.centro};
    }
    if(acao==='CATRACA_STOP_LOOP'){
     row.catraca_ativa=0;
     row.porteira_aberta=0;
     return {acao,financeiroReal:false,catracaAtiva:false,porteiraAberta:false};
    }
    if(acao==='CATRACA_PDF_PAGO'){
     if(typeof nome!=='string'||nome.trim().length<2||nome.length>70)
      falha('BANCADA_NOME_INVALIDO');
     const chave=nome.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
     if(!chave||chave.length>70)falha('BANCADA_NOME_INVALIDO');
     const titular='ensaio-'+chave;
     const ativas=[...sim.filas.filaA,...sim.filas.filaB,sim.tabuleiro.centro,...sim.tabuleiro.vagas]
      .filter(p=>p?.participanteId===titular).length;
     if(ativas>=10)falha('LOOP_MAXIMO_DEZ_POSICOES');
     const pedido='pdf-avulso-'+idOperacao;
     const r=sim.registrarPosicaoSimulada({nome:nome.trim(),participanteId:titular,
      vendaId:pedido,adesaoPendente:true});
     this.db.prepare('INSERT INTO loop_teste_fluxo_recebimentos VALUES(?,?,?,?,?,?)')
      .run(row.geracao,r.posicao.id,pedido,25000,this.agora(),'AZUL');
     return {acao,pedido,posicaoId:r.posicao.id,entrouNaFila:'B',
      valorCentavos:25000,financeiroReal:false,porteiraAberta:row.porteira_aberta===1};
    }
    if(acao==='CATRACA_INICIAR'){
     if(agenda?.modo==='PAUSADA')falha('BANCADA_RELOGIO_PAUSADO');
     if(fluxo.saldoCentavos<25000)falha('FLUXO_CAIXA_INSUFICIENTE');
     const retomada=row.catraca_ativa!==1;
     // START arma o relógio. Somente o comando explícito da porteira
     // permite que posições da fila ocupem a distribuição.
     if(row.porteira_aberta===1&&!sim.tabuleiro.centro&&!sim.tabuleiro.iniciado)
      sim.prepararTabuleiro();
     row.catraca_ativa=1;
     this._marcarProgramacaoFluxo(row,agenda,retomada);
     return {acao,catracaAtiva:true,porteiraAberta:row.porteira_aberta===1,
      aguardandoCentro:!sim.tabuleiro.centro};
    }
    if(acao==='CATRACA_PAUSAR'){row.catraca_ativa=0;return {acao,catracaAtiva:false};}
    if(acao==='CATRACA_ABRIR_PORTEIRA'){
     row.porteira_aberta=1;
     if(row.catraca_ativa===1&&!sim.tabuleiro.centro&&!sim.tabuleiro.iniciado){
      sim.prepararTabuleiro();
      if(sim.tabuleiro.centro)this._marcarProgramacaoFluxo(row,agenda,true);
     }
     return {acao,porteiraAberta:true,catracaAtiva:row.catraca_ativa===1};
    }
    if(acao==='CATRACA_FECHAR_PORTEIRA'){
     row.porteira_aberta=0;
     return {acao,porteiraAberta:false,catracaAtiva:row.catraca_ativa===1};
    }
    if(acao!=='CATRACA_REINICIAR'||row.catraca_ativa===1)falha('FLUXO_COMANDO_NAO_PERMITIDO');
   }
   if(acao==='FILA_DEMONSTRAR_TAISA'){
    // Somente na bancada isolada, sem sobrescrever ou reciclar posições.
    if(sim.filas.sequencia!==0||sim.tabuleiro.centro||sim.tabuleiro.vagas.some(Boolean))
     falha('BANCADA_FILA_JA_UTILIZADA');
    const r=sim.registrarPosicaoSimulada({nome:'Taísa',participanteId:'ensaio-taisa',
     vendaId:'bancada-'+idOperacao});
    return {acao,posicaoId:r.posicao.id,nome:r.posicao.nome,
     entrouNaFila:'B',porteiraAberta:row.porteira_aberta===1};
   }
   if(acao==='FILA_ENTRAR'||acao==='CATRACA_ENTRAR'){
    if(typeof nome!=='string'||nome.trim().length<2||nome.length>70)
     falha('BANCADA_NOME_INVALIDO');
    const chave=nome.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
     .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    if(!chave||chave.length>70)falha('BANCADA_NOME_INVALIDO');
    const titular='ensaio-'+chave;
    const ativas=[...sim.filas.filaA,...sim.filas.filaB,
     sim.tabuleiro.centro,...sim.tabuleiro.vagas]
     .filter(p=>p?.participanteId===titular).length;
    if(ativas>=10)falha('LOOP_MAXIMO_DEZ_POSICOES');
    const r=sim.registrarPosicaoSimulada({nome:nome.trim(),
     participanteId:titular,vendaId:'bancada-'+idOperacao});
    return {acao,posicaoId:r.posicao.id,nome:r.posicao.nome,
     entrouNaFila:'B',porteiraAberta:row.porteira_aberta===1};
   }
   if(acao==='FILA_PROMOVER'||acao==='CATRACA_PROMOVER'){
    if(!Number.isSafeInteger(posicaoId)||posicaoId<1)
     falha('BANCADA_POSICAO_INVALIDA');
    const alvo=[...sim.filas.filaA,...sim.filas.filaB]
     .find(p=>p.id===posicaoId);
    if(!alvo)falha('BANCADA_POSICAO_NAO_ESTA_NA_FILA');
    const r=sim.registrarIndicacaoSimulada({
     indicadorId:alvo.participanteId,
     posicaoAlvoId:posicaoId,eventoId:'indicacao-'+idOperacao});
    return {acao,posicaoId,promovidas:r.promovidas.map(p=>p.id)};
   }
   if(acao==='FILA_ABRIR_PORTEIRA'||acao==='CATRACA_ABRIR_PORTEIRA'){
    row.porteira_aberta=1;
    return {acao,porteiraAberta:true};
   }
   if(acao==='FILA_FECHAR_PORTEIRA'||acao==='CATRACA_FECHAR_PORTEIRA'){
    row.porteira_aberta=0;
    return {acao,porteiraAberta:false};
   }
   if(acao==='FILA_PREENCHER_TABULEIRO'){
    if(row.porteira_aberta!==1)
     falha('BANCADA_PORTEIRA_FECHADA');
    const estado=sim.prepararTabuleiro();
    return {acao,centro:estado.centro?.nome||null,
     vagas:estado.vagas.map(p=>p?.nome||null),giros:0};
   }
   if(acao==='FILA_REINICIAR'||acao==='CATRACA_REINICIAR'){
    const novo=this._novo();
    Object.assign(sim,novo);
    // O fechamento e incondicional, inclusive em replays.
    row.porteira_aberta=0;row.catraca_ativa=0;
    row.cursor_dia=null;row.cursor_luz=0;row.geracao++;
    sim.tabuleiro.proximoDaFila=()=>null;
    return {acao,reiniciada:true,semAlterarOutrosModulos:true};
   }
   if(acao==='CATRACA_CARREGAR'){
    if(sim.tabuleiro.centro||sim.filas.sequencia>0)
     falha('BANCADA_CATRACA_JA_CARREGADA');
    // Sete posicoes de ensaio atravessam a entrada apenas na montagem
    // expressamente solicitada; depois a porteira fica FECHADA.
    sim.tabuleiro.proximoDaFila=()=>sim.filas.proximoDaFila();
    for(let i=1;i<=7;i++)sim.registrarPosicaoSimulada({
     nome:'Posição de teste '+String(i).padStart(2,'0'),
     participanteId:'titular-teste-'+i,
     vendaId:'posicao-inicial-'+i
    });
    const t=sim.prepararTabuleiro();
    row.porteira_aberta=0;sim.tabuleiro.proximoDaFila=()=>null;
    return {acao,tabuleiroCarregado:true,centro:t.centro.nome,
     vagas:t.vagas.map(p=>p.nome),porteiraAberta:false};
   }
   if(acao==='CATRACA_INICIAR'){
    if(!sim.tabuleiro.centro)falha('BANCADA_CATRACA_SEM_CENTRO');
    if(agenda?.modo==='PAUSADA')falha('BANCADA_RELOGIO_PAUSADO');
    row.catraca_ativa=1;
    const prog=this._progresso(agenda,this.agora());
    row.cursor_dia=prog?.dia||null;
    row.cursor_luz=prog?.luz||0;
    return {acao,catracaAtiva:true,porteiraAberta:row.porteira_aberta===1,
     janelaInicial:row.cursor_luz};
   }
   if(acao==='CATRACA_PAUSAR'){
    row.catraca_ativa=0;
    return {acao,catracaAtiva:false};
   }
   if(acao==='CATRACA_PULSO'){
    if(!row.catraca_ativa||agenda?.modo!=='MANUAL')
     falha('BANCADA_CATRACA_MANUAL_NAO_AUTORIZADA');
    const pulso=this._pulso(sim,'pulso-'+idOperacao,row.porteira_aberta===1);
    if(pulso.semCentroAposGiro)row.catraca_ativa=0;
    return {acao,...pulso};
   }
   falha('BANCADA_ACAO_INVALIDA');
  });
 }
 _marcarProgramacaoFluxo(row,agenda,retomada=false){
  const chave=JSON.stringify([agenda.modo,agenda.janelaInicio,agenda.janelaFim,
   agenda.metaCentrosDia,agenda.metaDataAlvo??null,agenda.limiteDiario??null]);
  let e=this.db.prepare('SELECT * FROM loop_teste_fluxo_execucao WHERE geracao=?').get(row.geracao);
  if(!e||e.programacao!==chave||retomada){
   this.db.prepare('INSERT INTO loop_teste_fluxo_execucao VALUES(?,?,?,?) ON CONFLICT(geracao) DO UPDATE SET programacao=excluded.programacao,marco=excluded.marco')
    .run(row.geracao,chave,this.agora(),e?.ultimo_evento??null);
   e=this.db.prepare('SELECT * FROM loop_teste_fluxo_execucao WHERE geracao=?').get(row.geracao);
  }
  return e;
 }
 _avaliarFluxo(row,sim,agenda,agora){
  const e=this._marcarProgramacaoFluxo(row,agenda);
  const local=agoraLocal(agora);
  const girosHoje=sim.tabuleiro.ciclosConcluidos.filter(c=>{
   const em=Date.parse(c.concluidoEm||c.registradoEm||'');
   return Number.isFinite(em)&&agoraLocal(em).dia===local.dia;
  }).length;
  return avaliarExecucaoDistribuicao({agenda,agoraMs:agora,
   ativa:row.catraca_ativa===1,girosHoje,
   ultimoEventoEm:e.ultimo_evento,marcoExecucaoEm:e.marco});
 }
 processarRelogio(){
  const row=this._linha('CATRACA');
  if(row.catraca_ativa!==1)return {processado:false,motivo:'CATRACA_PARADA'};
  const agenda=this.consultarAgenda(),agora=this.agora();
  const fluxo=this._fluxo(row.geracao);
  if(fluxo){
   return this._transacao('CATRACA','fluxo:'+row.geracao+':'+(fluxo.eventos+1),
    {acao:'CATRACA_EVENTO_FINANCEIRO',evento:fluxo.eventos+1},({row:atual,sim})=>{
     if(atual.catraca_ativa!==1||!sim.tabuleiro.centro)
      return {processado:false,motivo:atual.catraca_ativa!==1?'CATRACA_PARADA':
       atual.porteira_aberta===1?'AGUARDANDO_CENTRO':'AGUARDANDO_PORTEIRA',persistirOperacao:false};
     const decisao=this._avaliarFluxo(atual,sim,agenda,agora);
     if(!decisao.podeExecutar)return {processado:false,motivo:decisao.motivo,persistirOperacao:false};
     const resultado=this._pulsoFluxo(atual,sim);
     if(resultado.processado)this.db.prepare('UPDATE loop_teste_fluxo_execucao SET ultimo_evento=? WHERE geracao=?').run(agora,atual.geracao);
     return resultado;
    });
  }

  const p=this._progresso(agenda,agora);
  if(!p)return {processado:false,motivo:'RELOGIO_SEM_JANELA'};
  if(row.cursor_dia===p.dia&&p.luz<=row.cursor_luz)
   return {processado:false,motivo:'AGUARDANDO_INTERVALO'};
  if(p.luz<1)return {processado:false,motivo:'AGUARDANDO_PRIMEIRA_LUZ'};
  return this._transacao('CATRACA','turno:'+row.geracao+':'+p.dia+':'+p.luz,
   {acao:'CATRACA_EVENTO_RELOGIO',dia:p.dia,luz:p.luz},({row:atual,sim})=>{
    if(atual.catraca_ativa!==1)
     return {processado:false,motivo:'CATRACA_PARADA'};
    if(atual.cursor_dia===p.dia&&p.luz<=atual.cursor_luz)
     return {processado:false,motivo:'AGUARDANDO_INTERVALO'};
    // Sem rajada de compensacao: um pulso de motor por vencimento
    // observado, inclusive depois de reiniciar o servidor.
    atual.cursor_dia=p.dia;atual.cursor_luz=p.luz;
    const movimento=this._pulso(sim,'turno-'+p.dia+'-'+p.luz,atual.porteira_aberta===1);
    if(movimento.semCentroAposGiro)atual.catraca_ativa=0;
    return {processado:true,acao:'CATRACA_EVENTO_RELOGIO',
     marco:p.luz,...movimento};
   });
 }
}
module.exports={BancadaModulosLoopSQLite,chaveTitularConferencia};
