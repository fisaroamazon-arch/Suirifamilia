const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite(),uuid=()=>crypto.randomUUID(),[a,b,c,k,f,g]=Array.from({length:6},uuid);
 const q=async(sql,...args)=>(await db.query(sql,args)).rows;
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table membros(id uuid primary key,familia_id uuid,papel text,eh_kids boolean,permissoes jsonb);
 create table recados_lar(familia_id uuid,autor_id uuid,destinatario_id uuid,lido_por jsonb,criado_em timestamptz default now());
 create table missoes(familia_id uuid,criado_por uuid,atribuido_a uuid,status text,escopo text,destinatario_kids text,criado_em timestamptz default now());
 create table transacoes(familia_id uuid,membro_id uuid,tipo text,escopo text,eh_privado boolean,suiri_jornada boolean,categoria text,criado_em timestamptz default now());
 create schema cron;create function cron.schedule(text,text,text) returns int language sql as $$ select 1 $$;`);
 await db.exec(fs.readFileSync('supabase/migrations/20261228202000_push_vida.sql','utf8'));
 for(const id of [a,b,c,k]) await q("insert into membros values($1,$2,'adulto',$3,'{}')",id,id===c?g:f,id===k);
 const reg=async(user,id,lar)=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",user);await db.exec('set role authenticated');
 await q('select suiri_push_registrar($1,$2,$3,$4)',id,lar,uuid(),id.repeat(3))};
 await assert.rejects(reg(k,k,f));await assert.rejects(reg(a,b,f));await assert.rejects(reg(a,a,g));
 await reg(a,a,f);await assert.rejects(q('select * from push_vida.dispositivos'));await assert.rejects(q('select * from suiri_push_lote($1)',uuid()));
 await db.exec('reset role');
 async function batch(expected){
  const id=uuid();await q('insert into push_vida.chamadas(id) values($1)',id);
  const rows=await q('select * from suiri_push_lote($1)',id);
  assert.deepEqual(rows.map(x=>x.tipo),expected);
  await assert.rejects(q('select * from suiri_push_lote($1)',id));
  for(const r of rows)await q('select suiri_push_retorno($1,$2,false)',r.vinculo,r.ate);
 }
 await batch(['teste']);await batch([]);
 await q('insert into recados_lar values($1,$2,null,null),($3,$4,$4,null)',g,c,f,b);
 await q("insert into transacoes values($1,$2,'saida','casa',true,false,'')",f,b);
 await q("insert into missoes values($1,$2,null,'pendente','kids','todos_kids')",f,b);
 await batch([]);
 await q('insert into recados_lar values($1,$2,$3,null)',f,b,a);await batch(['mural']);await batch([]);
 await q("insert into missoes values($1,$2,$3,'pendente','casa',null)",f,b,a);await batch(['missao']);
 await q("insert into transacoes values($1,$2,'entrada','casa',false,false,'')",f,b);await batch(['caixa']);
 await q('update membros set familia_id=$1 where id=$2',g,a);
 await q('insert into recados_lar values($1,$2,null,null)',f,b);await batch([]);
 await db.close();console.log('OK push: autenticação, Kids, isolamento, bilhete único, privacidade, entrega por categoria e troca de lar');
})().catch(e=>{console.error(e.message,e.where);process.exit(1)});
