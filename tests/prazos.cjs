const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 await db.exec("create table missoes(status text, concluidos_por_array jsonb default '[]',parcial_por_array jsonb default '[]');create table pontos(xp int);insert into pontos values(0);insert into missoes(status)values('pendente')");
 await db.exec(fs.readFileSync('supabase/migrations/20261228113136_prazo_missoes.sql','utf8'));
 await db.exec("update missoes set status='concluida';update missoes set status='pendente',data_limite=current_date-2");
 for(const set of ["status='concluida'",'concluidos_por_array=\'["a"]\'','parcial_por_array=\'["b"]\'']){
  await assert.rejects(db.transaction(async tx=>{
   await tx.exec('update pontos set xp=xp+20');
   await tx.exec('update missoes set '+set);
  }),/Prazo encerrado/);
  assert.equal((await db.query('select xp from pontos')).rows[0].xp,0);
 }
 await db.exec("update missoes set data_limite=(now() at time zone 'America/Sao_Paulo')::date;update missoes set status='concluida'");
 await db.close();
 console.log('Prazos OK. Sem data, vencida, coletiva, parcial, reversão de XP e reagendamento.');
})().catch(e=>{console.error(e);process.exitCode=1});
