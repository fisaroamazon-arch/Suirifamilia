-- Recebe apenas o relato redigido e confirmado pela pessoa. Nenhuma conversa automática.
create table public.suiri_ia_denuncias (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  motivo text not null check (length(trim(motivo)) between 1 and 500),
  criado_em timestamptz not null default now()
);
alter table public.suiri_ia_denuncias enable row level security;
revoke all on table public.suiri_ia_denuncias from public, anon, authenticated;
grant insert (usuario_id,motivo) on public.suiri_ia_denuncias to authenticated;
create policy relato_proprio_adulto on public.suiri_ia_denuncias for insert to authenticated
with check (
  usuario_id = (select auth.uid()) and exists (
    select 1 from public.membros m
    where m.id = (select auth.uid()) and not coalesce(m.eh_kids,false)
      and m.papel not in ('kids','dependente')
  )
);
create index suiri_ia_denuncias_conta on public.suiri_ia_denuncias (usuario_id);
