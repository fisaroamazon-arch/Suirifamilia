-- Mural: aceite versionado, bloqueio por conta, fila privada de denúncias.
begin;
create table public.suiri_mural_termos (
 usuario_id uuid primary key references auth.users(id) on delete cascade,
 versao integer not null check(versao=1), aceito_em timestamptz not null default now()
);
create table public.suiri_mural_bloqueios (
 usuario_id uuid not null references auth.users(id) on delete cascade,
 autor_id uuid not null references public.membros(id) on delete cascade,
 primary key(usuario_id,autor_id), check(usuario_id<>autor_id)
);
create table public.suiri_mural_denuncias (
 id uuid primary key default gen_random_uuid(),
 usuario_id uuid not null references auth.users(id) on delete cascade,
 recado_id uuid references public.recados_lar(id) on delete set null,
 autor_id uuid not null references public.membros(id) on delete cascade,
 motivo text not null check(motivo in ('abuso','assedio','discriminacao','sexual','violencia','spam','outro')),
 criado_em timestamptz not null default now(),
 estado text not null default 'pendente' check(estado in ('pendente','resolvida','improcedente')),
 unique(usuario_id,recado_id)
);
alter table public.suiri_mural_termos enable row level security;
alter table public.suiri_mural_bloqueios enable row level security;
alter table public.suiri_mural_denuncias enable row level security;
revoke all on public.suiri_mural_termos,public.suiri_mural_bloqueios,public.suiri_mural_denuncias from anon,authenticated;
grant select on public.suiri_mural_termos to authenticated;
grant insert(usuario_id,versao) on public.suiri_mural_termos to authenticated;
grant select,insert,delete on public.suiri_mural_bloqueios to authenticated;
grant select on public.suiri_mural_denuncias to authenticated;
grant insert(usuario_id,recado_id,motivo) on public.suiri_mural_denuncias to authenticated;
create policy mural_termos_own on public.suiri_mural_termos for select to authenticated using(usuario_id=auth.uid());
create policy mural_termos_accept on public.suiri_mural_termos for insert to authenticated with check(usuario_id=auth.uid() and versao=1);
create policy mural_blocos_own on public.suiri_mural_bloqueios for select to authenticated using(usuario_id=auth.uid());
create policy mural_blocos_delete on public.suiri_mural_bloqueios for delete to authenticated using(usuario_id=auth.uid());
create policy mural_blocos_insert on public.suiri_mural_bloqueios for insert to authenticated with check(usuario_id=auth.uid() and exists(
 select 1 from public.membros a join public.membros b on a.familia_id=b.familia_id
 where a.id=auth.uid() and b.id=autor_id
));
create function public.suiri_mural_identificar_autor() returns trigger language plpgsql set search_path='' as $$
begin
 select r.autor_id into new.autor_id from public.recados_lar r where r.id=new.recado_id;
 if new.autor_id is null then raise exception 'Recado indisponível'; end if;
 return new;
end $$;
create trigger mural_denuncia_autor before insert on public.suiri_mural_denuncias for each row execute function public.suiri_mural_identificar_autor();
create policy mural_denuncia_own on public.suiri_mural_denuncias for select to authenticated using(usuario_id=auth.uid());
create policy mural_denuncia_insert on public.suiri_mural_denuncias for insert to authenticated with check(usuario_id=auth.uid() and estado='pendente' and exists(
 select 1 from public.recados_lar r where r.id=recado_id and r.autor_id<>auth.uid()
));
commit;
