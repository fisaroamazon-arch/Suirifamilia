begin;

create schema if not exists suiri_amigos;
revoke all on schema suiri_amigos from public, anon, authenticated;
grant usage on schema suiri_amigos to authenticated;

create table suiri_amigos.perfis (
    membro uuid primary key references public.membros(id) on delete cascade,
    codigo text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
    liberado boolean not null default false,
    janela_busca timestamptz not null default now(),
    buscas integer not null default 0
);

-- A identidade que autoriza a comunicação vem de um administrador autenticado.
-- A edição comum de um perfil familiar não pode conceder esta permissão.
create table suiri_amigos.responsaveis (
    membro uuid primary key references public.membros(id) on delete cascade,
    familia uuid not null
);
insert into suiri_amigos.responsaveis(membro, familia)
select m.id, m.familia_id from public.membros m join auth.users u on u.id = m.id
where m.familia_id is not null and m.papel in ('adm', 'admin_familia') and not coalesce(m.eh_kids, false);

create table suiri_amigos.amizades (
    id uuid primary key default gen_random_uuid(),
    primeiro uuid not null references suiri_amigos.perfis(membro) on delete cascade,
    segundo uuid not null references suiri_amigos.perfis(membro) on delete cascade,
    autor uuid not null,
    primeiro_aprovou boolean not null default false,
    segundo_aprovou boolean not null default false,
    bloqueio uuid,
    criado_em timestamptz not null default now(),
    unique (primeiro, segundo),
    check (primeiro < segundo and autor in (primeiro, segundo)),
    check (bloqueio is null or bloqueio in (primeiro, segundo))
);
create index amizades_segundo on suiri_amigos.amizades(segundo);

create table suiri_amigos.confirmacoes (
    responsavel uuid primary key references public.membros(id) on delete cascade,
    id uuid not null unique default gen_random_uuid(),
    sessao uuid not null,
    kid uuid not null references suiri_amigos.perfis(membro) on delete cascade,
    tarefa text not null check (tarefa in ('ativar', 'aprovar', 'desbloquear')),
    amizade uuid,
    criado_em timestamptz not null default clock_timestamp()
);

create table suiri_amigos.salas (
    id uuid primary key default gen_random_uuid(),
    amizade uuid not null references suiri_amigos.amizades(id) on delete cascade,
    anfitriao uuid not null references suiri_amigos.perfis(membro) on delete cascade,
    jogo text not null check (jogo in ('flappy', 'pong', 'bolhas', 'velha', 'memoria', 'simon')),
    nivel text not null check (nivel in ('amador', 'moderado', 'avancado')),
    aceita boolean not null default false,
    expira timestamptz not null default now() + interval '3 minutes',
    reacao_primeiro timestamptz,
    reacao_segundo timestamptz
);
create index salas_amizade on suiri_amigos.salas(amizade, expira);

create table suiri_amigos.denuncias (
    id uuid primary key default gen_random_uuid(),
    autoria uuid references public.membros(id) on delete set null,
    contato uuid references public.membros(id) on delete set null,
    criado_em timestamptz not null default now()
);

alter table suiri_amigos.perfis enable row level security;
alter table suiri_amigos.responsaveis enable row level security;
alter table suiri_amigos.amizades enable row level security;
alter table suiri_amigos.confirmacoes enable row level security;
alter table suiri_amigos.salas enable row level security;
alter table suiri_amigos.denuncias enable row level security;
revoke all on all tables in schema suiri_amigos from public, anon, authenticated;

create function suiri_amigos.criar_codigo(p_kid uuid) returns void
language plpgsql set search_path = '' as $$
begin
    for tentativa in 1..5 loop
        insert into suiri_amigos.perfis(membro) values (p_kid) on conflict do nothing;
        if exists (select 1 from suiri_amigos.perfis where membro = p_kid) then return; end if;
    end loop;
    raise exception 'Não foi possível gerar o Código Kids. Tente novamente.';
end;
$$;

create function suiri_amigos.novo_kid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    delete from suiri_amigos.responsaveis r where r.membro = new.id and
        (new.familia_id is distinct from r.familia or coalesce(new.eh_kids, false)
            or new.papel is null or new.papel not in ('adm', 'admin_familia'));
    if coalesce(new.eh_kids, false) or new.papel = 'dependente' then
        perform suiri_amigos.criar_codigo(new.id);
    end if;
    if (not coalesce(new.eh_kids, false) and new.papel is distinct from 'dependente')
       or (tg_op = 'UPDATE' and new.familia_id is distinct from old.familia_id) then
        update suiri_amigos.perfis set liberado = false where membro = new.id and liberado;
        update suiri_amigos.amizades set
            primeiro_aprovou = primeiro_aprovou and primeiro <> new.id,
            segundo_aprovou = segundo_aprovou and segundo <> new.id
        where new.id in (primeiro, segundo);
    end if;
    return new;
