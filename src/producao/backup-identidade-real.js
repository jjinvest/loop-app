'use strict';
// Backup local cifrado da IDENTIDADE REAL, separado do laboratório.
// Não substitui upload offsite, retenção, prova de recuperação inter-regional,
// backup financeiro nem autorização para disponibilizar pagamentos.
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {pipeline}=require('node:stream/promises');
const {createHash,createCipheriv,createDecipheriv,randomBytes,hkdfSync}=
 require('node:crypto');
const {TABELAS_OUTBOX_COMPRA}=require('./outbox-compra-loop-sqlite');
const {MotorLoopIntegradoSQLite,TABELAS_MOTOR}=require('./motor-loop-integrado-sqlite');
const {lerEstadoMotor}=require('./estado-motor-unificado-sqlite');
const {SimuladorLoop}=require('../domain/simulador-loop');
const {ProjecaoFilasRelacionalSQLite,TABELAS_PROJECAO}=
 require('./projecao-filas-relacional-sqlite');
const {HistoricoCiclosRelacionalSQLite,TABELAS_HISTORICO}=
 require('./historico-ciclos-relacional-sqlite');
const {LivroFinanceiroRealSQLite,TABELAS_LIVRO}=
 require('./livro-financeiro-real-sqlite');
const {PreflightCapacidadeCheckoutSQLite,TABELAS_PREFLIGHT}=
 require('./preflight-capacidade-checkout-sqlite');
const {RecuperacaoReservasCheckoutSQLite,TABELAS_RECUPERACAO}=
 require('./recuperacao-reservas-checkout-sqlite');
const {OperacaoCatracaAdminSQLite,TABELAS_CATRACA_ADMIN}=
 require('./operacao-catraca-admin-sqlite');
const {ControleCaixaCatracaLoopSQLite,TABELAS_CATRACA_CAIXA}=
 require('./controle-caixa-catraca-loop-sqlite');
const {TABELAS_POSICOES_VITRINE}=
 require('./posicoes-vitrine-real-sqlite');
const {TABELA_FOTO_PERFIL_REAL}=
 require('./foto-perfil-real-sqlite');
const {CarrinhoInternoRealSQLite}=require('./carrinho-interno-real-sqlite');
const {PromocaoPedidoMotorEnsaioSQLite,TABELAS_PROMOCAO_ENSAIO}=
 require('./promocao-pedido-motor-ensaio-sqlite');
const {PromocaoLotesEnsaioSQLite,TABELAS_LOTES_ENSAIO}=
 require('./promocao-lotes-ensaio-sqlite');
const {ClassificacaoComercialLoopSQLite}=
 require('./classificacao-comercial-loop-sqlite');
const {TABELAS_COMERCIAIS,validarRecuperacaoComercial}=
 require('./validacao-recuperacao-comercial');
const {TABELAS_TESOURARIA_ENSAIO,TesourariaModularEnsaioSQLite}=
 require('./tesouraria-modular-ensaio-sqlite');
const TABELA_FOTO_OPERADOR_REAL='loop_real_operador_foto_perfil';
const TABELA_CURTIDAS_PRODUTO='akitemm_produto_curtidas';
const TABELAS_DOURADAS=Object.freeze(['loop_real_douradas_operador']);
const MAGIC=Buffer.from('LOOPREALBKP1','ascii');
const HEADER=40,TAG=16;
const TABELAS=Object.freeze([
 'loop_real_contas','loop_real_sessoes','loop_real_codigos',
 'loop_real_custodia','loop_real_limites','loop_real_vinculos_indicacao'
]);
// Presente em cadastros novos; backups anteriores à migração permanecem recuperáveis.
const TABELAS_CONTATO=Object.freeze([
 'loop_real_contatos_cadastro','loop_real_confirmacoes_cadastro',
 'loop_real_telefones_legados',
 'loop_real_destinos_indicacao','loop_real_indicacoes_validas_financeiro',
 'loop_real_carrinho_itens',
 'loop_real_migracoes_preview','loop_real_aceites_documentos',
 'loop_real_nick_aliases',
 'loop_captcha_login_falhas_v1','loop_captcha_cadastro_v1',
 'loja_real_atendimentos',TABELA_FOTO_PERFIL_REAL
]);
// Administração, cotações, pedidos, custo congelado e outbox são protegidos
// juntos quando coexistem no MESMO SQLite. Liquidação PSP/banco e tributos
// externos NÃO são cobertos nem autorizados por este backup.
const TABELAS_ADMIN=Object.freeze([
 'loja_real_produtos','loja_real_ofertas_distribuidores',
 'loja_real_custos_ofertas','loja_real_custos_historico',
 'loja_real_revisoes_preco','loja_real_precos_historico',
 'loja_real_sessoes_admin','loja_real_limite_login_admin',
 'loja_real_auditoria_admin','loja_real_manutencao_comercial'
]);
// Estimativas fiscais/comerciais são um grupo opcional versionado: backups
// anteriores permanecem restauráveis, e snapshots novos levam a série inteira.
const TABELAS_ESTIMATIVAS_COMERCIAIS=Object.freeze([
 'loja_real_estimativas_ofertas','loja_real_estimativas_historico'
]);
// Tabelas de anúncios, regiões e avaliações da loja REAL.
const TABELAS_FORNECEDORES_UNIVERSAIS=Object.freeze([
 'loja_real_fornecedores_api','loja_real_fornecedor_tentativas',
 'loja_real_fornecedor_catalogo','loja_real_fornecedor_catalogo_eventos',
 'loja_real_fornecedor_operacoes'
]);
const TABELAS_CATALOGO_OPERADOR=Object.freeze([
 'loja_real_anuncios_operador',
 'loja_real_rascunhos_cadastro',
 'loja_real_canais_fornecedor',
 'loja_real_entrega_local_produto',
 'loja_real_avaliacoes_verificadas',
 'loja_real_banners_akitemm','loja_real_banners_akitemm_extensao',
 'akitemm_banner_mosaico_layout','akitemm_banner_mosaico_foto',
 'akitemm_banner_mosaico_layout_ampliado',
 'akitemm_banner_mosaico_foto_extra'
]);
// Banners LOOP e extensões opcionais: backups antigos continuam restauráveis.
const TABELAS_BANNERS_LOOP=Object.freeze([
 'loop_banner_escritorio_manual','loop_banner_escritorio_extensao',
 'loop_banner_mosaico_layout','loop_banner_mosaico_foto'
]);
function falha(c){const e=new Error(c);e.codigo=c;throw e;}
// Valida fotos, composição e vínculo com a moldura. Backups históricos sem
// as novas tabelas permanecem válidos; tabelas parciais falham fechadas.
function validarExtensaoBanners(b,lista,{base,extensao,layout,foto}){
 const presentes=[extensao,layout,foto].filter(x=>lista.includes(x));
 if(!presentes.length)return;
 if(presentes.length!==3||!lista.includes(base))
  falha('BACKUP_BANNER_MOSAICO_ESQUEMA_INCOMPLETO');
 const temColunas=(nome,esperadas)=>{
  const col=b.prepare('PRAGMA table_info('+nome+')').all().map(x=>x.name);
  if(esperadas.some(x=>!col.includes(x)))
   falha('BACKUP_BANNER_MOSAICO_COLUNAS_INVALIDAS');
 };
 temColunas(extensao,
  ['slot','mime','imagem','enquadramento','revisao','atualizado_em']);
 temColunas(layout,['slot','colunas','modo']);
 temColunas(foto,['slot','posicao','mime','imagem']);
 const invalidosExt=b.prepare([
  'SELECT slot FROM '+extensao,'WHERE slot<5 OR slot>10000',
  'OR revisao<0 OR atualizado_em<0',
  "OR enquadramento NOT IN ('INTEIRA','PREENCHER')",
  'OR (imagem IS NULL AND mime IS NOT NULL)',
  'OR (imagem IS NOT NULL AND (mime IS NULL OR',
  "mime NOT IN ('image/jpeg','image/png','image/webp')",
  'OR length(imagem)<40 OR length(imagem)>4194304)) LIMIT 1'
 ].join(' ')).get();
 if(invalidosExt)falha('BACKUP_BANNER_MOSAICO_IMAGEM_INVALIDA');
 const orfao=nome=>b.prepare([
  'SELECT x.slot FROM '+nome+' x',
  'LEFT JOIN '+base+' b ON b.slot=x.slot',
  'LEFT JOIN '+extensao+' e ON e.slot=x.slot',
  'WHERE b.slot IS NULL AND e.slot IS NULL LIMIT 1'
 ].join(' ')).get();
 if(orfao(layout)||orfao(foto))
  falha('BACKUP_BANNER_MOSAICO_ORFAO');
 const invalidLayout=b.prepare([
  'SELECT slot FROM '+layout,
  'WHERE slot<1 OR slot>10000 OR colunas NOT IN (1,2,3)',
  "OR modo NOT IN ('INTEIRA','PREENCHER') LIMIT 1"
 ].join(' ')).get();
 if(invalidLayout)falha('BACKUP_BANNER_MOSAICO_LAYOUT_INVALIDO');
 const invalidFoto=b.prepare([
  'SELECT slot FROM '+foto,
  'WHERE slot<1 OR slot>10000 OR posicao NOT IN (2,3)',
  "OR mime NOT IN ('image/jpeg','image/png','image/webp')",
  'OR length(imagem)<40 OR length(imagem)>4194304 LIMIT 1'
 ].join(' ')).get();
 if(invalidFoto)falha('BACKUP_BANNER_MOSAICO_FOTO_INVALIDA');
}

