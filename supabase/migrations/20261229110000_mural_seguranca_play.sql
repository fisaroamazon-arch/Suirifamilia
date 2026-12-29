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
-- Restrições adicionais às políticas existentes; não ampliam acesso a famílias.
create policy mural_excluir_proprio on public.recados_lar as restrictive for delete to authenticated
 using(autor_id=(select auth.uid()));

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
   if auth.uid() is not null then
     if (to_jsonb(new) - 'lido_por') is distinct from (to_jsonb(old) - 'lido_por') then
       raise exception 'Só a confirmação de leitura pode ser alterada';
     end if;
     -- Não aceitar a lista de leitores enviada pelo cliente: unir somente o leitor autenticado.
     new.lido_por := case when jsonb_typeof(old.lido_por)='array' then old.lido_por else '[]'::jsonb end;
     if not (new.lido_por ? auth.uid()::text) then
       new.lido_por := new.lido_por || jsonb_build_array(auth.uid()::text);
     end if;
   end if;
   if new.mensagem is not distinct from old.mensagem then return new; end if;
 end if;
 if auth.uid() is not null then
   if new.autor_id is distinct from auth.uid() or not exists(select 1 from public.suiri_mural_termos t where t.usuario_id=auth.uid() and t.versao=1) then
     raise exception 'Aceite as regras do mural antes de publicar';
   end if;
   if new.destinatario_id is not null and not exists(
     select 1 from public.membros m where m.id=new.destinatario_id and m.familia_id=new.familia_id
   ) then raise exception 'Destinatário inválido'; end if;
   new.lido_por := case when new.destinatario_id is null then jsonb_build_array(auth.uid()::text) else '[]'::jsonb end;
   new.fixado := false;
 end if;
 if new.mensagem is null or char_length(btrim(new.mensagem)) not between 1 and 2000
    or lower(new.mensagem) ~ '(vou te matar|mate[- ]se|se mate|estupro de crian[cç]a|pornografia infantil|amea[cç]a de morte)' then
   raise exception 'Mensagem não permitida pelas regras do mural';
 end if;
 return new;
end $$;
revoke all on function public.suiri_mural_validar_texto() from public;
create trigger mural_validar_texto before insert or update on public.recados_lar for each row execute function public.suiri_mural_validar_texto();
-- Respeitar o bloqueio e o aceite inclusive nos avisos enviados pelo servidor.
create or replace function public.suiri_push_lote(p_chamada uuid)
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
   and exists(select 1 from public.suiri_mural_termos t where t.usuario_id=d.membro and t.versao=1)
   and not exists(select 1 from public.suiri_mural_bloqueios b where b.usuario_id=d.membro and b.autor_id=r.autor_id)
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
commit;
