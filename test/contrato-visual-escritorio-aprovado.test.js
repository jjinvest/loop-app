'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const path=require('node:path');
const base=path.resolve(__dirname,'..');
const contrato=require('../docs/CONTRATO_VISUAL_LOOP_APROVADO.json');
const ler=p=>readFileSync(path.join(base,p),'utf8');
function gitBlob(p){
 const bytes=readFileSync(path.join(base,p));
 return createHash('sha1').update('blob '+bytes.length+'\0')
  .update(bytes).digest('hex');
}
test('TRAVA: os 24 HTML/CSS aprovados não mudam sem renovar autorização',()=>{
 assert.equal(contrato.arquivos.length,24);
 for(const {path:p,sha} of contrato.arquivos){
  assert.equal(gitBlob(p),sha,
   'ALTERACAO_VISUAL_NAO_AUTORIZADA: '+p);
 }
});
test('somente tres indicadores superiores e AKITEMM prateado no resumo inicial',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 assert.equal((html.match(/class="loop03-indicador"/g)||[]).length,3);
 assert.doesNotMatch(html,/class="indicadores-cliente"/);
 for(const id of ['resumoPedidos','resumoPosicoes','resumoEquipe'])
  assert.doesNotMatch(html,new RegExp('id="'+id+'"'));
 for(const id of ['loop03IrPosicoesIntegrado','loop03TotalIntegrado',
  'loop03Giros24Integrado','loop03NumeroIntegrado'])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/class="loop03-hero-escritorio"/);
});
test('placar superior mantém três indicadores e seleciona posição sem navegar',()=>{
 const js=ler('src/candidato/checkout-candidato-ui.js');
 const real=ler('src/producao/interface-aprovada-contas.js');
 const html=ler('src/candidato/checkout-candidato-ui.html');
 assert.match(js,/motor\.posicoesAtivasDoTitular/);
 assert.match(js,/motor\.limitePosicoesAtivas/);
 assert.match(js,/const quantidade= somentePosicoesPeloQuadrado\?ativas\.length:10/);
 assert.ok(js.includes("posicaoSelecionadaMotor=pos.numero"));
 assert.ok(js.includes("pos?'#'+(indice+1)"));
 assert.ok(js.includes("addEventListener('click',abrirPopupResumo)"));
 assert.ok(real.includes("abrir.addEventListener('click'"));
 assert.ok(real.includes("preencherPopupReal()"));
 assert.ok(real.includes("posicaoSelecionada=String(p.numero)"));
 assert.ok(real.includes("atualizarTopoPosicaoReal()"));
 assert.ok(real.includes("indicators.hidden=false"));
 assert.ok(html.includes('id="seletorPosicoesResumo"'));
 assert.ok(html.includes('id="opcoesPosicoesResumo"'));
 assert.doesNotMatch(html,/id="historicoPosicaoResumo"/);
});
test('Financeiro real e a prévia usam os mesmos cartões e protegem o saque',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const js=ler('src/candidato/checkout-candidato-ui.js');
 const real=ler('src/producao/interface-aprovada-contas.js');
 for(const id of ['finIndicadosValidos','finSaldoBonus','finSaldoSelecionado',
  'finSaldoPosicoes','finEscolherBonus','finEscolherPosicoes',
  'finValorSaque','finSolicitarSaque','finAbrirHistorico','finHistorico'])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.includes('Valor mínimo para saque: R$ 25,00 (fixo)'));
 assert.doesNotMatch(html,/financeiroVerPedidos/);
 assert.ok(js.includes("if(aba==='conteudoFinanceiro')void finAtualizar()"));
 assert.ok(real.includes("tab.id==='abaFinanceiro'"));
 assert.ok(real.includes("fetch('/api/financeiro/historico'"));
 assert.ok(real.includes("fetch('/api/financeiro/saques'"));
 assert.ok(real.includes("carregarFinanceiroReal()"));
 assert.ok(real.includes("Saque indisponível no momento."));
 assert.doesNotMatch(real,/Nenhum Pix foi enviado|Nenhum dinheiro movimentado/);
});

