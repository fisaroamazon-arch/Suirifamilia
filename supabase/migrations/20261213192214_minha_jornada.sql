-- Nenhum dado profissional entra no perfil, ranking ou histórico de missões do lar.
create schema jornada;
revoke all on schema jornada from public, anon, authenticated;
alter default privileges in schema jornada revoke execute on functions from public;
create function jornada.hoje() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'America/Sao_Paulo')::date
$$;
create function jornada.segunda(d date) returns date language sql immutable set search_path='' as $$
 select d-(extract(isodow from d)::int-1)
$$;
create function jornada.adulto(m public.membros) returns boolean language sql immutable set search_path='' as $$
 select not coalesce(m.eh_kids,false) and coalesce(m.papel,'dependente') not in ('dependente','kids')
$$;
create function jornada.segredo(nome text) returns text language sql stable set search_path='' as $$
 select decrypted_secret from vault.decrypted_secrets where name='jornada_'||nome
$$;
do $$ begin
 if jornada.segredo('cofre') is null then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'jornada_cofre');
 end if;
 if jornada.segredo('rotina') is null then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'jornada_rotina');
 end if;
end $$;

create table jornada.limite(
 identificador text, janela timestamptz, tentativas int not null, primary key(identificador,janela)
);
create function jornada.permitir(k text,n int) returns boolean language plpgsql set search_path='' as $$
declare tent int;
begin
 insert into jornada.limite values(k,date_trunc('minute',now()),1)
 on conflict(identificador,janela) do update set tentativas=jornada.limite.tentativas+1
 returning tentativas into tent;
 return tent<=n;
end $$;

create table jornada.vinculo(
 id uuid primary key default gen_random_uuid(), usuario uuid not null, membro uuid not null, lar uuid not null,
 estado text not null check(estado in ('pendente','ativo','revogar')), origem uuid, empresa text,
 pedido text unique, cnpj text, destino text, desafio text, chave bytea not null,
 expira timestamptz not null, ate_revogar timestamptz, gerado timestamptz, desde timestamptz, ultima timestamptz,
 campos text[], proxima timestamptz not null default now(), falhas int not null default 0,
 reserva uuid, bloqueio timestamptz, check (usuario=membro)
);
create unique index jornada_unica on jornada.vinculo(usuario) where estado<>'revogar';
create unique index jornada_origem on jornada.vinculo(origem) where estado='ativo';
create index jornada_proxima on jornada.vinculo(proxima);
create table jornada.dados(
 vinculo uuid not null references jornada.vinculo on delete cascade,
 titular uuid not null, origem uuid not null, tipo text not null, id text not null, dia date not null, valor jsonb not null,
 primary key(titular,origem,tipo,id)
);
create index jornada_dia on jornada.dados(vinculo,tipo,dia);
create table jornada.mensal(
 vinculo uuid references jornada.vinculo on delete cascade, titular uuid, origem uuid, mes date,
 tarefas int, partes int, segundos bigint, xp bigint, primary key(titular,origem,mes)
);
create table jornada.preferencia(
 lar uuid not null, membro uuid not null, casa date, trabalho date, semanal boolean default false,
 folga boolean default false, hora time default '09:00', silencio_de time default '22:00', silencio_ate time default '08:00',
 lazer text[] default array['casa','livre','familia','descanso'], primary key(lar,membro)
);
create table jornada.destaque(lar uuid, inicio date, primary key(lar,inicio));
create table jornada.recibo(lar uuid, membro uuid, dia date, tipo text, primary key(lar,membro,dia,tipo));
create table jornada.obrigado(lar uuid, inicio date, autor uuid, destino uuid, primary key(lar,inicio,autor,destino));
create table jornada.casa(
 lar uuid, membro uuid, tarefa uuid, execucao int, fim timestamptz not null, titulo text, categoria text,
 primary key(lar,membro,tarefa,execucao)
);
create index jornada_fim on jornada.casa(lar,fim);
create index jornada_tarefa on jornada.casa(tarefa,execucao);

-- No v7 cada confirmação tem effect_key por ator e ocorrência. O reset preserva a ocorrência
-- anterior. Reabrir desfaz só a participação correspondente. Reenviar não soma outra execução.
create function jornada.feita(m public.missoes,u uuid) returns boolean language sql immutable set search_path='' as $$
 select coalesce(m.escopo,'casa') not in ('empresa','profissional') and
 coalesce(m.status,'') not in ('cancelada','cancelado','falhou') and
 not coalesce(m.parcial_por_array ? u::text,false)
 and (coalesce(m.concluidos_por_array ? u::text,false) or
   (m.status='concluida' and m.concluido_por=u and coalesce(m.concluidos_por_array,'[]')='[]'))
