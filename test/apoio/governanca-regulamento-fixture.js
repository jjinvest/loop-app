'use strict';
const {GovernancaRegulamentoParticipacaoEnsaioSQLite,sha}=require('../../src/producao/governanca-regulamento-participacao-ensaio-sqlite');
const {HASH:hashRegulamento}=require('../../src/producao/regulamento-participacao-loop-v1');
function prepararGovernancaTeste(banco,{agora=()=>1800000000001,verificarRevisaoExterna=()=>true,criarLivro=true}={}){
 if(criarLivro)banco.exec(`CREATE TABLE IF NOT EXISTS loop_real_fin_lancamentos(id INTEGER PRIMARY KEY,origem TEXT UNIQUE,titular_id TEXT,grupo TEXT,movimento TEXT,valor_centavos INTEGER,comprovante_id TEXT,criado_em INTEGER);`);
 banco.exec(`CREATE TABLE IF NOT EXISTS loop_real_contas(id TEXT PRIMARY KEY);`);
 const governanca=new GovernancaRegulamentoParticipacaoEnsaioSQLite({banco,agora,verificarRevisaoExterna});
 const criterios=governanca.registrarCriterios({versao:'CRITERIOS-TESTE-1',criterios:{vigenciaDe:'2026-12-01',
  produtosElegiveis:[{produtoId:'produto-fixture',regra:'COMPRA_CONFIRMADA'}],
  regrasBonus:[{codigo:'BONUS_INDICACAO',condicao:'fixture de teste'}],
  divulgacaoPublicaRef:'fixture:catalogo:criterios',divulgacaoPublicaSha256:'a'.repeat(64)
 }});
 const privacidade=governanca.registrarPoliticaPrivacidade({versao:'PRIVACIDADE-TESTE-1',politica:{
  documentoSha256:'b'.repeat(64),finalidades:['COMPROVACAO_ACEITE_LOOP'],
  dadosMinimizados:['CPF_HMAC'],retencaoRef:'fixture:retencao:criterio',
  direitosTitularRef:'fixture:direitos:canal',retencao:{criterios:['ACEITES_ELETRONICOS','OBRIGACOES_CONSTITUIDAS']}
 }});
 const evidencia=governanca.registrarEvidenciaOrigem({referencia:'origem:teste:lote1',tipo:'EXTRATO_BANCARIO',natureza:'VENDA_COMERCIAL',comercialRef:'pedido:comercial:fixture',
  valorCentavos:10000,ocorridoEm:1800000000000,evidenciaSha256:'c'.repeat(64),documentoRef:'doc:extrato:teste1'});
 const revisar=(tipo,versao,alvoHash)=>governanca.registrarRevisaoExterna({tipo,versao,alvoHash,
  relatorioRef:'fixture:revisao:'+tipo.toLowerCase(),relatorioSha256:sha(tipo+versao+alvoHash),
  revisorRef:'fixture:revisor:autorizado',resultado:'APROVADO'});
 revisar('CRITERIOS_COMERCIAIS',criterios.versao,criterios.hash);
 revisar('PRIVACIDADE',privacidade.versao,privacidade.hash);
 revisar('JURIDICA_REGULAMENTO','LOOP-PARTICIPACAO-1.0-MINUTA',hashRegulamento);
 revisar('ORIGEM_RECURSOS',evidencia.referencia,evidencia.evidencia_sha256);
 return {governanca,criterios,privacidade,evidencia};
}
module.exports={prepararGovernancaTeste};
