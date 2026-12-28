create schema if not exists suiri_convites;
revoke all on schema suiri_convites from public,anon,authenticated;
create table suiri_convites.adultos(
 token uuid primary key default gen_random_uuid(),
 familia uuid not null references public.familias(id) on delete cascade,
 admin_id uuid not null references public.membros(id) on delete cascade,
 email text not null, nome text not null,
 expira timestamptz not null default now()+interval '48 hours',
 unique(familia,email)
);
alter table suiri_convites.adultos enable row level security;
revoke all on suiri_convites.adultos from public,anon,authenticated;

create function public.suiri_convidar_adulto(p_email text,p_nome text) returns uuid
language plpgsql security definer set search_path='' as $$
declare fam uuid; chave uuid;
begin
 select familia_id into fam from public.membros where id=auth.uid() and papel='adm' and eh_kids is not true;
 if fam is null then raise exception 'Apenas administradores adultos.'; end if;
 if coalesce(length(trim(p_nome)),0) not between 2 and 150 or length(p_email)>254
 or coalesce(trim(p_email),'') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'Confira nome e e-mail.';end if;
 delete from suiri_convites.adultos where familia=fam and expira<=now();
 insert into suiri_convites.adultos(familia,admin_id,email,nome) values(fam,auth.uid(),lower(trim(p_email)),trim(p_nome))
 on conflict(familia,email) do update set token=excluded.token,admin_id=excluded.admin_id,nome=excluded.nome,expira=excluded.expira
 returning token into chave;
 return chave;
end $$;

create function public.suiri_aceitar_adulto(p_token uuid) returns void
language plpgsql security definer set search_path='' as $$
declare convite suiri_convites.adultos; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Entre com o Google.';end if;
 perform pg_advisory_xact_lock(hashtext(uid::text),hashtext('suiri:provision:v7'));
 select c.* into convite from suiri_convites.adultos c
 join public.membros m on m.id=c.admin_id and m.familia_id=c.familia and m.papel='adm' and m.eh_kids is not true
 join auth.users u on u.id=uid and lower(u.email)=c.email and u.email_confirmed_at is not null
 join auth.identities i on i.user_id=uid and i.provider='google' and lower(i.identity_data->>'email')=c.email and i.identity_data->>'email_verified'='true'
 where c.token=p_token and c.expira>now() for update of c;
 if not found then raise exception 'Convite inválido, expirado ou de outra conta Google.';end if;
 if exists(select from public.membros where id=uid) then raise exception 'Esta conta já possui um perfil. Nenhum vínculo foi alterado.';end if;
 insert into public.membros(id,familia_id,nome,email,papel,eh_kids,permissoes,possui_cartao)
 values(uid,convite.familia,convite.nome,convite.email,'adulto',false,'{"mercado":true,"gastos":false,"missoes":true,"financeiro_adm":false}',false);
 delete from suiri_convites.adultos where token=p_token;
end $$;
revoke all on function public.suiri_convidar_adulto(text,text),public.suiri_aceitar_adulto(uuid) from public,anon;
grant execute on function public.suiri_convidar_adulto(text,text),public.suiri_aceitar_adulto(uuid) to authenticated;
