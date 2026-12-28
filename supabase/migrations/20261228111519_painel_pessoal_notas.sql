create table public.suiri_notas (
 id uuid primary key default gen_random_uuid(),
 usuario_id uuid not null references auth.users(id) on delete cascade,
 texto text not null check(char_length(btrim(texto)) between 1 and 8000),
 fixada boolean not null default false,
 versao integer not null default 1,
 atualizado_em timestamptz not null default now()
);
create index suiri_notas_lista on public.suiri_notas(usuario_id,fixada desc,atualizado_em desc);
alter table public.suiri_notas enable row level security;
revoke all on public.suiri_notas from public,anon,authenticated;
grant select,delete,insert(usuario_id,texto,fixada),update(texto,fixada) on public.suiri_notas to authenticated;
create policy notas_do_adulto on public.suiri_notas for all to authenticated
using (usuario_id=(select auth.uid()) and exists (
 select from public.membros m where m.id=(select auth.uid()) and m.eh_kids is not true and m.papel not in ('dependente','kids')
));
create function public.suiri_versao_nota() returns trigger language plpgsql set search_path='' as $$
begin
 new.versao:=old.versao+1;
 new.atualizado_em:=now();
 return new;
end $$;
revoke all on function public.suiri_versao_nota() from public,anon,authenticated;
create trigger suiri_nota_alterada before update on public.suiri_notas for each row execute function public.suiri_versao_nota();