$$;
insert into jornada.casa
 select o.familia_id,o.membro_id,m.id,(o.result#>>'{mission,suiri_ocorrencia}')::int,
 coalesce((o.result#>>'{mission,concluido_em}')::timestamptz,o.criado_em),o.result#>>'{mission,titulo}',o.result#>>'{mission,categoria}'
 from public.suiri_operacoes_v7 o
 join public.missoes m on m.id::text=o.result#>>'{mission,id}' and m.familia_id=o.familia_id
 join public.membros p on p.id=o.membro_id and p.familia_id=o.familia_id
 where o.kind='mission' and o.effect_key like 'mission:%:complete'
 and coalesce(o.result->>'resultado_missao','complete')='complete'
 and o.criado_em >= ((jornada.hoje()-89)::timestamp at time zone 'America/Sao_Paulo')
 and o.result#>>'{mission,suiri_ocorrencia}' is not null
 and ((o.result#>>'{mission,suiri_ocorrencia}')::int<m.suiri_ocorrencia or jornada.feita(m,o.membro_id))
 on conflict do nothing;

create function jornada.tarefa() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  delete from jornada.casa where tarefa=old.id and execucao=old.suiri_ocorrencia;
  return old;
 end if;
 if new.familia_id is distinct from old.familia_id then
  delete from jornada.casa where tarefa=old.id; return new;
 end if;
 if new.suiri_ocorrencia<>old.suiri_ocorrencia then return new; end if;
 delete from jornada.casa c where tarefa=new.id and execucao=new.suiri_ocorrencia and not coalesce(jornada.feita(new,c.membro),false);
 if new.concluido_em is not null and jornada.feita(new,new.concluido_por) and exists(
  select 1 from public.membros p where p.id=new.concluido_por and p.familia_id=new.familia_id
  and (p.id=auth.uid() or not jornada.adulto(p) or auth.uid() is null)) then
  insert into jornada.casa values(new.familia_id,new.concluido_por,new.id,new.suiri_ocorrencia,new.concluido_em,new.titulo,new.categoria)
  on conflict(lar,membro,tarefa,execucao) do update set fim=excluded.fim,titulo=excluded.titulo,categoria=excluded.categoria;
 end if;
 return new;
end $$;
create trigger jornada_tarefa after update or delete on public.missoes for each row execute function jornada.tarefa();

-- Os dados de trabalho expiram e a autorização é reavaliada a cada consulta.
create view jornada.confirmadas with(security_invoker=true) as
 select h.* from jornada.casa h where exists(select 1 from public.suiri_operacoes_v7 o
 where o.familia_id=h.lar and o.membro_id=h.membro and o.kind='mission'
 and o.effect_key='mission:'||h.tarefa||':'||h.membro||':'||h.execucao||':complete'
 and coalesce(o.result->>'resultado_missao','complete')='complete');
create function jornada.valido(v jornada.vinculo) returns boolean language sql stable set search_path='' as $$
 select v.estado='ativo' and v.falhas=0 and v.ultima>now()-interval '25 minutes'
 and v.gerado>now()-interval '25 minutes'
$$;
create function jornada.cartoes(f uuid,s date) returns setof jsonb language sql stable set search_path='' as $$
 with visiveis as (
  select m.id,m.nome,m.avatar_url, c.q, d.valor w
  from public.membros m join jornada.preferencia p on (p.lar,p.membro)=(m.familia_id,m.id)
  left join lateral (
   select nullif(count(*),0) q from jornada.confirmadas h where h.lar=f and h.membro=m.id
   and h.fim >= (greatest(s,jornada.hoje()-89)::timestamp at time zone 'America/Sao_Paulo')
   and h.fim < ((s+7)::timestamp at time zone 'America/Sao_Paulo') and s>=p.casa
   and coalesce(m.permissoes->>'missoes','true')<>'false'
  ) c on true
  left join jornada.vinculo v on v.membro=m.id and v.lar=f and jornada.valido(v)
   and jornada.adulto(m) and 'contribuicoes'=any(v.campos) and s>=p.trabalho
   and v.gerado>=((s+7)::timestamp at time zone 'America/Sao_Paulo')
  left join jornada.dados d on d.vinculo=v.id and d.titular=m.id and d.origem=v.origem and d.tipo='semana'
   and d.dia=s and d.dia+6>=jornada.hoje()-89
  where m.familia_id=f and s=jornada.segunda(s) and s<jornada.segunda(jornada.hoje()) and s+6>=jornada.hoje()-89
   and coalesce(m.permissoes->>'familia','true')<>'false'
 )
 select jsonb_strip_nulls(jsonb_build_object('membro',id,'nome',nome,'avatar',avatar_url,
  'inicio',s,'fim',s+6,'casa',q,'segundos_trabalhados',w->'segundos_trabalhados',
  'missoes_concluidas',nullif((w->>'missoes_concluidas')::int,0),
  'parcial',case when w->>'segundos_trabalhados' is not null or (w->>'missoes_concluidas')::int>0 then w->'parcial' end))
 from visiveis where q is not null or w->>'segundos_trabalhados' is not null or (w->>'missoes_concluidas')::int>0
 order by lower(translate(nome,'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç','AAAAEEIOOOUCaaaaeeiooouc')),id
$$;
-- A carteira soma transacoes em centavos. Não há escrita em membros.saldo_carteira.
alter table public.agenda_financeira add column suiri_jornada boolean not null default false;
alter table public.transacoes add column suiri_jornada boolean not null default false;
do $$
declare t text; def text; alvo text:='t.familia_id=owner.familia_id';
begin
 foreach t in array array['agenda_financeira','transacoes'] loop
  execute format('create policy jornada_privada on public.%I as restrictive for select to authenticated
    using (not suiri_jornada or membro_id=(select auth.uid()))',t);
  execute format('create policy jornada_nova on public.%I as restrictive for insert to authenticated with check(not suiri_jornada)',t);
  execute format('create policy jornada_edicao on public.%I as restrictive for update to authenticated using(not suiri_jornada) with check(not suiri_jornada)',t);
  execute format('create policy jornada_exclusao on public.%I as restrictive for delete to authenticated using(not suiri_jornada)',t);
 end loop;
 -- O extrato legado mascara a descrição, mas retorna o valor. Retirar a linha inteira para terceiros.
 def:=pg_get_functiondef('public.suiri_extrato_v7(date,date,date,uuid)'::regprocedure);
 if strpos(def,alvo)=0 then raise exception 'Revisar versão do extrato'; end if;
 execute replace(replace(def,alvo,alvo||' and (not t.suiri_jornada or t.membro_id=owner.id)'),
  '''id'',t.id,','''suiri_jornada'',t.suiri_jornada,''id'',t.id,');
end $$;
-- Impede baixa pelo RPC antigo, inclusive em clientes desatualizados.
create function jornada.proteger_conta() returns trigger language plpgsql set search_path='' as $$
begin
 if old.suiri_jornada and auth.uid() is not null and new.pago is distinct from old.pago then
  raise exception 'Confirme na Minha Jornada';
 end if;
 return new;
end $$;
create trigger jornada_conta before update on public.agenda_financeira for each row execute function jornada.proteger_conta();

-- A identidade contábil sobrevive à reconexão, sem guardar a chave de acesso.
create table jornada.livro(
 lar uuid not null, membro uuid not null, item text primary key, lancamento uuid unique, manual boolean default false,
 excluido boolean default false, confirmado boolean default false
);
create index jornada_livro_pessoa on jornada.livro(lar,membro);
create table jornada.previsao(
 vinculo uuid references jornada.vinculo on delete cascade, item text primary key,
 identificador text not null, dados jsonb not null, agenda uuid unique, sugestao uuid, existente uuid, escolha text, revisao boolean not null default false
);
create index jornada_prev_vinc on jornada.previsao(vinculo);
create function jornada.retirar_previsao() returns trigger language plpgsql set search_path='' as $$
begin
 delete from public.agenda_financeira where id=old.agenda and suiri_jornada;
 return old;
end $$;
create trigger jornada_retirar after delete on jornada.previsao for each row execute function jornada.retirar_previsao();

create function jornada.financeiro(v jornada.vinculo,itens jsonb) returns void language plpgsql set search_path='' as $$
declare
 x jsonb; k text; p jornada.previsao; l jornada.livro; sugest uuid; existe uuid; valor_item numeric;
 dia date; v_tipo text; v_categoria text; v_pago boolean; decisao text; ag uuid; tid uuid; grupo text;
begin
 perform pg_advisory_xact_lock(hashtext(v.lar::text),hashtext('suiri:v7:finance'));
 if itens is null or not exists(select 1 from public.membros m where m.id=v.usuario and m.familia_id=v.lar
    and coalesce(m.permissoes->>'gastos','true')<>'false') then
  delete from jornada.previsao where vinculo=v.id; return;
 end if;
 -- Uma ausência no retrato completo dentro da janela pode ser um estorno.
 -- Lançamentos manuais, confirmados pela pessoa ou anteriores à janela são preservados.
 for p in select * from jornada.previsao a where a.vinculo=v.id and not exists(
  select 1 from jsonb_array_elements(itens) i where i->>'id'=a.identificador) loop
  if (p.dados->>'data')::date >= (v.desde at time zone 'America/Sao_Paulo')::date
   and not exists (select 1 from jsonb_array_elements(itens) i where (i->>'revisar')::boolean)
   and (p.dados->>'pago')::boolean and p.dados->>'tipo'<>'fixa' then
   delete from public.transacoes t using jornada.livro b where t.id=b.lancamento and t.suiri_jornada
    and b.item=p.item and not b.manual and not b.confirmado and b.membro=v.membro and b.lar=v.lar;
   update jornada.livro set lancamento=null where item=p.item and not manual and not confirmado;
  end if;
  delete from jornada.previsao where item=p.item;
 end loop;
 for x in select value from jsonb_array_elements(itens) loop
  k:=encode(sha256(convert_to(concat_ws('/',v.lar,v.membro,v.origem,x->>'id'),'utf8')),'hex');
  dia:=(x->>'data')::date; valor_item:=(x->>'centavos')::bigint/100.0;
  v_tipo:=case when x->>'tipo' in ('vale','consumo') then 'saida' else 'entrada' end;
  select * into p from jornada.previsao where item=k;
  select * into l from jornada.livro where item=k;
  -- A associação acompanha a folha que substitui a competência da renda fixa.
  select a.id into sugest from public.agenda_financeira a where not a.suiri_jornada and a.familia_id=v.lar and a.membro_id=v.membro
   and a.tipo_evento='recebimento' and v_tipo='entrada' and not coalesce(a.pago,false) and (a.valor=valor_item or (x->>'tipo'='folha' and lower(a.categoria) in ('salário','salario','renda fixa')))
   and date_trunc('month',a.data_vencimento)=date_trunc('month',dia) order by abs(a.data_vencimento-dia),a.id limit 1;
  select t.id into existe from public.transacoes t where t.familia_id=v.lar and t.membro_id=v.membro
    and not t.suiri_jornada and t.tipo=v_tipo and t.valor=valor_item and t.data_transacao in (dia,(x->>'origem')::date)
    and lower(t.categoria) not in ('transferência','transferencia')
    and not exists(select 1 from jornada.livro b where b.lancamento=t.id) order by t.id limit 1;
  decisao:=case when p.dados->>'centavos'=x->>'centavos' and p.sugestao is not distinct from sugest
    and p.existente is not distinct from existe then p.escolha end;
  if l.lancamento is not null then sugest:=null;existe:=null; end if;
  insert into jornada.previsao as a(vinculo,item,identificador,dados,sugestao,existente,escolha,revisao)
   values(v.id,k,x->>'id',x,sugest,existe,decisao,
    coalesce((x->>'revisar')::boolean,false) or ((sugest is not null or existe is not null) and decisao is null)
    or (coalesce(l.manual,false) and not exists(select 1 from public.transacoes t where t.id=l.lancamento and t.valor=valor_item)))
   on conflict(item) do update set dados=x,vinculo=v.id,sugestao=sugest,existente=existe,escolha=decisao,revisao=excluded.revisao;
 end loop;
 -- Nenhuma baixa parcial se faltar a conciliação de um dos descontos ou do bruto.
 for p in select * from jornada.previsao where vinculo=v.id loop
  x:=p.dados; k:=p.item; grupo:=x->>'grupo';
  select * into l from jornada.livro where item=k;
  if l.excluido or p.revisao or exists(select 1 from jornada.previsao a where a.vinculo=v.id
    and a.dados->>'grupo'=grupo and a.revisao) then
   delete from public.agenda_financeira where id=p.agenda and suiri_jornada;
   update jornada.previsao set agenda=null where item=k;continue;
  end if;
  v_pago:=(x->>'pago')::boolean or coalesce(l.confirmado,false);
  dia:=(x->>'data')::date; valor_item:=(x->>'centavos')::bigint/100.0;
  v_tipo:=case when x->>'tipo' in ('vale','consumo') then 'saida' else 'entrada' end;
  v_categoria:=case x->>'tipo' when 'consumo' then 'Consumo' when 'vale' then 'Vale' else 'Salário' end;
  if valor_item<=0 then continue;end if;
  if v_pago and not coalesce(l.manual,false) then
   tid:=coalesce(l.lancamento,gen_random_uuid());
   insert into public.transacoes as t(id,familia_id,membro_id,tipo,escopo,descricao,categoria,valor,data_transacao,eh_privado,suiri_jornada)
    values(tid,v.lar,v.membro,v_tipo,'pessoal',v_categoria,v_categoria,valor_item,dia,true,true)
    on conflict(id) do update set valor=excluded.valor,data_transacao=excluded.data_transacao
    where t.suiri_jornada and t.membro_id=v.membro and t.familia_id=v.lar
      and (t.valor,t.data_transacao) is distinct from (excluded.valor,excluded.data_transacao);
   insert into jornada.livro(lar,membro,item,lancamento) values(v.lar,v.membro,k,tid)
    on conflict(item) do update set lancamento=tid;
  elsif not v_pago and l.lancamento is not null and not l.manual then
   delete from public.transacoes where id=l.lancamento and suiri_jornada;
   update jornada.livro set lancamento=null where item=k;
  end if;
  if p.escolha in ('associar','substituir') and p.sugestao is not null then
   if v_pago or p.escolha='substituir' then
    if p.escolha='substituir' then
     delete from public.agenda_financeira where id=p.sugestao and membro_id=v.membro and familia_id=v.lar and not coalesce(pago,false);
    else
     update public.agenda_financeira set pago=true,status='liquidado' where id=p.sugestao and membro_id=v.membro and familia_id=v.lar;
    end if;
   end if;
   if p.escolha='associar' then continue; end if;
  end if;
  if l.manual then v_pago:=true;end if;
  ag:=coalesce(p.agenda,gen_random_uuid());
  insert into public.agenda_financeira as a(id,familia_id,membro_id,criado_por,escopo,eh_privado,descricao,categoria,
    data_vencimento,valor,tipo_evento,pago,status,suiri_jornada)
   values(ag,v.lar,v.membro,v.membro,'pessoal',true,v_categoria,v_categoria,dia,valor_item,
   case when v_tipo='saida' then 'conta_pagar' else 'recebimento' end,v_pago,case when v_pago then 'liquidado' else 'pendente' end,true)
   on conflict(id) do update set data_vencimento=excluded.data_vencimento,valor=excluded.valor,pago=excluded.pago,status=excluded.status
    where a.suiri_jornada and (a.data_vencimento,a.valor,a.pago) is distinct from (excluded.data_vencimento,excluded.valor,excluded.pago);
  update jornada.previsao set agenda=ag where item=k and agenda is distinct from ag;
 end loop;
end $$;
create function jornada.limpar(id_v uuid,revogar boolean) returns void language plpgsql set search_path='' as $$
declare v jornada.vinculo;
begin
 select * into v from jornada.vinculo where id=id_v for update;
 if not found or v.estado='revogar' then return;end if;
 delete from jornada.dados where vinculo=v.id;
 delete from jornada.mensal where vinculo=v.id;
 delete from jornada.previsao where vinculo=v.id;
 update jornada.preferencia set trabalho=null,folga=false where membro=v.membro and lar=v.lar;
 if revogar then
  -- Mantém só a credencial cifrada durante a tentativa. Repetir depois da janela
  -- fecha a corrida com uma autorização que já passou pela segunda conferência.
  update jornada.vinculo set estado='revogar',pedido=null,desafio=null,destino=null,cnpj=null,campos=null,
   empresa=null,origem=null,reserva=null,bloqueio=null,gerado=null,desde=null,ultima=null,falhas=0,proxima=now(),
   ate_revogar=case when v.estado='pendente' then greatest(now(),v.expira)+interval '1 minute' else now() end where id=v.id;
 else delete from jornada.vinculo where id=v.id; end if;
end $$;
create function jornada.saida() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (old.familia_id,old.id,jornada.adulto(old)) is distinct from (new.familia_id,new.id,jornada.adulto(new)) then
  perform jornada.limpar(v.id,true) from jornada.vinculo v where v.membro=old.id and v.lar=old.familia_id;
  delete from jornada.preferencia where membro=old.id and lar=old.familia_id;
  delete from jornada.obrigado where lar=old.familia_id and old.id in (autor,destino);
  delete from jornada.recibo where membro=old.id and lar=old.familia_id;
  delete from jornada.casa where membro=old.id and lar=old.familia_id;
 end if;
 if tg_op='DELETE' then
  delete from jornada.livro where membro=old.id;
  return old;
 end if;
 return new;
end $$;
create trigger jornada_saida before delete or update of id,familia_id,papel,eh_kids on public.membros
 for each row execute function jornada.saida();

create function jornada.reter() returns void language plpgsql set search_path='' as $$
declare corte date:=jornada.hoje()-89;
begin
 delete from jornada.casa where fim < (corte::timestamp at time zone 'America/Sao_Paulo');
 delete from jornada.recibo where dia<corte-6;
 delete from jornada.destaque where inicio<corte-6;
 delete from jornada.obrigado where inicio<corte-6;
 delete from jornada.limite where janela<now()-interval '20 minutes';
 delete from jornada.previsao where (dados->>'data')::date<corte;
 -- Somente totais, nunca texto, folha, ponto semanal ou valores monetários.
 with retirados as (delete from jornada.dados d where
  case d.tipo when 'semana' then d.dia+6<corte when 'folga' then d.dia<jornada.hoje() else d.dia<corte end returning *)
 insert into jornada.mensal as a
 select r.vinculo,r.titular,r.origem,date_trunc('month',r.dia)::date,
 count(*) filter(where tipo='missao'),sum(coalesce(jsonb_array_length(valor->'subtarefas'),0)),
 sum((valor->>'segundos')::bigint) filter(where tipo='dia'),sum((valor->>'xp_centesimos')::bigint) filter(where tipo='dia')
 from retirados r join jornada.vinculo v on r.vinculo=v.id
 where 'estatisticas'=any(v.campos) and tipo in ('dia','missao')
 group by 1,2,3,4
 on conflict(titular,origem,mes) do update set tarefas=a.tarefas+excluded.tarefas,partes=a.partes+excluded.partes,
 segundos=coalesce(a.segundos,0)+coalesce(excluded.segundos,0),xp=coalesce(a.xp,0)+coalesce(excluded.xp,0);
end $$;

create function jornada.importar(v jornada.vinculo,r jsonb) returns void language plpgsql set search_path='' as $$
declare ger timestamptz:=(r->>'gerado_em')::timestamptz; orig uuid:=(r->>'origem')::uuid;
 autorizados text[]:=array(select jsonb_array_elements_text(r->'campos')); inicio timestamptz:=(r->>'desde')::timestamptz;
begin
 if v.gerado is not null and ger<=v.gerado then
  update jornada.vinculo set reserva=null,bloqueio=null,proxima=now()+interval '1 minute' where id=v.id;return;
 end if;
 if ger is null or orig is null or inicio is null or r->>'estado'<>'vinculado' or r->>'versao'<>'1'
    or ger>now()+interval '1 minute' or ger<now()-interval '10 minutes'
    or (r->>'hoje')::date<>jornada.hoje() or (v.origem is not null and orig<>v.origem)
    or (v.campos is not null and not autorizados<@v.campos) then raise exception 'Retrato inválido'; end if;
 if not exists(select 1 from public.membros m where m.id=v.usuario and m.familia_id=v.lar and jornada.adulto(m)
   and m.id=v.membro) then perform jornada.limpar(v.id,true);return;end if;
 perform jornada.reter();
 update jornada.vinculo set estado='ativo',pedido=null,destino=null,desafio=null,cnpj=null,reserva=null,bloqueio=null,
  origem=orig,empresa=left(r->>'empresa',120),campos=autorizados,desde=inicio,gerado=ger,ultima=now(),falhas=0,
  proxima=now()+interval '15 minutes' where id=v.id returning * into v;
 if not ('contribuicoes'=any(autorizados)) then
  update jornada.preferencia set trabalho=null where membro=v.usuario and lar=v.lar;
 end if;
 if not ('folgas'=any(autorizados)) then update jornada.preferencia set folga=false where membro=v.usuario and lar=v.lar; end if;
 if not ('estatisticas'=any(autorizados)) then delete from jornada.mensal where vinculo=v.id;
 else
  update jornada.mensal set xp=case when 'xp'=any(autorizados) then xp end,
   segundos=case when 'tempo'=any(autorizados) then segundos end,
   tarefas=case when 'missoes'=any(autorizados) then tarefas else 0 end,partes=case when 'missoes'=any(autorizados) then partes else 0 end
   where vinculo=v.id;
 end if;
 delete from jornada.dados where vinculo=v.id;
 insert into jornada.dados(vinculo,titular,origem,tipo,id,dia,valor)
 select v.id,v.membro,orig,t.tipo,t.id,t.dia,t.valor from jsonb_to_recordset(r->'linhas') t(tipo text,id text,dia date,valor jsonb)
 where case t.tipo when 'semana' then 'contribuicoes'=any(autorizados) and t.dia+6>=greatest(jornada.hoje()-89,(inicio at time zone 'America/Sao_Paulo')::date)
  and t.dia<=jornada.hoje() and t.dia=jornada.segunda(t.dia)
 when 'folga' then 'folgas'=any(autorizados) and t.dia between jornada.hoje() and jornada.hoje()+30
 else t.dia between greatest(jornada.hoje()-89,(inicio at time zone 'America/Sao_Paulo')::date) and jornada.hoje()
 and ((t.tipo='dia' and autorizados&&array['xp','tempo']) or (t.tipo='missao' and 'missoes'=any(autorizados))) end;
 perform jornada.financeiro(v,case when 'financeiro'=any(autorizados) then r->'itens' end);
end $$;

create function jornada.destacar(f uuid) returns void language plpgsql set search_path='' as $$
declare s date:=jornada.segunda(jornada.hoje())-7;
begin
 if exists(select from jornada.destaque where lar=f and inicio=s) then return;end if;
 if exists(select 1 from jornada.preferencia p join jornada.vinculo v on v.lar=f and v.membro=p.membro
   where p.lar=f and p.trabalho<=s and v.estado='ativo' and
   (not jornada.valido(v) or v.gerado<((s+7)::timestamp at time zone 'America/Sao_Paulo'))) then return;end if;
 if exists(select from jornada.cartoes(f,s)) then insert into jornada.destaque values(f,s) on conflict do nothing;end if;
end $$;

create function jornada.aviso(f uuid,u uuid,tipo_aviso text) returns boolean language plpgsql set search_path='' as $$
declare p jornada.preferencia; h time:=(now() at time zone 'America/Sao_Paulo')::time; d date:=jornada.hoje();
begin
 select * into p from jornada.preferencia where lar=f and membro=u;
 if not found or h<p.hora or (case when p.silencio_de>p.silencio_ate then h>=p.silencio_de or h<p.silencio_ate
 else h>=p.silencio_de and h<p.silencio_ate end) then return false;end if;
 if tipo_aviso='semana' and p.semanal then
  d:=jornada.segunda(d)-7;
  if not exists(select from jornada.destaque where lar=f and inicio=d)
   or not exists(select from jornada.cartoes(f,d)) or exists(select from jornada.recibo where lar=f and membro=u and dia=d and tipo='leitura')
   then return false;end if;
 elsif tipo_aviso='folga' and p.folga then
  if not exists(select 1 from jornada.vinculo v join jornada.dados a on a.vinculo=v.id
   where v.membro=u and v.lar=f and jornada.valido(v) and v.gerado>=d::timestamp at time zone 'America/Sao_Paulo'
    and a.tipo='folga' and a.dia=d) then return false;end if;
 else return false;end if;
 insert into jornada.recibo values(f,u,d,tipo_aviso) on conflict do nothing;
 return found;
end $$;

create function jornada.minha(v jornada.vinculo,m public.membros) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
 'nome',m.nome,'avatar',m.avatar_url,'lar',(select nome_familia from public.familias where id=m.familia_id),
 'hoje',jornada.hoje(),'xp_casa',m.xp_total,'empresa',v.empresa,'campos',v.campos,
 'estado',coalesce(v.estado,'livre'),'ultima',v.ultima,'atual',coalesce(jornada.valido(v),false),
 'expira',case when v.estado='pendente' then v.expira end,
 'preferencia',(select to_jsonb(p)-'membro'-'lar' from jornada.preferencia p where p.lar=m.familia_id and p.membro=m.id),
 'casa',coalesce((select jsonb_agg(jsonb_build_object('titulo',c.titulo,'categoria',c.categoria,'fim',c.fim,
 'dia',(c.fim at time zone 'America/Sao_Paulo')::date) order by c.fim desc)
 from jornada.confirmadas c where c.lar=m.familia_id and c.membro=m.id and c.fim>=((jornada.hoje()-89)::timestamp at time zone 'America/Sao_Paulo')),'[]'),
 'dados',coalesce((select jsonb_agg(jsonb_build_object('tipo',a.tipo,'dia',a.dia,'valor',a.valor) order by a.dia desc)
 from jornada.dados a where a.vinculo=v.id and a.titular=m.id and a.dia+case when tipo='semana' then 6 else 0 end>=jornada.hoje()-89
 and (tipo<>'folga' or jornada.valido(v) and a.dia>=jornada.hoje() and v.gerado>=jornada.hoje()::timestamp at time zone 'America/Sao_Paulo')),'[]'),
 'meses',coalesce((select jsonb_agg(to_jsonb(a)-'titular'-'vinculo'-'origem' order by a.mes desc) from jornada.mensal a where a.vinculo=v.id),'[]'),
 'financeiro',coalesce((select jsonb_agg(a.dados||jsonb_build_object('item',a.item,'revisao',a.revisao,
 'agenda_manual',a.sugestao is not null,'extrato_manual',a.existente is not null,'efetivo',b.lancamento is not null) order by a.dados->>'data')
 from jornada.previsao a left join jornada.livro b on b.item=a.item where a.vinculo=v.id and not coalesce(b.excluido,false)
 and coalesce(m.permissoes->>'gastos','true')<>'false'),'[]'),
 'historico',coalesce((select jsonb_agg(jsonb_build_object('item',b.item,'valor',t.valor,'tipo',t.tipo,'data',t.data_transacao) order by t.data_transacao desc)
 from jornada.livro b join public.transacoes t on t.id=b.lancamento and t.membro_id=m.id where b.lar=m.familia_id and b.membro=m.id
 and not b.manual and t.suiri_jornada and coalesce(m.permissoes->>'gastos','true')<>'false'),'[]'),
 'agradecimentos',coalesce((select jsonb_agg(jsonb_build_object('nome',p.nome,'inicio',o.inicio)) from jornada.obrigado o
 join public.membros p on p.id=o.autor and p.familia_id=o.lar where o.destino=m.id and o.lar=m.familia_id),'[]'))
$$;
create function jornada.pessoal(acao text,u uuid,a jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 m public.membros; titular public.membros; v jornada.vinculo; pref jornada.preferencia; f uuid; alvo uuid;
 seg date:=jornada.segunda(jornada.hoje()); s date; previa date; compartilhar date; escolha text;
 visivel boolean; r jsonb; p jornada.previsao; itens jsonb; k text; t uuid;
begin
 select * into titular from public.membros where id=u for share;
 f:=titular.familia_id;
 if f is null or f is distinct from (a->>'lar')::uuid or not exists(select 1 from public.familias where id=f)
   or not exists(select 1 from auth.sessions where user_id=u and id=(a->>'sessao')::uuid and (not_after is null or not_after>now()))
   then raise insufficient_privilege;end if;
 select * into m from public.membros where id=(a->>'perfil')::uuid and familia_id=f;
 if not found or (m.id<>u and (jornada.adulto(m) or not jornada.adulto(titular))) then raise insufficient_privilege;end if;
 if acao in ('coletiva','agradecer','aviso','destaque','preferencias','criancas') and
  (titular.permissoes->>'familia'='false' or m.permissoes->>'familia'='false') then raise insufficient_privilege;end if;
 if acao in ('coletiva','agradecer','destaque') then
  s:=coalesce((a->>'inicio')::date,seg-7);
  if s<>jornada.segunda(s) or s>=seg or s+6<jornada.hoje()-89 then raise exception 'Semana indisponível';end if;
  perform jornada.destacar(f);
  if acao='destaque' then
   return jsonb_build_object('mostrar',exists(select from jornada.destaque where lar=f and inicio=seg-7)
     and exists(select from jornada.cartoes(f,seg-7)) and not exists(
      select from jornada.recibo where membro=m.id and lar=f and dia=seg-7 and tipo='leitura'));
  end if;
  if acao='agradecer' then
   alvo:=(a->>'destino')::uuid;
   if alvo=m.id or a->>'confirmar' is distinct from 'true' or not exists(
    select from jornada.cartoes(f,s) c where c->>'membro'=alvo::text) then raise insufficient_privilege;end if;
   insert into jornada.obrigado values(f,s,m.id,alvo) on conflict do nothing;
   return '{"ok":true}';
  end if;
  select coalesce(jsonb_agg(c),'[]') into r from jornada.cartoes(f,s) c;
  if jsonb_array_length(r)>0 then insert into jornada.recibo values(f,m.id,s,'leitura') on conflict do nothing;end if;
  return jsonb_build_object('inicio',s,'fim',s+6,'mais_recente',seg-7,'primeira',jornada.segunda(jornada.hoje()-89),'cartoes',r);
 end if;
 if m.id<>u or not jornada.adulto(titular) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtext('jornada'),hashtext(u::text));
 select * into v from jornada.vinculo where membro=u and lar=f and estado<>'revogar' for update;
 if v.estado='pendente' and v.expira<=now() then
  perform jornada.limpar(v.id,true);v:=null;
  if acao in ('ver','sincronizar','estado') then return '{"estado":"expirado"}';end if;
 end if;
 if acao='iniciar' then
  if v.id is not null then return '{"erro":"existente"}';end if;
  if not jornada.permitir('criar:'||u,3) or (select count(*) from jornada.vinculo where usuario=u and expira>now())>=5 then return '{"erro":"limite"}';end if;
  if jornada.segredo('anon_empresa') is null then return '{"erro":"indisponivel"}';end if;
  if a->>'cnpj' !~ '^[A-Z0-9]{12}[0-9]{2}$' or a->>'chave' !~ '^[a-f0-9]{64}$' or a->>'pedido' !~ '^[a-f0-9]{64}$'
   or a->>'pedido'=a->>'chave' then raise exception 'Formato inválido'; end if;
  insert into jornada.vinculo(usuario,membro,lar,estado,pedido,cnpj,destino,desafio,chave,expira)
  values(u,u,f,'pendente',encode(sha256(convert_to(a->>'pedido','utf8')),'hex'),a->>'cnpj',
   left(coalesce(nullif(left(trim(m.nome),1),''),'•')||'*** • '||left(a->>'email',1)||'***@'||left(split_part(a->>'email','@',2),1)||'***',80),
   encode(sha256(convert_to(a->>'chave','utf8')),'hex'),extensions.pgp_sym_encrypt(a->>'chave',jornada.segredo('cofre'),'cipher-algo=aes256'),now()+interval '10 minutes');
  return jsonb_build_object('pedido',a->>'pedido');
 elsif acao='desvincular' then
  if v.id is not null and v.id=(a->>'geracao')::uuid then perform jornada.limpar(v.id,true);return jsonb_build_object('revogar',v.id);end if;
  return '{"ok":true}';
 elsif acao='sincronizar' then
  if not jornada.permitir('sync:'||u,16) then return '{"erro":"limite"}';end if;
  return jsonb_build_object('id',v.id);
 elsif acao='estado' then
  return jsonb_build_object('estado',coalesce(v.estado,'livre'),'geracao',v.id,'expira',case when v.estado='pendente' then v.expira end,
    'pronto',jornada.segredo('anon_empresa') is not null,'ultima',v.ultima,'falha',v.falhas>0);
 elsif acao='aviso' then
  return jsonb_build_object('enviar',jornada.aviso(f,u,a->>'tipo'));
 elsif acao='criancas' then
  if m.papel<>'adm' then raise insufficient_privilege;end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'nome',b.nome,'casa',pr.casa,
    'tarefas',(select count(*) from jornada.confirmadas h where h.lar=f and h.membro=b.id and h.fim>=seg::timestamp at time zone 'America/Sao_Paulo')))
    from public.membros b left join jornada.preferencia pr on pr.lar=f and pr.membro=b.id where b.familia_id=f and not jornada.adulto(b)
    and coalesce(b.permissoes->>'missoes','true')<>'false' and coalesce(b.permissoes->>'familia','true')<>'false'),'[]');
 elsif acao='preferencias' then
  alvo:=coalesce((a->>'kid')::uuid,u);
  if alvo<>u and (m.papel<>'adm' or not exists(select from public.membros b where b.familia_id=f and b.id=alvo
    and not jornada.adulto(b) and coalesce(b.permissoes->>'missoes','true')<>'false' and coalesce(b.permissoes->>'familia','true')<>'false')) then raise insufficient_privilege;end if;
  select * into pref from jornada.preferencia where lar=f and membro=alvo;
  compartilhar:=case when a->>'inteira'='true' then seg else seg+7 end;
  if a->>'inteira'='true' and (a->>'semana')::date is distinct from seg then raise exception 'Confira a semana';end if;
  if a->>'trabalho'='true' and (alvo<>u or not coalesce(jornada.valido(v) and 'contribuicoes'=any(v.campos),false)) then raise insufficient_privilege;end if;
  insert into jornada.preferencia as pr(lar,membro,casa,trabalho,semanal,folga,hora,silencio_de,silencio_ate,lazer)
  values(f,alvo,case when a->>'casa'='true' then coalesce(pref.casa,compartilhar) end,
   case when a->>'trabalho'='true' then coalesce(pref.trabalho,compartilhar) end,
   coalesce(alvo=u and a->>'semanal'='true',false),coalesce(alvo=u and a->>'folga'='true' and 'folgas'=any(v.campos),false),
   coalesce((a->>'hora')::time,'09:00'),coalesce((a->>'silencio_de')::time,'22:00'),coalesce((a->>'silencio_ate')::time,'08:00'),
   array(select distinct z from jsonb_array_elements_text(a->'lazer') z where z in ('livre','descanso','casa','familia')))
  on conflict(lar,membro) do update set casa=excluded.casa,trabalho=excluded.trabalho,semanal=excluded.semanal,
   folga=excluded.folga,hora=excluded.hora,silencio_de=excluded.silencio_de,silencio_ate=excluded.silencio_ate,lazer=excluded.lazer;
  return '{"ok":true}';
 elsif acao='pagamento' then
  if m.permissoes->>'gastos'='false' or a->>'confirmar' is distinct from 'true' then raise insufficient_privilege;end if;
  k:=a->>'item'; escolha:=a->>'escolha';
  perform pg_advisory_xact_lock(hashtext(f::text),hashtext('suiri:v7:finance'));
  if escolha='excluir' then
   update jornada.livro set excluido=true where membro=u and lar=f and item=k and not manual returning lancamento into t;
   delete from public.transacoes where id=t and membro_id=u and familia_id=f and suiri_jornada;
   delete from jornada.previsao where item=k and vinculo=v.id;
   return '{"ok":true}';
  end if;
  select * into strict p from jornada.previsao where item=k and vinculo=v.id;
  if not jornada.valido(v) or v.gerado is distinct from (a->>'gerado')::timestamptz then raise exception 'Atualize o pagamento';end if;
  if escolha='confirmar' and p.dados->>'tipo'='folha' and p.dados->>'pago'='false'
   and not exists(select from jornada.previsao z where z.vinculo=v.id and z.dados->>'grupo'=p.dados->>'grupo' and z.revisao) then
   insert into jornada.livro(lar,membro,item,confirmado) select f,u,z.item,true from jornada.previsao z
    where z.vinculo=v.id and z.dados->>'grupo'=p.dados->>'grupo' on conflict(item) do update set confirmado=true;
  elsif escolha='conciliar' and p.existente is not null then
   insert into jornada.livro(lar,membro,item,lancamento,manual) select f,u,k,b.id,true from public.transacoes b
    where b.id=p.existente and b.familia_id=f and b.membro_id=u and b.valor*100=(p.dados->>'centavos')::bigint;
   if not found then raise exception 'Revisar pagamento';end if;
  elsif (escolha in ('associar','substituir') and p.sugestao is not null and p.existente is null) or escolha='separado' then
   update jornada.previsao set escolha=a->>'escolha' where item=k;
  else raise exception 'Revisar pagamento'; end if;
  select jsonb_agg(z.dados) into itens from jornada.previsao z where z.vinculo=v.id;
  perform jornada.financeiro(v,itens);
  return '{"ok":true}';
 elsif acao='ver' then
  return jornada.minha(v,m)||jsonb_build_object('geracao',v.id,'gerado',v.gerado,'admin',m.papel='adm');
 end if;
 raise insufficient_privilege;
end $$;
-- Interface exclusiva do serviço. Nunca conceder EXECUTE a clientes.
create function jornada.api(acao text,u uuid,a jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jornada.vinculo; r jsonb; segredo text;
begin
 if u is not null then return jornada.pessoal(acao,u,a);end if;
 if acao='consultar_pedido' then
  if not jornada.permitir('ip:'||(a->>'ip'),90) or not jornada.permitir('global',1800) or a->>'pedido' !~ '^[a-f0-9]{64}$' then return null;end if;
  select * into v from jornada.vinculo where pedido=encode(sha256(convert_to(a->>'pedido','utf8')),'hex')
   and estado='pendente' and expira>now();
  if not found or not jornada.permitir('pedido:'||v.id,10) or not exists(
   select from public.membros m where m.id=v.membro and m.familia_id=v.lar and jornada.adulto(m)) then return null;end if;
  return jsonb_build_object('cnpj',v.cnpj,'destino',v.destino,'desafio',v.desafio,'expira_em',
    to_char(v.expira at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
 elsif acao='lote' then
  if a->>'rotina' is null or not exists(select 1 from generate_series(0,1) n
   where encode(extensions.hmac((floor(extract(epoch from now())/60)-n)::text,jornada.segredo('rotina'),'sha256'),'hex')=a->>'rotina') then return null;end if;
  return (select coalesce(jsonb_agg(id),'[]') from (select id from jornada.vinculo
    where proxima<=now() and coalesce(bloqueio,'-infinity')<now() order by proxima limit 12) x);
 end if;
 select * into v from jornada.vinculo where id=(a->>'id')::uuid for update;
 if not found then return null;end if;
 if v.estado='pendente' and v.expira<=now() then perform jornada.limpar(v.id,true);return null;end if;
 if acao='reservar' then
  if v.bloqueio>now() or (v.falhas>0 and v.proxima>now()) then return null;end if;
  update jornada.vinculo set reserva=gen_random_uuid(),bloqueio=now()+interval '75 seconds' where id=v.id returning * into v;
  return jsonb_build_object('id',v.id,'reserva',v.reserva,'estado',v.estado,'campos',v.campos,
   'chave',extensions.pgp_sym_decrypt(v.chave,jornada.segredo('cofre')),'anon',jornada.segredo('anon_empresa'));
 end if;
 if v.reserva is null or v.reserva is distinct from (a->>'reserva')::uuid or v.bloqueio<=now() then return null;end if;
 r:=a->'retrato';
 if acao='falha' then
  update jornada.vinculo set falhas=least(10,falhas+1),proxima=now()+make_interval(secs=>least(3600,15*(2^falhas))::int),
   reserva=null,bloqueio=null where id=v.id;
 elsif acao='finalizar' and v.estado='revogar' and r->>'estado' in ('sem_vinculo','desvinculado') then
  if now()>=v.ate_revogar then delete from jornada.vinculo where id=v.id;
  else update jornada.vinculo set proxima=ate_revogar,bloqueio=null,reserva=null where id=v.id; end if;
 elsif acao='finalizar' and v.estado<>'revogar' and r->>'estado'='sem_vinculo' then
  if v.estado='ativo' then perform jornada.limpar(v.id,false);
  else update jornada.vinculo set falhas=0,proxima=now()+interval '1 minute',bloqueio=null,reserva=null where id=v.id;end if;
 elsif acao='finalizar' and v.estado<>'revogar' and r->>'estado'='vinculado' then
  perform jornada.importar(v,r);
 else raise exception 'Resposta inválida'; end if;
 return '{"ok":true}';
end $$;
create function public.suiri_jornada_v1(acao text,u uuid,a jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select jornada.api(acao,u,a)
$$;
do $$
declare t text;
begin
 for t in select tablename from pg_tables where schemaname='jornada' loop
  execute format('alter table jornada.%I enable row level security',t);
  execute format('create policy sem_leitura_direta on jornada.%I as restrictive for all to anon, authenticated using(false) with check(false)',t);
 end loop;
end $$;
revoke all on all tables in schema jornada from public,anon,authenticated,service_role;
revoke all on all functions in schema jornada from public,anon,authenticated,service_role;
revoke all on function public.suiri_jornada_v1(text,uuid,jsonb) from public,anon,authenticated;
grant usage on schema jornada to service_role;
grant execute on function jornada.api(text,uuid,jsonb),public.suiri_jornada_v1(text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
