-- Data inclusiva, inclusive para o último dia de uma série recorrente.
alter table public.missoes add column data_limite date;
create function public.suiri_prazo_missao() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.data_limite < (clock_timestamp() at time zone 'America/Sao_Paulo')::date and (
   (new.status='concluida' and new.status is distinct from old.status)
   or not (coalesce(old.concluidos_por_array,'[]') @> coalesce(new.concluidos_por_array,'[]'))
   or not (coalesce(old.parcial_por_array,'[]') @> coalesce(new.parcial_por_array,'[]'))
 ) then
   raise exception 'Prazo encerrado. Defina uma nova data para tentar novamente.';
 end if;
 return new;
end $$;
revoke all on function public.suiri_prazo_missao() from public;
create trigger suiri_prazo_missao before update on public.missoes
for each row when (old.data_limite is not null) execute function public.suiri_prazo_missao();
