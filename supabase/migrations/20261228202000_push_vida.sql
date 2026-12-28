-- Registro por aparelho. O aplicativo não recebe acesso de leitura aos tokens.
create schema push_vida;
revoke all on schema push_vida from public,anon,authenticated;
create table push_vida.dispositivos (
 token text primary key, vinculo uuid not null unique, membro uuid not null references public.membros(id) on delete cascade,
 familia uuid not null, atualizado timestamptz not null default now(), desde timestamptz not null default now(),
 tentativa timestamptz, teste boolean not null default true
);
create index push_vida_membro on push_vida.dispositivos(membro);
create table push_vida.chamadas(id uuid primary key, criado timestamptz default now());
revoke all on all tables in schema push_vida from public,anon,authenticated;
alter table push_vida.dispositivos enable row level security;
alter table push_vida.chamadas enable row level security;

create function public.suiri_push_registrar(p_membro uuid,p_familia uuid,p_vinculo uuid,p_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_membro is distinct from auth.uid() or p_token is null or p_vinculo is null
    or length(p_token) not between 50 and 512 or p_token !~ '^[[:alnum:]_:.-]+$' or not exists (
    select from public.membros where id=auth.uid() and familia_id=p_familia
    and eh_kids is not true and papel not in ('kids','dependente')
 ) then raise exception 'Perfil ou dispositivo inválido'; end if;
 delete from push_vida.dispositivos where vinculo=p_vinculo and membro=p_membro and token<>p_token;
 if not exists(select from push_vida.dispositivos where membro=p_membro and token=p_token)
    and (select count(*) from push_vida.dispositivos where membro=p_membro)>=12 then
    raise exception 'Limite de dispositivos atingido';
 end if;
 insert into push_vida.dispositivos as d(token,vinculo,membro,familia) values(p_token,p_vinculo,p_membro,p_familia)
 on conflict(token) do update set vinculo=p_vinculo,membro=p_membro,familia=p_familia,atualizado=now(),
 desde=case when (d.membro,d.familia,d.vinculo)=(p_membro,p_familia,p_vinculo) then d.desde else now() end,
 teste=d.teste or d.membro<>p_membro, tentativa=null;
end $$;
revoke all on function public.suiri_push_registrar from public,anon,authenticated;
grant execute on function public.suiri_push_registrar to authenticated;

-- A rotina envia apenas uma categoria por aparelho. A autorização é revista em cada consulta.
create function public.suiri_push_lote(p_chamada uuid)
returns table(token text,vinculo uuid,tipo text,ate timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 delete from push_vida.chamadas c where c.id=p_chamada and c.criado>now()-interval '90 seconds';
 if not found then raise exception 'Chamada expirada'; end if;
 return query
 with candidatos as (
 select d.token,d.vinculo,case
 when d.teste then 'teste'
 when exists(select from public.recados_lar r where r.familia_id=d.familia and r.criado_em>d.desde and r.criado_em<=now()
   and r.autor_id<>d.membro and (r.destinatario_id is null or r.destinatario_id=d.membro)
   and not coalesce(r.lido_por ? d.membro::text,false)) then 'mural'
 when coalesce(m.permissoes->>'missoes','true')<>'false' and exists(
   select from public.missoes t where t.familia_id=d.familia and t.criado_em>d.desde and t.criado_em<=now() and t.status='pendente'
   and t.criado_por<>d.membro and t.destinatario_kids is distinct from 'todos_kids'
   and coalesce(t.escopo,'') in ('','casa','familia','todos','todos_adultos')
   and (t.atribuido_a is null or t.atribuido_a=d.membro)) then 'missao'
 when coalesce(m.permissoes->>'gastos','true')<>'false' and exists(
   select from public.transacoes f where f.familia_id=d.familia and f.criado_em>d.desde and f.criado_em<=now()
   and f.membro_id<>d.membro and f.tipo in ('entrada','saida') and f.eh_privado is not true
   and coalesce(f.escopo,'') in ('','casa','familia','familiar','compartilhado')
   and f.suiri_jornada is not true and lower(coalesce(f.categoria,'')) not in ('transferência','transferencia')) then 'caixa'
 end as motivo
 from push_vida.dispositivos d join public.membros m on m.id=d.membro and m.familia_id=d.familia
 where m.eh_kids is not true and m.papel not in ('dependente','kids') and d.atualizado>now()-interval '30 days'
 and (d.tentativa is null or d.tentativa<now()-interval '100 seconds')
 order by d.tentativa nulls first, d.desde for update of d skip locked
 ), lote as (select * from candidatos where motivo is not null limit 40)
 update push_vida.dispositivos d set tentativa=now() from lote l where d.token=l.token
 returning d.token,d.vinculo,l.motivo,case when d.teste then d.desde else now() end;
end $$;
create function public.suiri_push_retorno(p_vinculo uuid,p_ate timestamptz,p_invalido boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_invalido then delete from push_vida.dispositivos where vinculo=p_vinculo;
 else update push_vida.dispositivos set desde=greatest(desde,p_ate),tentativa=null,teste=false where vinculo=p_vinculo;
 end if;
end $$;
revoke all on function public.suiri_push_lote,public.suiri_push_retorno from public,anon,authenticated;
grant execute on function public.suiri_push_lote,public.suiri_push_retorno to service_role;

-- Cada execução recebe um bilhete de uso único, sem chaves de serviço na tarefa agendada.
create function push_vida.chamar() returns void language plpgsql security definer set search_path='' as $$
declare ticket uuid := gen_random_uuid();
begin
 delete from push_vida.chamadas where criado < now()-interval '2 minutes';
 delete from push_vida.dispositivos where atualizado < now()-interval '30 days';
 if not exists(select from push_vida.dispositivos) then return; end if;
 insert into push_vida.chamadas(id) values(ticket);
 perform net.http_post(url:='https://apbqjbrqwulgohcjkxae.supabase.co/functions/v1/push-vida',
 headers:=jsonb_build_object('Content-Type','application/json','X-Suiri-Job',ticket::text),
 body:='{}'::jsonb,timeout_milliseconds:=45000);
end $$;
revoke all on function push_vida.chamar from public,anon,authenticated;
select cron.schedule('suiri_push_vida','* * * * *','select push_vida.chamar()');

create function public.suiri_push_desvincular(p_vinculo uuid)
returns void language sql security definer set search_path='' as $$
 delete from push_vida.dispositivos where membro=auth.uid() and vinculo=p_vinculo
$$;
revoke all on function public.suiri_push_desvincular from public,anon,authenticated;
grant execute on function public.suiri_push_desvincular to authenticated;