end;
$$;
-- Os perfis existentes recebem o código na primeira abertura da página Amigos.
create trigger suiri_arcade_codigo_kids after insert or update of eh_kids, papel, familia_id on public.membros
for each row execute function suiri_amigos.novo_kid();

create function suiri_amigos.administrador_novo() returns trigger
language plpgsql set search_path = '' as $$
begin
    -- O cadastro oficial do primeiro administrador roda como postgres.
    if current_user <> 'postgres' then return new; end if;
    if new.papel in ('adm', 'admin_familia')
       and not coalesce(new.eh_kids, false) and new.familia_id is not null
       and exists (select 1 from auth.users where id = new.id) then
        insert into suiri_amigos.responsaveis(membro, familia) values (new.id, new.familia_id)
        on conflict (membro) do nothing;
    end if;
    return new;
end;
$$;
create trigger suiri_arcade_responsavel after insert on public.membros
for each row execute function suiri_amigos.administrador_novo();

create function suiri_amigos.pode_usar(p_kid uuid, p_responsavel boolean default false) returns boolean
language sql stable set search_path = '' as $$
    select exists (
        select 1 from public.membros k
        join public.membros u on u.id = auth.uid() and u.familia_id = k.familia_id
        where k.id = p_kid and (coalesce(k.eh_kids, false) or k.papel = 'dependente')
          and ((not p_responsavel and u.id = k.id) or
               exists (select 1 from suiri_amigos.responsaveis r where r.membro = u.id and r.familia = k.familia_id))
    );
$$;

create function suiri_amigos.liberado(p_kid uuid) returns boolean
language sql stable set search_path = '' as $$
    select exists (select 1 from suiri_amigos.perfis p join public.membros m on m.id = p.membro
        where p.membro = p_kid and p.liberado and m.familia_id is not null
          and (coalesce(m.eh_kids, false) or m.papel = 'dependente'));
$$;

create function suiri_amigos.amizade_ativa(a suiri_amigos.amizades) returns boolean
language sql stable set search_path = '' as $$
    select a.bloqueio is null and a.primeiro_aprovou and a.segundo_aprovou
        and suiri_amigos.liberado(a.primeiro) and suiri_amigos.liberado(a.segundo);
$$;

create function suiri_amigos.nome_curto(p_nome text) returns text
language sql immutable set search_path = '' as $$
    select coalesce(nullif(left((regexp_split_to_array(btrim(p_nome), '[[:space:]]+'))[1], 40), ''), 'Amigo');
$$;

create function suiri_amigos.painel(p_kid uuid) returns jsonb
language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'codigo', p.codigo,
        'liberado', p.liberado,
        'amigos', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', a.id, 'codigo', outro.codigo, 'enviado', a.autor = p_kid,
                'nome', case when suiri_amigos.amizade_ativa(a) then suiri_amigos.nome_curto(m.nome) end,
                'aprovado', case when a.primeiro = p_kid then a.primeiro_aprovou else a.segundo_aprovou end,
                'bloqueado', a.bloqueio is not null
            ) order by a.criado_em desc)
            from suiri_amigos.amizades a
            join suiri_amigos.perfis outro on outro.membro = case when a.primeiro = p_kid then a.segundo else a.primeiro end
            join public.membros m on m.id = outro.membro
            where p_kid in (a.primeiro, a.segundo) and (a.bloqueio is null or a.bloqueio = p_kid)
        ), '[]'::jsonb),
        'convites', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', s.id, 'jogo', s.jogo, 'nivel', s.nivel, 'aceita', s.aceita,
                'anfitriao', s.anfitriao = p_kid,
                'nome', suiri_amigos.nome_curto(m.nome)
            ) order by s.expira desc)
            from suiri_amigos.salas s
            join suiri_amigos.amizades a on a.id = s.amizade
            join public.membros m on m.id = case when a.primeiro = p_kid then a.segundo else a.primeiro end
            where p_kid in (a.primeiro, a.segundo) and s.expira > now() and suiri_amigos.amizade_ativa(a)
        ), '[]'::jsonb)
    )
    from suiri_amigos.perfis p where p.membro = p_kid;