test('primeira aba: quatro banners, AKITEMM prateado e pontos circulares',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const js=ler('src/candidato/checkout-candidato-ui.js');
 const css=ler('src/laboratorio/loop-03-shell.css');
 assert.doesNotMatch(html,/id="boasVindas"/);
 for(const id of ['atalhoPedidos','atalhoPosicoes','atualizarResumo'])
  assert.doesNotMatch(html,new RegExp('id="'+id+'"'));
 assert.doesNotMatch(html,/id="atalhoLoja"/);
 assert.match(html,/class="primario loop03-loja-prata"/);
 assert.equal((html.match(/class="loop03-banner-item/g)||[]).length,4);
 assert.equal((html.match(/data-banner-resumo=/g)||[]).length,4);
 assert.doesNotMatch(html,/id="historicoPosicaoResumo"/);
 assert.match(js,/function iniciarCarrosselResumo/);
 assert.match(js,/pista\.scrollTo/);
 assert.match(css,/aspect-ratio:3\/4/);
 assert.match(css,/aspect-ratio:16\/8\.5/);
 assert.match(css,/scroll-snap-type:x mandatory/);
 assert.match(css,/\.loop03-banners-pontos button::before\{[^\n]*border-radius:50%/);
 assert.match(css,/\.loop03-banners-pontos button\{[^\n]*aspect-ratio:1/);
});

test('cadastro: Nome, Nick, E-mail, Telefone, Senha e Confirmar senha',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const ids=['cadastroNome','cadastroNick','cadastroEmail',
  'cadastroTelefone','cadastroSenha','cadastroConfirmarSenha'];
 let anterior=-1;
 for(const id of ids){
  const i=html.indexOf('id="'+id+'"');
  assert.ok(i>anterior,'ORDEM_CADASTRO_INCORRETA: '+id);
  anterior=i;
 }
});
test('resumo cliente: terceira caixa mostra posição e fila, sem métricas de catraca',()=>{
 const ui=ler('src/candidato/checkout-candidato-ui.js');
 const real=ler('src/producao/interface-aprovada-contas.js');
 assert.match(ui,/nickAtualResumo=perfil\.nick/);
 assert.match(ui,/'@'\+nickAtualResumo/);
 assert.match(ui,/pos\.indicacoesVinculadas\|\|0/);
 assert.match(real,/nickResumoReal=s\.nick/);
 assert.match(real,/function atualizarTopoPosicaoReal\(\)/);
 assert.match(real,/nickVisivel\(nickResumoReal\)/);
 assert.match(real,/Fila aguardando definição/);
 assert.match(real,/posicaoResumoEscolhidaManualmente/);
 assert.doesNotMatch(real,/selecionadaResumo\.indicacoesVinculadas\|\|0/);
});

test('menu unico preserva nove destinos, com icones vetoriais dourados/verde/roxo',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const css=ler('src/candidato/escritorio-cliente-integrado.css');
 const {renderizarInterfaceAprovada}=require('../src/producao/interface-aprovada-loop');
 const real=renderizarInterfaceAprovada();
 const ids=['abaResumo','abaTabuleiro','abaPosicoes','abaEquipe','abaFinanceiro',
  'abaMeusPedidos','abaLinks','abaConta'];
 const nomes=['Escritório Virtual','Tabuleiro','Minhas Posições','Minha Equipe',
  'Financeiro','Meus Pedidos','Meus Links','Minha Conta'];
 const icones=['house','board','positions','team','finance','cart','link','account'];
 for(let i=0;i<ids.length;i++){
  const rx=new RegExp('<button[^>]*id="'+ids[i]+'"[^>]*>\\s*<span class="loop03-menu-icone loop03-menu-icone-'+icones[i]+' loop03-menu-cor-'+(ids[i]==='abaFinanceiro'?'verde':'dourado')+'"[^>]*><svg[\\s\\S]*?<\\/svg><\\/span> '+nomes[i]+'<\\/button>');
  assert.match(html,rx,'menu de homologacao '+ids[i]);
  assert.match(real,rx,'menu real '+ids[i]);
 }
 for(const pagina of [html,real]){
  const nav=pagina.match(/<nav role="tablist"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav);
  assert.equal((nav.match(/<button /g)||[]).length,8,'oito abas do cliente');
  assert.equal((nav.match(/<a href=/g)||[]).length,1,'somente o link da loja');
  assert.match(nav,/class="loop03-atalho-loja"><span class="loop03-menu-icone loop03-menu-icone-shop loop03-menu-cor-roxo"/);
 }
 assert.match(css,/\.loop03-menu-cor-verde[\s\S]*?color:#6de7a9/);
 assert.match(css,/\.loop03-menu-cor-roxo[\s\S]*?color:#c295ff/);
 assert.match(css,/\.loop03-menu-icone-board svg[\s\S]*?width:25px/);
 assert.doesNotMatch(html,/># Minhas Posições</);
});


test('rodape do menu mostra apenas nick e situacao da posicao sem mexer no placar',()=>{
 const vm=require('node:vm');
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const realHtml=require('../src/producao/interface-aprovada-loop').renderizarInterfaceAprovada();
 const css=ler('src/candidato/escritorio-cliente-integrado.css');
 const previa=ler('src/candidato/checkout-candidato-ui.js');
 const real=ler('src/producao/interface-aprovada-contas.js');
 for(const fonte of [html,realHtml]){
  const inicio=fonte.indexOf('<button type="button" id="loop03AbrirPerfil"');
  const fim=fonte.indexOf('</button>',inicio);
  assert.ok(inicio>=0&&fim>inicio);
  const rodape=fonte.slice(inicio,fim);
  assert.doesNotMatch(rodape,/<strong>Minha conta<\/strong>/i);
  assert.match(rodape,/<strong id="loop03NickIntegrado">/);
  assert.match(rodape,/id="loop03RodapeFilaIntegrado"/);
  assert.match(rodape,/id="loop03RodapeCoroaIntegrado"/);
  assert.match(rodape,/aria-label="No Tabuleiro"/);
  assert.match(rodape,/id="loop03ImagemFotoRodape"/);
  assert.match(rodape,/id="loop03AbrirPerfil"/);
 }
 assert.match(css,/\.loop03-rodape-situacao\[hidden\]/);
 assert.match(css,/\.loop03-rodape-coroa\[hidden\]/);
 // Verificar a logica efetiva, nao so a presenca dos elementos.
 const recortar=(codigo,primeiro,depois)=>{
  const i=codigo.indexOf('function '+primeiro+'(');
  const j=codigo.indexOf('function '+depois+'(',i+10);
  assert.ok(i>=0&&j>i);
  // A funcao seguinte na previa e 'async function'; nao incluir o
  // modificador async solto ao avaliar somente a funcao do rodape.
  return codigo.slice(i,j).replace(/\s+async\s*$/,'');
 };
 const funcoes=[
  {codigo:recortar(previa,'atualizarSituacaoRodape','atualizarResumo'),nome:'atualizarSituacaoRodape',tipo:'previa'},
  {codigo:recortar(real,'atualizarSituacaoRodapeReal','atualizarTopoPosicaoReal'),nome:'atualizarSituacaoRodapeReal',tipo:'real'}
 ];
 for(const f of funcoes){
  function simular(posicoes,selecionada){
   const elementos={
    loop03RodapeFilaIntegrado:{textContent:'',hidden:true},
    loop03RodapeCoroaIntegrado:{hidden:true}
   };
   const contexto={$:id=>elementos[id],
    posicoesDisponiveisResumo:posicoes,
    posicoesResumoReal:posicoes,
    posicaoSelecionadaMotor:selecionada,
    posicaoSelecionada:selecionada===null?'':String(selecionada)};
   vm.runInNewContext(f.codigo+'\n'+f.nome+'();',contexto);
   return elementos;
  }
  const exemplos=[
   {numero:101,local:f.tipo==='real'?'FILA_A':'FILA',fila:'A'},
   {numero:209,local:f.tipo==='real'?'FILA_B':'FILA',fila:'B'},
   {numero:315,local:'VAGA_6',fila:'A'},
   {numero:420,local:'CENTRO',fila:'B'}
  ];
  let estado=simular(exemplos,101);
  assert.equal(estado.loop03RodapeFilaIntegrado.textContent,'Fila A');
  assert.equal(estado.loop03RodapeCoroaIntegrado.hidden,true);
  estado=simular(exemplos,209);
  assert.equal(estado.loop03RodapeFilaIntegrado.textContent,'Fila B');
  assert.equal(estado.loop03RodapeCoroaIntegrado.hidden,true);
  for(const numero of [315,420]){
   estado=simular(exemplos,numero);
   assert.equal(estado.loop03RodapeFilaIntegrado.hidden,true);
   assert.equal(estado.loop03RodapeCoroaIntegrado.hidden,false);
  }
  estado=simular(exemplos,null);
  assert.equal(estado.loop03RodapeFilaIntegrado.textContent,'Fila A','primeira posicao sem selecao');
  estado=simular([],null);
  assert.equal(estado.loop03RodapeFilaIntegrado.hidden,true);
  assert.equal(estado.loop03RodapeCoroaIntegrado.hidden,true);
  const naoConfirmada=simular([{numero:90,local:'EM_REVISAO_PSP',fila:'B'}],90);
  assert.equal(naoConfirmada.loop03RodapeFilaIntegrado.hidden,true);
  assert.equal(naoConfirmada.loop03RodapeCoroaIntegrado.hidden,true);
 }
 // O numero unico e as indicacoes continuam no topo, nao na legenda.
 assert.ok(previa.includes("' · ID #'+pos.numero"));
 assert.ok(real.includes("' · ID #'+p.numero"));
 assert.match(previa,/atualizarIndicadorSelecionadoResumo\(\)/);
 assert.match(real,/atualizarTopoPosicaoReal\(\)/);
});


test('CENTRO ganha texto dourado sem trocar a esfera verde; 3.0 recebe acabamento proprio',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const css=ler('src/candidato/escritorio-cliente-integrado.css');
 assert.match(html,/<span class="titulo-espaco-tabuleiro-demo">CENTRO<\/span>/);
 assert.match(html,/<div class="loop03-logomarca">LOOP <span>3\.0<\/span><\/div>/);
 assert.match(css,/\.mapa-tabuleiro-posicoes-demo > \.tabuleiro-centro > \.titulo-espaco-tabuleiro-demo\s*\{\s*color:#f5c968!important;/);
 assert.match(css,/\.cliente-integrado \.loop03-banner-topo \.loop03-logomarca > span\s*\{/);
 assert.match(css,/font-weight:900;font-size:\.8em;letter-spacing:\.025em/);
 assert.match(css,/background:linear-gradient\(180deg,#ffffff 0%,#e9eef6 28%,#adb9ca 47%,#f8fbff 62%,#b7c3d3 82%,#8796ab 100%\)/);
 assert.match(css,/-webkit-text-stroke:\.25px #d7e1ef/);
 // Isolar a regra 3.0: verificar que nao sobraram reflexos quentes.
 const trecho=css.split('.cliente-integrado .loop03-banner-topo .loop03-logomarca > span{')[1]?.split('}')[0];
 assert.ok(trecho);
 assert.doesNotMatch(trecho,/#(?:f6e2b2|eed19a|d0b478|a97dc8|f5c968)/i);
 assert.match(trecho,/text-shadow:none/,'3.0 nao pode herdar a sombra dourada do LOOP');
 assert.match(trecho,/font-size:\.8em/,'3.0 mantem tamanho proporcional');
 assert.match(css,/-webkit-text-fill-color:transparent/);
 // Centro roxo autorizado; acabamento e classe de status preservados.
 assert.match(css,/\.mapa-tabuleiro-posicoes-demo > \.tabuleiro-centro\{\s*background:radial-gradient\(circle at 28% 17%,#e9d2ff/);
});

test('saque por posição usa saldo da posição atual e mantém total agregado separado',async()=>{
 const vm=require('node:vm');
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const previa=ler('src/candidato/checkout-candidato-ui.js');
 const real=ler('src/producao/interface-aprovada-contas.js');
 const {renderizarInterfaceAprovada}=require('../src/producao/interface-aprovada-loop');
 for(const pagina of [html,renderizarInterfaceAprovada()]){
  assert.match(pagina,/id="finEscolherPosicoes"[^>]*><span>Saldo total da posição atual<\/span>/);
  assert.match(pagina,/Saldo total das posições<\/small><strong id="finSaldoPosicoes"/);
  assert.match(pagina,/Saldo da posição selecionada<\/small><strong id="finSaldoSelecionado"/);
 }
 const extrair=(codigo,inicio,fim,nome)=>{
  const a=codigo.indexOf(inicio),b=codigo.indexOf(fim,a+inicio.length);
  assert.ok(a>=0&&b>a,'extracao funcional '+nome);
  return codigo.slice(a,b)+'\n;'+nome+';';
 };
 const fontes=[
  {nome:'finAtualizar',codigo:extrair(previa,'async function finAtualizar(){','async function finSolicitar(','finAtualizar'),tipo:'previa'},
  {nome:'carregarFinanceiroReal',codigo:extrair(real,'function verificarConsultaFinanceira(){','async function finHistoricoReal(){','carregarFinanceiroReal'),tipo:'real'}
 ];
 const base={
  origem:'LIVRO_FINANCEIRO_REAL',saqueRealHabilitado:false,
  minimoSaqueCentavos:2500,taxaSaquePercentual:0,saldosLiberados:true,
  indicadosValidos:3,saldoBonusCentavos:3000,
  posicaoSelecionadaId:101,saldoPosicaoSelecionadaCentavos:2400,
  saldoTotalPosicoesCentavos:9900
 };
 for(const {codigo,tipo} of fontes){
  for(const [escolhida,servidorId,saldosLiberados,esperado] of [
   [101,101,true,'R$ 24,00'],[101,999,true,'—'],[null,null,true,'—'],
   [101,101,false,'—']
  ]){
   const dados={...base,posicaoSelecionadaId:servidorId,saldosLiberados};
   const ids=['finIndicadosValidos','finSaldoBonus','finSaldoSelecionado',
    'finSaldoPosicoes','finBonusSaque','finPosicoesSaque','estadoFinanceiro'];
   const elementos=Object.fromEntries(ids.map(id=>[id,{textContent:''}]));
   elementos.painelConta={hidden:false};
   elementos.conteudoFinanceiro={hidden:false};
   const contexto={
    csrf:'sessao',versaoEntradaOperador:1,modoOperadorAtual:false,
    $:id=>{assert.ok(elementos[id],'elemento '+id);return elementos[id];},
    posicoesDisponiveisResumo:[{numero:101}],
    posicaoSelecionadaMotor:escolhida,
    posicoesResumoReal:[{numero:101}],
    posicaoSelecionada:escolhida===null?'':String(escolhida),
    moeda:v=>'R$ '+(v/100).toFixed(2).replace('.',','),
    formatarDinheiroReal:v=>'R$ '+(v/100).toFixed(2).replace('.',','),
    requisitar:async rota=>{
     assert.equal(rota,escolhida===null?'/financeiro/me':'/financeiro/me?posicaoId=101');
     return dados;
    },
    fetch:async rota=>{
     assert.equal(rota,escolhida===null?'/api/financeiro/me':'/api/financeiro/me?posicaoId=101');
     return {ok:true,json:async()=>dados};
    }
   };
   const fn=vm.runInNewContext(codigo,contexto);
   await fn();
   assert.equal(elementos.finPosicoesSaque.textContent,esperado,tipo+' saldo botao');
   assert.equal(elementos.finSaldoSelecionado.textContent,esperado,tipo+' saldo atual');
   assert.equal(elementos.finSaldoPosicoes.textContent,
    saldosLiberados?'R$ 99,00':'—',tipo+' agregado preservado');
   assert.equal(elementos.finBonusSaque.textContent,
    saldosLiberados?'R$ 30,00':'—',tipo+' bonus preservado');
  }
 }
});

test('marca LOOP 3.0 premium apenas no menu lateral, sem retocar banner aprovado',()=>{
 const css=ler('src/candidato/escritorio-cliente-integrado.css');
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const {renderizarInterfaceAprovada}=require('../src/producao/interface-aprovada-loop');
 const marca='<div class="loop03-marca">LOOP <span>3.0</span></div>';
 assert.ok(html.includes(marca));
 assert.ok(renderizarInterfaceAprovada().includes(marca));
 const rule=css.split('/* Acabamento exclusivo da marca no TOPO do menu lateral.')[1];
 assert.ok(rule,'estilo localizado no menu');
 assert.match(rule,/\.cliente-integrado \.loop03-sidebar > \.loop03-marca\{/);
 assert.match(rule,/font-size:clamp\(1\.55rem,2vw,1\.85rem\)!important/);
 assert.match(rule,/background:linear-gradient\(180deg,#fff2c8/);
 assert.match(rule,/\.loop03-sidebar > \.loop03-marca > span\{/);
 assert.match(rule,/background:linear-gradient\(180deg,#fff 0%,#e2eaf6/);
 assert.match(rule,/text-shadow:none/);
 assert.match(rule,/\.loop03-sidebar > \.loop03-marca::after\{/);
 assert.doesNotMatch(rule,/\.loop03-banner-topo/);
 assert.ok(css.includes('.cliente-integrado .loop03-banner-topo .loop03-logomarca > span{'),
  'banner principal preservado');
});


test('operador conserva os dois atalhos de visão em qualquer perfil, sem conceder sessão',()=>{
 const {renderizarInterfaceAprovada}=require('../src/producao/interface-aprovada-loop');
 const html=renderizarInterfaceAprovada();
 const css=ler('src/producao/acabamento-botoes-real.css');
 const js=ler('src/producao/interface-aprovada-contas.js');
 assert.match(html,/id="loopOperadorAtalhos"[^>]*hidden/);
 assert.match(html,/id="loopVoltarOperador"[^>]*hidden/);
 assert.equal((html.match(/data-visao-do-escritorio="operador"/g)||[]).length,2);
 assert.equal((html.match(/data-visao-do-escritorio="cliente"/g)||[]).length,2);
 assert.match(html,/id="loopAcessoAdminMenu" href="\/administrador"/);
 assert.match(html,/href="\/escritorio\?visao=operador">Visão do Operador/);
 assert.match(html,/href="\/escritorio\?visao=cliente">Visão do Cliente/);
 assert.match(js,/const ativo=d\?\.operador===true/);
 assert.match(js,/if\(barra\)barra\.hidden=!ativo\|\|!modoOperadorAtual/);
 assert.match(js,/if\(voltar\)voltar\.hidden=!ativo\|\|modoOperadorAtual/);
 assert.match(js,/link\.dataset\.visaoDoEscritorio/);
 assert.match(css,/#loopOperadorAtalhos,#loopVoltarOperador\{/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/#loopOperadorAtalhos\[hidden\],#loopVoltarOperador\[hidden\]/);
});
