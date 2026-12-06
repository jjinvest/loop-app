'use strict';
// Identidade de clientes REAIS do Escritório LOOP e da Loja AKITEMM.
// Não compartilha banco, cookies ou segredos com o laboratório e NÃO
// habilita compra, posição, remuneração, crédito ou saque.
const {randomUUID,randomBytes,randomInt,createHash,createHmac,
 timingSafeEqual,createCipheriv,createDecipheriv,scrypt}=require('node:crypto');
const {promisify}=require('node:util');
const {gerarCursorRede,lerCursorRede}=require('./cursor-rede-sqlite');
const derivar=promisify(scrypt);
const NICK=/^[a-zA-Z]{1,12}$/;
const NOME=/^[\p{L}\p{M} .'-]{2,90}$/u;
const EMAIL=/^[^\s@<>]{1,64}@[^\s@<>]{1,180}$/;
const VERSAO=/^LOOP-[A-Za-z0-9._-]{5,80}$/;
const COOKIE='loop_real_s';
const PRAZO_SESSAO=60*60*1000, BLOQUEIO=15*60*1000;
const PRAZO_CODIGO=15*60*1000,ESPERA_CODIGO=2*60*1000;
// Limites persistidos no MESMO SQLite (não desaparecem após reinício ou
// mudança de instância). Nenhum nick/e-mail bruto é gravado nesta tabela.
const LIMITES=Object.freeze({
 global:{janelaMs:60000,max:300},
 login:{janelaMs:15*60000,max:20},
 cadastro:{janelaMs:60*60000,max:5},
 solicitar:{janelaMs:60*60000,max:12},
 atendimento:{janelaMs:60*60000,max:8},
 confirmar:{janelaMs:15*60000,max:15},
 escolherDestino:{janelaMs:15*60000,max:20},
 carrinho:{janelaMs:15*60000,max:120},
 trocar:{janelaMs:15*60000,max:10}
});
let hashes=0;
function erro(c){const e=new Error(c);e.codigo=c;throw e;}
function validaEmail(s){
 if(typeof s!=='string'||s.length>254||!EMAIL.test(s)||s.includes('..'))
  erro('EMAIL_INVALIDO');
 return s.trim().toLowerCase();
}
function validaNick(s){
 if(typeof s!=='string'||!NICK.test(s))erro('NICK_INVALIDO');
 return s;
}
function hex(a){return createHash('sha256').update(a).digest('hex');}
function assinar(key,prefix,s){return createHmac('sha256',key).update(prefix+':'+s).digest('hex');}
function igual(a,b){
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length||
    !/^[a-f0-9]+$/.test(a)||!/^[a-f0-9]+$/.test(b))return false;
 return timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
}
function cifrar(key,dado){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('LOOP-REAL-IDENTIDADE-V1'));
 const ct=Buffer.concat([cipher.update(dado,'utf8'),cipher.final()]);
 return [iv.toString('hex'),ct.toString('hex'),cipher.getAuthTag().toString('hex')];
}
function decifrar(key,iv,ct,tag){
 const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'hex'));
 cipher.setAAD(Buffer.from('LOOP-REAL-IDENTIDADE-V1'));
 cipher.setAuthTag(Buffer.from(tag,'hex'));
 return Buffer.concat([cipher.update(Buffer.from(ct,'hex')),cipher.final()]).toString('utf8');
}
async function hashSenha(senha,salt){
 if(hashes>=12)erro('AUTENTICACAO_OCUPADA');
 hashes++;
 try{
  return (await derivar(senha,Buffer.from(salt,'hex'),64,{
   N:16384,r:8,p:1,maxmem:32*1024*1024
  })).toString('hex');
 }finally{hashes--;}
}
function senhaValida(s){
 return typeof s==='string'&&Buffer.byteLength(s,'utf8')>=12&&
  Buffer.byteLength(s,'utf8')<=128;
}
// Identidade de cadastro: CPF validado, cifrado sob AES-GCM e indexado apenas
// por HMAC com dominio próprio. Não confundir coleta com verificação de KYC.
function validarCpfCadastro(raw){
 if(typeof raw!=='string'||raw.length<11||raw.length>14||
    !/^[0-9.-]+$/.test(raw))erro('CPF_INVALIDO');
 const cpf=raw.replace(/[^0-9]/g,'');
 if(!/^[0-9]{11}$/.test(cpf)||/^(\d)\1{10}$/.test(cpf))
  erro('CPF_INVALIDO');
 const digito=tamanho=>{
  let soma=0;
  for(let i=0;i<tamanho;i++)soma+=Number(cpf[i])*(tamanho+1-i);
  return (soma*10)%11%10;
 };
 if(digito(9)!==Number(cpf[9])||digito(10)!==Number(cpf[10]))
  erro('CPF_INVALIDO');
 return cpf;
}
function validarTelefoneCadastro(raw){
 if(typeof raw!=='string'||raw.length<10||raw.length>24||
    !/^[+()0-9 .-]+$/.test(raw))erro('TELEFONE_INVALIDO');
 let tel=raw.replace(/[^0-9]/g,'');
 if((tel.length===12||tel.length===13)&&tel.startsWith('55'))
  tel=tel.slice(2);
 if(!/^[1-9][0-9][0-9]{8,9}$/.test(tel))erro('TELEFONE_INVALIDO');
 return tel;
}
function documento(d){
 if(typeof d?.versao!=='string'||!VERSAO.test(d.versao)||
    typeof d?.texto!=='string'||d.texto.length<100||d.texto.length>50000)
  erro('DOCUMENTOS_REAIS_NAO_APROVADOS');
 return Object.freeze({versao:d.versao,texto:d.texto,hash:hex(d.texto)});
}
// A DDL e a prova de custodia sao as mesmas para o aplicativo definitivo
// e para a preparacao interna SEM CADASTRO: sem segunda copia das tabelas.
function prepararEstruturaIdentidadeReal({
 banco,chaveEmail,chaveCifra,chaveCodigo,somenteTeste=false
}={}){
 if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function')
  erro('BANCO_REAL_OBRIGATORIO');
 if(![chaveEmail,chaveCifra,chaveCodigo].every(k=>Buffer.isBuffer(k)&&k.length===32)||
    igual(chaveEmail.toString('hex'),chaveCifra.toString('hex'))||
    igual(chaveEmail.toString('hex'),chaveCodigo.toString('hex'))||
    igual(chaveCifra.toString('hex'),chaveCodigo.toString('hex')))
  erro('CUSTODIA_REAL_INDEPENDENTE_OBRIGATORIA');
  // Banco real próprio. Em produção, proibir memória, caminho do laboratório
  // e reutilização de qualquer tabela akitemm_* de ensaio.
  const local=banco.prepare('PRAGMA database_list').all().find(x=>x.name==='main')?.file||'';
  if(process.env.NODE_ENV==='production'&&(somenteTeste||!local||
     local.includes('/dados-preview/')||!local.includes('/dados-reais/')))
   erro('BANCO_REAL_SEGREGADO_NAO_COMPROVADO');
  // Apenas estas duas tabelas foram criadas pelos banners REAIS da
  // AKITEMM. A guarda mantém a recusa de QUALQUER outro akitemm_/loop_lab_.
  const mosaicosReais=[
   'akitemm_banner_mosaico_layout','akitemm_banner_mosaico_foto'
  ];
  const mosaicosExtras=[
   'akitemm_banner_mosaico_layout_ampliado',
   'akitemm_banner_mosaico_foto_extra'
  ];
  const invasao=banco.prepare([
   "SELECT name FROM sqlite_master WHERE type='table'",
   "AND ((name LIKE 'akitemm_%' AND",
   "name NOT IN ('akitemm_banner_mosaico_layout',",
   "'akitemm_banner_mosaico_foto',",
   "'akitemm_banner_mosaico_layout_ampliado',",
   "'akitemm_banner_mosaico_foto_extra',"+
   "'akitemm_produto_curtidas')) OR name LIKE 'loop_lab_%') LIMIT 1"
  ].join(' ')).get();
  if(invasao)erro('BANCO_LABORATORIO_NAO_PODE_SER_REAL');
  const interacoesPresente=banco.prepare(
   "SELECT 1 FROM sqlite_master WHERE type='table' AND name='akitemm_produto_curtidas'"
  ).get();
  if(interacoesPresente){
   const colunasLikes=banco.prepare(
    'PRAGMA table_info(akitemm_produto_curtidas)'
   ).all();
   if(colunasLikes.map(x=>x.name).join(',')!==
      'produto_id,titular_id,criado_em'||
      colunasLikes[0].pk!==1||colunasLikes[1].pk!==2||
      colunasLikes[2].pk!==0||
      !banco.prepare('PRAGMA foreign_key_list(akitemm_produto_curtidas)')
       .all().some(x=>x.table==='loop_real_contas'&&x.from==='titular_id'&&
        x.to==='id'&&x.on_delete==='RESTRICT'))
    erro('INTERACOES_PRODUTO_REAL_ESTRUTURA_INVALIDA');
  }
  const presente=banco.prepare([
   "SELECT name FROM sqlite_master WHERE type='table'",
   "AND name IN ('akitemm_banner_mosaico_layout',",
   "'akitemm_banner_mosaico_foto')"
  ].join(' ')).all().map(x=>x.name);
  if(presente.length!==0&&presente.length!==mosaicosReais.length)
   erro('BANCO_MOSAICO_REAL_INCOMPLETO');
  if(presente.length){
   const colunas=nome=>banco.prepare('PRAGMA table_info('+nome+')')
    .all().map(x=>x.name);
   for(const [nome,esperadas] of [
    ['akitemm_banner_mosaico_layout',['slot','colunas','modo']],
    ['akitemm_banner_mosaico_foto',['slot','posicao','mime','imagem']]
   ]){
    const campos=colunas(nome);
    if(esperadas.some(x=>!campos.includes(x)))
     erro('BANCO_MOSAICO_REAL_ESTRUTURA_INVALIDA');
   }
  }
  const presentesExtras=banco.prepare([
   "SELECT name FROM sqlite_master WHERE type='table'",
   "AND name IN ('akitemm_banner_mosaico_layout_ampliado',",
   "'akitemm_banner_mosaico_foto_extra')"
  ].join(' ')).all().map(x=>x.name);
  if(presentesExtras.length!==0&&
     (presentesExtras.length!==mosaicosExtras.length||
      presente.length!==mosaicosReais.length))
   erro('BANCO_MOSAICO_REAL_INCOMPLETO');
  if(presentesExtras.length){
   for(const [nome,colunas] of [
    [mosaicosExtras[0],['slot','colunas','modo']],
    [mosaicosExtras[1],['slot','posicao','mime','imagem']]
   ]){
    const campos=banco.prepare('PRAGMA table_info('+nome+')')
     .all().map(x=>x.name);
    if(colunas.some(x=>!campos.includes(x)))
     erro('BANCO_MOSAICO_REAL_ESTRUTURA_INVALIDA');
   }
  }
  banco.exec('PRAGMA foreign_keys=ON;');
  banco.exec([
   'CREATE TABLE IF NOT EXISTS loop_real_contas(',
   'id TEXT PRIMARY KEY,nick TEXT UNIQUE NOT NULL COLLATE BINARY,',
   'email_hmac TEXT NOT NULL UNIQUE,',
   'nome_iv TEXT NOT NULL,nome_ct TEXT NOT NULL,nome_tag TEXT NOT NULL,',
   'email_iv TEXT NOT NULL,email_ct TEXT NOT NULL,email_tag TEXT NOT NULL,',
   'senha_salt TEXT NOT NULL,senha_hash TEXT NOT NULL,',
   'tentativas INTEGER NOT NULL DEFAULT 0,bloqueado_ate INTEGER NOT NULL DEFAULT 0,',
   'termos_versao TEXT NOT NULL,termos_hash TEXT NOT NULL,',
   'priv_versao TEXT NOT NULL,priv_hash TEXT NOT NULL,',
   'criado_em INTEGER NOT NULL,email_confirmado_em INTEGER);',
   // Tabela aditiva: migra sem alterar os IDs nem reescrever contas existentes.
   // CPF e telefone não entram nos logs, URLs ou índices em texto legível.
   'CREATE TABLE IF NOT EXISTS loop_real_contatos_cadastro(',
   'titular_id TEXT PRIMARY KEY REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'cpf_hmac TEXT UNIQUE NOT NULL,',
   'cpf_iv TEXT NOT NULL,cpf_ct TEXT NOT NULL,cpf_tag TEXT NOT NULL,',
   'telefone_iv TEXT NOT NULL,telefone_ct TEXT NOT NULL,telefone_tag TEXT NOT NULL,',
   'registrado_em INTEGER NOT NULL);',
   // Confirmação explícita do próprio CPF e dos termos, separada da compra,
   // da qualificação e de qualquer verificação bancária ou financeira.
   'CREATE TABLE IF NOT EXISTS loop_real_confirmacoes_cadastro(',
   'titular_id TEXT PRIMARY KEY REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'cpf_hmac TEXT NOT NULL,termos_versao TEXT NOT NULL,',
   'termos_hash TEXT NOT NULL,confirmado_em INTEGER NOT NULL CHECK(confirmado_em>0));',
   'CREATE TRIGGER IF NOT EXISTS loop_real_confirmacao_sem_update',
   "BEFORE UPDATE ON loop_real_confirmacoes_cadastro BEGIN SELECT RAISE(ABORT,'confirmacao imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS loop_real_confirmacao_sem_delete',
   "BEFORE DELETE ON loop_real_confirmacoes_cadastro BEGIN SELECT RAISE(ABORT,'confirmacao imutavel'); END;",
   // Vínculo de cadastro: não é bonificação nem indicação remunerada.
   'CREATE TABLE IF NOT EXISTS loop_real_vinculos_indicacao(',
   'indicado_id TEXT PRIMARY KEY REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'indicador_id TEXT NOT NULL REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'registrado_em INTEGER NOT NULL CHECK(registrado_em>0),',
   'CHECK(indicado_id<>indicador_id));',
   'CREATE INDEX IF NOT EXISTS idx_loop_real_vinculos_indicador',
   'ON loop_real_vinculos_indicacao(indicador_id,registrado_em);',
   // Índice cumulativo para milhões de vínculos, incluindo o desempate
   // determinístico da fila de cadastros (sem mudar a ordem aprovada).
   'CREATE INDEX IF NOT EXISTS idx_loop_real_vinculos_ordem',
   'ON loop_real_vinculos_indicacao(indicador_id,registrado_em,indicado_id);',
   'CREATE TRIGGER IF NOT EXISTS loop_real_vinculos_sem_update',
   "BEFORE UPDATE ON loop_real_vinculos_indicacao BEGIN SELECT RAISE(ABORT,'vinculo imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS loop_real_vinculos_sem_delete',
   "BEFORE DELETE ON loop_real_vinculos_indicacao BEGIN SELECT RAISE(ABORT,'vinculo imutavel'); END;",
   // Escolha de destino definitiva, registrada na conta sem ativar posição,
   // pedido, comissão, fila, catraca nem financeiro.
   'CREATE TABLE IF NOT EXISTS loop_real_destinos_indicacao(',
   'indicado_id TEXT PRIMARY KEY REFERENCES loop_real_vinculos_indicacao(indicado_id) ON DELETE RESTRICT,',
   'indicador_id TEXT NOT NULL REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'numero_posicao INTEGER NOT NULL CHECK(numero_posicao BETWEEN 1 AND 10),',
   'registrado_em INTEGER NOT NULL CHECK(registrado_em>0));',
   'CREATE INDEX IF NOT EXISTS idx_loop_real_destinos_indicador',
   'ON loop_real_destinos_indicacao(indicador_id,numero_posicao);',
   'CREATE TRIGGER IF NOT EXISTS loop_real_destino_sem_update',
   "BEFORE UPDATE ON loop_real_destinos_indicacao BEGIN SELECT RAISE(ABORT,'destino imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS loop_real_destino_sem_delete',
   "BEFORE DELETE ON loop_real_destinos_indicacao BEGIN SELECT RAISE(ABORT,'destino imutavel'); END;",
   // Indicacao qualificada e financeiramente comprovada em fonte separada.
   // O cadastro, a confirmacao de CPF/termos e as compras em ensaio nunca
   // criam registros nesta tabela: apenas a futura conciliacao externa.
   'CREATE TABLE IF NOT EXISTS loop_real_indicacoes_validas_financeiro(',
   'indicado_id TEXT PRIMARY KEY REFERENCES loop_real_vinculos_indicacao(indicado_id)',
   'ON DELETE RESTRICT,',
   'indicador_id TEXT NOT NULL REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'pedido_id TEXT NOT NULL UNIQUE,pagamento_id TEXT NOT NULL UNIQUE,',
   'comprovante_bancario_id TEXT NOT NULL UNIQUE,',
   'valor_qualificado_centavos INTEGER NOT NULL CHECK(valor_qualificado_centavos>0),',
   "tipo TEXT NOT NULL CHECK(tipo IN ('COMPRA_250','DOURADA_DIRETA')),",
   'confirmado_em INTEGER NOT NULL CHECK(confirmado_em>0),',
   "CHECK(tipo!='COMPRA_250' OR valor_qualificado_centavos>=25000));",
   'CREATE INDEX IF NOT EXISTS idx_loop_real_indicacoes_validas_indicador',
   'ON loop_real_indicacoes_validas_financeiro(indicador_id);',
   'CREATE TRIGGER IF NOT EXISTS loop_real_indicacao_valida_sem_update',
   "BEFORE UPDATE ON loop_real_indicacoes_validas_financeiro BEGIN SELECT RAISE(ABORT,'indicacao valida imutavel'); END;",
   'CREATE TRIGGER IF NOT EXISTS loop_real_indicacao_valida_sem_delete',
   "BEFORE DELETE ON loop_real_indicacoes_validas_financeiro BEGIN SELECT RAISE(ABORT,'indicacao valida imutavel'); END;",
   'CREATE TABLE IF NOT EXISTS loop_real_sessoes(',
   'token_hash TEXT PRIMARY KEY,titular_id TEXT NOT NULL',
   'REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'criado_em INTEGER NOT NULL,expira_em INTEGER NOT NULL);',
   'CREATE INDEX IF NOT EXISTS idx_loop_real_sessoes_titular',
   'ON loop_real_sessoes(titular_id,criado_em);',
   'CREATE TABLE IF NOT EXISTS loop_real_codigos(',
   'id TEXT PRIMARY KEY,titular_id TEXT NOT NULL',
   'REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   "finalidade TEXT NOT NULL CHECK(finalidade IN ('EMAIL','SENHA')),",
   'codigo_hmac TEXT NOT NULL,estado TEXT NOT NULL',
   "CHECK(estado IN ('RESERVADO','ENVIADO','FALHOU','USADO','BLOQUEADO')),",
   'tentativas INTEGER NOT NULL DEFAULT 0 CHECK(tentativas BETWEEN 0 AND 5),',
   'criado_em INTEGER NOT NULL,expira_em INTEGER NOT NULL);',
   'CREATE INDEX IF NOT EXISTS idx_loop_real_codigos',
   'ON loop_real_codigos(titular_id,finalidade,criado_em DESC);',
   'CREATE TABLE IF NOT EXISTS loop_real_custodia(',
   'id INTEGER PRIMARY KEY CHECK(id=1),email_prova TEXT NOT NULL,',
   'cifra_prova TEXT NOT NULL,codigo_prova TEXT NOT NULL);',
   'CREATE TABLE IF NOT EXISTS loop_real_limites(',
   'chave TEXT PRIMARY KEY,janela_inicio INTEGER NOT NULL,',
   'usos INTEGER NOT NULL CHECK(usos>0));',
   'CREATE INDEX IF NOT EXISTS idx_loop_real_limites_janela',
   'ON loop_real_limites(janela_inicio);',
   'CREATE TABLE IF NOT EXISTS loop_real_nick_aliases(',
   'nick TEXT PRIMARY KEY COLLATE BINARY,',
   'titular_id TEXT NOT NULL REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'criado_em INTEGER NOT NULL CHECK(criado_em>0));',
   'CREATE INDEX IF NOT EXISTS idx_loop_real_nick_aliases_titular',
   'ON loop_real_nick_aliases(titular_id,criado_em)'
  ].join(' '));
  migrarNickUnicoPorMaiusculasMinusculas(banco);
  // Impossibilita reabrir banco existente com uma chave diferente.
  const provas=[chaveEmail,chaveCifra,chaveCodigo]
   .map((k,i)=>assinar(k,'LOOP-REAL-CUSTODIA-'+i,'VERSAO-1'));
  const achado=banco.prepare('SELECT * FROM loop_real_custodia WHERE id=1').get();
  if(achado){
   if(!igual(achado.email_prova,provas[0])||
      !igual(achado.cifra_prova,provas[1])||
      !igual(achado.codigo_prova,provas[2]))
    erro('CUSTODIA_REAL_INVALIDA');
  }else{
   banco.prepare([
    'INSERT INTO loop_real_custodia',
    '(id,email_prova,cifra_prova,codigo_prova) VALUES(1,?,?,?)'
   ].join(' ')).run(...provas);
  }
 return {tabelasPreparadas:true,semCadastro:true};
}
function migrarNickUnicoPorMaiusculasMinusculas(banco){
 const atual=banco.prepare("SELECT sql FROM sqlite_schema WHERE type='table' AND name='loop_real_contas'").get()?.sql;
 if(typeof atual!=='string')erro('ESTRUTURA_CONTAS_INVALIDA');
 if(!/nick\s+TEXT\s+UNIQUE\s+NOT\s+NULL\s+COLLATE\s+NOCASE/i.test(atual)){
  if(!/nick\s+TEXT\s+UNIQUE\s+NOT\s+NULL\s+COLLATE\s+BINARY/i.test(atual))
   erro('COLLATION_NICK_INCOMPATIVEL');
  return false;
 }
 const fk=banco.prepare('PRAGMA foreign_keys').get().foreign_keys===1;
 const objetos=banco.prepare([
  "SELECT type,name,sql FROM sqlite_schema WHERE tbl_name='loop_real_contas'",
  "AND type IN ('index','trigger') AND sql IS NOT NULL ORDER BY type,name"
 ].join(' ')).all();
 if(fk)banco.exec('PRAGMA foreign_keys=OFF');
 try{
  banco.exec('BEGIN IMMEDIATE');
  const novo=atual.replace(/^(CREATE TABLE(?: IF NOT EXISTS)?\s+)([\"`\[]?loop_real_contas[\"`\]]?)/i,
   '$1loop_real_contas_nick_v2').replace(
   /nick\s+TEXT\s+UNIQUE\s+NOT\s+NULL\s+COLLATE\s+NOCASE/i,
   'nick TEXT UNIQUE NOT NULL COLLATE BINARY');
  if(novo===atual)erro('MIGRACAO_NICK_INCOMPATIVEL');
  banco.exec(novo);
  const colunas=banco.prepare('PRAGMA table_info(loop_real_contas)').all()
   .map(c=>'"'+c.name.replaceAll('"','""')+'"').join(',');
  banco.exec('INSERT INTO loop_real_contas_nick_v2 ('+colunas+') SELECT '+
   colunas+' FROM loop_real_contas');
  banco.exec('DROP TABLE loop_real_contas');
  banco.exec('ALTER TABLE loop_real_contas_nick_v2 RENAME TO loop_real_contas');
  for(const o of objetos)banco.exec(o.sql);
  banco.exec('COMMIT');
  if(banco.prepare('PRAGMA foreign_key_check').all().length)
   erro('MIGRACAO_NICK_VIOLA_REFERENCIAS');
  return true;
 }catch(e){
  if(banco.isTransaction)banco.exec('ROLLBACK');
  throw e;
 }finally{if(fk)banco.exec('PRAGMA foreign_keys=ON');}
}
class IdentidadeClienteLoopReal{
 constructor({banco,chaveEmail,chaveCifra,chaveCodigo,termos,privacidade,
  enviarEmail,agora=()=>Date.now(),somenteTeste=false}={}){
  if(typeof banco?.prepare!=='function'||typeof banco?.exec!=='function')
   erro('BANCO_REAL_OBRIGATORIO');
  if(![chaveEmail,chaveCifra,chaveCodigo].every(k=>Buffer.isBuffer(k)&&k.length===32)||
     igual(chaveEmail.toString('hex'),chaveCifra.toString('hex'))||
     igual(chaveEmail.toString('hex'),chaveCodigo.toString('hex'))||
     igual(chaveCifra.toString('hex'),chaveCodigo.toString('hex')))
   erro('CUSTODIA_REAL_INDEPENDENTE_OBRIGATORIA');
  if(typeof enviarEmail!=='function'||typeof agora!=='function')
   erro('EMAIL_REAL_E_RELOGIO_OBRIGATORIOS');
  this.termos=documento(termos);this.privacidade=documento(privacidade);
  this.banco=banco;this.keyEmail=Buffer.from(chaveEmail);
  this.keyCipher=Buffer.from(chaveCifra);this.keyCodigo=Buffer.from(chaveCodigo);
  this.enviarEmail=enviarEmail;this.agora=agora;
  prepararEstruturaIdentidadeReal({banco,chaveEmail,chaveCifra,
   chaveCodigo,somenteTeste});
 }
 _agora(){const n=this.agora();if(!Number.isSafeInteger(n)||n<=0)erro('RELOGIO_INVALIDO');return n;}
 limitar(acao,identificador){
  const politica=LIMITES[acao];
  if(!Object.hasOwn(LIMITES,acao)||typeof identificador!=='string'||
     identificador.length<1||identificador.length>254)
   erro('LIMITE_OPERACAO_INVALIDO');
  const chave=assinar(this.keyCodigo,'LIMITE-'+acao,
   identificador.toLowerCase());
  const ts=this._agora();
  let permitido=true;
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   // Não manter dados de abuso de identificadores abandonados para sempre.
   this.banco.prepare(
    'DELETE FROM loop_real_limites WHERE janela_inicio<?'
   ).run(ts-60*60*1000);
   const atual=this.banco.prepare(
    'SELECT janela_inicio,usos FROM loop_real_limites WHERE chave=?'
   ).get(chave);
   if(atual&&ts-atual.janela_inicio<politica.janelaMs){
    if(atual.usos>=politica.max)permitido=false;
    else this.banco.prepare(
     'UPDATE loop_real_limites SET usos=usos+1 WHERE chave=?'
    ).run(chave);
   }else{
    this.banco.prepare([
     'INSERT INTO loop_real_limites(chave,janela_inicio,usos)',
     'VALUES(?,?,1) ON CONFLICT(chave)',
     'DO UPDATE SET janela_inicio=excluded.janela_inicio,usos=1'
    ].join(' ')).run(chave,ts);
   }
   this.banco.exec('COMMIT');
  }catch(e){this.banco.exec('ROLLBACK');throw e;}
  if(!permitido)erro('ACESSO_TEMPORARIAMENTE_LIMITADO');
  return true;
 }
 _contaPorNick(nick){
  const exata=this.banco.prepare('SELECT * FROM loop_real_contas WHERE nick=? COLLATE BINARY').get(nick);
  if(exata)return exata;
  // Links e logins antigos acompanham o titular após a troca do nick.
  const alias=this.banco.prepare([
   'SELECT c.* FROM loop_real_nick_aliases a',
   'JOIN loop_real_contas c ON c.id=a.titular_id',
   'WHERE a.nick=? COLLATE BINARY'
  ].join(' ')).get(nick);
  if(alias)return alias;
  const legadas=this.banco.prepare('SELECT * FROM loop_real_contas WHERE nick=? COLLATE NOCASE LIMIT 2').all(nick);
  return legadas.length===1?legadas[0]:null;
 }
 titularPorNick(nick){
  if(typeof nick!=='string'||!NICK.test(nick))return null;
  const exata=this.banco.prepare('SELECT id AS titularId,nick FROM loop_real_contas WHERE nick=? COLLATE BINARY').get(nick);
  if(exata)return {...exata,atual:true};
  const alias=this.banco.prepare([
   'SELECT a.titular_id AS titularId,c.nick FROM loop_real_nick_aliases a',
   'JOIN loop_real_contas c ON c.id=a.titular_id',
   'WHERE a.nick=? COLLATE BINARY'
  ].join(' ')).get(nick);
  if(alias)return {...alias,atual:false};
  const legado=this.banco.prepare('SELECT id AS titularId,nick FROM loop_real_contas WHERE nick=? COLLATE NOCASE LIMIT 2').all(nick);
  return legado.length===1?{...legado[0],atual:true}:null;
 }
 documentos(){return {termos:this.termos,privacidade:this.privacidade,financeiroReal:false};}
 async cadastrar({nome,nick,email,senha,cpf=null,telefone=null,aceiteTermos=false,
  aceitePrivacidade=false,versaoTermos,hashTermos,
  indicadorNick=null,
  versaoPrivacidade,hashPrivacidade}={}){
  // Contas legadas continuam utilizáveis; novos formulários enviam ambos.
  if((cpf===null)!==(telefone===null))erro('CONTATO_CADASTRO_INCOMPLETO');
  const contato=cpf===null?null:{
   cpf:validarCpfCadastro(cpf),telefone:validarTelefoneCadastro(telefone)
  };
  const n=validaNick(nick),mail=validaEmail(email);
  let indicador=null;
  if(indicadorNick!==null&&indicadorNick!==undefined){
   try{indicador=validaNick(indicadorNick);}
   catch{erro('INDICADOR_INVALIDO');}
   if(indicador===n)erro('AUTOINDICACAO_PROIBIDA');
  }
  if(typeof nome!=='string'||!NOME.test(nome.trim()))erro('NOME_INVALIDO');
  if(!senhaValida(senha))erro('SENHA_INVALIDA');
  if(aceiteTermos!==true||aceitePrivacidade!==true||
     versaoTermos!==this.termos.versao||hashTermos!==this.termos.hash||
     versaoPrivacidade!==this.privacidade.versao||
     hashPrivacidade!==this.privacidade.hash)
   erro('DOCUMENTOS_ALTERADOS_RELER');
  const salt=randomBytes(16).toString('hex'),pass=await hashSenha(senha,salt);
  const encryptedNome=cifrar(this.keyCipher,nome.trim());
  const encryptedEmail=cifrar(this.keyCipher,mail);
  const encryptedCpf=contato?cifrar(this.keyCipher,contato.cpf):null;
  const encryptedTelefone=contato?cifrar(this.keyCipher,contato.telefone):null;
  const id='titular-'+randomUUID(),ts=this._agora();
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   if(this.banco.prepare('SELECT 1 FROM loop_real_nick_aliases WHERE nick=? COLLATE BINARY').get(n))
    erro('NICK_RESERVADO_POR_LINK_ANTERIOR');
   const contaIndicadora=indicador?this._contaPorNick(indicador):null;
   if(indicador&&!contaIndicadora)erro('INDICADOR_NAO_ENCONTRADO');
   this.banco.prepare([
    'INSERT INTO loop_real_contas(',
    'id,nick,email_hmac,nome_iv,nome_ct,nome_tag,email_iv,email_ct,email_tag,',
    'senha_salt,senha_hash,termos_versao,termos_hash,priv_versao,priv_hash,criado_em)',
    'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
   ].join(' ')).run(id,n,assinar(this.keyEmail,'EMAIL',mail),
    ...encryptedNome,...encryptedEmail,salt,pass,
    this.termos.versao,this.termos.hash,
    this.privacidade.versao,this.privacidade.hash,ts);
   if(contato)this.banco.prepare([
    'INSERT INTO loop_real_contatos_cadastro(',
    'titular_id,cpf_hmac,cpf_iv,cpf_ct,cpf_tag,',
    'telefone_iv,telefone_ct,telefone_tag,registrado_em)',
    'VALUES(?,?,?,?,?,?,?,?,?)'
   ].join(' ')).run(id,assinar(this.keyEmail,'CPF-CADASTRO',contato.cpf),
    ...encryptedCpf,...encryptedTelefone,ts);
   if(contaIndicadora)this.banco.prepare([
    'INSERT INTO loop_real_vinculos_indicacao(indicado_id,indicador_id,registrado_em)',
    'VALUES(?,?,?)'
   ].join(' ')).run(id,contaIndicadora.id,ts);
   this.banco.exec('COMMIT');
  }catch(e){
   this.banco.exec('ROLLBACK');
   if(/SQLITE_CONSTRAINT|UNIQUE constraint failed/i.test(String(e.code||'')+String(e.message||'')))
    erro('CADASTRO_EXISTENTE');
   throw e;
  }
  return {titularId:id,nick:n,contaCriada:true,emailVerificado:false,
   vinculoCadastro:indicador!==null,
   cadastroCpfRecebido:contato!==null,identidadeExternaVerificada:false,
   pagamentoReal:false,participacaoFinanceira:false};
 }
 async entrar({nick,senha}={}){
  let n;try{n=validaNick(nick);}catch{erro('CREDENCIAIS_INVALIDAS');}
  if(typeof senha!=='string'||senha.length>128||senha.length<1)
   erro('CREDENCIAIS_INVALIDAS');
  const anterior=this._contaPorNick(n);
  const hash=await hashSenha(senha,anterior?.senha_salt||'abcdabcdabcdabcdabcdabcdabcdabcd');
  const token=randomBytes(32).toString('hex');
  let usuario=null,motivo='CREDENCIAIS_INVALIDAS';
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   const atual=this._contaPorNick(n);
   const ts=this._agora();
   if(anterior&&atual&&anterior.id===atual.id&&
      anterior.senha_hash===atual.senha_hash){
    if(atual.bloqueado_ate>ts)motivo='CONTA_BLOQUEADA';
    else if(igual(hash,atual.senha_hash)){
     this.banco.prepare(
      'UPDATE loop_real_contas SET tentativas=0,bloqueado_ate=0 WHERE id=?'
     ).run(atual.id);
     this.banco.prepare('DELETE FROM loop_real_sessoes WHERE expira_em<=?').run(ts);
     this.banco.prepare([
      'INSERT INTO loop_real_sessoes(token_hash,titular_id,criado_em,expira_em)',
      'VALUES(?,?,?,?)'
     ].join(' ')).run(hex(token),atual.id,ts,ts+PRAZO_SESSAO);
     this.banco.prepare([
      'DELETE FROM loop_real_sessoes WHERE token_hash IN(',
      'SELECT token_hash FROM loop_real_sessoes WHERE titular_id=?',
      'ORDER BY criado_em DESC,rowid DESC LIMIT -1 OFFSET 5)'
     ].join(' ')).run(atual.id);
     usuario={titularId:atual.id,nick:atual.nick,token,
      csrf:assinar(Buffer.from(token,'hex'),'LOOP-REAL-CSRF','V1'),
      expiraEm:ts+PRAZO_SESSAO,emailVerificado:atual.email_confirmado_em!==null};
    }else{
     const count=atual.tentativas+1;
     this.banco.prepare([
      'UPDATE loop_real_contas SET tentativas=?,bloqueado_ate=? WHERE id=?'
     ].join(' ')).run(Math.min(count,5),count>=5?ts+BLOQUEIO:0,atual.id);
    }
   }
   this.banco.exec('COMMIT');
  }catch(e){this.banco.exec('ROLLBACK');throw e;}
  if(!usuario)erro(motivo);
  return usuario;
 }
 sessao(token){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;
  const row=this.banco.prepare([
   'SELECT c.id AS titularId,c.nick,c.email_confirmado_em AS confirmado,',
   's.expira_em AS expiraEm FROM loop_real_sessoes s',
   'JOIN loop_real_contas c ON c.id=s.titular_id',
   'WHERE s.token_hash=? AND s.expira_em>?'
  ].join(' ')).get(hex(token),this._agora());
  if(!row)return null;
  return {...row,emailVerificado:row.confirmado!==null,
   csrf:assinar(Buffer.from(token,'hex'),'LOOP-REAL-CSRF','V1')};
 }
 sair(token){
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return false;
  return this.banco.prepare('DELETE FROM loop_real_sessoes WHERE token_hash=?')
   .run(hex(token)).changes===1;
 }
 async alterarNick({titularId,novoNick,senhaAtual,cpf}={}){
  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId))erro('LOGIN_OBRIGATORIO');
  const novo=validaNick(novoNick);
  if(typeof senhaAtual!=='string'||senhaAtual.length<1||senhaAtual.length>128)erro('SENHA_ATUAL_INCORRETA');
  const cpfNormal=validarCpfCadastro(cpf);
  const anterior=this.banco.prepare([
   'SELECT id,nick,senha_salt,senha_hash,tentativas,bloqueado_ate',
   'FROM loop_real_contas WHERE id=?'
  ].join(' ')).get(titularId);
  if(!anterior)erro('LOGIN_OBRIGATORIO');
  const cpfAnterior=this.banco.prepare(
   'SELECT cpf_hmac FROM loop_real_contatos_cadastro WHERE titular_id=?'
  ).get(titularId);
  const validada=igual(await hashSenha(senhaAtual,anterior.senha_salt),anterior.senha_hash);
  const cpfHmac=assinar(this.keyEmail,'CPF-CADASTRO',cpfNormal);
  if(!validada||!cpfAnterior||!igual(cpfHmac,cpfAnterior.cpf_hmac)){
   this.banco.exec('BEGIN IMMEDIATE');
   let aberto=true;
   try{
    const atual=this.banco.prepare('SELECT senha_hash,tentativas,bloqueado_ate FROM loop_real_contas WHERE id=?').get(titularId);
    if(!atual||atual.senha_hash!==anterior.senha_hash)erro('CREDENCIAL_ALTERADA_CONCORRENTEMENTE');
    const ts=this._agora();if(atual.bloqueado_ate>ts)erro('CONTA_BLOQUEADA');
    const n=atual.tentativas+1;
    this.banco.prepare('UPDATE loop_real_contas SET tentativas=?,bloqueado_ate=? WHERE id=?')
     .run(Math.min(n,5),n>=5?ts+BLOQUEIO:0,titularId);
    this.banco.exec('COMMIT');aberto=false;
   }catch(e){if(aberto&&this.banco.isTransaction)this.banco.exec('ROLLBACK');throw e;}
   erro('CONFIRMACAO_TITULAR_INVALIDA');
  }
  this.banco.exec('BEGIN IMMEDIATE');let aberto=true;
  try{
   const atual=this.banco.prepare('SELECT nick,senha_hash,bloqueado_ate FROM loop_real_contas WHERE id=?').get(titularId);
   const cpfAtual=this.banco.prepare('SELECT cpf_hmac FROM loop_real_contatos_cadastro WHERE titular_id=?').get(titularId);
   if(!atual||atual.senha_hash!==anterior.senha_hash||atual.bloqueado_ate>this._agora()||
      !cpfAtual||!igual(cpfHmac,cpfAtual.cpf_hmac))erro('CREDENCIAL_ALTERADA_CONCORRENTEMENTE');
   if(atual.nick===novo){this.banco.exec('COMMIT');aberto=false;return {nick:novo,alterado:false,linksAnterioresPreservados:true,financeiroReal:false};}
   const ocupante=this.banco.prepare('SELECT id FROM loop_real_contas WHERE nick=? COLLATE BINARY').get(novo);
   const alias=this.banco.prepare('SELECT titular_id FROM loop_real_nick_aliases WHERE nick=? COLLATE BINARY').get(novo);
   if(ocupante&&ocupante.id!==titularId||alias&&alias.titular_id!==titularId)erro('NICK_JA_EM_USO');
   const ts=this._agora();
   this.banco.prepare('INSERT INTO loop_real_nick_aliases(nick,titular_id,criado_em) VALUES(?,?,?) ON CONFLICT(nick) DO NOTHING')
    .run(atual.nick,titularId,ts);
   this.banco.prepare('UPDATE loop_real_contas SET nick=?,tentativas=0,bloqueado_ate=0 WHERE id=?')
    .run(novo,titularId);
   this.banco.exec('COMMIT');aberto=false;
   return {nick:novo,alterado:true,linksAnterioresPreservados:true,financeiroReal:false};
  }catch(e){if(aberto&&this.banco.isTransaction)this.banco.exec('ROLLBACK');
   if(/SQLITE_CONSTRAINT|UNIQUE constraint failed/i.test(String(e.code||'')+String(e.message||'')))erro('NICK_JA_EM_USO');
   throw e;}
 }
 async trocarSenha({titularId,senhaAtual,novaSenha}={}){

  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId))
   erro('LOGIN_OBRIGATORIO');
  if(!senhaValida(novaSenha))erro('SENHA_INVALIDA');
  if(typeof senhaAtual!=='string'||senhaAtual.length<1||senhaAtual.length>128)
   erro('SENHA_ATUAL_INCORRETA');
  if(senhaAtual===novaSenha)erro('SENHA_NOVA_DEVE_SER_DIFERENTE');
  const anterior=this.banco.prepare([
   'SELECT id,senha_salt,senha_hash FROM loop_real_contas WHERE id=?'
  ].join(' ')).get(titularId);
  if(!anterior)erro('LOGIN_OBRIGATORIO');
  // Hash demorado acontece fora da transação. A decisão revalida o hash
  // original e o bloqueio em BEGIN IMMEDIATE, inclusive entre processos.
  const validada=igual(
   await hashSenha(senhaAtual,anterior.senha_salt),anterior.senha_hash
  );
  if(!validada){
   this.banco.exec('BEGIN IMMEDIATE');
   let aberto=true;
   try{
    const atual=this.banco.prepare([
     'SELECT senha_hash,tentativas,bloqueado_ate',
     'FROM loop_real_contas WHERE id=?'
    ].join(' ')).get(titularId);
    if(!atual||atual.senha_hash!==anterior.senha_hash)
     erro('CREDENCIAL_ALTERADA_CONCORRENTEMENTE');
    const ts=this._agora();
    if(atual.bloqueado_ate>ts)erro('CONTA_BLOQUEADA');
    const n=atual.tentativas+1;
    this.banco.prepare([
     'UPDATE loop_real_contas SET tentativas=?,bloqueado_ate=?',
     'WHERE id=?'
    ].join(' ')).run(Math.min(n,5),n>=5?ts+BLOQUEIO:0,titularId);
    this.banco.exec('COMMIT');aberto=false;
   }catch(e){if(aberto)this.banco.exec('ROLLBACK');throw e;}
   erro('SENHA_ATUAL_INCORRETA');
  }
  const salt=randomBytes(16).toString('hex'),hash=await hashSenha(novaSenha,salt);
  this.banco.exec('BEGIN IMMEDIATE');
  let aberto=true;
  try{
   const atual=this.banco.prepare([
    'SELECT senha_hash,bloqueado_ate FROM loop_real_contas',
    'WHERE id=?'
   ].join(' ')).get(titularId);
   if(!atual||atual.senha_hash!==anterior.senha_hash)
    erro('CREDENCIAL_ALTERADA_CONCORRENTEMENTE');
   if(atual.bloqueado_ate>this._agora())erro('CONTA_BLOQUEADA');
   this.banco.prepare([
    'UPDATE loop_real_contas SET senha_salt=?,senha_hash=?,',
    'tentativas=0,bloqueado_ate=0 WHERE id=?'
   ].join(' ')).run(salt,hash,titularId);
   this.banco.prepare(
    'DELETE FROM loop_real_sessoes WHERE titular_id=?'
   ).run(titularId);
   this.banco.exec('COMMIT');aberto=false;
   return {senhaAlterada:true,sessoesRevogadas:true,
    reentrarNecessario:true,financeiroReal:false};
  }catch(e){if(aberto)this.banco.exec('ROLLBACK');throw e;}
 }
 // Acesso direto ao contato só para a conta INDICADORA autenticada.
 // O indicador informado é extraído da sessão pela rota, nunca da URL.
 telefoneIndicadoVinculado({indicadorId,indicadoId}={}){
  if(typeof indicadorId!=='string'||typeof indicadoId!=='string'||
     !/^titular-[a-f0-9-]{36}$/.test(indicadorId)||
     !/^titular-[a-f0-9-]{36}$/.test(indicadoId))return null;
  // Contato original (CPF + telefone) ou telefone legado migrado
  // separadamente: nunca inventar CPF nem perder o contato do indicado.
  const legado=!!this.banco.prepare([
   "SELECT 1 FROM sqlite_master WHERE type='table'",
   "AND name='loop_real_telefones_legados'"
  ].join(' ')).get();
  const row=this.banco.prepare([
   'SELECT COALESCE(k.telefone_iv,'+
    (legado?'l.telefone_iv':'NULL')+') AS telefone_iv,',
   'COALESCE(k.telefone_ct,'+
    (legado?'l.telefone_ct':'NULL')+') AS telefone_ct,',
   'COALESCE(k.telefone_tag,'+
    (legado?'l.telefone_tag':'NULL')+') AS telefone_tag',
   'FROM loop_real_vinculos_indicacao v',
   'LEFT JOIN loop_real_contatos_cadastro k ON k.titular_id=v.indicado_id',
   ...(legado?['LEFT JOIN loop_real_telefones_legados l ON l.titular_id=v.indicado_id']:[]),
   'WHERE v.indicado_id=? AND v.indicador_id=?'
  ].join(' ')).get(indicadoId,indicadorId);
  if(!row?.telefone_iv||!row.telefone_ct||!row.telefone_tag)return null;
  const telefone=decifrar(this.keyCipher,row.telefone_iv,
   row.telefone_ct,row.telefone_tag);
  if(!/^[1-9][0-9][0-9]{8,9}$/.test(telefone))
   erro('INTEGRIDADE_CONTATO_INVALIDA');
  return telefone;
 }
 // O titular escolhe uma vez a posição de destino (1..10) de um indicado
 // que chegou pelo SEU link. Isto não é ativação de benefício ou motor.
 reservarDestinoIndicacao({indicadorId,numeroCadastro,posicao}={}){
  if(typeof indicadorId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(indicadorId)||
     !Number.isSafeInteger(numeroCadastro)||numeroCadastro<1||
     numeroCadastro>10000000||!Number.isSafeInteger(posicao)||
     posicao<1||posicao>10)erro('POSICAO_INDICACAO_INVALIDA');
  this.banco.exec('BEGIN IMMEDIATE');
  let aberto=true;
  try{
   const indicado=this.banco.prepare([
    'SELECT indicado_id FROM loop_real_vinculos_indicacao',
    'WHERE indicador_id=?',
    'ORDER BY registrado_em ASC,indicado_id ASC LIMIT 1 OFFSET ?'
   ].join(' ')).get(indicadorId,numeroCadastro-1);
   if(!indicado)erro('CADASTRO_INDICADO_NAO_PERTENCE');
   const confirmado=this.banco.prepare([
    'SELECT 1 FROM loop_real_confirmacoes_cadastro',
    'WHERE titular_id=?'
   ].join(' ')).get(indicado.indicado_id);
   if(!confirmado)erro('INDICACAO_AGUARDA_CONFIRMACAO');
   const comprovado=this.banco.prepare([
    'SELECT 1 FROM loop_real_indicacoes_validas_financeiro',
    'WHERE indicado_id=? AND indicador_id=?'
   ].join(' ')).get(indicado.indicado_id,indicadorId);
   if(!comprovado)erro('INDICACAO_AGUARDA_QUALIFICACAO');
   const anterior=this.banco.prepare([
    'SELECT indicador_id,numero_posicao FROM loop_real_destinos_indicacao',
    'WHERE indicado_id=?'
   ].join(' ')).get(indicado.indicado_id);
   if(anterior){
    if(anterior.indicador_id!==indicadorId||
       anterior.numero_posicao!==posicao)
     erro('DESTINO_INDICACAO_JA_ESCOLHIDO');
    this.banco.exec('COMMIT');aberto=false;
    return {registrado:true,repetido:true,numeroCadastro,
     posicaoDestinoReservada:posicao,vinculacaoAtiva:false,
     financeiroReal:false};
   }
   this.banco.prepare([
    'INSERT INTO loop_real_destinos_indicacao',
    '(indicado_id,indicador_id,numero_posicao,registrado_em)',
    'VALUES(?,?,?,?)'
   ].join(' ')).run(indicado.indicado_id,indicadorId,posicao,this._agora());
   this.banco.exec('COMMIT');aberto=false;
   return {registrado:true,repetido:false,numeroCadastro,
    posicaoDestinoReservada:posicao,vinculacaoAtiva:false,
    financeiroReal:false};
  }catch(e){
   if(aberto)this.banco.exec('ROLLBACK');
   throw e;
  }
 }
 // Autocomplete SOMENTE da rede do titular, nunca uma lista global.
 // Corrige acentos e oferece nome proximo sem trocar nick ou cadastro.
 pesquisarIndicados({titularId,termo}={}){
  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId)||
     typeof termo!=='string'||termo.trim().length<1||
     termo.trim().length>50||/[\x00-\x1f\x7f<>]/.test(termo))
   erro('BUSCA_REDE_INVALIDA');
  const normalizar=x=>String(x||'').normalize('NFD')
   .replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const t=normalizar(termo.trim().replace(/^@/,''));
  const numero=t.replace(/\D/g,'');
  const numeroValido=/^[+()0-9 .-]+$/.test(termo.trim())&&numero.length>=4;
  // Uma letra errada ou letras vizinhas invertidas: apenas sugestao,
  // nunca alteracao automatica do cadastro armazenado.
  const aproximado=(valor)=>{
   if(t.length<3||numeroValido)return false;
   return normalizar(valor).split(/[\s.'-]+/).some(p=>{
    if(Math.abs(p.length-t.length)>1||!p)return false;
    if(p.length===t.length){
     let erros=0;
     for(let i=0;i<p.length;i++)if(p[i]!==t[i])erros++;
     if(erros<=1)return true;
     for(let i=0;i<p.length-1;i++)
      if(p.slice(0,i)===t.slice(0,i)&&p[i]===t[i+1]&&
         p[i+1]===t[i]&&p.slice(i+2)===t.slice(i+2))return true;
     return false;
    }
    const maior=p.length>t.length?p:t,menor=p.length>t.length?t:p;
    let i=0,j=0,erros=0;
    while(i<maior.length&&j<menor.length){
     if(maior[i]===menor[j]){i++;j++;}
     else {i++;if(++erros>1)return false;}
    }
    return true;
   });
  };
  const rows=this.banco.prepare([
   'SELECT c.nick,c.nome_iv,c.nome_ct,c.nome_tag,',
   'k.telefone_iv,k.telefone_ct,k.telefone_tag',
   'FROM loop_real_vinculos_indicacao v',
   'JOIN loop_real_contas c ON c.id=v.indicado_id',
   'LEFT JOIN loop_real_contatos_cadastro k ON k.titular_id=v.indicado_id',
   'WHERE v.indicador_id=?',
   'ORDER BY v.registrado_em ASC,v.indicado_id ASC'
  ].join(' '));
  const resultados=[];
  let ordem=0;
  for(const x of rows.iterate(titularId)){
   ordem++;
   const nome=decifrar(this.keyCipher,x.nome_iv,x.nome_ct,x.nome_tag);
   const n=normalizar(x.nick),nomeNormal=normalizar(nome);
   const telefone=x.telefone_iv?decifrar(this.keyCipher,
    x.telefone_iv,x.telefone_ct,x.telefone_tag):null;
   const exato=n.includes(t)||nomeNormal.includes(t)||
    (numeroValido&&telefone?.includes(numero))||
    (t.startsWith('#')&&String(ordem)===t.slice(1));
   const sugestao=!exato&&(aproximado(x.nick)||aproximado(nome));
   if(!exato&&!sugestao)continue;
   resultados.push({nick:x.nick,nome,numeroCadastro:ordem,
    aproximado:sugestao});
   if(resultados.length>=21)break;
  }
  return {resultados:resultados.slice(0,20),
   temMais:resultados.length>20,somenteMinhaRede:true};
 }
 listarIndicados(titularId,{limite=50,offset=0,cursor=null}={}){
  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId)||
     !Number.isSafeInteger(limite)||limite<1||limite>50||
     !Number.isSafeInteger(offset)||offset<0||
     (cursor!==null&&offset!==0))
   erro('TITULAR_INVALIDO');
  const ponto=cursor===null?null:lerCursorRede({
   chave:this.keyCodigo,titularId,cursor
  });
  const base=ponto?.numeroCadastro??offset;
  const rows=this.banco.prepare([
   'SELECT v.indicado_id AS indicadoId,c.nick,v.registrado_em AS registradoEm,',
   'CASE WHEN d.registrado_em>=x.confirmado_em AND',
    'd.registrado_em>=q.confirmado_em THEN d.numero_posicao',
    'ELSE NULL END AS posicaoDestinoReservada,',
   'x.titular_id AS confirmacaoTitularId,',
   'q.indicado_id AS qualificacaoRealIndicadoId',
   'FROM loop_real_vinculos_indicacao v',
   'JOIN loop_real_contas c ON c.id=v.indicado_id',
   'LEFT JOIN loop_real_destinos_indicacao d',
   'ON d.indicado_id=v.indicado_id AND d.indicador_id=v.indicador_id',
   'LEFT JOIN loop_real_confirmacoes_cadastro x ON x.titular_id=v.indicado_id',
   'LEFT JOIN loop_real_indicacoes_validas_financeiro q',
   'ON q.indicado_id=v.indicado_id AND q.indicador_id=v.indicador_id',
   'WHERE v.indicador_id=?',
   ...(ponto?[
    'AND (v.registrado_em>? OR',
    '(v.registrado_em=? AND v.indicado_id>?))'
   ]:[]),
   'ORDER BY v.registrado_em ASC,v.indicado_id ASC',
   ponto?'LIMIT ?':'LIMIT ? OFFSET ?'
  ].join(' ')).all(...(ponto?[
   titularId,ponto.registradoEm,ponto.registradoEm,
   ponto.indicadoId,limite
  ]:[titularId,limite,offset]));
  const total=this.banco.prepare(
   'SELECT COUNT(*) AS n FROM loop_real_vinculos_indicacao WHERE indicador_id=?'
  ).get(titularId).n;
  const contagem=this.banco.prepare([
   'SELECT COUNT(*) AS confirmados,',
   'COALESCE(SUM(CASE WHEN q.indicado_id IS NOT NULL',
   'AND (d.indicado_id IS NULL OR d.registrado_em<x.confirmado_em',
    'OR d.registrado_em<q.confirmado_em)',
    'THEN 1 ELSE 0 END),0) AS aDistribuir',
   'FROM loop_real_vinculos_indicacao v',
   'JOIN loop_real_confirmacoes_cadastro x ON x.titular_id=v.indicado_id',
   'LEFT JOIN loop_real_indicacoes_validas_financeiro q',
   'ON q.indicado_id=v.indicado_id AND q.indicador_id=v.indicador_id',
   'LEFT JOIN loop_real_destinos_indicacao d',
   'ON d.indicado_id=v.indicado_id AND d.indicador_id=v.indicador_id',
   'WHERE v.indicador_id=?'
  ].join(' ')).get(titularId);
  const vinculadas=this.banco.prepare([
    'SELECT COUNT(*) AS n FROM loop_real_destinos_indicacao d',
    'JOIN loop_real_confirmacoes_cadastro x ON x.titular_id=d.indicado_id',
    'JOIN loop_real_indicacoes_validas_financeiro q',
    'ON q.indicado_id=d.indicado_id AND q.indicador_id=d.indicador_id',
    'WHERE d.indicador_id=? AND d.registrado_em>=x.confirmado_em',
    'AND d.registrado_em>=q.confirmado_em'
   ].join(' ')).get(titularId).n;
  return {indicados:rows.map((x,i)=>({
   nick:x.nick,registradoEm:x.registradoEm,
   numeroCadastro:base+i+1,filaCadastro:'B',
   cadastroConfirmado:x.confirmacaoTitularId!==null,
   indicacaoValida:x.confirmacaoTitularId!==null&&
    x.qualificacaoRealIndicadoId!==null,
   posicaoDestinoReservada:x.posicaoDestinoReservada,
   telefone:this.telefoneIndicadoVinculado({
    indicadorId:titularId,indicadoId:x.indicadoId
   }),
   estado:'CADASTRO_AGUARDANDO_ATIVACAO'
  })),total,temMais:total>base+rows.length,
   proximoOffset:total>base+rows.length?base+rows.length:null,
   proximoCursor:total>base+rows.length&&rows.length?
    gerarCursorRede({chave:this.keyCodigo,titularId,
     registradoEm:rows.at(-1).registradoEm,
     indicadoId:rows.at(-1).indicadoId,
     numeroCadastro:base+rows.length}):null,
   resumo:{cadastrosConfirmados:contagem.confirmados,
    indicacoesVinculadas:vinculadas,aDistribuir:contagem.aDistribuir},
   remuneracoesConfirmadas:0,financeiroReal:false};
 }
 documentosPendentes(titularId){
  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId))
   erro('TITULAR_INVALIDO');
  const row=this.banco.prepare([
   'SELECT termos_versao,termos_hash,priv_versao,priv_hash',
   'FROM loop_real_contas WHERE id=?'
  ].join(' ')).get(titularId);
  if(!row)erro('TITULAR_INEXISTENTE');
  return row.termos_versao!==this.termos.versao||
   row.termos_hash!==this.termos.hash||
   row.priv_versao!==this.privacidade.versao||
   row.priv_hash!==this.privacidade.hash;
 }
 aceitarDocumentos({titularId,aceiteTermos=false,aceitePrivacidade=false,
  versaoTermos,hashTermos,versaoPrivacidade,hashPrivacidade}={}){
  if(aceiteTermos!==true||aceitePrivacidade!==true||
     versaoTermos!==this.termos.versao||
     hashTermos!==this.termos.hash||
     versaoPrivacidade!==this.privacidade.versao||
     hashPrivacidade!==this.privacidade.hash)
   erro('DOCUMENTOS_ALTERADOS_RELER');
  if(!this.documentosPendentes(titularId))
   return {documentosConfirmados:true,aceiteRepetido:true};
  this.banco.exec([
   'CREATE TABLE IF NOT EXISTS loop_real_aceites_documentos(',
   'id TEXT PRIMARY KEY,titular_id TEXT NOT NULL',
   ' REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'termos_versao TEXT NOT NULL,termos_hash TEXT NOT NULL,',
   'priv_versao TEXT NOT NULL,priv_hash TEXT NOT NULL,',
   'aceito_em INTEGER NOT NULL);'
  ].join(' '));
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   this.banco.prepare([
    'UPDATE loop_real_contas',
    'SET termos_versao=?,termos_hash=?,priv_versao=?,priv_hash=?',
    'WHERE id=?'
   ].join(' ')).run(this.termos.versao,this.termos.hash,
    this.privacidade.versao,this.privacidade.hash,titularId);
   this.banco.prepare([
    'INSERT INTO loop_real_aceites_documentos',
    '(id,titular_id,termos_versao,termos_hash,priv_versao,priv_hash,aceito_em)',
    'VALUES(?,?,?,?,?,?,?)'
   ].join(' ')).run(randomUUID(),titularId,this.termos.versao,this.termos.hash,
    this.privacidade.versao,this.privacidade.hash,this._agora());
   this.banco.exec('COMMIT');
   return {documentosConfirmados:true,aceiteRepetido:false};
  }catch(e){this.banco.exec('ROLLBACK');throw e;}
 }
 // Este aceite exige CPF informado novamente pelo titular e clique explícito.
 // Não presume confirmação só pelo cadastro nem concede direitos financeiros.
 confirmarCadastro({titularId,cpf,aceiteExplicito=false,versaoTermos,hashTermos}={}){
  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId)||
     aceiteExplicito!==true||versaoTermos!==this.termos.versao||
     hashTermos!==this.termos.hash)
   erro('CONFIRMACAO_CADASTRO_INVALIDA');
  const cpfHmac=assinar(this.keyEmail,'CPF-CADASTRO',validarCpfCadastro(cpf));
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   const conta=this.banco.prepare([
    'SELECT termos_versao,termos_hash FROM loop_real_contas WHERE id=?'
   ].join(' ')).get(titularId);
   const contato=this.banco.prepare([
    'SELECT cpf_hmac FROM loop_real_contatos_cadastro WHERE titular_id=?'
   ].join(' ')).get(titularId);
   if(!conta||!contato||!igual(contato.cpf_hmac,cpfHmac))
    erro('CPF_CADASTRO_NAO_CONFERE');
   if(conta.termos_versao!==versaoTermos||conta.termos_hash!==hashTermos||
      this.documentosPendentes(titularId))
    erro('DOCUMENTOS_ALTERADOS_RELER');
   const anterior=this.banco.prepare([
    'SELECT cpf_hmac,termos_versao,termos_hash',
    'FROM loop_real_confirmacoes_cadastro WHERE titular_id=?'
   ].join(' ')).get(titularId);
   if(anterior){
    if(!igual(anterior.cpf_hmac,cpfHmac)||
       anterior.termos_versao!==versaoTermos||
       anterior.termos_hash!==hashTermos)
     erro('CONFIRMACAO_CADASTRO_DIVERGENTE');
    this.banco.exec('COMMIT');
    return {cadastroConfirmado:true,repetido:true,financeiroReal:false};
   }
   this.banco.prepare([
    'INSERT INTO loop_real_confirmacoes_cadastro',
    '(titular_id,cpf_hmac,termos_versao,termos_hash,confirmado_em)',
    'VALUES(?,?,?,?,?)'
   ].join(' ')).run(titularId,cpfHmac,versaoTermos,hashTermos,this._agora());
   this.banco.exec('COMMIT');
   return {cadastroConfirmado:true,repetido:false,financeiroReal:false};
  }catch(e){this.banco.exec('ROLLBACK');throw e;}
 }
 dadosTitular(titularId){
  // Consulta apenas por ID extraído de uma sessão autenticada pelo servidor;
  // nunca aceitar titularId arbitrário de query/body do navegador.
  if(typeof titularId!=='string'||!/^titular-[a-f0-9-]{36}$/.test(titularId))
   erro('TITULAR_INVALIDO');
  const row=this.banco.prepare([
   'SELECT nick,nome_iv,nome_ct,nome_tag,',
   'email_iv,email_ct,email_tag,',
   'termos_versao,termos_hash,priv_versao,priv_hash,',
   'criado_em,email_confirmado_em',
   'FROM loop_real_contas WHERE id=?'
  ].join(' ')).get(titularId);
  if(!row)erro('TITULAR_INEXISTENTE');
  const contato=this.banco.prepare(
   'SELECT * FROM loop_real_contatos_cadastro WHERE titular_id=?'
  ).get(titularId);
  const legado=contato?null:this.banco.prepare([
   "SELECT name FROM sqlite_master WHERE type='table'",
   "AND name='loop_real_telefones_legados'"
  ].join(' ')).get()?this.banco.prepare(
   'SELECT * FROM loop_real_telefones_legados WHERE titular_id=?'
  ).get(titularId):null;
  const fonteTelefone=contato||legado;
  const telefone=fonteTelefone?decifrar(this.keyCipher,fonteTelefone.telefone_iv,
   fonteTelefone.telefone_ct,fonteTelefone.telefone_tag):null;
  const cpf=contato?decifrar(this.keyCipher,contato.cpf_iv,
   contato.cpf_ct,contato.cpf_tag):null;
  return {
   nick:row.nick,
   telefone,cpfRecebido:!!contato,cpfConfirmado:false,
   cadastroConfirmado:!!this.banco.prepare(
    'SELECT 1 FROM loop_real_confirmacoes_cadastro WHERE titular_id=?'
   ).get(titularId),
   cpfExibicao:cpf?'***.***.***-'+cpf.slice(-2):null,
   nome:decifrar(this.keyCipher,row.nome_iv,row.nome_ct,row.nome_tag),
   email:decifrar(this.keyCipher,row.email_iv,row.email_ct,row.email_tag),
   documentosAceitos:{
    termos:{versao:row.termos_versao,hash:row.termos_hash},
    privacidade:{versao:row.priv_versao,hash:row.priv_hash}
   },
   registradoEm:row.criado_em,emailVerificado:row.email_confirmado_em!==null,
   aceiteDocumentosDefinitivosPendente:this.documentosPendentes(titularId),
   // CPF exibido somente mascarado; KYC bancario/financeiro nao realizado.
   nenhumPagamentoRealNesteServico:true
  };
 }

 // Pesquisa privada e somente leitura, sem indice de nome/telefone em claro.
 // Resultados limitados para nao expor listagens completas de cadastros.
 buscarCadastrosOperador({termo}={}){
  if(typeof termo!=='string'||termo.trim().length<1||termo.trim().length>90||
     /[\x00-\x1f\x7f<>]/.test(termo))erro('BUSCA_CADASTRO_INVALIDA');
  const busca=termo.trim();
  const normalizar=x=>String(x||'').normalize('NFD')
   .replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const normal=normalizar(busca),soNumeros=/^[+()0-9 .-]+$/.test(busca);
  const numeros=busca.replace(/\D/g,'');
  if(soNumeros&&numeros.length<4)erro('BUSCA_CADASTRO_INVALIDA');
  const cpfHmac=soNumeros&&numeros.length===11?
   assinar(this.keyEmail,'CPF-CADASTRO',numeros):null;
  const existeLegado=!!this.banco.prepare([
   "SELECT 1 FROM sqlite_master WHERE type='table'",
   "AND name='loop_real_telefones_legados'"
  ].join(' ')).get();
  const consulta=this.banco.prepare([
   'SELECT c.id,c.nick,c.nome_iv,c.nome_ct,c.nome_tag,',
   'c.email_iv,c.email_ct,c.email_tag,k.cpf_hmac,',
   'COALESCE(k.telefone_iv,'+(existeLegado?'l.telefone_iv':'NULL')+') AS tel_iv,',
   'COALESCE(k.telefone_ct,'+(existeLegado?'l.telefone_ct':'NULL')+') AS tel_ct,',
   'COALESCE(k.telefone_tag,'+(existeLegado?'l.telefone_tag':'NULL')+') AS tel_tag',
   'FROM loop_real_contas c',
   'LEFT JOIN loop_real_contatos_cadastro k ON k.titular_id=c.id',
   ...(existeLegado?[
    'LEFT JOIN loop_real_telefones_legados l ON l.titular_id=c.id'
   ]:[]),
   'ORDER BY c.nick COLLATE NOCASE'
  ].join(' '));
  const resultados=[];
  for(const row of consulta.iterate()){
   const nickOk=normalizar(row.nick).includes(normal);
   const nome=decifrar(this.keyCipher,row.nome_iv,row.nome_ct,row.nome_tag);
   const nomeOk=normalizar(nome).includes(normal);
   let telefone=null;
   if(row.tel_iv&&row.tel_ct&&row.tel_tag)
    telefone=decifrar(this.keyCipher,row.tel_iv,row.tel_ct,row.tel_tag);
   const telOk=soNumeros&&telefone&&(
    telefone.includes(numeros)||
    (numeros.startsWith('55')&&telefone.includes(numeros.slice(2))));
   const cpfOk=cpfHmac!==null&&row.cpf_hmac===cpfHmac;
   const emailOk=busca.includes('@')&&normalizar(decifrar(
    this.keyCipher,row.email_iv,row.email_ct,row.email_tag)).includes(normal);
   if(!nickOk&&!nomeOk&&!telOk&&!cpfOk&&!emailOk)continue;
   resultados.push({nick:row.nick,nome,
    telefoneFinal:telefone?'••••'+telefone.slice(-4):null});
   if(resultados.length===21)break;
  }
  return {resultados:resultados.slice(0,20),
   temMais:resultados.length>20,somenteOperador:true};
 }
 // Busca de cadastro pelo operador: a rota exige credencial administrativa.
 // Nunca disponibilizar senhas, tokens, dados de outros clientes sem controle.
 consultarCadastroOperador({nick}={}){
  const n=validaNick(nick);
  const row=this._contaPorNick(n);
  if(!row)erro('CADASTRO_NAO_LOCALIZADO');
  const contato=this.banco.prepare(
   'SELECT * FROM loop_real_contatos_cadastro WHERE titular_id=?'
  ).get(row.id);
  const legado=contato?null:this.banco.prepare([
   "SELECT 1 FROM sqlite_master WHERE type='table'",
   "AND name='loop_real_telefones_legados'"
  ].join(' ')).get()?this.banco.prepare(
   'SELECT * FROM loop_real_telefones_legados WHERE titular_id=?'
  ).get(row.id):null;
  const fone=contato||legado;
  const telefone=fone?decifrar(this.keyCipher,fone.telefone_iv,
   fone.telefone_ct,fone.telefone_tag):null;
  const cpf=contato?decifrar(this.keyCipher,contato.cpf_iv,
   contato.cpf_ct,contato.cpf_tag):null;
  return {
   nick:row.nick,
   nome:decifrar(this.keyCipher,row.nome_iv,row.nome_ct,row.nome_tag),
   email:decifrar(this.keyCipher,row.email_iv,row.email_ct,row.email_tag),
   telefone,cpfExibicao:cpf?'***.***.***-'+cpf.slice(-2):null,
   emailVerificado:row.email_confirmado_em!==null,
   registradoEm:row.criado_em
  };
 }
 // Correções auditadas de nome/telefone, sem modificar identidade financeira,
 // CPF, e-mail verificado, senha, vinculação nem posição.
 corrigirCadastroOperador({nick,nome,telefone,motivo}={}){
  const n=validaNick(nick);
  if(typeof motivo!=='string'||motivo.trim().length<10||
     motivo.trim().length>200)erro('MOTIVO_CORRECAO_OBRIGATORIO');
  if(typeof nome!=='string'||!NOME.test(nome.trim()))
   erro('NOME_INVALIDO');
  const tel=telefone===''?null:validarTelefoneCadastro(telefone);
  const row=this.banco.prepare(
   'SELECT id,nome_iv,nome_ct,nome_tag FROM loop_real_contas WHERE nick=?'
  ).get(n);
  if(!row)erro('CADASTRO_NAO_LOCALIZADO');
  const contato=this.banco.prepare(
   'SELECT telefone_iv,telefone_ct,telefone_tag FROM loop_real_contatos_cadastro WHERE titular_id=?'
  ).get(row.id);
  if(tel!==null&&!contato)erro('TELEFONE_SEM_CADASTRO_ORIGINAL');
  const anterior=decifrar(this.keyCipher,row.nome_iv,row.nome_ct,row.nome_tag);
  const telAnterior=contato?decifrar(this.keyCipher,contato.telefone_iv,
   contato.telefone_ct,contato.telefone_tag):null;
  const mudouNome=nome.trim()!==anterior;
  const mudouTelefone=tel!==null&&tel!==telAnterior;
  if(!mudouNome&&!mudouTelefone)erro('NENHUMA_ALTERACAO');
  this.banco.exec([
   'CREATE TABLE IF NOT EXISTS loop_real_auditoria_cadastros_operador(',
   'id TEXT PRIMARY KEY,titular_id TEXT NOT NULL',
   'REFERENCES loop_real_contas(id) ON DELETE RESTRICT,',
   'campos TEXT NOT NULL,motivo TEXT NOT NULL,',
   'alterado_em INTEGER NOT NULL CHECK(alterado_em>0));'
  ].join(' '));
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   if(mudouNome){
    const e=cifrar(this.keyCipher,nome.trim());
    this.banco.prepare(
     'UPDATE loop_real_contas SET nome_iv=?,nome_ct=?,nome_tag=? WHERE id=?'
    ).run(...e,row.id);
   }
   if(mudouTelefone){
    const e=cifrar(this.keyCipher,tel);
    this.banco.prepare([
     'UPDATE loop_real_contatos_cadastro',
     'SET telefone_iv=?,telefone_ct=?,telefone_tag=? WHERE titular_id=?'
    ].join(' ')).run(...e,row.id);
   }
   this.banco.prepare([
    'INSERT INTO loop_real_auditoria_cadastros_operador',
    '(id,titular_id,campos,motivo,alterado_em) VALUES(?,?,?,?,?)'
   ].join(' ')).run('correcao-'+randomUUID(),row.id,
    [mudouNome?'NOME':null,mudouTelefone?'TELEFONE':null]
     .filter(Boolean).join(','),motivo.trim(),this._agora());
   this.banco.exec('COMMIT');
  }catch(e){this.banco.exec('ROLLBACK');throw e;}
  return {corrigido:true,cadastro:this.consultarCadastroOperador({nick:n})};
 }
 _codigo(id,codigo,finalidade){
  return assinar(this.keyCodigo,'CODIGO-'+finalidade,id+':'+codigo);
 }
 _porEmail(email){
  return this.banco.prepare('SELECT id,email_iv,email_ct,email_tag FROM loop_real_contas WHERE email_hmac=?')
   .get(assinar(this.keyEmail,'EMAIL',validaEmail(email)));
 }
 async solicitarCodigo({titularId=null,email=null,finalidade}={}){
  if(!['EMAIL','SENHA'].includes(finalidade))erro('FINALIDADE_INVALIDA');
  const row=finalidade==='SENHA'?this._porEmail(email):
   this.banco.prepare('SELECT id,email_iv,email_ct,email_tag FROM loop_real_contas WHERE id=?').get(titularId);
  const resposta={solicitacaoRecebida:true,semRevelarCadastro:true};
  if(!row)return resposta;
  if(finalidade==='EMAIL'&&this.banco.prepare(
   'SELECT email_confirmado_em FROM loop_real_contas WHERE id=?'
  ).get(row.id).email_confirmado_em!==null)return resposta;
  const ts=this._agora(),id='codigo-'+randomUUID();
  const codigo=String(randomInt(0,100000000)).padStart(8,'0');
  this.banco.exec('BEGIN IMMEDIATE');
  try{
   const ultimo=this.banco.prepare([
    'SELECT criado_em FROM loop_real_codigos',
    'WHERE titular_id=? AND finalidade=? ORDER BY criado_em DESC,rowid DESC LIMIT 1'
   ].join(' ')).get(row.id,finalidade);
   const count=this.banco.prepare([
    'SELECT COUNT(*) AS n FROM loop_real_codigos',
    'WHERE titular_id=? AND finalidade=? AND criado_em>?'
   ].join(' ')).get(row.id,finalidade,ts-3600000).n;
   if((ultimo&&ts-ultimo.criado_em<ESPERA_CODIGO)||count>=3){
    this.banco.exec('COMMIT');return resposta;
   }
   this.banco.prepare([
    'INSERT INTO loop_real_codigos',
    '(id,titular_id,finalidade,codigo_hmac,estado,criado_em,expira_em)',
    "VALUES(?,?,?,?, 'RESERVADO',?,?)"
   ].join(' ')).run(id,row.id,finalidade,this._codigo(row.id,codigo,finalidade),
    ts,ts+PRAZO_CODIGO);
   this.banco.exec('COMMIT');
  }catch(e){this.banco.exec('ROLLBACK');throw e;}
  let aceito=false;
  try{
   const destino=decifrar(this.keyCipher,row.email_iv,row.email_ct,row.email_tag);
   aceito=await this.enviarEmail({para:destino,codigo,expiraEm:ts+PRAZO_CODIGO,
    finalidade})===true;
  }catch{aceito=false;}
  this.banco.prepare([
   'UPDATE loop_real_codigos SET estado=? WHERE id=? AND estado=?'
  ].join(' ')).run(aceito?'ENVIADO':'FALHOU',id,'RESERVADO');
  if(!aceito)erro('ENVIO_EMAIL_NAO_CONFIRMADO');
  return resposta;
 }
 async confirmarCodigo({titularId=null,email=null,codigo,finalidade,novaSenha}={}){
  if(!['EMAIL','SENHA'].includes(finalidade)||
     typeof codigo!=='string'||!/^[0-9]{8}$/.test(codigo))
   erro('CODIGO_INVALIDO');
  if(finalidade==='SENHA'&&!senhaValida(novaSenha))erro('SENHA_INVALIDA');
  const row=finalidade==='SENHA'?this._porEmail(email):
   this.banco.prepare('SELECT id FROM loop_real_contas WHERE id=?').get(titularId);
  if(!row)erro('CODIGO_INVALIDO');
  // Hash longo fora do lock. O codigo sera revalidado DENTRO da transacao.
  const salt=finalidade==='SENHA'?randomBytes(16).toString('hex'):null;
  const senhaHash=salt?await hashSenha(novaSenha,salt):null;
  this.banco.exec('BEGIN IMMEDIATE');
  let transacaoAberta=true;
  try{
   const atual=this.banco.prepare([
    'SELECT id,codigo_hmac,estado,tentativas,expira_em',
    'FROM loop_real_codigos WHERE titular_id=? AND finalidade=?',
    'ORDER BY criado_em DESC,rowid DESC LIMIT 1'
   ].join(' ')).get(row.id,finalidade);
   if(!atual||atual.estado!=='ENVIADO'||atual.expira_em<=this._agora()||
      atual.tentativas>=5)erro('CODIGO_INVALIDO');
   if(!igual(this._codigo(row.id,codigo,finalidade),atual.codigo_hmac)){
    this.banco.prepare([
     'UPDATE loop_real_codigos SET tentativas=tentativas+1,',
     "estado=CASE WHEN tentativas+1>=5 THEN 'BLOQUEADO'",
     "ELSE 'ENVIADO' END WHERE id=? AND estado='ENVIADO' AND tentativas<5"
    ].join(' ')).run(atual.id);
    this.banco.exec('COMMIT');transacaoAberta=false;
    erro('CODIGO_INVALIDO');
   }
   this.banco.prepare([
    "UPDATE loop_real_codigos SET estado='USADO' WHERE id=? AND estado='ENVIADO'"
   ].join(' ')).run(atual.id);
   if(finalidade==='EMAIL')this.banco.prepare([
    'UPDATE loop_real_contas SET email_confirmado_em=?',
    'WHERE id=? AND email_confirmado_em IS NULL'
   ].join(' ')).run(this._agora(),row.id);
   else{
    this.banco.prepare([
     'UPDATE loop_real_contas SET senha_salt=?,senha_hash=?,tentativas=0,bloqueado_ate=0',
     'WHERE id=?'
    ].join(' ')).run(salt,senhaHash,row.id);
    this.banco.prepare('DELETE FROM loop_real_sessoes WHERE titular_id=?').run(row.id);
   }
   this.banco.exec('COMMIT');transacaoAberta=false;
   return {confirmado:true,emailVerificado:finalidade==='EMAIL',
    sessoesRevogadas:finalidade==='SENHA',pagamentoReal:false};
  }catch(e){
   if(transacaoAberta)this.banco.exec('ROLLBACK');
   throw e;
  }
 }
}
module.exports={IdentidadeClienteLoopReal,prepararEstruturaIdentidadeReal,COOKIE};