$$;

create function suiri_amigos.pedir(p_kid uuid, p_codigo text) returns jsonb
language plpgsql set search_path = '' as $$
declare
    codigo_busca text := upper(regexp_replace(left(coalesce(p_codigo, ''), 30), '[-[:space:]]', '', 'g'));
    outro uuid;
begin
    if not suiri_amigos.liberado(p_kid) then raise exception 'Peça ao responsável para liberar Amigos Kids.'; end if;
    if codigo_busca !~ '^[0-9A-F]{10}$' then raise exception 'Confira os dez caracteres do Código Kids.'; end if;
    update suiri_amigos.perfis set
        buscas = case when janela_busca < now() - interval '1 hour' then 1 else buscas + 1 end,
        janela_busca = case when janela_busca < now() - interval '1 hour' then now() else janela_busca end
    where membro = p_kid and (janela_busca < now() - interval '1 hour' or buscas < 8);
    if not found then raise exception 'Você atingiu o limite de pedidos. Tente mais tarde.'; end if;
    select membro into outro from suiri_amigos.perfis
    where codigo = codigo_busca and membro <> p_kid and suiri_amigos.liberado(membro);
    if outro is not null then
        if (select count(*) from suiri_amigos.amizades where p_kid in (primeiro, segundo)) >= 50 then
            raise exception 'A lista de amizades está cheia.';
        end if;
        insert into suiri_amigos.amizades(primeiro, segundo, autor)
        values (least(p_kid, outro), greatest(p_kid, outro), p_kid)
        on conflict (primeiro, segundo) do nothing;
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

create function suiri_amigos.encerrar_salas(p_amizade uuid, p_kid uuid) returns void
language plpgsql set search_path = '' as $$
declare sala uuid;
begin
    for sala in
        update suiri_amigos.salas s set expira = now()
        from suiri_amigos.amizades a
        where a.id = s.amizade and s.expira > now()
          and (a.id = p_amizade or p_kid in (a.primeiro, a.segundo))
        returning s.id
    loop
        perform realtime.send('{}'::jsonb, 'fim', 'amigos-figuras:' || sala, true);
    end loop;
end;
$$;

create function suiri_amigos.confirmar(p_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
    c suiri_amigos.confirmacoes%rowtype;
    sessao_atual uuid := (auth.jwt()->>'session_id')::uuid;
begin
    delete from suiri_amigos.confirmacoes where id = p_id and responsavel = auth.uid()
    returning * into c;
    if not found or c.criado_em <= now() - interval '5 minutes' or not suiri_amigos.pode_usar(c.kid, true)
       or sessao_atual is null or sessao_atual = c.sessao or not exists (
            select 1 from auth.sessions s where s.id = sessao_atual and s.user_id = auth.uid()
              and s.created_at >= c.criado_em
       ) or not exists (
            select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) m
            where m->>'method' = 'password'
       ) then
        raise exception 'Confirme a senha do responsável para continuar.';
    end if;
    if c.tarefa = 'ativar' then
        update suiri_amigos.perfis set liberado = true where membro = c.kid;
    elsif c.tarefa = 'desbloquear' then
        update suiri_amigos.amizades set bloqueio = null
        where id = c.amizade and bloqueio = c.kid;
        if not found then raise exception 'Contato indisponível.'; end if;
    else
        update suiri_amigos.amizades set
            primeiro_aprovou = primeiro_aprovou or primeiro = c.kid,
            segundo_aprovou = segundo_aprovou or segundo = c.kid
        where id = c.amizade and c.kid in (primeiro, segundo) and bloqueio is null
          and suiri_amigos.liberado(c.kid);
        if not found then raise exception 'Pedido indisponível.'; end if;
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

create function suiri_amigos.convidar(p_kid uuid, p_amizade uuid, p_jogo text) returns jsonb
language plpgsql set search_path = '' as $$
declare
    a suiri_amigos.amizades%rowtype;
    nova_sala uuid;
