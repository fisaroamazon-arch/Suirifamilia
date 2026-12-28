create table public.suiri_agenda_feita (
 usuario_id uuid not null references auth.users(id) on delete cascade,
 evento_id uuid not null references public.compromissos_familia(id) on delete cascade,
 dia date not null,
 primary key(usuario_id,dia,evento_id)
);
alter table public.suiri_agenda_feita enable row level security;
revoke all on public.suiri_agenda_feita from public,anon,authenticated;
grant select,insert,delete on public.suiri_agenda_feita to authenticated;
create policy agenda_pessoal on public.suiri_agenda_feita for all to authenticated
using (usuario_id=(select auth.uid()) and exists (
 select from public.compromissos_familia e join public.membros m on m.familia_id=e.familia_id
 where e.id=evento_id and e.data_evento=suiri_agenda_feita.dia and m.id=(select auth.uid())
 and m.eh_kids is not true and m.papel not in ('dependente','kids')
 and (e.criado_por=m.id or (e.eh_privado is not true and e.escopo is distinct from 'pessoal'))
));
