'use strict';
process.env.NODE_ENV='test';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {GovernancaRegulamentoParticipacaoEnsaioSQLite,sha}=require('../src/producao/governanca-regulamento-participacao-ensaio-sqlite');
const {prepararGovernancaTeste}=require('./apoio/governanca-regulamento-fixture');
const {HASH:hashRegulamento}=require('../src/producao/regulamento-participacao-loop-v1');
function prepararGovernanciaFixture(banco){
 const r=prepararGovernancaTeste(banco);
 banco.prepare('INSERT INTO loop_real_indicacoes_validas_financeiro VALUES(?,?,?,?,?,?)').run('pedido:comercial:fixture','titular-00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','comprovante:pedido','pagamento:pedido','COMPRA_250');
 banco.prepare('INSERT INTO loop_real_indicacoes_validas_financeiro VALUES(?,?,?,?,?,?)').run('pedido:comercial:segundo','titular-00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','comprovante:pedido2','pagamento:pedido2','COMPRA_250');
 return r;
}
function bancoBase(){
 const banco=new DatabaseSync(':memory:');
 banco.exec(`CREATE TABLE loop_real_contas(id TEXT PRIMARY KEY);
 CREATE TABLE loop_real_indicacoes_validas_financeiro(pedido_id TEXT,indicador_id TEXT,indicado_id TEXT,comprovante_bancario_id TEXT,pagamento_id TEXT,tipo TEXT);
 CREATE TABLE loop_real_fin_lancamentos(
  id INTEGER PRIMARY KEY,origem TEXT NOT NULL UNIQUE,titular_id TEXT NOT NULL,
  grupo TEXT NOT NULL,movimento TEXT NOT NULL,valor_centavos INTEGER NOT NULL,
  comprovante_id TEXT NOT NULL,criado_em INTEGER NOT NULL);`);
 return banco;
}
test('critérios e privacidade ficam versionados; sem evidência e revisão externa a prontidão fecha',()=>{
 const banco=bancoBase();
 const g=new GovernancaRegulamentoParticipacaoEnsaioSQLite({banco});
 const c=g.registrarCriterios({versao:'CRITERIOS-X-1',criterios:{vigenciaDe:'2026-12-01',produtosElegiveis:[{produtoId:'produto-1',regra:'COMPRA_CONFIRMADA'}],
  regrasBonus:[{codigo:'BONUS_INDICACAO',condicao:'fixture'}],divulgacaoPublicaRef:'catalogo:versao1',divulgacaoPublicaSha256:'a'.repeat(64)}});
 assert.equal(g.registrarCriterios({versao:'CRITERIOS-X-1',criterios:{vigenciaDe:'2026-12-01',produtosElegiveis:[{produtoId:'produto-1',regra:'COMPRA_CONFIRMADA'}],
  regrasBonus:[{codigo:'BONUS_INDICACAO',condicao:'fixture'}],divulgacaoPublicaRef:'catalogo:versao1',divulgacaoPublicaSha256:'a'.repeat(64)}}).hash,c.hash);
 assert.throws(()=>g.registrarCriterios({versao:'CRITERIOS-X-1',criterios:{vigenciaDe:'2026-12-01',produtosElegiveis:[{produtoId:'produto-2',regra:'COMPRA_CONFIRMADA'}],
  regrasBonus:[{codigo:'BONUS_INDICACAO',condicao:'fixture'}],divulgacaoPublicaRef:'catalogo:versao1',divulgacaoPublicaSha256:'a'.repeat(64)}}),e=>e.codigo==='GOV_VERSAO_REUTILIZADA_COM_OUTRO_CONTEUDO');
 const p=g.registrarPoliticaPrivacidade({versao:'PRIVACIDADE-X-1',politica:{documentoSha256:'b'.repeat(64),
  finalidades:['COMPROVACAO_ACEITE_LOOP'],dadosMinimizados:['CPF_HMAC'],retencaoRef:'politica:retencao',
  direitosTitularRef:'politica:direitos',retencao:{criterios:['ACEITES_ELETRONICOS','OBRIGACOES_CONSTITUIDAS']}}});
 const e=g.registrarEvidenciaOrigem({referencia:'origem:sem:validacao',tipo:'LIQUIDACAO_PSP',natureza:'VENDA_COMERCIAL',comercialRef:'pedido:comercial:pendente',valorCentavos:10000,
  ocorridoEm:1800000000000,evidenciaSha256:'c'.repeat(64),documentoRef:'extrato:doc:1'});
 assert.equal(e.verificacao,'PENDENTE_EVIDENCIA_EXTERNA');
 assert.deepEqual(g.prontidao({criteriosVersao:c.versao,privacidadeVersao:p.versao}).pendencias.sort(),[
  'CRITERIOS_COMERCIAIS_SEM_VALIDACAO_EXTERNA','ORIGEM_RECURSOS_SEM_CONCILIACAO_EXTERNA',
  'PRIVACIDADE_SEM_VALIDACAO_EXTERNA','REGULAMENTO_SEM_PARECER_JURIDICO'
].sort());
 assert.throws(()=>banco.prepare('UPDATE loop_real_reg_criterios_ensaio SET hash=? WHERE versao=?').run('0'.repeat(64),c.versao),/CRITERIOS_IMUTAVEIS/);
 assert.throws(()=>banco.prepare('DELETE FROM loop_real_reg_privacidade_ensaio WHERE versao=?').run(p.versao),/PRIVACIDADE_IMUTAVEL/);
 banco.close();
});
test('prova externa é obrigatória e só bônus conciliado ganha trilha imutável de obrigação',()=>{
 const banco=bancoBase();
 const {governanca:g,criterios,privacidade,evidencia}=prepararGovernanciaFixture(banco);
 banco.prepare('INSERT INTO loop_real_contas(id) VALUES(?)').run('titular-00000000-0000-4000-8000-000000000001');
 banco.prepare('INSERT INTO loop_real_contas(id) VALUES(?)').run('titular-00000000-0000-4000-8000-000000000003');
 assert.equal(g.prontidao({criteriosVersao:criterios.versao,privacidadeVersao:privacidade.versao}).podeAceitar,true);
 banco.prepare(`INSERT INTO loop_real_fin_lancamentos
  (id,origem,titular_id,grupo,movimento,valor_centavos,comprovante_id,criado_em)
  VALUES(1,'bonus:00000000-0000-4000-8000-000000000001','titular-00000000-0000-4000-8000-000000000001','BONUS','CREDITO',7000,'doc:extrato:teste1',1800000000001),
  (2,'bonus:00000000-0000-4000-8000-000000000002','titular-00000000-0000-4000-8000-000000000003','BONUS','CREDITO',4000,'doc:extrato:teste1',1800000000002)`).run();
 const antes=banco.prepare('SELECT SUM(valor_centavos) AS saldo FROM loop_real_fin_lancamentos').get().saldo;
 const o=g.registrarObrigacaoConstituida({lancamentoId:1,evidenciaRef:evidencia.referencia,
  criteriosVersao:criterios.versao,privacidadeVersao:privacidade.versao});
 assert.equal(o.estado,'OBRIGACAO_CONSTITUIDA');assert.equal(o.valor_centavos,7000);
 assert.equal(g.registrarObrigacaoConstituida({lancamentoId:1,evidenciaRef:evidencia.referencia,
  criteriosVersao:criterios.versao,privacidadeVersao:privacidade.versao}).trilha_sha256,o.trilha_sha256);
 assert.throws(()=>g.registrarObrigacaoConstituida({lancamentoId:2,evidenciaRef:evidencia.referencia,
  criteriosVersao:criterios.versao,privacidadeVersao:privacidade.versao}),e=>e.codigo==='GOV_ORIGEM_COMERCIAL_SEM_VINCULO_VALIDADO');
 const baixa=g.registrarEvidenciaOrigem({referencia:'origem:teste:baixa',tipo:'EXTRATO_BANCARIO',natureza:'VENDA_COMERCIAL',
  comercialRef:'pedido:comercial:segundo',valorCentavos:3000,ocorridoEm:1800000000000,
  evidenciaSha256:'d'.repeat(64),documentoRef:'doc:extrato:teste1'});
 g.registrarRevisaoExterna({tipo:'ORIGEM_RECURSOS',versao:baixa.referencia,alvoHash:baixa.evidencia_sha256,
  relatorioRef:'fixture:revisao:origem-baixa',relatorioSha256:sha('origem baixa'),revisorRef:'fixture:revisor:autorizado',resultado:'APROVADO'});
 assert.throws(()=>g.registrarObrigacaoConstituida({lancamentoId:2,evidenciaRef:baixa.referencia,
  criteriosVersao:criterios.versao,privacidadeVersao:privacidade.versao}),e=>e.codigo==='GOV_EVIDENCIA_ORIGEM_SEM_COBERTURA');
 assert.throws(()=>g.registrarEvidenciaOrigem({referencia:'origem:duplicada',tipo:'EXTRATO_BANCARIO',natureza:'VENDA_COMERCIAL',
  comercialRef:'pedido:comercial:fixture',valorCentavos:10000,ocorridoEm:1800000000000,
  evidenciaSha256:evidencia.evidencia_sha256,documentoRef:'doc:extrato:teste1'}));
 assert.equal(banco.prepare('SELECT SUM(valor_centavos) AS saldo FROM loop_real_fin_lancamentos').get().saldo,antes);
 assert.equal(g.obrigacoes().length,1);
 assert.deepEqual(g.verificar(),{criterios:1,politicasPrivacidade:1,evidencias:2,revisoesExternas:5,obrigacoes:1,aceitesImutaveis:true,financeiroReal:false});
 assert.ok(g.prontidao({criteriosVersao:criterios.versao,privacidadeVersao:privacidade.versao}).pendencias.includes('BONUS_EXISTENTES_SEM_REGISTRO_DE_OBRIGACAO'));
 assert.throws(()=>banco.prepare('UPDATE loop_real_reg_obrigacoes_ensaio SET valor_centavos=1 WHERE lancamento_id=1').run(),/OBRIGACAO_IMUTAVEL/);
 banco.close();
});
test('recusa relatório externo sem verificador e não aceita revisão jurídica de hash diferente',()=>{
 const banco=bancoBase();
 const g=new GovernancaRegulamentoParticipacaoEnsaioSQLite({banco,verificarRevisaoExterna:()=>false});
 assert.throws(()=>g.registrarRevisaoExterna({tipo:'JURIDICA_REGULAMENTO',versao:'LOOP-PARTICIPACAO-1.0-MINUTA',
  alvoHash:hashRegulamento,relatorioRef:'parecer:externo:1',relatorioSha256:sha('parecer'),
  revisorRef:'advogado:registro:1',resultado:'APROVADO'}),e=>e.codigo==='GOV_REVISAO_EXTERNA_NAO_VERIFICADA');
 banco.close();
});