begin
    select * into a from suiri_amigos.amizades where id = p_amizade and p_kid in (primeiro, segundo);
    if not found then raise exception 'Amizade indisponível.'; end if;
    perform 1 from suiri_amigos.perfis where membro in (a.primeiro, a.segundo) order by membro for update;
    select * into a from suiri_amigos.amizades where id = p_amizade for update;
    if not found or not suiri_amigos.amizade_ativa(a) then raise exception 'Amizade indisponível.'; end if;
    delete from suiri_amigos.salas where amizade = a.id and expira <= now();
    if exists (
        select 1 from suiri_amigos.salas s join suiri_amigos.amizades amigos on amigos.id = s.amizade
        where s.expira > now() and suiri_amigos.amizade_ativa(amigos)
          and (amigos.primeiro in (a.primeiro, a.segundo) or amigos.segundo in (a.primeiro, a.segundo))
    ) then
        raise exception 'Já existe um convite ou partida em andamento.';
    end if;
    insert into suiri_amigos.salas(amizade, anfitriao, jogo, nivel)
    values (a.id, p_kid, split_part(p_jogo, ':', 1), split_part(p_jogo, ':', 2))
    returning id into nova_sala;
    return jsonb_build_object('id', nova_sala);
end;
$$;

create function suiri_amigos.jogar(p_acao text, p_kid uuid, p_id uuid, p_valor text) returns jsonb
language plpgsql set search_path = '' as $$
declare
    s suiri_amigos.salas%rowtype;
    a suiri_amigos.amizades%rowtype;
begin
    select * into s from suiri_amigos.salas where id = p_id and expira > now();
    if not found then raise exception 'Esta partida terminou.'; end if;
    select * into a from suiri_amigos.amizades where id = s.amizade and p_kid in (primeiro, segundo) for update;
    if not found or not suiri_amigos.amizade_ativa(a) then raise exception 'Partida indisponível.'; end if;
    select * into s from suiri_amigos.salas where id = p_id and expira > now() for update;
    if not found then raise exception 'Esta partida terminou.'; end if;

    if p_acao = 'aceitar' then
        if s.anfitriao = p_kid then raise exception 'O amigo precisa aceitar o convite.'; end if;
        if not s.aceita then
            update suiri_amigos.salas set aceita = true, expira = now() + interval '2 minutes' where id = s.id;
        end if;
    elsif p_acao = 'sair' then
        perform suiri_amigos.encerrar_salas(a.id, null);
    elsif not s.aceita then
        raise exception 'Aguarde o amigo aceitar a partida.';
    elsif p_acao = 'verificar' then
        update suiri_amigos.salas set expira = now() + interval '2 minutes' where id = s.id;
    elsif p_acao = 'reagir' then
        if p_valor is null or p_valor not in ('oi', 'jogar', 'boa', 'valeu', 'de_novo',
            'risada', 'alegria', 'raiva', 'tristeza', 'surpresa', 'medo', 'nojo') then
            raise exception 'Escolha uma figurinha do catálogo.';
        end if;
        if (case when a.primeiro = p_kid then s.reacao_primeiro else s.reacao_segundo end)
            > clock_timestamp() - interval '1500 milliseconds' then
            raise exception 'Aguarde um instante para mandar outra figurinha.';
        end if;
        update suiri_amigos.salas set
            reacao_primeiro = case when a.primeiro = p_kid then clock_timestamp() else reacao_primeiro end,
            reacao_segundo = case when a.segundo = p_kid then clock_timestamp() else reacao_segundo end
        where id = s.id;
        perform realtime.send(jsonb_build_object('figura', p_valor, 'anfitriao', s.anfitriao = p_kid),
            'figurinha', 'amigos-figuras:' || s.id, true);
    end if;
    return jsonb_build_object('ok', true);
end;
$$;

