'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const fonte=x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8');
test('API exige classificação explícita, capa e preço; opcionais não bloqueiam e vídeo aceita Range',async t=>{
 const express=require('express'),{once}=require('node:events');
 const {montarRotasCatalogoMidiaOperador}=require('../src/producao/rotas-catalogo-midia-operador');
 const app=express();app.use(express.json());
 let explicita=false,fotos=[],preco=null,publicacoes=0;
 const banco={};
 const midia={repo:{banco,buscar:()=>({id:'produto'}),listar:()=>[]},
  fotos:{banco,salvar:()=>{},listar:()=>({fotos}),abrir:()=>{},remover:()=>({excluida:true})},
  video:{estado:()=>({arquivoAnexado:true}),abrir:()=>({conteudo:Buffer.alloc(1024,7)})}};
 montarRotasCatalogoMidiaOperador({app,catalogoMidia:midia,
  catalogoPrincipal:{listarProdutosAdministrativos:()=>[],buscarProdutoAdministrativo:()=>({produtoId:'produto'}),
   atualizarDescricaoProduto:()=>{},ativarProduto:()=>{publicacoes++;return {ativo:true};}},
  anunciosManuais:{consultar:()=>({precoCentavos:preco})},
  classificacaoLoop:{listarRegras:()=>({produtos:[{produtoId:'produto',regraExplicita:explicita,cor:'VERDE'}]})},
  autorizarOperador:(_req,_res,next)=>next(),validarCsrf:(_req,_res,next)=>next()});
 const srv=app.listen(0,'127.0.0.1');await once(srv,'listening');
 t.after(()=>new Promise(resolve=>srv.close(resolve)));
 const base='http://127.0.0.1:'+srv.address().port+'/api/admin/catalogo-midia/produtos/produto';
 const publicar=async()=>{const r=await fetch(base+'/publicacao',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"ativo":true}'});return {status:r.status,...await r.json()};};
 assert.deepEqual((await publicar()).campos,['classificacao']);
 explicita=true;fotos=[{posicao:2}];
 assert.deepEqual((await publicar()).campos,['fotoCapa']);
 fotos=[{posicao:1}];assert.deepEqual((await publicar()).campos,['precoNormal']);
 preco=100;assert.equal((await publicar()).status,200);assert.equal(publicacoes,1);
 const r=await fetch(base+'/video/arquivo',{headers:{Range:'bytes=0-99'}});
 assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,100);
 assert.equal((await fetch(base+'/video/arquivo',{headers:{Range:'bytes=2048-'}})).status,416);
});
test('classificação cinza selecionada é gravada explicitamente, sem usar a cor padrão como confirmação',async()=>{
 const vm=require('node:vm'),js=fonte('src/producao/operador-loja-fotos-real.js');
 const a=js.indexOf(' async function salvarCor('),b=js.indexOf(' async function publicarFoto(',a);
 const chamadas=[];
 const ctx={fetchJson:async(rota,opcoes)=>{
  chamadas.push({rota,opcoes});
  return opcoes?{cor:'CINZA',revisao:1}:{produtos:[{produtoId:'produto',cor:'CINZA',minimo:1,roxasPorUnidade:0,revisao:0,regraExplicita:false}]};
 }};
 vm.runInNewContext(js.slice(a,b),ctx);
 await ctx.salvarCor('produto','csrf','CINZA');
 assert.equal(chamadas.length,2);
 assert.equal(JSON.parse(chamadas[1].opcoes.body).cor,'CINZA');
 assert.equal(JSON.parse(chamadas[1].opcoes.body).revisaoEsperada,0);
});
test('central nao envia cadastro com campos incompletos e oferece atalho e foco',()=>{
 const js=fonte('src/producao/interface-admin-comercial-client.js');
 assert.match(js,/form\.noValidate=true/);
 assert.match(js,/if\(!guiaProdutoNovo\.validar\(\)\)return/);
 assert.match(js,/if\(!guiaOfertaNova\.validar\(\)\)return/);
 for(const id of ['novoProdutoId','novoProdutoTitulo','ofertaProdutoId','ofertaDistribuidorId','ofertaSku','ofertaPreco','ofertaPrioridade'])
  assert.ok(js.includes("'"+id+"'"),'Campo não verificado: '+id);
 assert.match(js,/setAttribute\('aria-invalid','true'\)/);
 assert.match(js,/scrollIntoView\(\{block:'center',behavior:'smooth'\}\)/);
});
test('loja valida taxa, cidades e dados do fornecedor antes de criar produto',()=>{
 const js=fonte('src/producao/operador-loja-fotos-real.js');
 assert.match(js,/erros\.push\(\.\.\.entrega\.validarCampos\(\)/);
 assert.match(js,/Informe a taxa de entrega, mesmo que seja 0,00/);
 assert.match(js,/FORNECEDOR_MANUAL','PLANILHA_CSV/);
 assert.match(js,/while\(detalhe\)\{detalhe\.open=true/);
 assert.match(js,/entrada\.style\.outline='2px solid/);
 assert.match(js,/validarCampos\(\{paraVitrine=false\}=\{\}\)/);
 assert.match(js,/anuncio\.validarCampos\(\{paraVitrine:true\}\)/);
 assert.match(js,/if\(!foto\.temFoto\(\)&&!foto\.temCapaSalva\(\)\)/);
 assert.match(js,/Escolha uma foto de capa para publicar/);
 assert.match(js,/Informe o preço normal para exibir o produto na vitrine/);
 assert.match(js,/Para salvar na vitrine, corrija/);
 assert.match(js,/Corrigir e concluir este produto/);
 assert.doesNotMatch(js,/recortar\.type='checkbox'/);
 assert.match(js,/recortar\.textContent='Ajustar corte da foto \(opcional\)'/);
 assert.match(js,/recorteAtivo=!recorteAtivo/);
});

test('galeria profissional oferece dez fotos, capa, vídeo opcional e validação sem sair da ficha',()=>{
 const js=fonte('src/producao/operador-loja-fotos-real.js');
 const css=fonte('src/candidato/vitrine-horizontal.css');
 assert.match(js,/Array\.from\(\{length:10\},\(_,i\)=>editarFoto\(grade,i\+1,async/);
 assert.match(js,/Foto de capa/);
 assert.match(js,/previa\.width=1200;previa\.height=1200/);
 assert.match(js,/for\(const \{blob,posicao\} of imagens\)\{const salva=await salvarFoto/);
 assert.match(js,/await foto\.video\.salvar\(id,csrf\)/);
 assert.match(js,/produtoJaCriado\|\|informado\|\|idAutomatico/);
 assert.match(js,/const alvo=entrada\.type==='file'/);
 assert.match(js,/alvo\.scrollIntoView\(\{block:'center',behavior:'instant'\}\)/);
 assert.match(css,/\.akitemm-campo-pendente\{\s*border:2px solid #e6bd73!important/);
 assert.match(css,/\.akitemm-midia-grade/);
 assert.match(js,/akitemm-excluir-foto-formulario/);
 assert.match(js,/window\.akitemmExcluirFotoProduto=excluirFotoProdutoPersistida/);
 assert.match(js,/temCapaSalva:\(\)=>fotosSalvas\.some\(f=>f\.posicao===1\)/,
  'remover a capa atualiza a mesma trava de capa obrigatória');
 assert.match(js,/resultado\.fotoPrincipal/,
  'a galeria seleciona a próxima foto persistida depois de remover a capa');
 assert.match(css,/\.akitemm-excluir-foto-formulario\{[\s\S]*position:absolute[\s\S]*top:6px;right:6px/);
 assert.match(css,/width:44px;min-width:44px;height:44px;min-height:44px/);
 const edicao=js.slice(js.indexOf('async function abrirProduto(id)'));
 assert.match(edicao,/const entrega=camposEntrega\(form\)/);
 assert.match(edicao,/foto\.carregar\(galeriaSalva\.fotos,id,nome\.value\)/);
});

test('exclusao de foto exige Operador e CSRF, preserva produto e historico e persiste a capa substituta',async t=>{
 const express=require('express'),{once}=require('node:events');
 const {DatabaseSync}=require('node:sqlite');
 const {FotosProdutoCandidatoSQLite}=require('../src/domain/fotos-produto-candidato-sqlite');
 const {gerarPngTeste}=require('../scripts/fixtures/gerar-png-teste');
 const {montarRotasCatalogoMidiaOperador}=require('../src/producao/rotas-catalogo-midia-operador');
 const banco=new DatabaseSync(':memory:');t.after(()=>banco.close());
 const produto={id:'produto-teste',titulo:'Produto preservado',preco:12500,descricao:'Descricao original',configuracao:{ativo:true}};
 const repo={banco,buscar:id=>id===produto.id?produto:null,listar:()=>[produto]};
 const fotos=new FotosProdutoCandidatoSQLite({banco,catalogo:{buscar:async id=>repo.buscar(id)},permitirIdComercial:true});
 const png=gerarPngTeste();
 await fotos.salvar({produtoId:produto.id,posicao:1,bytes:png,mime:'image/png',revisaoEsperada:0});
 await fotos.salvar({produtoId:produto.id,posicao:2,bytes:png,mime:'image/png',revisaoEsperada:0});
 const app=express();app.use(express.json());
 montarRotasCatalogoMidiaOperador({app,catalogoMidia:{repo,fotos},
  autorizarOperador:(req,res,next)=>req.get('x-perfil')==='operador'?next():res.sendStatus(401),
  validarCsrf:(req,res,next)=>req.get('x-csrf')==='csrf-de-teste'?next():res.sendStatus(403)});
 const srv=app.listen(0,'127.0.0.1');await once(srv,'listening');
 t.after(()=>new Promise(resolve=>srv.close(resolve)));
 const base='http://127.0.0.1:'+srv.address().port+'/api/admin/catalogo-midia/produtos/'+produto.id;
 const corpo={revisaoEsperada:1};
 for(const perfil of ['cliente','visitante','']){
  const headers={'Content-Type':'application/json',...(perfil?{'x-perfil':perfil}:{})};
  assert.equal((await fetch(base+'/fotos/1',{method:'DELETE',headers,body:JSON.stringify(corpo)})).status,401);
 }
 assert.equal((await fetch(base+'/fotos/1',{method:'DELETE',headers:{'Content-Type':'application/json','x-perfil':'operador'},body:JSON.stringify(corpo)})).status,403);
 const headers={'Content-Type':'application/json','x-perfil':'operador','x-csrf':'csrf-de-teste'};
 const stale=await fetch(base+'/fotos/1',{method:'DELETE',headers,body:JSON.stringify({revisaoEsperada:9})});
 assert.equal(stale.status,409);
 const removida=await fetch(base+'/fotos/1',{method:'DELETE',headers,body:JSON.stringify(corpo)});
 assert.equal(removida.status,200);
 const resultado=await removida.json();
 assert.equal(resultado.excluida,true);assert.equal(resultado.produtoId,produto.id);
 assert.equal(resultado.fotoPrincipal.posicao,2);
 assert.equal(resultado.fotoPrincipal.url,'/api/loja/produtos/'+produto.id+'/foto/2');
 assert.deepEqual(resultado.fotos.map(f=>f.posicao),[2]);
 assert.equal((await fetch(base+'/foto/1',{headers:{'x-perfil':'operador'}})).status,404);
 assert.equal((await fetch(base+'/foto/2',{headers:{'x-perfil':'operador'}})).status,200);
 const reaberta=new FotosProdutoCandidatoSQLite({banco,catalogo:{buscar:async id=>repo.buscar(id)},permitirIdComercial:true});
 assert.deepEqual(reaberta.listar(produto.id).fotos.map(f=>f.posicao),[2]);
 assert.equal(banco.prepare('SELECT COUNT(*) AS n FROM akitemm_fotos_produto_versoes_lab').get().n,2,
  'o historico imutavel das fotos deve ser preservado');
 assert.deepEqual(repo.buscar(produto.id),produto);
 const recriada=await reaberta.salvar({produtoId:produto.id,posicao:1,bytes:png,mime:'image/png',revisaoEsperada:0});
 assert.equal(recriada.versao,2,'reutilizar vaga continua a versao historica');
 assert.deepEqual(reaberta.listar(produto.id).fotos.map(f=>f.posicao),[1,2]);
});
