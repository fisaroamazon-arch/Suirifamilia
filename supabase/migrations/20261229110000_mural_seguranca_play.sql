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
grant select,insert on public.suiri_mural_termos to authenticated;
grant select,insert,delete on public.suiri_mural_bloqueios to authenticated;
grant select,insert on public.suiri_mural_denuncias to authenticated;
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
-- Restrições adicionais às políticas existentes; não ampliam acesso a famílias.
create policy mural_respeitar_bloqueio on public.recados_lar as restrictive for select to authenticated using(
 exists(select 1 from public.suiri_mural_termos t where t.usuario_id=auth.uid() and t.versao=1)
 and not exists(select 1 from public.suiri_mural_bloqueios b where b.usuario_id=auth.uid() and b.autor_id=recados_lar.autor_id)
 and (destinatario_id is null or destinatario_id=auth.uid() or autor_id=auth.uid())
);
create function public.suiri_mural_validar_texto() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if auth.uid() is not null and (new.autor_id is distinct from old.autor_id or new.familia_id is distinct from old.familia_id or new.destinatario_id is distinct from old.destinatario_id) then
     raise exception 'Identidade do recado não pode ser alterada';
   end if;
   if new.mensagem is not distinct from old.mensagem then return new; end if;
 end if;
 if auth.uid() is not null then
   if new.autor_id<>auth.uid() or not exists(select 1 from public.suiri_mural_termos t where t.usuario_id=auth.uid() and t.versao=1) then
     raise exception 'Aceite as regras do mural antes de publicar';
   end if;
 end if;
 if new.mensagem is null or char_length(btrim(new.mensagem)) not between 1 and 2000
    or lower(new.mensagem) ~ '(vou te matar|mate[- ]se|se mate|estupro de crian[cç]a|pornografia infantil|amea[cç]a de morte)' then
   raise exception 'Mensagem não permitida pelas regras do mural';
 end if;
 return new;
end $$;
revoke all on function public.suiri_mural_validar_texto() from public;
create trigger mural_validar_texto before insert or update on public.recados_lar for each row execute function public.suiri_mural_validar_texto();
commit;
