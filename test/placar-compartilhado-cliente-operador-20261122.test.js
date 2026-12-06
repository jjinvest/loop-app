'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const codigo=fs.readFileSync(path.join(__dirname,
 '../src/producao/interface-aprovada-contas.js'),'utf8');
const inicio=codigo.indexOf(' let placarClienteConsultando=false;');
const fim=codigo.indexOf(' function prepararAbasMotor(){',inicio);
assert.ok(inicio>=0&&fim>inicio,'encontrar rotinas reais de placar');
const rotinas=codigo.slice(inicio,fim);

function cenario(){
 const elementos=Object.fromEntries([
  'painelConta','loop03TotalIntegrado','loop03Giros24Integrado',
  'loop03LuzesHoraIntegrado','loop03NumeroIntegrado'
 ].map(id=>[id,{hidden:id==='painelConta'?false:null,textContent:'—'}]));
 const agenda={
  origem:'CATRACA_REAL_MESMO_SQLITE',somenteLeitura:true,
  luzesDoRelogioCompartilhado:true,girosReaisHora:2,
  luzesRelogio24h:8,ciclosRelogio24h:1,
  girosReaisHoje:2,girosReais24h:2,eventosReaisNoCiclo:3,
  ciclosReaisConcluidos:0,hoje:'2026-11-22',
  agoraServidorMs:Date.parse('2026-11-22T12:00:00-03:00'),
  contadores:{eventosHoje:3,ciclosHoje:0}
 };
 const motor={
  fonte:'IDENTIDADE_E_MOTOR_MESMO_SQLITE',financeiroReal:false,
  filaA:1,filaB:1,tabuleiro:{eventosNoCiclo:3,ciclosConcluidos:0},
  catraca:{giros:2}
 };
 const controle={
  financeiroReal:false,agenda,girosHoje:2,giros24h:2,
  girosTotais:2,filaA:1,filaB:1,
  luzesRelogio24h:8,ciclosRelogio24h:1
 };
 const cliente={
  ...motor,somenteLeitura:true,financeiroReal:false,
  minhasPosicoes:[],limitePosicoesAtivas:10,agenda
 };
 const chamadas=[],visores=[];
 const contexto={
  modoOperadorAtual:false,visualTesteModulo:null,versaoEntradaOperador:1,csrf:"sessao-teste",
  espelhoClienteAtivo:()=>!contexto.modoOperadorAtual,
  carregarEspelhoCliente:async()=>false,
  popupPosicoesRealAberto:false,
  posicoesResumoReal:[],posicaoSelecionada:'',
  posicaoResumoEscolhidaManualmente:false,
  '$':id=>elementos[id],
  mostrarTotaisFilasRodape:()=>{},
  atualizarTopoPosicaoReal:()=>{},
  preencherPopupReal:()=>{},
  fetch:async url=>{
   chamadas.push(url);
   const retorno={
    '/api/loop/estado':cliente,
    '/api/admin/loop/estado?comControle=1':{...motor,controle}
   }[url];
   return {ok:!!retorno,json:async()=>retorno};
  },
  visorCatraca:{
   // Aqui validamos apenas a conexao de APIs; a contagem visivel
   // e exercitada pelo visor real no teste de checkup do tabuleiro.
   registrarAgenda:x=>visores.push(['agenda',x]),
   observar:(g,e)=>visores.push(['eventos',g,e])
  }
 };
 vm.runInNewContext(rotinas+'\nthis.atualizarCliente=atualizarPlacarCliente;'+
  '\nthis.atualizarOperador=atualizarPlacarOperador;',contexto);
 return {contexto,elementos,agenda,cliente,motor,controle,chamadas,visores};
}

