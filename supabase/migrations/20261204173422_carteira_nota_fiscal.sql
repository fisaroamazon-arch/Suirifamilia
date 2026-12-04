-- Protege os dois lados de uma transferência contra edição e exclusão isoladas.
-- A função de transferência já grava ambos na mesma transação.
drop policy if exists suiri_transferencia_interna_insert on public.transacoes;
create policy suiri_transferencia_interna_insert on public.transacoes
    as restrictive for insert to authenticated
    with check (lower(btrim(coalesce(categoria, ''))) not in ('transferência', 'transferencia'));
drop policy if exists suiri_transferencia_interna_update on public.transacoes;
create policy suiri_transferencia_interna_update on public.transacoes
    as restrictive for update to authenticated
    using (lower(btrim(coalesce(categoria, ''))) not in ('transferência', 'transferencia'))
    with check (lower(btrim(coalesce(categoria, ''))) not in ('transferência', 'transferencia'));
drop policy if exists suiri_transferencia_interna_delete on public.transacoes;
create policy suiri_transferencia_interna_delete on public.transacoes
    as restrictive for delete to authenticated
    using (lower(btrim(coalesce(categoria, ''))) not in ('transferência', 'transferencia'));

alter table public.transacoes
    add column if not exists suiri_nfce_chave text,
    add column if not exists suiri_nfce_itens jsonb;
create unique index if not exists suiri_nfce_chave_familia
    on public.transacoes(familia_id, suiri_nfce_chave);

create or replace function public.suiri_importar_nfce(
    p_chave text, p_data date, p_loja text, p_total numeric, p_itens jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    uid uuid := auth.uid();
    perfil public.membros%rowtype;
    data_local date := (now() at time zone 'America/Sao_Paulo')::date;
    transacao_id uuid;
    produtos jsonb;
begin
    if uid is null then raise exception 'Entre na sua conta para importar a nota'; end if;
    select * into perfil from public.membros where id = uid;
    if not found or perfil.familia_id is null or coalesce(perfil.eh_kids, false) or perfil.papel = 'dependente'
       or perfil.permissoes->>'gastos' = 'false' then
        raise exception 'O perfil precisa de permissão de finanças';
    end if;
    if p_chave is null or p_chave !~ '^[0-9]{6}[0-9A-Z]{14}65[0-9]{22}$'
       or p_data is null or p_data < date '2006-01-01' or p_data > data_local
       or substring(p_chave, 3, 4) <> to_char(p_data, 'YYMM')
       or p_loja is null or length(btrim(p_loja)) not between 1 and 170
       or p_total is null or p_total <= 0 or p_total > 1000000 or p_total <> round(p_total, 2) then
        raise exception 'Confira chave, data, estabelecimento e valor da nota';
    end if;
    if jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'A lista de produtos é inválida'; end if;
    if jsonb_array_length(p_itens) > 300 or pg_column_size(p_itens) > 150000 then
        raise exception 'A lista ultrapassa o limite de importação';
    end if;
    if exists (
        select 1 from jsonb_array_elements(p_itens) as itens(item)
        where jsonb_typeof(item) is distinct from 'object'
           or jsonb_typeof(item->'nome') is distinct from 'string'
           or length(btrim(item->>'nome')) not between 1 and 200
           or jsonb_typeof(item->'categoria') is distinct from 'string'
           or length(item->>'categoria') not between 1 and 80
           or jsonb_typeof(item->'quantidade') is distinct from 'number'
           or jsonb_typeof(item->'valor_unitario') is distinct from 'number'
           or case when jsonb_typeof(item->'quantidade') = 'number' then (item->>'quantidade')::numeric not between 0.0001 and 1000000 else true end
           or case when jsonb_typeof(item->'valor_unitario') = 'number' then (item->>'valor_unitario')::numeric not between 0 and 1000000 else true end
           or (item ? 'total' and (jsonb_typeof(item->'total') <> 'number'
                or case when jsonb_typeof(item->'total') = 'number' then (item->>'total')::numeric not between 0 and 1000000 else true end))
    ) then raise exception 'Confira os produtos da nota'; end if;

    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'nome', btrim(item->>'nome'), 'categoria', item->>'categoria',
        'quantidade', item->'quantidade', 'valor_unitario', item->'valor_unitario', 'total', item->'total'
    )) order by posicao), '[]'::jsonb) into produtos
    from jsonb_array_elements(p_itens) with ordinality as itens(item, posicao);
    perform pg_advisory_xact_lock(hashtext(perfil.familia_id::text), hashtext('suiri:v7:finance'));
    insert into public.transacoes
        (familia_id, membro_id, tipo, escopo, eh_privado, descricao, categoria, valor, data_transacao,
         suiri_compra_id, suiri_nfce_chave, suiri_nfce_itens)
    values (perfil.familia_id, uid, 'saida', 'casa', false, 'NFC-e · ' || btrim(p_loja), 'Supermercado',
        p_total, p_data, gen_random_uuid(), p_chave, produtos)
    on conflict (familia_id, suiri_nfce_chave) do nothing
    returning id into transacao_id;
    return jsonb_build_object('ok', true, 'repetida', transacao_id is null, 'transacao_id', transacao_id);
end $$;
revoke all on function public.suiri_importar_nfce(text,date,text,numeric,jsonb) from public, anon;
grant execute on function public.suiri_importar_nfce(text,date,text,numeric,jsonb) to authenticated;

-- Mantém a classificação após a máscara de privacidade aplicada pelo extrato.
do $$
declare
    definicao text := pg_get_functiondef('public.suiri_extrato_v7(date,date,date,uuid)'::regprocedure);
    categoria_marcador text := 'else t.categoria end';
    transferencia_marcador text := $marca$coalesce(t.categoria = 'Transferência', false)$marca$;
    transferencia text := $expr$lower(btrim(coalesce(t.categoria, ''))) in ('transferência', 'transferencia')$expr$;
    marcacao text := $expr$, 'nota_fiscal', t.suiri_nfce_chave is not null$expr$;
begin
    if strpos(definicao, '''nota_fiscal''') > 0 then return; end if;
    if strpos(definicao, categoria_marcador) = 0 then raise exception 'Versão inesperada do extrato V7'; end if;
    if strpos(definicao, '''transferencia_interna''') = 0 then
        marcacao := marcacao || ', ''transferencia_interna'', ' || transferencia;
    elsif strpos(definicao, transferencia_marcador) > 0 then
        definicao := replace(definicao, transferencia_marcador, transferencia);
    else
        raise exception 'Versão inesperada da classificação da transferência';
    end if;
    execute replace(definicao, categoria_marcador, categoria_marcador || marcacao);
end $$;

-- A chave e os itens da nota só são escritos pela operação de importação.
drop policy if exists suiri_nfce_importada_insert on public.transacoes;
create policy suiri_nfce_importada_insert on public.transacoes
    as restrictive for insert to authenticated
    with check (suiri_nfce_chave is null and suiri_nfce_itens is null);
drop policy if exists suiri_nfce_importada_update on public.transacoes;
create policy suiri_nfce_importada_update on public.transacoes
    as restrictive for update to authenticated
    using (suiri_nfce_chave is null)
    with check (suiri_nfce_chave is null and suiri_nfce_itens is null);
