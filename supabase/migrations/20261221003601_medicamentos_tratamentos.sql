-- Medicamentos: dados pessoais separados da agenda financeira e do prontuário familiar.
-- Nenhum administrador do lar pode consultar ou alterar o tratamento de outro adulto.
create schema medicamentos_privado;
revoke all on schema medicamentos_privado from public, anon, authenticated;
grant usage on schema medicamentos_privado to authenticated;

create function medicamentos_privado.adulto(u uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select u is not null and u=(select auth.uid()) and exists (
  select 1 from public.membros m where m.id=u and not coalesce(m.eh_kids,false)
  and coalesce(m.papel,'dependente') not in ('dependente','kids')
 )
$$;
revoke all on function medicamentos_privado.adulto(uuid) from public, anon;
grant execute on function medicamentos_privado.adulto(uuid) to authenticated;

create table public.medicamentos_tratamentos (
 id uuid primary key, usuario_id uuid not null references public.membros(id) on delete cascade,
 dados jsonb not null check (coalesce(jsonb_typeof(dados)='object' and octet_length(dados::text)<=200000
  and jsonb_typeof(dados->'revisoes')='array' and jsonb_array_length(dados->'revisoes') between 1 and 300,false)),
 compartilhar_lar uuid references public.familias(id) on delete set null,
 compartilhar_nome boolean not null default false,
 versao integer not null default 1 check (versao>0),
 ultima_operacao uuid not null,
 criado_em timestamptz not null default now(),
 unique(usuario_id,id)
);
create index medicamentos_tratamentos_usuario on public.medicamentos_tratamentos(usuario_id);
create index medicamentos_tratamentos_lar on public.medicamentos_tratamentos(compartilhar_lar) where compartilhar_lar is not null;

create table public.medicamentos_registros (
 id uuid primary key, usuario_id uuid not null, tratamento_id uuid not null,
 chave text not null check (length(chave) between 1 and 160),
 previsto_em timestamptz not null, ingerido_em timestamptz,
 estado text not null check (estado in ('ingerida','nao_ingerida','sem_registro')),
 alterado_em timestamptz not null,
 check ((estado='ingerida') = (ingerido_em is not null)),
 foreign key(usuario_id,tratamento_id) references public.medicamentos_tratamentos(usuario_id,id) on delete cascade
);
create index medicamentos_registros_usuario_data on public.medicamentos_registros(usuario_id,previsto_em);
create table public.medicamentos_diario (
 id uuid primary key, usuario_id uuid not null, tratamento_id uuid not null,
 registrado_em timestamptz not null,
 bem_estar integer check (bem_estar between 1 and 5),
 sintomas text not null default '' check(length(sintomas)<=500),
 observacao text not null default '' check(length(observacao)<=3000),
 foreign key(usuario_id,tratamento_id) references public.medicamentos_tratamentos(usuario_id,id) on delete cascade
);
create index medicamentos_diario_usuario_data on public.medicamentos_diario(usuario_id,registrado_em);

alter table public.medicamentos_tratamentos enable row level security;
alter table public.medicamentos_registros enable row level security;
alter table public.medicamentos_diario enable row level security;
revoke all on public.medicamentos_tratamentos,public.medicamentos_registros,public.medicamentos_diario from public,anon,authenticated;
grant select,insert,update,delete on public.medicamentos_tratamentos to authenticated;
grant select,insert on public.medicamentos_registros,public.medicamentos_diario to authenticated;
create policy med_tratamento_select on public.medicamentos_tratamentos for select to authenticated
 using (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create policy med_tratamento_insert on public.medicamentos_tratamentos for insert to authenticated
 with check (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid()))
 and (compartilhar_lar is null or exists(select 1 from public.membros m where m.id=(select auth.uid()) and m.familia_id=compartilhar_lar)));
create policy med_tratamento_update on public.medicamentos_tratamentos for update to authenticated
 using (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())))
 with check (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid()))
 and (compartilhar_lar is null or exists(select 1 from public.membros m where m.id=(select auth.uid()) and m.familia_id=compartilhar_lar)));