test('cliente e operador recebem a mesma agenda pelo fluxo autorizado',async()=>{
 const x=cenario();
 await x.contexto.atualizarCliente();
 assert.equal(x.elementos.loop03Giros24Integrado.textContent,'—');
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'0 / 10');
 x.contexto.modoOperadorAtual=true;
 await x.contexto.atualizarOperador();
 assert.equal(x.elementos.loop03Giros24Integrado.textContent,'—');
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'2');
 assert.equal(x.elementos.loop03NumeroIntegrado.textContent,'3 / 6');
 assert.deepEqual(x.chamadas,[
  '/api/loop/estado','/api/admin/loop/estado?comControle=1'
 ]);
 assert.ok(x.visores.some(v=>v[0]==='eventos'&&v[1]===2&&v[2]===3));
 assert.equal(x.agenda.girosReaisHora,2);
});

test('a tela autenticada do cliente não usa a conferência isolada como fonte de filas',async()=>{
 const x=cenario();
 await x.contexto.atualizarCliente();
 assert.deepEqual(x.chamadas,['/api/loop/estado']);
 assert.doesNotMatch(codigo,/async function carregarEspelhoCliente\s*\(/);
 assert.doesNotMatch(codigo,/fetch\(['"]\/api\/loop\/conferencia\/distribuicao/);
 assert.match(codigo,/atualizarFilasAncoradas\(d\.minhasPosicoes,\{[\s\S]{0,100}revisao:d\.revisao/);
});

test('cliente renderiza somente as filas oficiais da mesma revisão em PC e celular',async()=>{
 const inicio=codigo.indexOf(' async function atualizarFilasAncoradas(');
 const fim=codigo.indexOf(' // Foto administrativa persistida sob a propria credencial de OPERADOR.',inicio);
 assert.ok(inicio>=0&&fim>inicio,'encontrar carregador oficial das filas do cliente');
 const fonte=codigo.slice(inicio,fim);
 for(const largura of [1365,390]){
  const capturas=[],elementos=new Map();
  const criarElemento=()=>({hidden:false,textContent:'',className:'',scrollTop:0,
   children:[],replaceChildren(){this.children=[];},append(...xs){this.children.push(...xs);},
   addEventListener(){},setAttribute(){}});
  const ctx={sequenciaLeituraFilas:0,carregarPaginaFila:{},filaSelecionada:null,
   window:{innerWidth:largura},document:{createElement:criarElemento},
   $:id=>{if(!elementos.has(id))elementos.set(id,criarElemento());return elementos.get(id);},
   visualTabuleiro:{preencherFila:(...args)=>capturas.push(args)},
   fetch:async url=>{
    const q=new URL(url,'https://loop.invalid').searchParams,fila=q.get('fila'),pagina=Number(q.get('pagina'));
    const linhas=fila==='A'?[{numero:1001,ordem:1,dourada:false,nickVisual:'TesteA',indicacoesVinculadas:2}]:
     [{numero:1002,ordem:1,dourada:false,nickVisual:'TesteB',indicacoesVinculadas:1}];
    return {ok:true,json:async()=>({fonte:'IDENTIDADE_E_MOTOR_MESMO_SQLITE',
     somenteLeitura:true,revisao:7,fila,total:linhas.length,
     janela:linhas,pagina:pagina===0?linhas:[],proximaPagina:null})};
   }
  };
  vm.runInNewContext(fonte+';this.atualizar=atualizarFilasAncoradas;',ctx);
  await ctx.atualizar([],{A:1,B:1,revisao:7});
  assert.equal(JSON.stringify(capturas.map(x=>[x[0],x[2],x[1].map(p=>p.numero)])),
   JSON.stringify([['motorFilaA','A',[1001]],['motorFilaB','B',[1002]]]));
  assert.equal(elementos.get('motorFilaADetalhes').children[0].textContent,
   'Primeiros 1 lugares · total 1 na Fila A');
 }
});

test('resposta de fila atrasada nao deixa participantes antigos na interface',async()=>{
 const inicio=codigo.indexOf(' async function atualizarFilasAncoradas(');
 const fim=codigo.indexOf(' // Foto administrativa persistida sob a propria credencial de OPERADOR.',inicio);
 const fonte=codigo.slice(inicio,fim),capturas=[],elementos=new Map();
 const criarElemento=()=>({hidden:false,textContent:'',className:'',scrollTop:0,
  children:[],replaceChildren(){this.children=[];},append(...xs){this.children.push(...xs);},
  addEventListener(){},setAttribute(){}});
 const ctx={sequenciaLeituraFilas:0,carregarPaginaFila:{},filaSelecionada:null,
  window:{innerWidth:390},document:{createElement:criarElemento},
  $:id=>{if(!elementos.has(id))elementos.set(id,criarElemento());return elementos.get(id);},
  visualTabuleiro:{preencherFila:(...args)=>capturas.push(args)},
  fetch:async url=>({ok:true,json:async()=>({fonte:'IDENTIDADE_E_MOTOR_MESMO_SQLITE',
   somenteLeitura:true,revisao:6,fila:new URL(url,'https://loop.invalid').searchParams.get('fila'),
   total:1,janela:[{numero:9090,ordem:1}],pagina:[{numero:9090,ordem:1}],proximaPagina:null})})
 };
 vm.runInNewContext(fonte+';this.atualizar=atualizarFilasAncoradas;',ctx);
 await ctx.atualizar([],{A:1,B:1,revisao:7});
 assert.equal(capturas.length,2);
 assert.equal(JSON.stringify(capturas.map(x=>x[1])),JSON.stringify([[],[]]));
 assert.equal(elementos.get('motorFilaADetalhes').children.at(-1).textContent,
  'Ordem da Fila A temporariamente indisponível.');
});

test('atualizacao do relogio chega aos dois perfis sem recriar tela',async()=>{
 const x=cenario();
 await x.contexto.atualizarCliente();
 x.agenda.luzesRelogio24h=12;x.agenda.ciclosRelogio24h=2;
 x.controle.luzesRelogio24h=12;x.controle.ciclosRelogio24h=2;
 x.agenda.girosReaisHora=4;x.agenda.girosReaisHoje=4;
 x.agenda.girosReais24h=4;x.cliente.catraca.giros=4;
 x.motor.catraca.giros=4;x.controle.girosTotais=4;
 x.controle.girosHoje=4;x.controle.giros24h=4;
 await x.contexto.atualizarCliente();
 assert.equal(x.elementos.loop03Giros24Integrado.textContent,'—');
 x.contexto.modoOperadorAtual=true;
 await x.contexto.atualizarOperador();
 assert.equal(x.elementos.loop03Giros24Integrado.textContent,'—');
 assert.equal(x.elementos.loop03NumeroIntegrado.textContent,'3 / 6');
 assert.equal(x.visores.every(v=>v[0]==='eventos'||v[1]===x.agenda),true);
});

test('fonte divergente nao sobrescreve placar, e os perfis atualizam no temporizador',async()=>{
 const x=cenario();
 x.contexto.modoOperadorAtual=true;
 x.controle.filaB=15;
 await x.contexto.atualizarOperador();
 assert.equal(x.elementos.loop03Giros24Integrado.textContent,'—');
 assert.equal(x.visores.length,0);
 assert.deepEqual(x.chamadas,['/api/admin/loop/estado?comControle=1']);
 const inicioTemporizador=codigo.indexOf('window.setInterval(()=>{');
 const fimTemporizador=codigo.indexOf('},15000);',inicioTemporizador);
 assert.ok(inicioTemporizador>=0&&fimTemporizador>inicioTemporizador);
 const tick=codigo.slice(inicioTemporizador,fimTemporizador);
 assert.match(tick,/void atualizarPlacarOperador\(\)/);
 assert.match(tick,/void atualizarPlacarCliente\(\)/);
 assert.doesNotMatch(rotinas,/method:'POST'|executarGiro\(|registrarCompra\(/);
});

test('placar comercial em trânsito não sobrescreve cenário selecionado',async()=>{
 const x=cenario();x.contexto.modoOperadorAtual=true;
 const leitura=x.contexto.atualizarOperador();
 x.contexto.visualTesteModulo='CATRACA';
 await leitura;
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'—');
 assert.equal(x.visores.length,0);
});

test('placar e sete vagas aplicam a projeção da conferência em ambos os perfis',()=>{
 const classe=codigo.slice(codigo.indexOf(' let ultimoTabuleiroCompartilhado=null;'),
  codigo.indexOf(' let leituraTabuleiroTesteEmCurso='));
 const posicao=(numero,origemFila,atributos={})=>({numero,ordem:1,origemFila,...atributos});
 const d={fonte:'CONFERENCIA_ISOLADA_COMPARTILHADA',somenteLeitura:true,
  financeiroReal:false,sacavel:false,
  filaA:[posicao(9,'A',{dourada:true})],filaB:[posicao(10,'B',{pendente:true})],
  centro:posicao(1,'A'),vagas:[2,3,4,5,6,7].map(i=>posicao(i,'B',{aceiteEnsaio:true})),
  eventos:3,giros:7,agenda:{fluxoControlado:{dataHoje:'2026-12-02',
   metaCentrosDia:0,contadores:{eventosHoje:0,ciclosHoje:0}}}};
 const aplicar=modoOperadorAtual=>{
  const registros=[],campos=new Map();
  const ctx={modoOperadorAtual,versaoEntradaOperador:1,sequenciaLeituraFilas:0,
   carregarPaginaFila:{},$:id=>{
    if(!campos.has(id))campos.set(id,{replaceChildren(){},textContent:''});
    return campos.get(id);
   },
   mostrarTotaisFilasRodape:(...x)=>registros.push(['totais',...x]),
   visualTabuleiro:{
    preencherFila:(...x)=>registros.push(['fila',...x]),
    preencherVaga:(...x)=>registros.push(['vaga',...x]),
    preencherLuzes:(...x)=>registros.push(['luzes',...x])
   },
   visorCatraca:{
    registrarAgenda:x=>registros.push(['agenda',x]),
    observar:(...x)=>registros.push(['observar',...x])
   },d};
  vm.runInNewContext(classe+';registrarFluxoDistribuicao(d,{tabuleiro:true});',ctx);
  assert.equal(campos.get('loop03NumeroIntegrado').textContent,'3 / 6');
  assert.equal(campos.get('loop03TotalIntegrado').textContent,'2');
  assert.equal(registros.filter(x=>x[0]==='vaga').length,7);
  return JSON.stringify(registros);
 };
 assert.equal(aplicar(false),aplicar(true));
});

test('o contador de posições do cliente usa somente as posições próprias retornadas pelo motor',async()=>{
 const x=cenario();
 x.cliente.minhasPosicoes=[{numero:80201},{numero:99012}];
 await x.contexto.atualizarCliente();
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'2 / 10');
 assert.equal(x.contexto.posicaoSelecionada,'',
  'a atualização não escolhe uma posição sem manifestação do cliente');
});


test('Minhas Posições apresenta cada quantidade titular de 0/10 a 10/10',async()=>{
 const x=cenario();
 for(let quantidade=0;quantidade<=10;quantidade++){
  x.cliente.minhasPosicoes=Array.from({length:quantidade},(_,i)=>({
   numero:80000+i
  }));
  await x.contexto.atualizarCliente();
  assert.equal(x.elementos.loop03TotalIntegrado.textContent,
   quantidade+' / 10','quantidade do titular '+quantidade);
 }
});

test('o contador do Cliente acompanha criação e conclusão no conjunto ativo do snapshot',async()=>{
 const x=cenario();
 await x.contexto.atualizarCliente();
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'0 / 10');
 x.cliente.minhasPosicoes=[{numero:81001},{numero:81002}];
 await x.contexto.atualizarCliente();
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'2 / 10',
  'posição criada no estado autenticado entra na contagem');
 // Conclusão retira a posição do conjunto ativo publicado pelo motor.
 x.cliente.minhasPosicoes=[{numero:81002}];
 await x.contexto.atualizarCliente();
 assert.equal(x.elementos.loop03TotalIntegrado.textContent,'1 / 10',
  'posição concluída deixa de compor a contagem ativa');
});
