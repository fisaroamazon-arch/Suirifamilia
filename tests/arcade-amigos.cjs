const assert = require('node:assert/strict');
const fs = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');

const db = new PGlite();
const donoA = crypto.randomUUID(), donoB = crypto.randomUUID(), estranho = crypto.randomUUID();
const kidA = crypto.randomUUID(), kidB = crypto.randomUUID();
const larA = crypto.randomUUID(), larB = crypto.randomUUID(), larC = crypto.randomUUID();
const sessaoA = crypto.randomUUID(), sessaoB = crypto.randomUUID();
const sql = fs.readFileSync('supabase/migrations/20261212014043_arcade_amigos_kids.sql', 'utf8');

async function como(usuario, sessao, acao, ...args) {
    const jwt = {sub:usuario, session_id:sessao, amr:[{method:'password'}]};
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(jwt)]);
    await db.exec('set role authenticated');
    try {
        if (typeof acao === 'function') return await acao();
        const [kid = null, alvo = null, valor = null] = args;
        return (await db.query('select public.suiri_arcade_amigos($1, $2, $3, $4) as r', [acao, kid, alvo, valor])).rows[0].r;
    } finally {
        await db.exec('reset role');
    }
}

async function confirmar(usuario, sessao, kid, tarefa, alvo = null) {
    const {desafio} = await como(usuario, sessao, 'preparar', kid, alvo, tarefa);
    await assert.rejects(como(usuario, sessao, 'confirmar', null, desafio), /senha/);
    const sessaoNova = crypto.randomUUID();
    await db.query('insert into auth.sessions values ($1, $2, clock_timestamp())', [sessaoNova, usuario]);
    await como(usuario, sessaoNova, 'confirmar', null, desafio);
    await assert.rejects(como(usuario, sessaoNova, 'confirmar', null, desafio), /senha/);
}