function conferir({origem,destino,chaveBackup,autorizado,restaurar=false}){
 if(autorizado!==true||!Buffer.isBuffer(chaveBackup)||
    chaveBackup.length!==32)falha('CUSTODIA_BACKUP_REAL_NAO_AUTORIZADA');
 if(typeof origem!=='string'||!path.isAbsolute(origem)||
    typeof destino!=='string'||!path.isAbsolute(destino)||
    origem===destino||origem.includes('\0')||destino.includes('\0')||
    !origem.endsWith(restaurar?'.looprealbak':'.sqlite')||
    !destino.endsWith(restaurar?'.sqlite':'.looprealbak'))
  falha('CAMINHOS_BACKUP_REAL_INVALIDOS');
 const canonicalOrigem=path.resolve(origem),canonicalDestino=path.resolve(destino);
 if(!fs.existsSync(origem)||!fs.lstatSync(origem).isFile()||
    fs.lstatSync(origem).isSymbolicLink())
  falha('ORIGEM_BACKUP_REAL_INSEGURA');
 const destinoPai=path.dirname(canonicalDestino);
 if(!fs.existsSync(destinoPai)||
    !fs.statSync(destinoPai).isDirectory()||
    fs.lstatSync(destinoPai).isSymbolicLink())
  falha('DESTINO_BACKUP_REAL_INSEGURO');
 if(process.env.NODE_ENV==='production'){
  if(!restaurar){
   if(canonicalOrigem!=='/dados-reais/clientes.sqlite'||
      canonicalDestino.startsWith('/dados-reais/'))
    falha('BACKUP_REAL_VOLUME_OU_ORIGEM_INVALIDOS');
  }else if(canonicalDestino==='/dados-reais/clientes.sqlite'){
   // Recuperação somente em arquivo novo, com promoção offline controlada.
   falha('RESTAURACAO_NAO_PODE_ATINGIR_BANCO_ATIVO');
  }
 }
 if(fs.existsSync(canonicalDestino))falha('DESTINO_BACKUP_REAL_JA_EXISTE');
 return {origem:canonicalOrigem,destino:canonicalDestino,destinoPai};
}
function validarIdentidade(arquivo){
 const b=new DatabaseSync(arquivo,{readOnly:true});
 try{
  const lista=b.prepare(
   "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
  ).all().map(x=>x.name);
  if(TABELAS.some(x=>!lista.includes(x)))falha('BACKUP_REAL_ESQUEMA_INCOMPLETO');
  const todos=[...TABELAS,...TABELAS_CONTATO,...TABELAS_ADMIN,...TABELAS_COMERCIAIS,
   ...TABELAS_MOTOR,...TABELAS_PROJECAO,...TABELAS_HISTORICO,...TABELAS_CATRACA_ADMIN,...TABELAS_CATRACA_CAIXA,
   ...TABELAS_POSICOES_VITRINE,...TABELAS_CATALOGO_OPERADOR,
   ...TABELAS_FORNECEDORES_UNIVERSAIS,...TABELAS_ESTIMATIVAS_COMERCIAIS,
   ...TABELAS_BANNERS_LOOP,
   ...TABELAS_TESOURARIA_ENSAIO,
   ...TABELAS_PROMOCAO_ENSAIO,...TABELAS_LOTES_ENSAIO,
   ...TABELAS_PREFLIGHT,...TABELAS_RECUPERACAO,...TABELAS_LIVRO,
   ...TABELAS_OUTBOX_COMPRA,...TABELAS_DOURADAS,TABELA_FOTO_OPERADOR_REAL,
   TABELA_CURTIDAS_PRODUTO];
  if(lista.some(x=>!todos.includes(x)))
   falha('BACKUP_IDENTIDADE_NAO_COBRE_TABELAS_COMERCIAIS');
  if(lista.includes(TABELA_CURTIDAS_PRODUTO)){
   const colunas=b.prepare('PRAGMA table_info('+TABELA_CURTIDAS_PRODUTO+')').all();
   const fk=b.prepare('PRAGMA foreign_key_list('+TABELA_CURTIDAS_PRODUTO+')').all();
   if(colunas.map(x=>x.name).join(',')!=='produto_id,titular_id,criado_em'||
      colunas[0].pk!==1||colunas[1].pk!==2||colunas[2].pk!==0||
      !fk.some(x=>x.table==='loop_real_contas'&&x.from==='titular_id'&&
       x.to==='id'&&x.on_delete==='RESTRICT')||
      b.prepare('SELECT 1 FROM '+TABELA_CURTIDAS_PRODUTO+
       ' WHERE length(produto_id) NOT BETWEEN 1 AND 80 OR criado_em<=0 LIMIT 1').get())
    falha('BACKUP_INTERACOES_PRODUTO_ESTRUTURA_INVALIDA');
  }
  // As douradas operacionais entram no MESMO backup de identidade/motor.
  // Uma linha sem posição dourada no snapshot impede backup e recuperação.
  if(lista.includes('loop_real_douradas_operador')){
   if(!lista.includes('loop_real_motor_estado'))
    falha('BACKUP_DOURADAS_MOTOR_AUSENTE');
   const colunas=b.prepare('PRAGMA table_info(loop_real_douradas_operador)')
    .all().map(x=>x.name);
   if(['id_operacao','numero','origem','motivo','registrada_em']
    .some(x=>!colunas.includes(x)))
    falha('BACKUP_DOURADAS_ESQUEMA_INCOMPLETO');
   try{
    const row=lerEstadoMotor(b);
    const sim=row?SimuladorLoop.restaurarSnapshot(
     JSON.parse(row.snapshot)):new SimuladorLoop();
    const posicoes=[...sim.filas.filaA,...sim.filas.filaB,
     sim.tabuleiro.centro,...sim.tabuleiro.vagas,
     ...sim.tabuleiro.ciclosConcluidos.map(x=>x.centro)]
     .filter(Boolean);
    const manuais=new Map(posicoes.filter(p=>
     p.empresa===true&&p.origemOperacional==='ADMIN_MANUAL_SEM_COMPRA')
     .map(p=>[p.id,p]));
    let total=0;
    for(const d of b.prepare([
     'SELECT numero,origem,motivo,registrada_em',
     'FROM loop_real_douradas_operador'
    ].join(' ')).iterate()){
     total++;
     if(!manuais.has(d.numero)||
        d.origem!=='ADMIN_MANUAL_SEM_COMPRA'||
        typeof d.motivo!=='string'||d.motivo.trim().length<8||
        !Number.isSafeInteger(d.registrada_em)||d.registrada_em<=0)
      falha('BACKUP_DOURADAS_MOTOR_DIVERGENTE');
    }
    if(total!==manuais.size)
     falha('BACKUP_DOURADAS_MOTOR_DIVERGENTE');
   }catch(e){
    if(e?.codigo?.startsWith('BACKUP_DOURADAS_'))throw e;
    falha('BACKUP_DOURADAS_MOTOR_DIVERGENTE');
   }
  }
  // O backup do banco REAL inclui as quatro imagens da AKITEMM.
  // Backups anteriores à criação da tabela continuam restauráveis.
  if(lista.includes('loja_real_banners_akitemm')){
   const col=b.prepare('PRAGMA table_info(loja_real_banners_akitemm)')
    .all().map(x=>x.name);
   if(['slot','mime','imagem','enquadramento','revisao','atualizado_em']
    .some(x=>!col.includes(x)))
    falha('BACKUP_BANNERS_AKITEMM_ESQUEMA_INVALIDO');
   const invalido=b.prepare([
    'SELECT slot FROM loja_real_banners_akitemm',
    'WHERE slot<1 OR slot>4 OR revisao<0 OR atualizado_em<0',
    'OR (imagem IS NULL AND mime IS NOT NULL)',
    'OR (imagem IS NOT NULL AND (mime IS NULL OR length(imagem)>4194304))',
    'LIMIT 1'
   ].join(' ')).get();
   if(invalido)falha('BACKUP_BANNERS_AKITEMM_INVALIDOS');
  }
  // Backup cifrado da identidade também inclui os quatro banners do LOOP.
  // Cada arte é independente das quatro imagens da AKITEMM.
  if(lista.includes('loop_banner_escritorio_manual')){
   const col=b.prepare('PRAGMA table_info(loop_banner_escritorio_manual)')
    .all().map(x=>x.name);
   if(['slot','mime','imagem','revisao','atualizado_em','enquadramento']
    .some(x=>!col.includes(x)))
    falha('BACKUP_BANNERS_LOOP_ESQUEMA_INVALIDO');
   const invalido=b.prepare([
    'SELECT slot FROM loop_banner_escritorio_manual',
    'WHERE slot<1 OR slot>4 OR revisao<0 OR atualizado_em<0',
    "OR enquadramento NOT IN ('INTEIRA','PREENCHER')",
    'OR (imagem IS NULL AND mime IS NOT NULL)',
    'OR (imagem IS NOT NULL AND (mime IS NULL OR length(imagem)>4194304))',
    'LIMIT 1'
   ].join(' ')).get();
   if(invalido)falha('BACKUP_BANNERS_LOOP_INVALIDOS');
  }
  validarExtensaoBanners(b,lista,{
    base:'loop_banner_escritorio_manual',
    extensao:'loop_banner_escritorio_extensao',
    layout:'loop_banner_mosaico_layout',
    foto:'loop_banner_mosaico_foto'
   });
   validarExtensaoBanners(b,lista,{
    base:'loja_real_banners_akitemm',
    extensao:'loja_real_banners_akitemm_extensao',
    layout:'akitemm_banner_mosaico_layout',
    foto:'akitemm_banner_mosaico_foto'
   });
   // Fotos 4–6: duas tabelas opcionais e indivisíveis no backup cifrado.
   // Backups antigos sem nenhuma delas continuam válidos.
   const layoutExtra='akitemm_banner_mosaico_layout_ampliado';
   const fotoExtra='akitemm_banner_mosaico_foto_extra';
   const comLayout=lista.includes(layoutExtra),comFoto=lista.includes(fotoExtra);
   if(comLayout!==comFoto)falha('BACKUP_BANNER_MOSAICO_ESQUEMA_INCOMPLETO');
   if(comLayout){
    for(const [tab,campos] of [
     [layoutExtra,['slot','colunas','modo']],
     [fotoExtra,['slot','posicao','mime','imagem']]
    ]){
     const col=b.prepare('PRAGMA table_info('+tab+')').all().map(x=>x.name);
     if(campos.some(x=>!col.includes(x)))
      falha('BACKUP_BANNER_MOSAICO_COLUNAS_INVALIDAS');
     const orfao=b.prepare([
      'SELECT x.slot FROM '+tab+' x',
      'LEFT JOIN loja_real_banners_akitemm b ON b.slot=x.slot',
      'LEFT JOIN loja_real_banners_akitemm_extensao e ON e.slot=x.slot',
      'WHERE b.slot IS NULL AND e.slot IS NULL LIMIT 1'
     ].join(' ')).get();
     if(orfao)falha('BACKUP_BANNER_MOSAICO_ORFAO');
    }
    const layoutInvalido=b.prepare([
     'SELECT slot FROM '+layoutExtra,
     'WHERE slot<1 OR slot>10000 OR colunas NOT BETWEEN 4 AND 6',
     "OR modo NOT IN ('INTEIRA','PREENCHER') LIMIT 1"
    ].join(' ')).get();
    if(layoutInvalido)falha('BACKUP_BANNER_MOSAICO_LAYOUT_INVALIDO');
    const fotoInvalida=b.prepare([
     'SELECT slot FROM '+fotoExtra,
     'WHERE slot<1 OR slot>10000 OR posicao NOT BETWEEN 4 AND 6',
     "OR mime NOT IN ('image/jpeg','image/png','image/webp')",
     'OR length(imagem)<40 OR length(imagem)>4194304 LIMIT 1'
    ].join(' ')).get();
    if(fotoInvalida)falha('BACKUP_BANNER_MOSAICO_FOTO_INVALIDA');
   }
   // A escolha de destino imutável também integra a mesma cópia cifrada.
  // Backups históricos sem essa tabela continuam recuperáveis.
  if(lista.includes('loop_real_nick_aliases')){
   const col=b.prepare('PRAGMA table_info(loop_real_nick_aliases)').all()
    .map(x=>x.name);
   if(['nick','titular_id','criado_em'].some(x=>!col.includes(x)))
    falha('BACKUP_NICK_ALIAS_ESQUEMA_INVALIDO');
   const invalido=b.prepare([
    'SELECT a.nick FROM loop_real_nick_aliases a',
    'LEFT JOIN loop_real_contas c ON c.id=a.titular_id',
    'LEFT JOIN loop_real_contas atual ON atual.nick=a.nick COLLATE BINARY',
    'WHERE c.id IS NULL OR length(a.nick)<1 OR length(a.nick)>12',
    "OR a.nick GLOB '*[^A-Za-z]*' OR a.criado_em<1",
    'OR (atual.id IS NOT NULL AND atual.id<>a.titular_id)',
    'LIMIT 1'
   ].join(' ')).get();
   if(invalido)falha('BACKUP_NICK_ALIAS_DIVERGENTE');
  }
  if(lista.includes('loop_real_destinos_indicacao')){
   const tabela=b.prepare('PRAGMA table_info(loop_real_destinos_indicacao)')
    .all().map(x=>x.name);
   if(['indicado_id','indicador_id','numero_posicao','registrado_em']
    .some(x=>!tabela.includes(x)))
    falha('BACKUP_DESTINO_ESQUEMA_INVALIDO');
   const invalido=b.prepare([
    'SELECT d.indicado_id FROM loop_real_destinos_indicacao d',
    'LEFT JOIN loop_real_vinculos_indicacao v ON v.indicado_id=d.indicado_id',
    'WHERE v.indicado_id IS NULL OR v.indicador_id<>d.indicador_id',
    'OR d.numero_posicao<1 OR d.numero_posicao>10 LIMIT 1'
   ].join(' ')).get();
   if(invalido)falha('BACKUP_DESTINO_INDICACAO_INCONSISTENTE');
  }
  // A confirmação explícita de CPF/termos também precisa sobreviver ao
  // backup. Cadastros antigos sem a tabela continuam restauráveis.
  if(lista.includes('loop_real_confirmacoes_cadastro')){
   if(!lista.includes('loop_real_contatos_cadastro'))
    falha('BACKUP_CONFIRMACAO_SEM_CPF');
   const campos=b.prepare('PRAGMA table_info(loop_real_confirmacoes_cadastro)')
    .all().map(x=>x.name);
   if(['titular_id','cpf_hmac','termos_versao','termos_hash','confirmado_em']
    .some(x=>!campos.includes(x)))
    falha('BACKUP_CONFIRMACAO_ESQUEMA_INVALIDO');
   const incorreto=b.prepare([
    'SELECT x.titular_id FROM loop_real_confirmacoes_cadastro x',
    'LEFT JOIN loop_real_contatos_cadastro c ON c.titular_id=x.titular_id',
    'WHERE c.titular_id IS NULL OR x.cpf_hmac<>c.cpf_hmac',
    'OR x.confirmado_em<1 LIMIT 1'
   ].join(' ')).get();
   if(incorreto)falha('BACKUP_CONFIRMACAO_INCONSISTENTE');
  }
  // Carrinho pertence ao MESMO titular e ao MESMO backup cifrado.
  // A restauração recusa carrinhos adulterados, superlotados ou órfãos.
  if(lista.includes('loop_real_carrinho_itens')){
   const colunas=b.prepare('PRAGMA table_info(loop_real_carrinho_itens)')
    .all().map(x=>x.name);
   if(['titular_id','produto_id','quantidade','atualizado_em']
    .some(x=>!colunas.includes(x)))
    falha('BACKUP_CARRINHO_ESQUEMA_INVALIDO');
   try{
    const carrinho=Object.create(CarrinhoInternoRealSQLite.prototype);
    carrinho.banco=b;
    if(carrinho.verificar().integridade!=='OK')
     falha('BACKUP_CARRINHO_INTEGRIDADE_DIVERGENTE');
   }catch{falha('BACKUP_CARRINHO_INTEGRIDADE_DIVERGENTE');}
  }
  // A foto real integra o MESMO backup cifrado e não pode perder o titular.
  if(lista.includes(TABELA_FOTO_PERFIL_REAL)){
   const fotos=b.prepare(
    'SELECT f.titular_id,f.dados,f.sha256 FROM '+TABELA_FOTO_PERFIL_REAL+
    ' f LEFT JOIN loop_real_contas c ON c.id=f.titular_id'
   ).all();
   if(fotos.some(f=>!(f.dados instanceof Uint8Array)||!f.dados.length||
       f.dados.length>3*1024*1024||
       createHash('sha256').update(f.dados).digest('hex')!==f.sha256))
    falha('BACKUP_FOTO_PERFIL_REAL_DIVERGENTE');
   const semTitular=b.prepare(
    'SELECT COUNT(*) AS n FROM '+TABELA_FOTO_PERFIL_REAL+
    ' f LEFT JOIN loop_real_contas c ON c.id=f.titular_id WHERE c.id IS NULL'
   ).get().n;
   if(semTitular)falha('BACKUP_FOTO_PERFIL_REAL_TITULAR_INCONSISTENTE');
  }
  // Avatar do OPERADOR: registro proprio e opcional em backups antigos,
  // coberto pelo mesmo backup cifrado e validado por digest na restauracao.
  if(lista.includes(TABELA_FOTO_OPERADOR_REAL)){
   const fotos=b.prepare(
    'SELECT id,mime,dados,sha256,atualizado_em FROM '+TABELA_FOTO_OPERADOR_REAL
   ).all();
   if(fotos.length>1||fotos.some(f=>
     f.id!==1||!['image/jpeg','image/png','image/webp'].includes(f.mime)||
     !(f.dados instanceof Uint8Array)||f.dados.length<1||
     f.dados.length>3*1024*1024||
     !Number.isSafeInteger(f.atualizado_em)||f.atualizado_em<1||
     createHash('sha256').update(f.dados).digest('hex')!==f.sha256))
    falha('BACKUP_FOTO_OPERADOR_REAL_DIVERGENTE');
  }
  const temEnsaio=TABELAS_TESOURARIA_ENSAIO.some(x=>lista.includes(x));
  if(temEnsaio){
   // Jamais promover demonstrativo ficticio como saldo contabil real.
   if(process.env.NODE_ENV==='production')
    falha('BACKUP_TESOURARIA_ENSAIO_PROIBIDA_PRODUCAO');
   if(TABELAS_TESOURARIA_ENSAIO.some(x=>!lista.includes(x)))
    falha('BACKUP_TESOURARIA_ENSAIO_PARCIAL');
   try{
    const ensaio=Object.create(TesourariaModularEnsaioSQLite.prototype);
    ensaio.db=b;
    if(ensaio.verificar().integridade!=='OK')
     falha('BACKUP_TESOURARIA_ENSAIO_DIVERGENTE');
   }catch{falha('BACKUP_TESOURARIA_ENSAIO_DIVERGENTE');}
  }
  // O snapshot da fila, eventos e livro de compras pertencem ao mesmo backup.
  const temMotor=TABELAS_MOTOR.some(t=>lista.includes(t));
  if(temMotor){
   if(TABELAS_MOTOR.some(t=>!lista.includes(t)))
    falha('BACKUP_MOTOR_PARCIAL');
   try{
    const motor=Object.create(MotorLoopIntegradoSQLite.prototype);
    motor.banco=b;motor.verificar();
   }catch{falha('BACKUP_MOTOR_INTEGRIDADE_DIVERGENTE');}
  }
  // Livro real pertence ao mesmo backup que identidade e motor.
  // Recusar tabela ausente e saldos negativos; nenhum ensaio vira saldo.
  const temLivro=TABELAS_LIVRO.some(x=>lista.includes(x));
  if(temLivro){
   if(!temMotor||TABELAS_LIVRO.some(x=>!lista.includes(x)))
    falha('BACKUP_LIVRO_FINANCEIRO_INCOMPLETO');
   try{
    const livro=Object.create(LivroFinanceiroRealSQLite.prototype);
    livro.banco=b;livro.provas=null;
    if(livro.verificar().integridade!=='OK')
     falha('BACKUP_LIVRO_FINANCEIRO_DIVERGENTE');
   }catch{falha('BACKUP_LIVRO_FINANCEIRO_DIVERGENTE');}
  }
  const temCatracaAdmin=TABELAS_CATRACA_ADMIN.some(x=>lista.includes(x));
  if(temCatracaAdmin){
   // Backups anteriores a programacao por meta tinham tres tabelas.
   // Conserva a recuperacao sem permitir um esquema novo incompleto.
   const legadas=TABELAS_CATRACA_ADMIN.filter(x=>
    x!=='loop_real_catraca_admin_meta');
   if(legadas.some(x=>!lista.includes(x))||
      (lista.includes('loop_real_catraca_admin_meta')&&
       TABELAS_CATRACA_ADMIN.some(x=>!lista.includes(x))))
    falha('BACKUP_CATRACA_ADMIN_ESQUEMA_PARCIAL');
   try{
    if(!temMotor)falha('BACKUP_CATRACA_ADMIN_SEM_MOTOR');
    const motor=Object.create(MotorLoopIntegradoSQLite.prototype);
    motor.banco=b;
    const operacao=Object.create(OperacaoCatracaAdminSQLite.prototype);
    operacao.db=b;operacao.motor=motor;
    if(operacao.verificar().integridade!=='OK')
     falha('BACKUP_CATRACA_ADMIN_DIVERGENTE');
   }catch{falha('BACKUP_CATRACA_ADMIN_DIVERGENTE');}
  }
  // A posicao do produto no quadradinho integra o backup de
  // identidade/comercio. Backups anteriores à tabela continuam legíveis.
  if(lista.includes('loja_real_vitrine_posicoes')){
   const pos=b.prepare([
    'SELECT posicao,produto_id,revisao,atualizado_em',
    'FROM loja_real_vitrine_posicoes'
   ].join(' ')).all();
   const idValido=/^[A-Za-z0-9_-]{1,80}$/;
   if(pos.length>400||pos.some(x=>
      !Number.isSafeInteger(x.posicao)||x.posicao<1||x.posicao>400||
      !idValido.test(x.produto_id)||
      !Number.isSafeInteger(x.revisao)||x.revisao<1||
      !Number.isSafeInteger(x.atualizado_em)||x.atualizado_em<1)||
      new Set(pos.map(x=>x.produto_id)).size!==pos.length)
    falha('BACKUP_POSICOES_VITRINE_INCONSISTENTES');
  }
  // Conferir também o mapa real das molduras vazias antes de restaurar.
  if(lista.includes('loja_real_vitrine_layout_vazios')){
   const l=b.prepare([
    'SELECT id,cores_json,revisao,atualizado_em',
    'FROM loja_real_vitrine_layout_vazios'
   ].join(' ')).all();
   const padrao=['ROXO','DOURADO','VERDE','CINZA',
    'CINZA','VERDE','DOURADO','ROXO'];
   let cores;
   try{cores=JSON.parse(l[0]?.cores_json);}catch{
    falha('BACKUP_LAYOUT_VITRINE_INCONSISTENTE');
   }
   if(l.length!==1||l[0].id!==1||
      !Number.isSafeInteger(l[0].revisao)||l[0].revisao<1||
      !Number.isSafeInteger(l[0].atualizado_em)||
      l[0].atualizado_em<1||
      !Array.isArray(cores)||cores.length!==400||
      cores.some(c=>!padrao.includes(c))||
      padrao.some(c=>cores.filter(x=>x===c).length===
       0||cores.filter(x=>x===c).length!==
       Array.from({length:400},(_,i)=>padrao[i%8])
        .filter(x=>x===c).length))
    falha('BACKUP_LAYOUT_VITRINE_INCONSISTENTE');
  }
  // Reserva e autorizacoes do relogio devem sobreviver INTEGRAS ao backup.
  const temCaixaCatraca=TABELAS_CATRACA_CAIXA.some(x=>lista.includes(x));
  if(temCaixaCatraca){
   if(TABELAS_CATRACA_CAIXA.some(x=>!lista.includes(x)))
    falha('BACKUP_CATRACA_CAIXA_ESQUEMA_PARCIAL');
   try{
    const controle=Object.create(ControleCaixaCatracaLoopSQLite.prototype);
    controle.banco=b;
    if(controle.verificar().integridade!=='OK')
     falha('BACKUP_CATRACA_CAIXA_DIVERGENTE');
   }catch{falha('BACKUP_CATRACA_CAIXA_DIVERGENTE');}
  }
  // Programacao de caixa e autorizacoes de luz precisam viajar juntas
  // no backup. Nenhum saldo bancario e inferido do SQLite.
  const temCaixa=TABELAS_CATRACA_CAIXA.some(x=>lista.includes(x));
  if(temCaixa){
   if(TABELAS_CATRACA_CAIXA.some(x=>!lista.includes(x)))
    falha('BACKUP_CATRACA_CAIXA_PARCIAL');
   try{
    const controle=Object.create(ControleCaixaCatracaLoopSQLite.prototype);
    controle.banco=b;
    const dias=b.prepare(
     'SELECT dia FROM loop_real_catraca_caixa_programacao'
    ).all();
    for(const {dia} of dias){
     const p=controle.consultar({dia});
     if(!p.programada||!p.caixaComprovado||
        p.luzesAutorizadas>p.luzesPlanejadas||
        p.reservaTotalCentavos<1)
      falha('BACKUP_CATRACA_CAIXA_INCONSISTENTE');
    }
    const soltas=b.prepare([
     'SELECT COUNT(*) AS n FROM loop_real_catraca_caixa_autorizacoes a',
     'LEFT JOIN loop_real_catraca_caixa_programacao p ON p.dia=a.dia',
     'WHERE p.dia IS NULL OR a.indice_luz>p.meta_centros*6'
    ].join(' ')).get().n;
    if(soltas!==0)falha('BACKUP_CATRACA_CAIXA_INCONSISTENTE');
   }catch{falha('BACKUP_CATRACA_CAIXA_INCONSISTENTE');}
  }
  // A ativação fictícia qualificada exige o mesmo pedido, evento e motor.
  // Nunca promover ponte fictícia em um backup de produção.
  const temPromocao=TABELAS_PROMOCAO_ENSAIO.some(x=>lista.includes(x));
  if(temPromocao){
   if(process.env.NODE_ENV==='production')
    falha('BACKUP_PROMOCAO_ENSAIO_PROIBIDA_PRODUCAO');
   try{
    if(!temMotor)falha('BACKUP_PROMOCAO_SEM_MOTOR');
    const ponte=Object.create(PromocaoPedidoMotorEnsaioSQLite.prototype);
    ponte.db=b;
    if(ponte.verificar().integridade!=='OK')
     falha('BACKUP_PROMOCAO_DIVERGENTE');
   }catch{falha('BACKUP_PROMOCAO_DIVERGENTE');}
  }
  const temLotes=TABELAS_LOTES_ENSAIO.some(x=>lista.includes(x));
  if(temLotes){
   if(process.env.NODE_ENV==='production')
    falha('BACKUP_LOTES_ENSAIO_PROIBIDOS_PRODUCAO');
   if(TABELAS_LOTES_ENSAIO.some(x=>!lista.includes(x)))
    falha('BACKUP_LOTES_ENSAIO_ESQUEMA_PARCIAL');
   try{
    if(!temMotor||!temPromocao)falha('BACKUP_LOTE_MOTOR_OU_PROMOCAO_AUSENTE');
    const modulo=Object.create(PromocaoLotesEnsaioSQLite.prototype);
    modulo.db=b;
    const classificacao=Object.create(ClassificacaoComercialLoopSQLite.prototype);
    classificacao.db=b;
    modulo.classificacao=classificacao;
    if(modulo.verificar().integridade!=='OK')
     falha('BACKUP_LOTES_ENSAIO_DIVERGENTE');
   }catch{falha('BACKUP_LOTES_ENSAIO_DIVERGENTE');}
  }
  // O saldo de capacidade prometido antes da cobranca tambem e duravel.
  const temPreflight=TABELAS_PREFLIGHT.some(x=>lista.includes(x));
  if(temPreflight){
   if(TABELAS_PREFLIGHT.some(x=>!lista.includes(x)))
    falha('BACKUP_CAPACIDADE_ESQUEMA_PARCIAL');
   try{
    if(!temMotor)falha('BACKUP_CAPACIDADE_SEM_MOTOR');
    const preflight=Object.create(PreflightCapacidadeCheckoutSQLite.prototype);
    preflight.db=b;
    const motor=Object.create(MotorLoopIntegradoSQLite.prototype);
    motor.banco=b;
    preflight.motor=motor;
    const cor=Object.create(ClassificacaoComercialLoopSQLite.prototype);
    cor.db=b;
    preflight.classificacao=cor;
    if(preflight.verificar().integridade!=='OK')
     falha('BACKUP_CAPACIDADE_DIVERGENTE');
   }catch{falha('BACKUP_CAPACIDADE_DIVERGENTE');}
  }
  const existeRecuperacao=TABELAS_RECUPERACAO.some(x=>lista.includes(x));
  if(existeRecuperacao){
   if(TABELAS_RECUPERACAO.some(x=>!lista.includes(x)))
    falha('BACKUP_RECUPERACAO_RESERVAS_PARCIAL');
   if(!TABELAS_PREFLIGHT.every(x=>lista.includes(x)))
    falha('BACKUP_RECUPERACAO_SEM_PREFLIGHT');
   try{
    const recuperacao=Object.create(RecuperacaoReservasCheckoutSQLite.prototype);
    recuperacao.db=b;
    if(recuperacao.verificar().integridade!=='OK')
     falha('BACKUP_RECUPERACAO_RESERVAS_INTEGRA');
   }catch{falha('BACKUP_RECUPERACAO_RESERVAS_DIVERGENTE');}
  }
  const temFornecedores=TABELAS_FORNECEDORES_UNIVERSAIS.some(x=>lista.includes(x));
  if(temFornecedores){
   if(TABELAS_FORNECEDORES_UNIVERSAIS.some(x=>!lista.includes(x)))
    falha('BACKUP_FORNECEDORES_UNIVERSAIS_PARCIAL');
   const colunas=(t,esperadas)=>{
    const nomes=b.prepare('PRAGMA table_info('+t+')').all().map(x=>x.name);
    if(esperadas.some(x=>!nomes.includes(x)))
     falha('BACKUP_FORNECEDORES_UNIVERSAIS_ESQUEMA_INVALIDO');
   };
   colunas('loja_real_fornecedores_api',[
    'fornecedor_id','nome','adaptador_id','ambiente','referencia_credencial',
    'automatico','estado','conexao_verificada_em','revisao','criado_em','atualizado_em']);
   colunas('loja_real_fornecedor_tentativas',[
    'tentativa_id','fornecedor_id','operacao','resultado','codigo','ocorrido_em']);
   colunas('loja_real_fornecedor_catalogo',[
    'fornecedor_id','sku','titulo','descricao','preco_centavos',
    'quantidade','disponivel','cobertura_json','hash_item','sincronizado_em']);
   colunas('loja_real_fornecedor_catalogo_eventos',[
    'lote_id','fornecedor_id','quantidade','sha256','ocorrido_em']);
   colunas('loja_real_fornecedor_operacoes',[
    'fornecedor_id','operacao','chave_idempotencia','pedido_parceiro_id',
    'estado','referencia_resposta','payload_hash','ocorrido_em']);
   const invalido=b.prepare([
    "SELECT 1 FROM loja_real_fornecedores_api WHERE ambiente<>'SANDBOX'",
    "OR automatico NOT IN (0,1) OR revisao<1 OR criado_em<1 OR atualizado_em<1",
    "OR referencia_credencial NOT GLOB 'AKITEMM_FORNECEDOR_SANDBOX_*' LIMIT 1"
   ].join(' ')).get();
   const hashInvalido=b.prepare([
    'SELECT 1 FROM loja_real_fornecedor_catalogo WHERE length(hash_item)<>64',
    "OR hash_item GLOB '*[^a-f0-9]*' OR quantidade<0 OR preco_centavos<1 LIMIT 1"
   ].join(' ')).get();
   const eventoInvalido=b.prepare([
    'SELECT 1 FROM loja_real_fornecedor_catalogo_eventos WHERE length(sha256)<>64',
    "OR sha256 GLOB '*[^a-f0-9]*' OR quantidade<0 OR ocorrido_em<1 LIMIT 1"
   ].join(' ')).get();
   const operacaoInvalida=b.prepare([
    "SELECT 1 FROM loja_real_fornecedor_operacoes WHERE estado NOT IN ('INDETERMINADO','CONFIRMADO')",
    'OR length(payload_hash)<>64 OR payload_hash GLOB',
    "'*[^a-f0-9]*' OR ocorrido_em<1 LIMIT 1"
   ].join(' ')).get();
   if(invalido||hashInvalido||eventoInvalido||operacaoInvalida)
    falha('BACKUP_FORNECEDORES_UNIVERSAIS_DIVERGENTE');
  }
  // Não aceitar snapshot administrativo parcial. Pedidos e remessas
  // são conferidos semanticamente, sem inferir conciliação bancária.
  const adminPresente=TABELAS_ADMIN.some(x=>lista.includes(x));
  if(!adminPresente&&TABELAS_CATALOGO_OPERADOR.some(x=>lista.includes(x)))
   falha('BACKUP_ADMIN_PARCIAL');
  if(adminPresente&&TABELAS_ADMIN.some(x=>!lista.includes(x)))
   falha('BACKUP_ADMIN_PARCIAL');
  if(adminPresente){
   const ver=(t,colunas)=>{
    const encontrados=b.prepare('PRAGMA table_info('+t+')')
     .all().map(x=>x.name);
    if(colunas.some(x=>!encontrados.includes(x)))
     falha('BACKUP_ADMIN_ESQUEMA_INCOMPLETO');
   };
   ver('loja_real_produtos',['produto_id','titulo','ativo']);
   ver('loja_real_ofertas_distribuidores',
    ['produto_id','distribuidor_id','preco_centavos']);
   ver('loja_real_custos_ofertas',
    ['produto_id','distribuidor_id','custo_unit_centavos']);
   ver('loja_real_precos_historico',['id','revisao']);
   ver('loja_real_sessoes_admin',['token_hash','csrf','expira_em']);
   ver('loja_real_auditoria_admin',['id','hash_anterior','hash_atual']);
   ver('loja_real_manutencao_comercial',['id','suspensa','revisao']);
  // Novas tabelas também devem ser restauradas junto aos produtos.
  // Não exigir em snapshots históricos que precedem a funcionalidade.
  if(lista.includes('loja_real_anuncios_operador'))
   ver('loja_real_anuncios_operador',[
    'produto_id','origem','categoria','marca','preco_centavos',
    'promocao_centavos','quantidade','revisao']);
  if(lista.includes('loja_real_rascunhos_cadastro')){
   ver('loja_real_rascunhos_cadastro',[
    'id','campos_json','revisao','atualizado_em']);
   const invalidos=b.prepare([
    'SELECT id FROM loja_real_rascunhos_cadastro',
    'WHERE revisao<1 OR atualizado_em<1 OR length(campos_json)>18000 LIMIT 1'
   ].join(' ')).get();
   if(invalidos)falha('BACKUP_RASCUNHO_INCONSISTENTE');
  }
  if(lista.includes('loja_real_canais_fornecedor'))
   ver('loja_real_canais_fornecedor',[
    'produto_id','canal','fornecedor_nome','fornecedor_sku',
    'fornecedor_contato','revisao','atualizado_em']);
  if(lista.includes('loja_real_entrega_local_produto'))
   ver('loja_real_entrega_local_produto',[
    'produto_id','modo','uf','municipios_json','taxa_centavos','revisao']);
  if(lista.includes('loja_real_avaliacoes_verificadas'))
   ver('loja_real_avaliacoes_verificadas',[
    'id','produto_id','pedido_id','nome_exibicao','nota',
    'comentario','verificada','visivel']);
  }
  const temEstimativas=TABELAS_ESTIMATIVAS_COMERCIAIS.some(x=>lista.includes(x));
  if(temEstimativas&&TABELAS_ESTIMATIVAS_COMERCIAIS.some(x=>!lista.includes(x)))
   falha('BACKUP_ESTIMATIVAS_COMERCIAIS_PARCIAL');
  if(temEstimativas){
   for(const [tab,colunas] of [
    ['loja_real_estimativas_ofertas',['produto_id','distribuidor_id','sku',
     'impostos_estimados_centavos','taxas_estimadas_centavos',
     'orcamento_promocional_centavos','revisao','atualizado_em']],
    ['loja_real_estimativas_historico',['id','produto_id','distribuidor_id',
     'sku','impostos_anteriores_centavos','impostos_novos_centavos',
     'taxas_anteriores_centavos','taxas_novas_centavos',
     'promocao_anterior_centavos','promocao_nova_centavos','revisao','alterado_em']]
   ]){
    const achadas=b.prepare('PRAGMA table_info('+tab+')').all().map(x=>x.name);
    if(colunas.some(x=>!achadas.includes(x)))
     falha('BACKUP_ESTIMATIVAS_COMERCIAIS_ESQUEMA_INCOMPLETO');
   }
   const divergente=b.prepare([
    'SELECT produto_id FROM loja_real_estimativas_ofertas',
    'WHERE revisao<1 OR atualizado_em<1 OR',
    '(impostos_estimados_centavos IS NOT NULL AND impostos_estimados_centavos NOT BETWEEN 0 AND 100000000) OR',
    '(taxas_estimadas_centavos IS NOT NULL AND taxas_estimadas_centavos NOT BETWEEN 0 AND 100000000) OR',
    '(orcamento_promocional_centavos IS NOT NULL AND orcamento_promocional_centavos NOT BETWEEN 0 AND 100000000) LIMIT 1'
   ].join(' ')).get();
   if(divergente)falha('BACKUP_ESTIMATIVAS_COMERCIAIS_DIVERGENTE');
  }
  // O arquivo de ciclos e opcional em backups antigos. Quando existe,
  // exige cadeia inteira, seis eventos por giro e dados iguais ao motor.
  const temHistorico=TABELAS_HISTORICO.some(t=>lista.includes(t));
  if(temHistorico){
   if(!temMotor||TABELAS_HISTORICO.some(t=>!lista.includes(t)))
    falha('BACKUP_CICLOS_HISTORICO_INCOMPLETO');
   try{
    if(HistoricoCiclosRelacionalSQLite.verificarExistente({banco:b})
      .integridade!=='OK')
     falha('BACKUP_CICLOS_HISTORICO_DIVERGENTE');
   }catch{falha('BACKUP_CICLOS_HISTORICO_DIVERGENTE');}
  }
  // Espelho relacional e ADITIVO: snapshots históricos sem ele são válidos.
  // Se presente, deve estar completo e exatamente alinhado ao motor.
  const temProjecao=TABELAS_PROJECAO.some(t=>lista.includes(t));
  if(temProjecao){
   if(!temMotor||TABELAS_PROJECAO.some(t=>!lista.includes(t)))
    falha('BACKUP_FILA_PROJECAO_INCOMPLETA');
   try{
    if(ProjecaoFilasRelacionalSQLite.verificarExistente({banco:b})
      .integridade!=='OK')
     falha('BACKUP_FILA_PROJECAO_DIVERGENTE');
   }catch{falha('BACKUP_FILA_PROJECAO_DIVERGENTE');}
  }
  if(lista.includes('loja_real_atendimentos')){
   const colunas=b.prepare('PRAGMA table_info(loja_real_atendimentos)')
    .all().map(x=>x.name);
   if(['id','titular_id','tipo','estado','mensagem_iv','mensagem_ct',
       'mensagem_tag','resposta_iv','resposta_ct','resposta_tag',
       'criado_em','respondido_em'].some(x=>!colunas.includes(x)))
    falha('BACKUP_ATENDIMENTO_ESQUEMA_INCOMPLETO');
   const invalido=b.prepare([
    'SELECT t.id FROM loja_real_atendimentos t',
    'LEFT JOIN loop_real_contas c ON c.id=t.titular_id',
    'WHERE c.id IS NULL OR',
    "(t.estado='ABERTO' AND t.resposta_ct IS NOT NULL) OR",
    "(t.estado='RESPONDIDO' AND t.resposta_ct IS NULL)",
    'LIMIT 1'
   ].join(' ')).get();
   if(invalido)falha('BACKUP_ATENDIMENTO_DIVERGENTE');
  }
  const integridade=b.prepare('PRAGMA integrity_check').all();
  if(integridade.length!==1||integridade[0].integrity_check!=='ok')
   falha('BACKUP_REAL_SQLITE_CORROMPIDO');
  if(b.prepare('PRAGMA foreign_key_check').all().length)
   falha('BACKUP_REAL_CHAVES_DIVERGENTES');
  if(!b.prepare('SELECT id FROM loop_real_custodia WHERE id=1').get())
   falha('BACKUP_REAL_SEM_CUSTODIA');
  const comercial=validarRecuperacaoComercial(b,lista);
  return {contas:b.prepare('SELECT COUNT(*) AS n FROM loop_real_contas').get().n,
   administracaoIncluida:adminPresente,integridade:'ok',...comercial};
 }finally{b.close();}
}
function derivar(k,salt){return Buffer.from(hkdfSync(
 'sha256',k,salt,Buffer.from('LOOP-IDENTIDADE-REAL-BACKUP-V1'),32
));}
async function digest(arquivo){
 const sha=createHash('sha256');
 for await(const bloco of fs.createReadStream(arquivo))sha.update(bloco);
 return sha.digest('hex');
}
async function criarBackupIdentidadeReal({
 origem,destino,chaveBackup,autorizado=false
}={}){
 const p=conferir({origem,destino,chaveBackup,autorizado});
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'loop-real-backup-'));
 fs.chmodSync(tmp,0o700);
 const snapshot=path.join(tmp,'snapshot.sqlite');
 let b=null,fd=null,gerado=false,chave=null;
 try{
  validarIdentidade(p.origem);
  b=new DatabaseSync(p.origem,{readOnly:true});
  b.prepare('VACUUM INTO ?').run(snapshot);
  b.close();b=null;
  fs.chmodSync(snapshot,0o600);
  const prova=validarIdentidade(snapshot);
  const salt=randomBytes(16),iv=randomBytes(12);
  const header=Buffer.concat([MAGIC,salt,iv]);
  if(header.length!==HEADER)falha('BACKUP_CABECALHO_INVALIDO');
  chave=derivar(chaveBackup,salt);
  const cifra=createCipheriv('aes-256-gcm',chave,iv);
  cifra.setAAD(header);
  fd=fs.openSync(p.destino,'wx',0o600);
  gerado=true;
  fs.writeSync(fd,header);
  fs.closeSync(fd);fd=null;
  await pipeline(fs.createReadStream(snapshot),cifra,
   fs.createWriteStream(p.destino,{flags:'a',mode:0o600}));
  fs.appendFileSync(p.destino,cifra.getAuthTag());
  return {estado:'IDENTIDADE_REAL_BACKUP_LOCAL_CIFRADO',
   contas:prova.contas,integridadeSQLite:prova.integridade,
   administracaoIncluida:prova.administracaoIncluida,
   recuperacaoComercialIncluida:prova.recuperacaoComercialIncluida,
   pedidos:prova.pedidos,linhasCustos:prova.linhasCustos,
   remessas:prova.remessas,cotacoes:prova.cotacoes,
   sha256Cifrado:await digest(p.destino),
   tamanhoBytes:fs.statSync(p.destino).size,permissao:'0600',
   copiaOffsiteConfirmada:false,restauracaoOffsiteConfirmada:false,
   backupFinanceiroConfirmado:false};
 }catch(e){
  if(gerado)fs.rmSync(p.destino,{force:true});
  throw e.codigo?e:falha('BACKUP_IDENTIDADE_REAL_FALHOU');
 }finally{
  if(fd!==null)fs.closeSync(fd);
  if(b)try{b.close();}catch{}
  if(chave)chave.fill(0);
  fs.rmSync(tmp,{recursive:true,force:true});
 }
}
function bloquearAcessoRestaurado(arquivo){
 const db=new DatabaseSync(arquivo);
 try{
  db.exec('PRAGMA foreign_keys=ON;BEGIN IMMEDIATE;');
  try{
   const sessoes=db.prepare('DELETE FROM loop_real_sessoes').run().changes;
   const temAdmin=!!db.prepare([
    "SELECT 1 FROM sqlite_master WHERE type='table'",
    "AND name='loja_real_sessoes_admin'"
   ].join(' ')).get();
   const sessoesAdminRevogadas=temAdmin?db.prepare(
    'DELETE FROM loja_real_sessoes_admin'
   ).run().changes:0;
   const codigos=db.prepare([
    "UPDATE loop_real_codigos SET estado='BLOQUEADO'",
    "WHERE estado IN ('ENVIADO','RESERVADO')"
   ].join(' ')).run().changes;
   db.exec('COMMIT');
   return {sessoesRevogadas:sessoes,
    sessoesAdminRevogadas,codigosInvalidados:codigos};
  }catch(e){db.exec('ROLLBACK');throw e;}
 }finally{db.close();}
}
async function restaurarBackupIdentidadeReal({
 origem,destino,chaveBackup,autorizado=false
}={}){
 const p=conferir({origem,destino,chaveBackup,autorizado,restaurar:true});
 const tmp=fs.mkdtempSync(path.join(p.destinoPai,'.loop-real-restore-'));
 fs.chmodSync(tmp,0o700);
 const restaurado=path.join(tmp,'restaurado.sqlite');
 let chave=null;
 try{
  const tamanho=fs.statSync(p.origem).size;
  if(tamanho<=HEADER+TAG)falha('ARQUIVO_BACKUP_REAL_INVALIDO');
  const fd=fs.openSync(p.origem,'r');
  const header=Buffer.alloc(HEADER),tag=Buffer.alloc(TAG);
  try{
   if(fs.readSync(fd,header,0,HEADER,0)!==HEADER||
      fs.readSync(fd,tag,0,TAG,tamanho-TAG)!==TAG||
      !header.subarray(0,MAGIC.length).equals(MAGIC))
    falha('ARQUIVO_BACKUP_REAL_INVALIDO');
  }finally{fs.closeSync(fd);}
  const salt=header.subarray(MAGIC.length,MAGIC.length+16);
  const iv=header.subarray(MAGIC.length+16,HEADER);
  chave=derivar(chaveBackup,salt);
  const cifra=createDecipheriv('aes-256-gcm',chave,iv);
  cifra.setAAD(header);cifra.setAuthTag(tag);
  await pipeline(fs.createReadStream(p.origem,{
   start:HEADER,end:tamanho-TAG-1
  }),cifra,fs.createWriteStream(restaurado,{flags:'wx',mode:0o600}));
  const antes=validarIdentidade(restaurado);
  const invalidacao=bloquearAcessoRestaurado(restaurado);
  validarIdentidade(restaurado);
  // Nunca sobrescrever arquivo preexistente, nem mesmo após corrida.
  fs.linkSync(restaurado,p.destino);
  fs.chmodSync(p.destino,0o600);
  return {estado:'IDENTIDADE_RESTAURADA_EM_ARQUIVO_NOVO',
   contas:antes.contas,integridadeSQLite:'ok',...invalidacao,
   administracaoIncluida:antes.administracaoIncluida,
   recuperacaoComercialIncluida:antes.recuperacaoComercialIncluida,
   pedidos:antes.pedidos,linhasCustos:antes.linhasCustos,
   remessas:antes.remessas,cotacoes:antes.cotacoes,
   destinoExistenteNaoSobrescrito:true,financeiroRealAtivado:false,
   comprovacaoOffsite:false};
 }catch(e){
  if(e.code==='EEXIST')falha('DESTINO_BACKUP_REAL_JA_EXISTE');
  if(e.codigo)throw e;
  falha('RESTAURACAO_IDENTIDADE_REAL_FALHOU_OU_CHAVE_INVALIDA');
 }finally{
  if(chave)chave.fill(0);
  fs.rmSync(tmp,{recursive:true,force:true});
 }
}
module.exports={validarIdentidade,criarBackupIdentidadeReal,
 restaurarBackupIdentidadeReal};
