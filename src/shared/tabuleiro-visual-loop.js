'use strict';
// Fonte visual única do tabuleiro LOOP: o servidor decide posições e eventos.
// Nunca completa filas, acende luzes ou identifica terceiros por estimativa.
(function(){
 function criar({elemento,aoAbrirPosicao,corIdentificadoresVagas}={}){
  if(typeof elemento!=='function')
   throw Error('TABULEIRO_ELEMENTO_OBRIGATORIO');
  const $=elemento;
  const interacoes=new WeakMap(),interacoesLigadas=new WeakSet();
  function dourada(p){return p?.dourada===true||p?.empresa===true;}
  function pendente(p){return p?.pendente===true||p?.statusAdesao==='PENDENTE'||
   p?.estadoAdesao==='PENDENTE';}
  function aceito(p){return p?.aceiteEnsaio===true||
   p?.statusAdesao==='ACEITE_ENSAIO'||p?.estadoAdesao==='ACEITE_ENSAIO';}
  function rotuloDourada(p){
   if(!dourada(p))return '';
   const n=typeof p.numeroVisual==='string'&&
    /^[0-9]{1,8}$/.test(p.numeroVisual)?'#'+p.numeroVisual:'';
   const nome=typeof p.nomeVisual==='string'&&p.nomeVisual.length<=24?
    p.nomeVisual:'';
   return [n,nome].filter(Boolean).join('\n');
  }
  function numero(p,centro=false){
   if(!p)return centro?'#0000':'—';
   if(dourada(p))return rotuloDourada(p)||(Number.isSafeInteger(p.numero)&&p.numero>0?'#'+String(p.numero).padStart(7,'0'):'●');
   if(!Number.isSafeInteger(p.numero)||p.numero<1)
    throw Error('POSICAO_NUMERO_INVALIDO');
   return '#'+p.numero;
  }
  // A identidade é a da posição persistida, nunca o número da vaga.
  function detalhePosicao(p,exibirNomesTeste=false){
   if(dourada(p))return '';
   const nick=typeof p?.nickVisual==='string'&&/^[A-Za-z]{1,12}$/.test(p.nickVisual)?p.nickVisual:'';
   const nomeTeste=exibirNomesTeste===true&&typeof p?.nome==='string'?p.nome.trim().slice(0,70):'';
   return nick||nomeTeste;
  }
  function tipoPosicao(p,fila){
   return dourada(p)?'dourada':pendente(p)?'azul':aceito(p)?'verde':
    fila==='A'?'a':fila==='B'?'b':null;
  }
  function preencherVaga(id,p,centro=false){
   const area=$(id);
   if(!area)throw Error('VAGA_VISUAL_NAO_EXISTE');
   const esfera=area.closest('.espaco-tabuleiro-demo');
   if(!esfera)throw Error('ESTRUTURA_TABULEIRO_DIVERGENTE');
   // Cor efetiva no próprio círculo: não depende da prioridade de CSS
   // antigo (estado, fila, aceite ou posicao pessoal).
   const fila=p?.origemFila||p?.fila;
   const tipo=tipoPosicao(p,fila);
   const aparenciaBase=dourada(p)?{
    fundo:'radial-gradient(circle at 28% 17%,#fff2b5 0%,#ebc35d 43%,#d29d28 76%,#8b570e 100%)',
    borda:'#fff0ae'
   }:centro?{
    fundo:'radial-gradient(circle at 28% 17%,#e9d2ff 0%,#a66be5 42%,#6b32b1 77%,#3c176f 100%)',
    borda:'#ead7ff'
   }:id==='tabuleiroMotorVaga6'?{
    fundo:'radial-gradient(circle at 28% 17%,#caffdf 0%,#51d598 47%,#138658 80%,#075237 100%)',
    borda:'#baf5d3'
   }:{
    fundo:'radial-gradient(circle at 28% 17%,#fff 0%,#f6f8fa 37%,#dce4ec 77%,#a5b0c1 100%)',
    borda:'#f6f9ff'
   };
   // Quando há origem comprovada, a bola conserva a cor que tinha na fila.
   // O centro mantém a borda roxa de função; a vaga vazia conserva o desenho original.
   const paletas={
    a:{fundo:'radial-gradient(circle at 29% 22%,#fff4ad,#f4b827 83%)',borda:'#fce797',texto:'#392406'},
    b:{fundo:'radial-gradient(circle at 28% 20%,#fff,#d6dde7 80%)',borda:'#ffffff',texto:'#111827'},
    azul:{fundo:'radial-gradient(circle at 30% 20%,#69a7f5,#1e58b0 77%)',borda:'#96c3ff',texto:'#fff'},
    verde:{fundo:'radial-gradient(circle at 28% 17%,#caffdf 0%,#51d598 47%,#138658 80%,#075237 100%)',borda:'#baf5d3',texto:'#fff'},
    dourada:{...aparenciaBase,texto:'#573a0b'}
   };
   const aparencia=p&&tipo?paletas[tipo]:aparenciaBase;
   const corBorda=centro&&p&&tipo&&!dourada(p)?'#a66be5':aparencia.borda;
   const bola=area.parentElement?.classList?.contains('bola-tabuleiro-interior')?
    area.parentElement:esfera.querySelector?.('.bola-tabuleiro-interior')||esfera;
   if(typeof bola.style?.setProperty==='function'){
    bola.style.setProperty('background',aparencia.fundo,'important');
    bola.style.setProperty('border-color',corBorda,'important');
   }else if(bola.style){
    bola.style.background=aparencia.fundo;
    bola.style.borderColor=corBorda;
   }
   const rotulo=p&&tipo&&Number.isSafeInteger(p.numero)&&p.numero>0&&!dourada(p)?
    '#'+String(p.numero).padStart(7,'0'):numero(p,centro);
   area.textContent=rotulo;
   // O nome de ensaio é autorizado apenas na projeção isolada do operador.
   const detalhe=detalhePosicao(p,p?.nomeVisualTeste===true);
   const nickArea=esfera.querySelector?.('.nick-posicao-tabuleiro');
   if(nickArea)nickArea.textContent=detalhe;
   const titulo=esfera.querySelector?.('.titulo-espaco-tabuleiro-demo');
   for(const el of [area,nickArea]){
    if(!el?.style)continue;
    if(typeof el.style.setProperty==='function'){
     if(aparencia.texto)el.style.setProperty('color',aparencia.texto,'important');
     else el.style.removeProperty('color');
    }else el.style.color=aparencia.texto||'';
   }
   if(titulo?.style){
    const corTitulo=!centro&&corIdentificadoresVagas==='#FFFFFF'?
     '#FFFFFF':aparencia.texto;
    if(typeof titulo.style.setProperty==='function'){
     if(corTitulo)titulo.style.setProperty('color',corTitulo,'important');
     else titulo.style.removeProperty('color');
    }else titulo.style.color=corTitulo||'';
   }
   area.classList.toggle('posicao-dourado',dourada(p));
   area.classList.toggle('posicao-azul',pendente(p));
   area.classList.toggle('posicao-verde',aceito(p));
   // A classe ACEITE indica estado de adesao, NAO que uma vaga
   // periferica seja o centro roxo. As cores visuais do tabuleiro
   // seguem titularidade/filas/pendencia/empresa.
   area.classList.toggle('posicao-cliente',p?.minha===true);
   area.classList.toggle('posicao-fila-a',fila==='A');
   area.classList.toggle('posicao-fila-b',fila==='B');
   area.classList.toggle('posicao-vazia',!p);
   area.classList.toggle('loop03-iluminada',p?.minha===true);
   const rotuloAcessivel=(centro?'Centro':'Vaga '+(Number.isSafeInteger(p?.ordem)?p.ordem:''))+': '+
    (p?(dourada(p)?'dourada · ':'')+rotulo.replace('\n',' · '):'vazio')+
    (detalhe?' · '+detalhe:'')+(p?.minha?' · minha posição':'');
   esfera.setAttribute('aria-label',rotuloAcessivel);
   if(p&&Number.isSafeInteger(p.numero)&&p.numero>0){
    interacoes.set(bola,{posicao:p,fila});
    bola.setAttribute('role','button');bola.setAttribute('tabindex','0');
    bola.setAttribute('aria-label','Abrir posição '+rotulo.replace('\n',' · ')+
     (detalhe?' · '+detalhe:''));
    bola.setAttribute('title',rotulo.replace('\n',' · ')+(detalhe?' · '+detalhe:''));
    const abrir=()=>{
     const x=interacoes.get(bola);if(!x)return;
     if(typeof aoAbrirPosicao==='function'){aoAbrirPosicao(x.posicao,x.fila);return;}
     const modal=document.createElement('dialog');modal.className='loop03-detalhe-bola-publico';
     modal.setAttribute('aria-label','Detalhes da posição');
     const titulo=document.createElement('h2');titulo.textContent=numero(x.posicao,centro);
     modal.append(titulo);
     const nickPublico=detalhePosicao(x.posicao,false);
     if(nickPublico){const nome=document.createElement('p');nome.textContent=nickPublico;modal.append(nome);}
     const fechar=document.createElement('button');fechar.type='button';fechar.textContent='Fechar';
     fechar.addEventListener('click',()=>modal.close());
     modal.addEventListener('close',()=>modal.remove(),{once:true});
     modal.append(fechar);document.body.append(modal);modal.showModal();
    };
    if(!interacoesLigadas.has(bola)){
     bola.addEventListener('click',abrir);
     bola.addEventListener('keydown',evento=>{if(evento.key==='Enter'||evento.key===' '){evento.preventDefault();abrir();}});
     interacoesLigadas.add(bola);
    }
   }else{bola.removeAttribute?.('role');bola.removeAttribute?.('tabindex');}
  }
  function preencherFila(id,itens,tipo,{inicio=0,exibirNomesTeste=false,reservarLugares=0}={}){
   if(!Number.isSafeInteger(inicio)||inicio<0)throw Error('FILA_INICIO_INVALIDO');
   if(tipo!=='A'&&tipo!=='B')throw Error('FILA_INVALIDA');
   const area=$(id);
   if(!area)throw Error('FILA_VISUAL_NAO_EXISTE');
   area.replaceChildren();
   // Contagem da origem real: cada linha é SOMENTE um lugar ordinal
   // anônimo. Nunca inferir ou inventar identidade, ID ou estado de terceiros.
   const contagem=Number.isSafeInteger(itens)&&itens>=0?itens:null;
   if(contagem===null&&!Array.isArray(itens))throw Error('FILA_FONTE_INVALIDA');
   const reservar=(id==='motorFilaA'||id==='motorFilaB')&&Array.isArray(itens)&&Number.isSafeInteger(reservarLugares)&&reservarLugares>0&&reservarLugares<=100?reservarLugares:0;
   if(!reservar&&(contagem===0||Array.isArray(itens)&&itens.length===0)){
    const vazio=document.createElement('p');
    vazio.className='subtexto';vazio.textContent='Fila vazia';
    area.append(vazio);return;
   }
   const adicionar=(p,indice)=>{
    const ordem=Number.isSafeInteger(p?.ordem)&&p.ordem>0?
     p.ordem:inicio+indice+1;
    const linha=document.createElement('div');
    linha.className='loop03-linha-fila';
    const numeroPosicao=Number.isSafeInteger(p?.numero)&&p.numero>0?p.numero:null;
    const ouro=dourada(p);
    const detalhe=detalhePosicao(p,exibirNomesTeste);
    const ordemBranca=document.createElement('span');
    ordemBranca.className='loop03-fila-ordinal-branca';
    ordemBranca.textContent=String(ordem);
    ordemBranca.setAttribute('aria-label','Lugar '+ordem+' na fila');
    const inicial=document.createElement('button');
    inicial.type='button';
    inicial.className='loop03-inicial-fila loop03-bola-interativa '+('loop03-'+tipoPosicao(p,tipo));
    const identificacao=document.createElement('span');
    identificacao.className='loop03-numero-titular';
    const numeroCompleto=numeroPosicao===null?'':'#'+String(numeroPosicao).padStart(7,'0');
    identificacao.textContent=numeroCompleto;
    inicial.append(identificacao);
    if(detalhe){
     const nome=document.createElement('small');
     nome.className='loop03-nick-bola';
     nome.textContent=detalhe;inicial.append(nome);
    }
    const rotulo=[ouro?'Bola dourada':'Posição',numeroCompleto,detalhe].filter(Boolean).join(' ');
    inicial.setAttribute('aria-label',rotulo);
    inicial.setAttribute('title',rotulo);
    inicial.disabled=numeroPosicao===null||typeof aoAbrirPosicao!=='function';
    if(!inicial.disabled)inicial.addEventListener('click',evento=>{
     evento.stopPropagation();aoAbrirPosicao(p,tipo);
    });
    linha.classList.toggle('loop03-minha-fila',p?.minha===true&&!ouro);
    linha.setAttribute('aria-label','Fila '+tipo+' · lugar '+ordem+' · '+rotulo);
    linha.append(ordemBranca,inicial);
    if(!ouro&&Number.isSafeInteger(p?.indicacoesVinculadas)&&p.indicacoesVinculadas>0){
     const indicador=document.createElement('span');
     indicador.className='loop03-fila-indicacoes';
     const pessoa=document.createElement('span');
     pessoa.className='loop03-fila-pessoa';
     pessoa.setAttribute('aria-hidden','true');
     const total=document.createElement('span');total.textContent=String(p.indicacoesVinculadas);
     indicador.setAttribute('aria-label',p.indicacoesVinculadas+' indicações');
     indicador.append(pessoa,total);linha.append(indicador);
    }
    area.append(linha);
   };
   if(contagem===null){
    if(id==='motorFilaA'||id==='motorFilaB'){
     const limite=exibirNomesTeste===true?itens.length:Math.min(itens.length,100);
     for(let i=0;i<limite;i++)adicionar(itens[i],i);
     // Lugares livres são apenas números ordinais, sem bola, titular ou indicação.
     for(let i=limite;i<reservar;i++){
      const linha=document.createElement('div');
      linha.className='loop03-linha-fila';
      const ordemBranca=document.createElement('span');
      ordemBranca.className='loop03-fila-ordinal-branca';
      ordemBranca.textContent=String(inicio+i+1);
      ordemBranca.setAttribute('aria-label','Lugar '+(inicio+i+1)+' livre na fila');
      linha.append(ordemBranca);area.append(linha);
     }
     return;
    }
    const LOTE=50;
    if(itens.length<=LOTE){
     itens.forEach((p,i)=>adicionar(p,i));
     return;
    }
    let exibidos=0;
    const proximo=document.createElement('button');
    proximo.type='button';
    proximo.className='alternar-acesso loop03-fila-ver-proximas';
    const acrescentar=()=>{
     const fim=Math.min(itens.length,exibidos+LOTE);
     for(let i=exibidos;i<fim;i++)adicionar(itens[i],i);
     exibidos=fim;proximo.remove();
     if(exibidos<itens.length){
      proximo.textContent='Ver próximas posições ('+(itens.length-exibidos)+' restantes)';
      area.append(proximo);
     }
    };
    proximo.addEventListener('click',acrescentar);
    acrescentar();return;
   }
   // Lotes visuais progressivos: nenhum teto de fila escondido,
   // sem congelar o navegador criando milhares de nós em uma operação.
   const LOTE=50;
   if(contagem<=LOTE){
    for(let i=0;i<contagem;i++)adicionar({ordem:inicio+i+1},i);
    return;
   }
   let exibidos=0;
   const proximo=document.createElement('button');
   proximo.type='button';
   proximo.className='alternar-acesso loop03-fila-ver-proximas';
   const adicionarLote=()=>{
    const fim=Math.min(contagem,exibidos+LOTE);
    for(let i=exibidos;i<fim;i++)adicionar({ordem:inicio+i+1},i);
    exibidos=fim;
    proximo.remove();
    if(exibidos<contagem){
     proximo.textContent='Ver próximas posições ('+(contagem-exibidos)+' restantes)';
     area.append(proximo);
    }
   };
   proximo.addEventListener('click',adicionarLote);
   adicionarLote();
  }
  function preencherLuzes(eventos){
   if(!Number.isSafeInteger(eventos)||eventos<0||eventos>6)
    throw Error('EVENTOS_TABULEIRO_INVALIDOS');
   for(let i=1;i<=6;i++){
    const bola=$('motorBolinha'+i);
    if(!bola)throw Error('LUZ_TABULEIRO_NAO_EXISTE');
    bola.classList.toggle('loop03-marcador-aceso',i<=eventos);
    bola.setAttribute('aria-label','Evento '+i+
     (i<=eventos?' contabilizado':' aguardando'));
   }
  }
  return Object.freeze({preencherVaga,preencherFila,preencherLuzes});
 }
 Object.defineProperty(window,'LoopTabuleiroVisual',{
  value:Object.freeze({criar}),writable:false,configurable:false
 });
})();
