'use strict';
// Reusa HTML, cabecalho e CSS aprovados do Escritório Administrativo AKITEMM.
// Não publica JS do LAB ou controles fictícios. Exige sessão ADMIN distinta.
const fs=require('node:fs');
const path=require('node:path');
const {criarRouterAdminEconomiaAkitemm}=
 require('./rotas-admin-economia-akitemm');
const original=fs.readFileSync(path.join(__dirname,
 '../candidato/escritorio-admin-candidato-ui.html'),'utf8');
function renderizarAdminComercialAprovado(){
 const inicio=original.indexOf('<section class="painel" id="acesso">');
 if(inicio<0)throw Error('TEMPLATE_ADMIN_APROVADO_DESATUALIZADO');
 let base=original.slice(0,inicio);
 for(const [antes,depois] of [
  ['<title>Escritório do Administrador</title>',
   '<title>LOOP · Central do Administrador</title>'],
  ['/staging/assets/cliente.css','/identidade/assets/cliente.css'],
  ['/staging/assets/admin.css','/identidade/assets/admin.css'],
  ['/staging/assets/admin.js','/identidade/assets/admin-comercial.js'],
  ['<span class="marca">ESCRITÓRIO DO ADMINISTRADOR</span>',
   '<span class="marca">CENTRAL DO ADMINISTRADOR</span>'],
  ['Painel operacional conectado ao mesmo banco da loja e do cliente. Missões não criam pagamento, posição, giro nem benefício.',
   'Preços e custos por distribuidor com histórico e relatórios para contabilidade.']
 ]){
  if(base.split(antes).length!==2)
   throw Error('TEMPLATE_ADMIN_APROVADO_DESATUALIZADO');
  base=base.replace(antes,depois);
 }
 let pagina=base+"\n<section class=\"painel\" aria-labelledby=\"tituloProdutosAdmin\">\n <div class=\"linha\"><h2 id=\"tituloProdutosAdmin\">Produtos · preços e distribuidores</h2>\n  <button type=\"button\" id=\"recarregarProdutos\">Atualizar</button></div>\n <p class=\"subtexto\">Selecione um produto para conferir preço de venda, custo do distribuidor e diferença bruta. O custo é privado e não aparece ao cliente.</p>\n <div id=\"listaProdutosAdmin\" aria-live=\"polite\"></div>\n <h3 id=\"tituloFormularioProduto\">Editar valores do produto</h3>\n <form id=\"formEconomiaProduto\" autocomplete=\"off\">\n  <div class=\"duas-colunas\">\n   <div><label for=\"produtoIdAdmin\">Produto</label>\n    <input id=\"produtoIdAdmin\" readonly required></div>\n   <div><label for=\"distribuidorIdAdmin\">Distribuidor</label>\n    <input id=\"distribuidorIdAdmin\" readonly required></div>\n  </div>\n  <label for=\"skuAdmin\">SKU do distribuidor</label>\n  <input id=\"skuAdmin\" readonly>\n  <div class=\"duas-colunas\">\n   <div><label for=\"produtoPrecoAdmin\">Preço de venda (R$)</label>\n    <input id=\"produtoPrecoAdmin\" inputmode=\"decimal\" required\n     placeholder=\"0,00\" maxlength=\"14\">\n    <button type=\"button\" id=\"salvarPrecoAdmin\" class=\"primario\" disabled>\n     Salvar preço de venda</button></div>\n   <div><label for=\"produtoCustoAdmin\">Custo do fornecedor (R$)</label>\n    <input id=\"produtoCustoAdmin\" inputmode=\"decimal\"\n     placeholder=\"A cadastrar\" maxlength=\"14\">\n    <button type=\"button\" id=\"salvarCustoAdmin\" class=\"primario\" disabled>\n     Salvar custo do fornecedor</button></div>\n  </div>\n  <p id=\"diferencaBrutaAdmin\" class=\"subtexto\" aria-live=\"polite\">\n   Diferença bruta: aguardando seleção.</p>\n  <h4>Estimativas comerciais (opcionais)</h4>\n  <p class=\"subtexto\">Campos em branco são desconhecidos; zero é uma estimativa informada. A margem estimada não representa valores apurados, não altera a publicação e não é lucro líquido.</p>\n  <div class=\"duas-colunas\">\n   <div><label for=\"impostosEstimadosAdmin\">Impostos estimados (R$)</label>\n    <input id=\"impostosEstimadosAdmin\" inputmode=\"decimal\" placeholder=\"Opcional\" maxlength=\"14\"></div>\n   <div><label for=\"taxasEstimadasAdmin\">Taxas estimadas (R$)</label>\n    <input id=\"taxasEstimadasAdmin\" inputmode=\"decimal\" placeholder=\"Opcional\" maxlength=\"14\"></div>\n   <div><label for=\"orcamentoPromocionalAdmin\">Orçamento promocional (R$)</label>\n    <input id=\"orcamentoPromocionalAdmin\" inputmode=\"decimal\" placeholder=\"Opcional\" maxlength=\"14\"></div>\n  </div>\n  <p id=\"margemEstimadaAdmin\" class=\"subtexto\" aria-live=\"polite\">Margem estimada: aguardando seleção.</p>\n  <button type=\"button\" id=\"salvarEstimativasAdmin\" class=\"primario\" disabled>Salvar estimativas</button>\n  <p class=\"subtexto\">A diferença bruta não deduz frete, tarifa do PSP, estornos ou outras despesas. A estimativa usa somente valores informados; não é lucro líquido nem saldo do LOOP.</p>\n </form>\n <p id=\"resultadoProdutoAdmin\" class=\"subtexto\" role=\"status\"\n  aria-live=\"polite\">Selecione uma oferta para editar.</p>\n</section>\n<section class=\"painel\" aria-labelledby=\"tituloContabilidadeAdmin\">\n <h2 id=\"tituloContabilidadeAdmin\">Contabilidade · exportação</h2>\n <p class=\"subtexto\">Relatórios de preços, custos e vendas registrados. Tributos e lucro líquido devem ser apurados pelo contador.</p>\n <div class=\"linha\">\n  <a id=\"exportarCatalogoAdmin\" href=\"/api/admin/comercial/contador/catalogo.csv\">Exportar catálogo e custos (CSV)</a>\n  <a id=\"exportarPedidosAdmin\" href=\"/api/admin/comercial/contador/pedidos.csv\">Exportar vendas (CSV)</a>\n </div>\n</section>\n<p id=\"estadoAdminComercial\" role=\"status\" aria-live=\"polite\"></p>\n<p class=\"rodape\">Acesso exclusivo ao administrador. Esta tela não libera pagamentos, posições ou saques.</p>\n</main></body></html>";
 const adicao="<section class=\"painel\" aria-labelledby=\"cadastroProdutoAdminTitulo\">\n <h2 id=\"cadastroProdutoAdminTitulo\">Cadastrar produto e distribuidor</h2>\n <p class=\"subtexto\">Cadastre produtos e ofertas no rascunho comercial. Nenhuma oferta é publicada ou vendida até a homologação do distribuidor.</p>\n <div id=\"listaProdutosCadastrados\" aria-live=\"polite\"></div>\n <h3>Novo produto</h3>\n <form id=\"formNovoProduto\" autocomplete=\"off\">\n  <label for=\"novoProdutoId\">Código do produto (somente letras, números, traço e sublinhado)</label>\n  <input id=\"novoProdutoId\" required maxlength=\"80\" pattern=\"[A-Za-z0-9_-]{1,80}\">\n  <label for=\"novoProdutoTitulo\">Nome do produto</label>\n  <input id=\"novoProdutoTitulo\" required minlength=\"2\" maxlength=\"150\">\n  <label for=\"novoProdutoDescricao\">Descrição</label>\n  <textarea id=\"novoProdutoDescricao\" maxlength=\"2000\" rows=\"2\"></textarea>\n  <button type=\"submit\" id=\"salvarNovoProduto\" class=\"primario\" disabled>\n   Cadastrar produto como rascunho</button>\n </form>\n <h3>Adicionar distribuidor ao produto</h3>\n <form id=\"formNovaOferta\" autocomplete=\"off\">\n  <div class=\"duas-colunas\">\n   <div><label for=\"ofertaProdutoId\">Produto cadastrado</label>\n    <select id=\"ofertaProdutoId\" required></select></div>\n   <div><label for=\"ofertaDistribuidorId\">Código do distribuidor</label>\n    <input id=\"ofertaDistribuidorId\" required maxlength=\"80\"\n     pattern=\"[A-Za-z0-9_-]{1,80}\"></div>\n  </div>\n  <label for=\"ofertaSku\">SKU informado pelo distribuidor</label>\n  <input id=\"ofertaSku\" required maxlength=\"80\" pattern=\"[A-Za-z0-9_-]{1,80}\">\n  <div class=\"duas-colunas\">\n   <div><label for=\"ofertaPreco\">Preço de venda (R$)</label>\n    <input id=\"ofertaPreco\" required inputmode=\"decimal\" placeholder=\"0,00\"></div>\n   <div><label for=\"ofertaPrioridade\">Prioridade (1 = maior)</label>\n    <input id=\"ofertaPrioridade\" type=\"number\" min=\"1\" max=\"9999\"\n     value=\"100\" required></div>\n  </div>\n  <button type=\"submit\" id=\"salvarNovaOferta\" class=\"primario\" disabled>\n   Vincular distribuidor sem ativar a venda</button>\n </form>\n <p id=\"resultadoCadastroAdmin\" class=\"subtexto\" role=\"status\"></p>\n</section>\n";
 const fornecedoresPainel='<section class="painel" aria-labelledby="tituloFornecedoresUniversais">'+
  '<h2 id="tituloFornecedoresUniversais">Fornecedores · integrações universais</h2>'+
  '<p class="subtexto">Cada fornecedor usa um adaptador independente. Credenciais ficam em cofre/ambiente externo; informe somente a referência. Catálogos sincronizados são rascunhos de revisão e não autorizam publicação, estoque de venda ou checkout. APIs reais dependem de homologação.</p>'+
  '<div id="listaFornecedoresUniversais" aria-live="polite">Carregando situação dos fornecedores...</div>'+
  '<h3>Configurar adaptador Sandbox já registrado</h3>'+
  '<form id="formFornecedorUniversal" autocomplete="off">'+
  '<div class="duas-colunas"><div><label for="fornecedorUniversalId">Código do fornecedor</label><input id="fornecedorUniversalId" required maxlength="80" pattern="[A-Za-z0-9_-]{2,80}"></div>'+
  '<div><label for="fornecedorUniversalNome">Nome administrativo</label><input id="fornecedorUniversalNome" required maxlength="100"></div></div>'+
  '<div class="duas-colunas"><div><label for="fornecedorAdaptadorId">Código do adaptador</label><input id="fornecedorAdaptadorId" required maxlength="80" pattern="[A-Za-z0-9_-]{2,80}"></div>'+
  '<div><label for="fornecedorCredencialRef">Referência do segredo AKITEMM_FORNECEDOR_SANDBOX_*</label><input id="fornecedorCredencialRef" required maxlength="108" pattern="AKITEMM_FORNECEDOR_SANDBOX_[A-Z0-9_]{1,80}" autocomplete="off"></div></div>'+
  '<label><input id="fornecedorSyncAutomatico" type="checkbox"> Sincronizar catálogo automaticamente (Sandbox)</label>'+
  '<button type="submit" class="primario" id="salvarFornecedorUniversal" disabled>Salvar configuração</button></form>'+
  '<p id="estadoFornecedoresUniversais" class="subtexto" role="status" aria-live="polite">Conexões reais e checkout permanecem desabilitados.</p>'+
  '</section>';
 const manutencaoPainel=
  '<section class="painel" aria-labelledby="tituloManutencaoComercial">'+
  '<h2 id="tituloManutencaoComercial">Manutenção segura da AKITEMM</h2>'+
  '<p class="subtexto">Suspende novas cotações, novos pedidos e mudanças de preços/produtos. '+
  'O cliente continua entrando e acompanhando pedidos já pagos; entregas pagas não param.</p>'+
  '<p id="estadoManutencaoAdmin" role="status" aria-live="polite"></p>'+
  '<label for="motivoManutencaoAdmin">Motivo da alteração</label>'+
  '<select id="motivoManutencaoAdmin">'+
  '<option value="CORRECAO_TECNICA">Correção técnica</option>'+
  '<option value="VALIDACAO_CATALOGO">Conferir produtos e valores</option>'+
  '<option value="INCIDENTE_OPERACIONAL">Incidente operacional</option>'+
  '<option value="RETOMADA_OPERACAO">Retomar operações</option>'+
  '</select>'+
  '<div class="linha">'+
  '<button id="suspenderComercialAdmin" type="button" disabled>Suspender novas operações</button>'+
  '<button id="retomarComercialAdmin" type="button" disabled>Retomar novas operações</button>'+
  '<button id="atualizarManutencaoAdmin" type="button">Atualizar situação</button>'+
  '</div></section>';
 const classificacaoPainel='<section class="painel" aria-labelledby="tituloClassificacaoAdmin">'+
  '<h2 id="tituloClassificacaoAdmin">Cores dos produtos · LOOP</h2>'+
  '<p class="subtexto">Classificação aplicada aos novos pedidos. Alterações não mudam'+
  ' compras anteriores nem liberam pagamentos ou posições.</p>'+
  '<label for="corProdutoAdmin">Produto</label>'+
  '<select id="corProdutoAdmin"></select>'+
  '<label for="corTipoAdmin">Classificação</label>'+
  '<select id="corTipoAdmin">'+
  '<option value="CINZA">Cinza · sem posição</option>'+
  '<option value="VERDE">Verde · carrinho a partir de R$ 250</option>'+
  '<option value="DOURADO">Dourado · uma previsão por unidade</option>'+
  '<option value="ROXO">Roxo · evento especial pendente</option>'+
  '</select>'+
  '<label for="corMinimoAdmin">Quantidade mínima do produto</label>'+
  '<input id="corMinimoAdmin" type="number" min="1" max="50" value="1">'+
  '<label for="corRoxoAdmin">Posições especiais por unidade (apenas roxo)</label>'+
  '<input id="corRoxoAdmin" type="number" min="0" max="10" value="0">'+
  '<button id="salvarCorAdmin" class="primario" type="button" disabled>Salvar regra</button>'+
  '<p id="estadoCorAdmin" role="status">Consultando regras de cores...</p>'+
  '</section>';
 const auditoriaPainel='<section class="painel" aria-labelledby="tituloAuditoriaAdmin">'+
  '<div class="linha"><h2 id="tituloAuditoriaAdmin">Auditoria das mudanças</h2>'+
  '<button id="recarregarAuditoriaAdmin" type="button">Verificar histórico</button></div>'+
  '<p class="subtexto">Registro das alterações de produtos, preços e custos.'+
  ' Histórico somente leitura. Não muda valores nem posições.</p>'+
  '<p id="estadoAuditoriaAdmin" class="subtexto" role="status"></p>'+
  '<div id="listaAuditoriaAdmin" aria-live="polite"></div></section>';
 const motorPainel='<section class="painel" aria-labelledby="tituloMotorInternoAdmin">'+
  '<h2 id="tituloMotorInternoAdmin">LOOP · catraca e filas</h2>'+
  '<p id="loopAdminEstado" role="status">Consultando mesmo motor do cliente...</p>'+
  '<button id="atualizarLoopAdmin" type="button">Atualizar estado</button>'+
  '<h3>Compras qualificadas · ligação loja e LOOP</h3>'+
  '<p id="integracaoQualificadaEstado" class="subtexto" role="status">'+
  'Consultando integração do pedido à posição e às seis luzes...</p>'+
  '<div class="linha">'+
  '<button id="sincronizarComprasLoop" type="button" disabled>Sincronizar compras qualificadas</button>'+
  '<button id="prepararTabuleiroLoop" type="button" disabled>Preparar tabuleiro</button>'+
  '<button id="atualizarIntegracaoLoop" type="button">Atualizar integração</button>'+
  '</div>'+
  '<h3>Loja → PSP → distribuidores</h3>'+
  '<p id="estadoJornadaComercial" class="subtexto" role="status" aria-live="polite">'+
  'Verificando ligação técnica dos pedidos e distribuidores...</p>'+
  '<div class="linha">'+
  '<label for="pedidoJornadaAdmin">Pedido para reconciliar remessas (somente ensaio)</label>'+
  '<input id="pedidoJornadaAdmin" maxlength="120" autocomplete="off" '+
  'placeholder="ID do pedido" disabled>'+
  '<button id="reprocessarJornadaAdmin" type="button" disabled>'+
  'Reconciliar remessas do pedido</button>'+
  '<button id="atualizarJornadaAdmin" type="button">Atualizar situação</button>'+
  '</div>'+
  '<h3>Reservas de compras pendentes</h3>'+
  '<p id="estadoReservasVencidasAdmin" class="subtexto" role="status" aria-live="polite">'+
  'Consultando pedidos sem pagamento esclarecido...</p>'+
  '<p class="subtexto">Prazo vencido não significa Pix cancelado. Uma vaga só é liberada '+
  'com cancelamento comprovado pelo PSP.</p>'+
  '<div class="linha">'+
  '<button id="reconsultarReservasVencidasAdmin" type="button" disabled>'+
  'Reconsultar PSP dos pedidos vencidos</button>'+
  '<button id="atualizarReservasVencidasAdmin" type="button">Atualizar pendências</button>'+
  '</div>'+
  '<h3>Controle operacional da catraca</h3>'+
  '<p class="subtexto">As compras qualificadas continuam nas filas A/B mesmo com a catraca pausada. '+
  'O operador define quantos centros serão concluídos por dia; o horário distribui seis luzes por centro. '+
  'A meta não gera vendas e a liberação financeira permanece bloqueada até a comprovação do caixa real.</p>'+
  '<p id="estadoCatracaAdmin" role="status" aria-live="polite">Consultando política da catraca...</p>'+
  '<div class="duas-colunas">'+
  '<div><label for="modoCatracaAdmin">Funcionamento</label>'+
  '<select id="modoCatracaAdmin" disabled>'+
  '<option value="PAUSADA">Pausada por decisão do administrador</option>'+
  '<option value="MANUAL">Manual · administrador gira</option>'+
  '<option value="AUTOMATICA">Automática · dentro da agenda e seis eventos</option>'+
  '</select></div>'+
  '<div><label for="metaCentrosDiaAdmin">Pessoas contempladas por dia (0 = sem meta)</label>'+
  '<input id="metaCentrosDiaAdmin" type="number" min="0" max="1000000" step="1" value="0" inputmode="numeric" disabled></div>'+
  '<div><label for="metaDataAlvoAdmin">Data da meta (opcional)</label>'+
  '<input id="metaDataAlvoAdmin" type="date" disabled></div>'+

  '<div><label for="limiteCatracaAdmin">Limite de segurança de giros (vazio = sem limite adicional)</label>'+
  '<input id="limiteCatracaAdmin" type="number" min="1" max="1000000" inputmode="numeric" placeholder="Sem limite" disabled></div>'+
  '<div><label for="inicioCatracaAdmin">Início da janela diária · Brasília</label>'+
  '<input id="inicioCatracaAdmin" type="time" value="09:00" disabled></div>'+
  '<div><label for="fimCatracaAdmin">Fim da janela diária · Brasília</label>'+
  '<input id="fimCatracaAdmin" type="time" value="18:00" disabled></div>'+
  '</div>'+
  '<p id="previsaoLuzesAdmin" class="subtexto" role="status" aria-live="polite">Informe a quantidade diária para visualizar a previsão antes de salvar.</p>'+
  '<label for="motivoCatracaAdmin">Motivo da configuração</label>'+
  '<input id="motivoCatracaAdmin" maxlength="200" value="AJUSTE_OPERACIONAL" disabled>'+
  '<div class="linha">'+
  '<button id="salvarCatracaAdmin" class="primario" type="button" disabled>Salvar e aplicar regras</button>'+
  '<button id="pausarCatracaAdmin" type="button" disabled>Pausar catraca</button>'+
  '<button id="liberarCatracaAdmin" type="button" disabled>Liberar modo manual</button>'+
  '<button id="girarCatracaAdmin" type="button" disabled>Executar próximo giro (6 eventos)</button>'+
  '<button id="atualizarCatracaAdmin" type="button">Atualizar controle</button>'+
  '</div></section>';
 const bannersLoop='<section class="painel" aria-label="Banners exclusivos do LOOP">'+
  '<h2>Quatro banners do LOOP</h2>'+
  '<p class="subtexto">As imagens do Escritório LOOP são independentes das quatro imagens da AKITEMM. O acesso de edição utiliza seu login de operador.</p>'+
  '<a class="primario" href="/escritorio?visao=operador">Editar banners do LOOP no escritório</a>'+
  '</section>';
 const testesOperacionais='<section class="painel" id="centralTestesOperacionais" '+
  'aria-labelledby="centralTestesTitulo">'+
  '<h2 id="centralTestesTitulo">TESTES OPERACIONAIS · FILAS E CATRACA</h2>'+
  '<p class="subtexto">Bancadas isoladas de ensaio, com snapshots próprios; '+
  'não criam dinheiro, posições de clientes nem giros financeiros. '+
  'Não alteram os indicadores reais do Escritório do Operador.</p>'+
  '<div class="linha">'+
  '<button type="button" id="adminTesteCarregarCatraca">Carregar 7 posições na catraca</button>'+
  '<button type="button" id="adminTesteIniciarCatraca">Iniciar catraca</button>'+
  '<button type="button" id="adminTestePausarCatraca">Pausar catraca</button>'+
  '<button type="button" id="adminTestePulsoCatraca">Executar uma luz (manual)</button>'+
  '<button type="button" id="adminTesteReiniciarCatraca">Reiniciar teste</button>'+
  '<button type="button" id="adminTesteAbrirPorteiraCatraca">Abrir porteira da catraca</button>'+
  '<button type="button" id="adminTesteFecharPorteiraCatraca">Fechar porteira da catraca</button>'+
  '</div>'+
  '<form id="adminTesteFormCatracaFila" class="linha">'+
  '<label for="adminTesteNomeCatraca">Nome da posição de teste</label>'+
  '<input id="adminTesteNomeCatraca" minlength="2" maxlength="70" required>'+
  '<button type="submit">Adicionar à fila conectada</button></form>'+
  '<div class="linha">'+
  '<input id="adminTestePosicaoCatraca" type="number" min="1" step="1" '+
  'aria-label="Número da posição da catraca">'+
  '<button id="adminTestePromoverCatracaFila" type="button">Promover para A</button></div>'+
  '<div class="linha"><label for="adminTesteNickTitular">Nick exato da conta para conferir a posição acima</label>'+
  '<input id="adminTesteNickTitular" maxlength="12" autocomplete="off">'+
  '<button id="adminTesteVincularTitular" type="button">Vincular posição à conferência do titular</button></div>'+
  '<div class="linha">'+
  '<button type="button" id="adminTesteAbrirPorteira">Abrir porteira da fila</button>'+
  '<button type="button" id="adminTesteFecharPorteira">Fechar porteira da fila</button>'+
  '<button type="button" id="adminTestePreencherFila">Abastecer tabuleiro sem giro</button>'+
  '<button type="button" id="adminTesteReiniciarFila">Reiniciar teste da fila</button>'+
  '</div>'+
  '<form id="adminTesteFormFila" class="linha">'+
  '<label for="adminTesteNomeFila">Nome da posição para testar a fila</label>'+
  '<input id="adminTesteNomeFila" minlength="2" maxlength="70" required>'+
  '<button type="submit">Inserir posição na Fila B</button></form>'+
  '<div class="linha"><input id="adminTestePosicaoPromover" type="number" min="1" step="1" '+
  'aria-label="Número da posição para promoção">'+
  '<button id="adminTestePromoverFila" type="button">Testar promoção para A</button>'+
  '<button id="adminTesteVerCatraca" type="button">Ver catraca</button>'+
  '<button id="adminTesteVerFilas" type="button">Ver filas</button>'+
  '<a href="/escritorio?visao=operador">Voltar ao Escritório do Operador</a>'+
  '</div>'+
  '<p id="adminTesteMensagem" role="status">Leituras de teste independentes do motor real.</p>'+
  '<div class="duas-colunas">'+
  '<div id="adminTesteEstadoCatraca" role="status">Consultando catraca...</div>'+
  '<div id="adminTesteEstadoFila" role="status">Consultando filas...</div></div>'+
  '</section>';
 const destino='<section class="painel" aria-labelledby="tituloContabilidadeAdmin">';
 if(!pagina.includes(destino))throw Error('PAINEL_ADMIN_APROVADO_DESATUALIZADO');
 pagina=pagina.replace(destino,bannersLoop+testesOperacionais+motorPainel+adicao+fornecedoresPainel+classificacaoPainel+manutencaoPainel+auditoriaPainel+destino);
 // Navegação por áreas da Central, com links para fluxos compartilhados.
 const navegacao='<nav class="central-admin-nav" aria-label="Áreas da Central do Administrador">'+
  '<a href="#central-catalogo">Catálogo e estoque</a>'+
  '<a href="#central-vitrine">Vitrine e banners</a>'+
  '<a href="#central-loop">LOOP e distribuição</a>'+
  '<a href="#central-relatorios">Relatórios e acessos</a></nav>';
 if(!pagina.includes('<main>'))throw Error('MAIN_ADMIN_APROVADO_DESATUALIZADO');
 pagina=pagina.replace('<main>','<main>'+navegacao+
  '<section class="painel central-admin-links" id="central-vitrine" aria-labelledby="central-vitrine-titulo">'+
  '<h2 id="central-vitrine-titulo">Vitrine, banners, clientes e pedidos</h2>'+
  '<p class="subtexto">Abra os fluxos operacionais compartilhados para gerenciar mídias, estoque, pedidos, clientes, posições, indicações e cofres.</p>'+
  '<div class="central-admin-links-grid">'+
  '<a href="/escritorio?visao=operador">Abrir gestão operacional</a>'+
  '<a href="/loja/VILELA">Conferir vitrine AKITEMM</a>'+
  '<a href="/escritorio/VILELA">Conferir área do participante</a>'+
  '</div></section>');
 pagina=pagina.replace('<section class="painel" aria-labelledby="tituloProdutosAdmin">','<section class="painel" id="central-catalogo" aria-labelledby="tituloProdutosAdmin">');
 pagina=pagina.replace('<section class="painel" aria-labelledby="tituloMotorInternoAdmin">','<section class="painel" id="central-loop" aria-labelledby="tituloMotorInternoAdmin">');
 pagina=pagina.replace('<section class="painel" aria-labelledby="tituloContabilidadeAdmin">','<section class="painel" id="central-relatorios" aria-labelledby="tituloContabilidadeAdmin">');
 return pagina;
}
function montarAdminComercialAprovado(app,{
 controle,catalogo,auditoria=null,manutencao=null,
 pedidosComerciais=null,classificacaoLoop=null,autorizarAdministrador,
 validarCsrfAdmin,obterCsrfAdmin,origemHttps
}={}){
 if(!controle||typeof controle.listarOfertas!=='function'||
    typeof autorizarAdministrador!=='function'||
    typeof validarCsrfAdmin!=='function'||
    typeof obterCsrfAdmin!=='function')
  throw Error('ADMIN_REAL_SEM_SESSAO_SEGURA');
 const html=renderizarAdminComercialAprovado();
 const router=criarRouterAdminEconomiaAkitemm({
  controle,catalogo,auditoria,manutencao,pedidosComerciais,classificacaoLoop,autorizarAdministrador,
  validarCsrfAdmin,origemHttps
 });
 const cabe=res=>{
  res.set('Cache-Control','no-store');
  res.set('X-Content-Type-Options','nosniff');
  res.set('Content-Security-Policy',
   "default-src 'none'; script-src 'self'; style-src 'self'; "+
   "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; "+
   "form-action 'self'");
 };
 app.get('/administrador',autorizarAdministrador,(_req,res)=>{
  cabe(res);return res.type('html').send(html);
 });
 app.get('/identidade/assets/admin.css',autorizarAdministrador,
  (_req,res)=>{cabe(res);return res.type('css')
   .sendFile(path.join(__dirname,'../candidato/escritorio-admin-candidato-ui.css'));});
 app.get('/identidade/assets/admin-comercial.js',autorizarAdministrador,
  (_req,res)=>{cabe(res);return res.type('js')
   .sendFile(path.join(__dirname,'interface-admin-comercial-client.js'));});
 app.get('/api/admin/comercial/sessao',autorizarAdministrador,
  async(req,res)=>{
   res.set('Cache-Control','no-store');
   try{
    const token=await obterCsrfAdmin(req);
    if(typeof token!=='string'||token.length<24||token.length>256||
       !/^[A-Za-z0-9_-]+$/.test(token))
     throw Error('CSRF_ADMIN_INVALIDO');
    return res.json({csrfToken:token,area:'ADMIN_COMERCIAL',
     pagamentosHabilitados:false});
   }catch{return res.status(503).json({erro:'SESSAO_ADMIN_INDISPONIVEL'});}
  });
 app.use('/api/admin/comercial',router);
 return {html};
}
module.exports={renderizarAdminComercialAprovado,
 montarAdminComercialAprovado};