create policy med_tratamento_delete on public.medicamentos_tratamentos for delete to authenticated
 using (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create policy med_registro_select on public.medicamentos_registros for select to authenticated
 using (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create policy med_registro_insert on public.medicamentos_registros for insert to authenticated
 with check (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create policy med_diario_select on public.medicamentos_diario for select to authenticated
 using (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create policy med_diario_insert on public.medicamentos_diario for insert to authenticated
 with check (usuario_id=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));

-- Somente a agenda vigente consentida. Não retorna dosagem, notas, histórico,
-- estoque, anticoncepção ou registros. A referência opaca serve apenas para enviar um lembrete.
create function medicamentos_privado.data_segura(v text) returns timestamptz
 language plpgsql stable set search_path='' as $$
begin
 if v is null or v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' then return null;end if;
 return v::timestamptz;
exception when others then return null;
end $$;
revoke all on function medicamentos_privado.data_segura(text) from public,anon,authenticated;
create function medicamentos_privado.agenda() returns table(
 referencia uuid, pessoa text, titulo text, agenda jsonb, desde timestamptz
) language sql stable security definer set search_path='' as $$
 select t.id,split_part(m.nome,' ',1),
   case when t.compartilhar_nome then left(r.rev->>'nome',120) else 'Lembrete de cuidado' end,
   jsonb_build_object('inicio',r.rev->'agenda'->'inicio','fim',r.rev->'agenda'->'fim',
       'modo',r.rev->'agenda'->'modo','horarios',r.rev->'agenda'->'horarios',
       'intervalo',r.rev->'agenda'->'intervalo','dias',r.rev->'agenda'->'dias',
       'semanal',r.rev->'agenda'->'semanal','dia_mes',r.rev->'agenda'->'dia_mes',
       'uso',r.rev->'agenda'->'uso','pausa',r.rev->'agenda'->'pausa','fuso',r.rev->'agenda'->'fuso'),
   greatest(medicamentos_privado.data_segura(r.rev->>'desde'),now()-interval '24 hours')
 from public.medicamentos_tratamentos t
 join public.membros m on m.id=t.usuario_id and m.familia_id=t.compartilhar_lar
 join public.membros eu on eu.id=(select auth.uid()) and eu.familia_id=m.familia_id
 cross join lateral (select t.dados->'revisoes'->-1 as rev) r
 where t.usuario_id<>eu.id and medicamentos_privado.adulto(eu.id)
 and not coalesce(m.eh_kids,false) and m.papel not in ('dependente','kids')
 and t.dados->>'encerrado_em' is null
 and t.compartilhar_lar is not null
 and jsonb_typeof(r.rev->'agenda')='object'
 and medicamentos_privado.data_segura(r.rev->>'desde') is not null
$$;
revoke all on function medicamentos_privado.agenda() from public,anon;
grant execute on function medicamentos_privado.agenda() to authenticated;
create function public.suiri_medicamentos_agenda_v1() returns table(referencia uuid,pessoa text,titulo text,agenda jsonb,desde timestamptz)
 language sql stable security invoker set search_path='' as $$ select * from medicamentos_privado.agenda() $$;
revoke all on function public.suiri_medicamentos_agenda_v1() from public,anon;
grant execute on function public.suiri_medicamentos_agenda_v1() to authenticated;

-- Mudança de lar revoga consentimento, inclusive se voltar ao lar anterior.
create function medicamentos_privado.revogar_ao_mudar_lar() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.familia_id is distinct from old.familia_id or
    new.eh_kids is distinct from old.eh_kids or new.papel is distinct from old.papel then
  update public.medicamentos_tratamentos set compartilhar_lar=null,compartilhar_nome=false,versao=versao+1,
    ultima_operacao=gen_random_uuid() where usuario_id=old.id and compartilhar_lar is not null;
 end if;
 return new;
end $$;
revoke all on function medicamentos_privado.revogar_ao_mudar_lar() from public,anon,authenticated;
create trigger medicamentos_revogar_lar after update of familia_id,eh_kids,papel on public.membros
 for each row execute function medicamentos_privado.revogar_ao_mudar_lar();

-- Lembrete voluntário e discreto. Sem nome do medicamento, sem mensagem livre,
-- sem confirmação por terceiros; o titular pode dispensar e revogar o acesso.
create table public.medicamentos_lembretes (
 id uuid primary key default gen_random_uuid(),
 tratamento_id uuid not null references public.medicamentos_tratamentos(id) on delete cascade,
 destino uuid not null references public.membros(id) on delete cascade,
 autor uuid not null references public.membros(id) on delete cascade,
 janela timestamptz not null,
 criado_em timestamptz not null default now(),
 lido_em timestamptz,
 unique(tratamento_id,autor,janela)
);
create index medicamentos_lembretes_destino on public.medicamentos_lembretes(destino,criado_em);
alter table public.medicamentos_lembretes enable row level security;
revoke all on public.medicamentos_lembretes from public,anon,authenticated;
grant select,update(lido_em) on public.medicamentos_lembretes to authenticated;
create policy med_lembrete_select on public.medicamentos_lembretes for select to authenticated
 using(destino=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create policy med_lembrete_update on public.medicamentos_lembretes for update to authenticated
 using(destino=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())))
 with check(destino=(select auth.uid()) and (select medicamentos_privado.adulto(auth.uid())));
create function medicamentos_privado.lembrar(ref uuid) returns boolean
 language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); alvo uuid; janela timestamptz;
begin
 if not medicamentos_privado.adulto(u) then return false;end if;
 select t.usuario_id into alvo
 from public.medicamentos_tratamentos t
 join public.membros m on m.id=t.usuario_id and m.familia_id=t.compartilhar_lar
 join public.membros eu on eu.id=u and eu.familia_id=m.familia_id
 where t.id=ref and t.usuario_id<>u and not coalesce(m.eh_kids,false)
 and m.papel not in ('dependente','kids') and t.dados->>'encerrado_em' is null
 and t.dados->'revisoes'->-1->'agenda'->>'modo'<>'necessario'
 and (t.dados->'revisoes'->-1->'agenda'->>'fim' is null or
      t.dados->'revisoes'->-1->'agenda'->>'fim'>=current_date::text);
 if alvo is null then return false;end if;
 -- Limite de um lembrete por remetente/tratamento a cada janela de seis horas.
 janela:=date_bin('6 hours',now(),'2020-01-01'::timestamptz);
 insert into public.medicamentos_lembretes(tratamento_id,destino,autor,janela)
 values(ref,alvo,u,janela) on conflict do nothing;
 return found;
end $$;
revoke all on function medicamentos_privado.lembrar(uuid) from public,anon;
grant execute on function medicamentos_privado.lembrar(uuid) to authenticated;
create function public.suiri_medicamentos_lembrar_v1(ref uuid) returns boolean
 language sql security invoker set search_path='' as $$ select medicamentos_privado.lembrar(ref) $$;
revoke all on function public.suiri_medicamentos_lembrar_v1(uuid) from public,anon;
grant execute on function public.suiri_medicamentos_lembrar_v1(uuid) to authenticated;
