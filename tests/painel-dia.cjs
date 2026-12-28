const fs=require('node:fs'),assert=require('node:assert/strict'),{PGlite}=require('@electric-sql/pglite');
global.window={Suiri:{monthDate:(s,m)=>{const [y,n,d]=s.split('-').map(Number);return new Date(Date.UTC(y,n-1+m,Math.min(d,new Date(Date.UTC(y,n+m,0)).getUTCDate()))).toISOString().slice(0,10)},shiftDay:(s,n)=>new Date(Date.parse(s)+86400000*n).toISOString().slice(0,10)}};
require('../src/services/transactions.js');
const {resumo,ciclo}=require('../src/ui/painel-dia.js');
const user=crypto.randomUUID(),other=crypto.randomUUID(),kid=crypto.randomUUID();
const rows=[['2026-12-01','saida',10],['2026-12-05','entrada',200,'Salário'],['2026-12-06','saida',9.99],['2026-12-08','saida',20,'Transferência']].map(([data_transacao,tipo,valor,categoria])=>({data_transacao,tipo,valor,categoria,membro_id:user}));
const fixas=['2026-12-29','2027-01-02','2027-01-03'].map(data_vencimento=>({data_vencimento,membro_id:user,status:'pendente',total_parcelas:12,tipo_evento:'recebimento'}));
const r=resumo('2026-12-29',0,rows,[...fixas,{...fixas[0],pago:true},{...fixas[0],eh_privado:true,membro_id:other},{...fixas[0],total_parcelas:1}],user);
assert.equal(r.mes,1999);assert.equal(r.saldo,16001);assert.equal(r.gastos,999);assert.equal(r.fixas.length,2);
assert.equal(resumo('2027-03-01',31,[],[],user).inicio,'2027-02-28');
assert.equal(ciclo('2027-01-01',[{data_inicio:'2026-12-30'}],28).atual,3);
assert.equal(ciclo('2027-01-01',[],28),null);
(async()=>{
 delete global.window;
 const db=new PGlite();
 await db.exec(`create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
 create table membros(id uuid,eh_kids bool,papel text);grant usage on schema auth to authenticated;grant select on membros to authenticated;
 insert into auth.users values('${user}'),('${other}'),('${kid}');
 insert into membros values('${user}',false,'adm'),('${other}',false,'adulto'),('${kid}',true,'dependente');`);
 await db.exec(fs.readFileSync('supabase/migrations/20261228111519_painel_pessoal_notas.sql','utf8'));
 await db.exec(`set role authenticated;set app.uid='${user}';insert into suiri_notas(usuario_id,texto)values('${user}','Ideia');update suiri_notas set fixada=true;`);
 assert.equal((await db.query('select versao from suiri_notas')).rows[0].versao,2);
 for(const id of [other,kid]){
 await db.exec(`set app.uid='${id}'`);
 assert.equal((await db.query('select * from suiri_notas')).rows.length,0);
 await assert.rejects(db.query('insert into suiri_notas(usuario_id,texto)values($1,$2)',[user,'outro']),/row-level security/);
 }
 await assert.rejects(db.query('insert into suiri_notas(usuario_id,texto)values($1,$2)',[kid,'kids']),/row-level security/);
 await db.close();console.log('Painel • pagamentos, virada do ano, privacidade, ciclo e notas OK');
})().catch(e=>{console.error(e.message);process.exit(1)});
