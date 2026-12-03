'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {randomBytes}=require('node:crypto');const {DatabaseSync}=require('node:sqlite');
const {IdentidadeClienteLoopReal}=require('../src/producao/identidade-cliente-loop-sqlite');
const {validarIdentidade,criarBackupIdentidadeReal}=
 require('../src/producao/backup-identidade-real');
const DOC='Termos e política de privacidade de ensaio automatizado com finalidade técnica restrita, sem efeito comercial ou financeiro, sem pagamento, saque, benefício ou operação real.';
test('aliases de nick e titularidade entram na validação e no snapshot cifrado',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'loop-alias-backup-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const arquivo=path.join(dir,'clientes.sqlite'),backup=path.join(dir,'contas.looprealbak');
 const banco=new DatabaseSync(arquivo);t.after(()=>banco.close());
 const chaves={chaveEmail:randomBytes(32),chaveCifra:randomBytes(32),chaveCodigo:randomBytes(32)};
 const contas=new IdentidadeClienteLoopReal({banco,...chaves,
  termos:{versao:'LOOP-TERMO-ALIAS-2026',texto:DOC},
  privacidade:{versao:'LOOP-PRIVACIDADE-ALIAS-2026',texto:DOC},enviarEmail:async()=>true});
 const docs=contas.documentos();const conta=await contas.cadastrar({nome:'Pessoa Teste',nick:'Antigo',
  email:'pessoa@example.invalid',cpf:'52998224725',telefone:'11999990000',
  senha:'SenhaFicticia2026!',aceiteTermos:true,aceitePrivacidade:true,
  versaoTermos:docs.termos.versao,hashTermos:docs.termos.hash,
  versaoPrivacidade:docs.privacidade.versao,hashPrivacidade:docs.privacidade.hash});
 await contas.alterarNick({titularId:conta.titularId,novoNick:'Atual',
  senhaAtual:'SenhaFicticia2026!',cpf:'52998224725'});
 assert.equal(banco.prepare('SELECT COUNT(*) n FROM loop_real_nick_aliases').get().n,1);
 assert.equal(validarIdentidade(arquivo).integridade,'ok');
 const relatorio=await criarBackupIdentidadeReal({origem:arquivo,destino:backup,
  chaveBackup:randomBytes(32),autorizado:true});
 assert.equal(relatorio.contas,1);
 assert.equal(relatorio.backupFinanceiroConfirmado,false);
 assert.equal(fs.existsSync(backup),true);
});