(async () => {
    await db.exec(`
        create role anon; create role authenticated;
        create schema auth; create schema realtime;
        create table auth.users(id uuid primary key);
        create table auth.sessions(id uuid primary key, user_id uuid, created_at timestamptz);
        create function auth.jwt() returns jsonb language sql stable as
          $$select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb$$;
        create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
        create table membros(id uuid primary key, familia_id uuid, papel text, nome text, eh_kids boolean);
        create table realtime.messages(extension text default 'broadcast', payload jsonb, event text, topic text, private boolean);
        create function realtime.topic() returns text language sql stable as $$select current_setting('realtime.topic', true)$$;
        create function realtime.send(p jsonb, e text, t text, privado boolean) returns void language sql as
          $$insert into realtime.messages(payload,event,topic,private) values(p,e,t,privado)$$;
        alter table realtime.messages enable row level security;
        grant usage on schema auth, realtime to authenticated;
        grant select, insert on realtime.messages to authenticated;
        grant select, insert, update on membros to authenticated;
    `);
    for (const [uid, lar, papel, nome, crianca] of [
        [donoA, larA, 'adm', 'Responsável A', false], [donoB, larB, 'adm', 'Responsável B', false],
        [kidA, larA, 'dependente', 'Lia Sobrenome', true], [kidB, larB, 'dependente', 'Caio Sobrenome', true],
        [estranho, larC, 'adm', 'Outro Lar', false]
    ]) {
        await db.query('insert into auth.users values ($1)', [uid]);
        await db.query('insert into membros values ($1,$2,$3,$4,$5)', [uid, lar, papel, nome, crianca]);
    }
    await db.query('insert into auth.sessions values ($1,$2,now()),($3,$4,now())', [sessaoA,donoA,sessaoB,donoB]);
    await db.exec(sql);
    const novoKid = crypto.randomUUID();
    await como(donoA, sessaoA, () => db.query("insert into membros values($1,$2,'dependente','Nova Criança',true)", [novoKid, larA]));
    assert.equal((await db.query('select count(*)::int as n from suiri_amigos.perfis where membro=$1', [novoKid])).rows[0].n, 1);

    const a = await como(donoA, sessaoA, 'listar', kidA);
    const b = await como(donoB, sessaoB, 'listar', kidB);
    assert.match(a.codigo, /^[A-F0-9]{10}$/);
    assert.notEqual(a.codigo, b.codigo);
    assert.equal(a.liberado, false);
    assert.deepEqual(await como(donoA, sessaoA, 'perfis'), [
        {id:kidA,nome:'Lia'}, {id:novoKid,nome:'Nova'}
    ]);
    await assert.rejects(como(donoA, sessaoA, 'listar', kidB), /seu lar/);
    await assert.rejects(como(kidA, crypto.randomUUID(), 'preparar', kidA, null, 'ativar'), /responsável/);
    await como(kidA, crypto.randomUUID(), () => db.query("update membros set papel='adm', eh_kids=false where id=$1", [kidA]));
    assert.deepEqual(await como(kidA, crypto.randomUUID(), 'perfis'), []);
    await db.query("update membros set papel='dependente', eh_kids=true where id=$1", [kidA]);
    await assert.rejects(como(donoA, sessaoA, 'pedir', kidA, null, b.codigo), /liberar/);
    await confirmar(donoA, sessaoA, kidA, 'ativar');
    await confirmar(donoB, sessaoB, kidB, 'ativar');
    await como(donoA, sessaoA, 'pedir', kidA, null, b.codigo);

    const contato = (await como(donoA, sessaoA, 'listar', kidA)).amigos[0];
    assert.equal(contato.nome, null);
    await confirmar(donoA, sessaoA, kidA, 'aprovar', contato.id);
    assert.equal((await como(donoA, sessaoA, 'listar', kidA)).amigos[0].nome, null);
    await assert.rejects(como(donoA, sessaoA, 'convidar', kidA, contato.id, 'flappy:amador'), /indisponível/);
    await confirmar(donoB, sessaoB, kidB, 'aprovar', contato.id);
    assert.equal((await como(donoA, sessaoA, 'listar', kidA)).amigos[0].nome, 'Caio');
    const sala = (await como(donoA, sessaoA, 'convidar', kidA, contato.id, 'simon:avancado')).id;
    await assert.rejects(como(donoA, sessaoA, 'aceitar', kidA, sala), /amigo precisa/);
    await assert.rejects(como(estranho, crypto.randomUUID(), 'aceitar', kidB, sala), /seu lar/);
    await como(donoB, sessaoB, 'aceitar', kidB, sala);
    await como(donoA, sessaoA, 'verificar', kidA, sala);
    const conferir = (u, sessao, topico, envio) => como(u, sessao, async () =>
        (await db.query('select suiri_amigos.pode_topico($1,$2) as permitido', [topico, envio])).rows[0].permitido);
    assert.equal(await conferir(donoA, sessaoA, 'amigos-jogo:' + sala, true), true);
    assert.equal(await conferir(estranho, null, 'amigos-jogo:' + sala, false), false);
    assert.equal(await conferir(donoB, sessaoB, 'amigos-figuras:' + sala, false), true);
    assert.equal(await conferir(donoB, sessaoB, 'amigos-figuras:' + sala, true), false);
    await assert.rejects(como(donoA, sessaoA, 'reagir', kidA, sala, 'Uma mensagem de texto'), /catálogo/);
    await como(donoA, sessaoA, 'reagir', kidA, sala, 'risada');
    await assert.rejects(como(donoA, sessaoA, 'reagir', kidA, sala, 'nojo'), /Aguarde/);
    await como(donoB, sessaoB, 'reagir', kidB, sala, 'raiva');
    const figuras = await db.query("select payload from realtime.messages where event='figurinha' order by payload->>'figura'");
    assert.deepEqual(figuras.rows.map(x => x.payload), [
        {figura:'raiva',anfitriao:false}, {figura:'risada',anfitriao:true}
    ]);
    await como(donoB, sessaoB, 'denunciar', kidB, contato.id);
    assert.equal(await conferir(donoA, sessaoA, 'amigos-jogo:' + sala, false), false);
    await assert.rejects(como(donoA, sessaoA, 'verificar', kidA, sala), /terminou/);
    assert.deepEqual((await como(donoA, sessaoA, 'listar', kidA)).amigos, []);
    assert.equal((await db.query('select count(*)::int as n from suiri_amigos.denuncias')).rows[0].n, 1);
    console.log('Amigos Kids: códigos, confirmação do responsável, privacidade, convites, figurinhas e bloqueio verificados.');
})().catch(erro => {
    console.error(erro);
    process.exitCode = 1;
}).finally(() => db.close());
