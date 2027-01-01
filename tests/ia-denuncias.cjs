const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const db=new PGlite();
 const adult='21111111-1111-4111-8111-111111111111',kid='22222222-2222-4222-8222-222222222222';
 try{
  await db.exec(`create role anon; create role authenticated;
   create schema auth; create table auth.users(id uuid primary key);
   insert into auth.users values ('${adult}'),('${kid}');
   create function auth.uid() returns uuid language sql stable as $$ select current_setting('app.uid')::uuid $$;
   grant usage on schema auth to authenticated;
   create table public.membros(id uuid,eh_kids boolean,papel text);
   insert into public.membros values ('${adult}',false,'adm'),('${kid}',true,'dependente');
   grant select on public.membros to authenticated;`);
  await db.exec(fs.readFileSync('supabase/IA_DENUNCIAS_31.sql','utf8'));
  const insert=id=>db.query('insert into public.suiri_ia_denuncias(usuario_id,motivo) values ($1,$2)',[id,'Resposta incorreta']);
  await db.exec(`set role authenticated;set app.uid='${adult}'`);
  await insert(adult);await assert.rejects(insert(kid));
  await assert.rejects(db.query('select * from public.suiri_ia_denuncias'));
  await db.exec(`set app.uid='${kid}'`);await assert.rejects(insert(kid));
  await db.exec('reset role; set role anon');await assert.rejects(insert(adult));
  await db.exec('reset role');
  assert.equal((await db.query('select * from public.suiri_ia_denuncias')).rows.length,1);
  console.log('Denúncias da IA • permissões verificadas em base descartável');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