create function suiri_amigos.operar(p_acao text, p_kid uuid, p_alvo uuid, p_valor text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    desafio uuid;
    a suiri_amigos.amizades%rowtype;
begin
    if auth.uid() is null then raise exception 'Entre na sua conta para usar Amigos Kids.'; end if;
    if p_acao = 'perfis' then
        return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nome', suiri_amigos.nome_curto(m.nome)) order by m.nome)
            from public.membros m join suiri_amigos.responsaveis r on r.familia = m.familia_id
            where r.membro = auth.uid() and suiri_amigos.pode_usar(m.id, true)), '[]'::jsonb);
    end if;
    if p_acao = 'confirmar' then return suiri_amigos.confirmar(p_alvo); end if;
    if not suiri_amigos.pode_usar(p_kid) then raise exception 'Escolha um perfil Kids do seu lar.'; end if;
    perform suiri_amigos.criar_codigo(p_kid);
    case p_acao
        when 'listar' then return suiri_amigos.painel(p_kid);
        when 'pedir' then return suiri_amigos.pedir(p_kid, p_valor);
        when 'convidar' then return suiri_amigos.convidar(p_kid, p_alvo, p_valor);
        when 'aceitar', 'sair', 'reagir', 'verificar' then
            return suiri_amigos.jogar(p_acao, p_kid, p_alvo, p_valor);
        when 'preparar' then
            if p_valor is null or p_valor not in ('ativar', 'aprovar', 'desbloquear')
               or not suiri_amigos.pode_usar(p_kid, true) then
                raise exception 'Acesse pela conta do responsável.';
            end if;
            insert into suiri_amigos.confirmacoes (responsavel, sessao, kid, tarefa, amizade)
            values (auth.uid(), (auth.jwt()->>'session_id')::uuid, p_kid, p_valor, p_alvo)
            on conflict (responsavel) do update set id = gen_random_uuid(), sessao = excluded.sessao,
                kid = excluded.kid, tarefa = excluded.tarefa, amizade = excluded.amizade, criado_em = clock_timestamp()
            returning id into desafio;
            return jsonb_build_object('desafio', desafio);
        when 'desativar' then
            if not suiri_amigos.pode_usar(p_kid, true) then raise exception 'Acesse pela conta do responsável.'; end if;
            update suiri_amigos.perfis set liberado = false where membro = p_kid;
            update suiri_amigos.amizades set primeiro_aprovou = primeiro_aprovou and primeiro <> p_kid,
                segundo_aprovou = segundo_aprovou and segundo <> p_kid where p_kid in (primeiro, segundo);
            perform suiri_amigos.encerrar_salas(null, p_kid);
        when 'bloquear', 'remover', 'denunciar' then
            select * into a from suiri_amigos.amizades where id = p_alvo and p_kid in (primeiro, segundo) for update;
            if not found or (a.bloqueio is not null and a.bloqueio <> p_kid) then raise exception 'Contato indisponível.'; end if;
            perform suiri_amigos.encerrar_salas(a.id, null);
            if p_acao = 'remover' and a.bloqueio is null then
                delete from suiri_amigos.amizades where id = a.id;
            else
                if p_acao = 'denunciar' and a.bloqueio is null then
                    insert into suiri_amigos.denuncias(autoria, contato)
                    values (p_kid, case when a.primeiro = p_kid then a.segundo else a.primeiro end);
                end if;
                update suiri_amigos.amizades set bloqueio = p_kid, primeiro_aprovou = false, segundo_aprovou = false
                where id = a.id;
            end if;
        else raise exception 'Ação indisponível.';
    end case;
    return jsonb_build_object('ok', true);
end;
$$;

create function public.suiri_arcade_amigos(p_acao text, p_kid uuid default null, p_alvo uuid default null,
    p_valor text default null) returns jsonb
language sql set search_path = '' as $$
    select suiri_amigos.operar(p_acao, p_kid, p_alvo, p_valor);
$$;

create function suiri_amigos.pode_topico(p_topico text, p_envio boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare id_sala uuid;
begin
    if p_topico is null or p_topico !~ '^amigos-(jogo|figuras):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       or (p_envio and split_part(p_topico, ':', 1) <> 'amigos-jogo') then
        return false;
    end if;
    id_sala := split_part(p_topico, ':', 2)::uuid;
    return exists (
        select 1 from suiri_amigos.salas s join suiri_amigos.amizades a on a.id = s.amizade
        where s.id = id_sala and s.aceita and s.expira > now() and suiri_amigos.amizade_ativa(a)
          and (suiri_amigos.pode_usar(a.primeiro) or suiri_amigos.pode_usar(a.segundo))
    );
end;
$$;

revoke all on all functions in schema suiri_amigos from public, anon, authenticated;
grant execute on function suiri_amigos.operar(text, uuid, uuid, text), suiri_amigos.pode_topico(text, boolean) to authenticated;
revoke all on function public.suiri_arcade_amigos(text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.suiri_arcade_amigos(text, uuid, uuid, text) to authenticated;

create policy amigos_arcade_recebe on realtime.messages for select to authenticated
using (extension = 'broadcast' and (select suiri_amigos.pode_topico(realtime.topic(), false)));
create policy amigos_arcade_joga on realtime.messages for insert to authenticated
with check (extension = 'broadcast' and (select suiri_amigos.pode_topico(realtime.topic(), true)));

commit;
