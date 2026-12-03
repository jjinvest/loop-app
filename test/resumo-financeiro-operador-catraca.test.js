'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ler=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
test('quadrinho financeiro lê catraca ativa e mantém caixa fictício somente informativo',()=>{
 const ui=ler('src/producao/interface-aprovada-contas.js');
 const api=ler('src/producao/gateway-admin-comercial.js');
 const bloco=ui.slice(ui.indexOf("   }else if(id==='abaFinanceiro'){"),
  ui.indexOf("   }else{",ui.indexOf("   }else if(id==='abaFinanceiro'){")));
 assert.match(bloco,/const modoRaw=d\.modo/);
 assert.match(bloco,/d\.girosHoje/);assert.match(bloco,/d\.metaCentrosDia/);
 assert.doesNotMatch(bloco,/d\.estadoConferencia/);
 assert.match(bloco,/PAUSADA:'Parado',MANUAL:'Manual',AUTOMATICA:'Automático'/);
 assert.doesNotMatch(ui,/Giros: Indisponíveis/);
 assert.match(api,/financeiroConferencia\.contadores\?\.eventosHoje/);
 assert.match(api,/eventosHoje%6===0&&eventosHoje\/6===ciclosHoje/);
 assert.match(api,/ciclosCobertos:Math\.floor\(eventosCobertos\/6\)/);
 assert.match(api,/autorizaGiros:false,financeiroReal:false/);
});
test('o layout aprovado mantém títulos fora das vagas e encaixes 78% em desktop e celular',()=>{
 const html=ler('src/candidato/checkout-candidato-ui.html');
 const css=ler('src/candidato/escritorio-cliente-integrado.css');
 for(let i=1;i<=6;i++){
  const inicio=html.indexOf('class="espaco-tabuleiro-demo tabuleiro-vaga-'+i+'"');
  const fim=html.indexOf('</div>',html.indexOf('</div>',inicio)+6);
  const fragmento=html.slice(inicio,fim);
  assert.ok(fragmento.indexOf('titulo-espaco-tabuleiro-demo')<fragmento.indexOf('bola-tabuleiro-interior'));
  assert.match(fragmento,new RegExp('id="tabuleiroMotorVaga'+i+'"'));
 }
 const centro=html.slice(html.indexOf('class="espaco-tabuleiro-demo tabuleiro-centro"'),html.indexOf('id="motorBolinha1"'));
 assert.ok(centro.indexOf('titulo-espaco-tabuleiro-demo')<centro.indexOf('bola-tabuleiro-interior'));
 assert.ok(centro.includes('CENTRO'));
 assert.match(css,/width:78%;height:78%/);
 assert.match(css,/@media\s*\(max-width:\s*590px\)/);
 assert.match(css,/overflow:visible!important/);
});
