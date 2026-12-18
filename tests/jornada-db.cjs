const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const fs = require('fs'),
  assert = require('node:assert/strict');
const migration = (name) =>
  fs.readFileSync(
    'supabase/migrations/' + fs.readdirSync('supabase/migrations').find((n) => n.endsWith(name + '.sql')),
    'utf8',
  );
const db = new PGlite({ extensions: { pgcrypto } }),
  id = () => crypto.randomUUID();
const [ana, bia, kid, fora, lar, lar2, sessao] = Array.from({ length: 7 }, id);
const q = async (s, a = []) => (await db.query(s, a)).rows;
const one = async (s, a = []) => Object.values((await q(s, a))[0])[0];
const api = (acao, u, a = {}) =>
  one('select public.suiri_jornada_v1($1,$2,$3)', [acao, u, JSON.stringify(a)]).catch((e) => {
    if (acao === 'finalizar') console.error(e.message, e.where);
    throw e;
  });
const eu = (acao, a = {}, u = ana) => api(acao, u, { lar: u === fora ? lar2 : lar, perfil: u, sessao, ...a });
async function banco() {
  const base = fs.readFileSync('tests/database.cjs', 'utf8').split('await db.exec(`')[1].split('`);')[0];
  await db.exec(base);
  for (const arquivo of ['02_ATUALIZAR_V7', '05_MISSOES_PARCIAIS_V7163', '03_TRANSFERENCIAS_V71'])
    await db.exec(fs.readFileSync('supabase/' + arquivo + '.sql', 'utf8'));
  await db.exec(migration('kids_e_categorias'));
  await db.exec(`create role service_role;
 create schema extensions;create extension pgcrypto with schema extensions;
 create schema vault;create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
 create function vault.create_secret(text,text) returns void language sql as $$insert into vault.decrypted_secrets values($2,$1)$$;
 create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
 alter table membros add column if not exists avatar_url text;
 alter table agenda_financeira add column if not exists data_vencimento date,add column if not exists categoria text,add column if not exists eh_privado boolean;
 alter table missoes add column if not exists categoria text;
 grant select,update,delete,insert on agenda_financeira,transacoes to authenticated;
 create policy teste_agenda on agenda_financeira for all to authenticated using(true) with check(true);
 create policy teste_extrato on transacoes for all to authenticated using(true) with check(true);`);
  await db.exec(migration('carteira_nota_fiscal'));
  await db.exec(migration('minha_jornada'));
  await db.exec(migration('ajustes_jornada'));
  await db.exec(migration('resumo_familiar_mensal'));
  await db.exec("select vault.create_secret('ficticio','jornada_anon_empresa')");
  await q("insert into familias(id,nome_familia) values($1,'Casa A'),($2,'Casa B')", [lar, lar2]);
  for (const [u, n] of [
    [ana, 'Ana'],
    [bia, 'Bia'],
    [kid, 'Cris'],
    [fora, 'Dan'],
  ]) {
    await q('insert into auth.users values($1)', [u]);
    await q('insert into auth.sessions values($1,$2,null)', [sessao, u]);
    await q('insert into membros(id,familia_id,nome,papel,eh_kids) values($1,$2,$3,$4,$5)', [
      u,
      u === fora ? lar2 : lar,
      n,
      u === kid ? 'dependente' : u === ana ? 'adm' : 'adulto',
      u === kid,
    ]);
  }
}
async function teste() {
  await banco();
  await eu('ver');
  const { normalizar, vencimento } = await import('../supabase/functions/minha-jornada/retrato.ts');
  await require('./mes-familia.cjs')({db,q,eu,ana,bia,fora,kid,lar,normalizar,id});
  const { documento, pessoal, executar } = await import('../supabase/functions/minha-jornada/index.ts');
  const { publico } = await import('../supabase/functions/suiri-empresa/index.ts');
  const { hash } = await import('../supabase/functions/_shared/jornada.ts');
  assert.equal(documento('12.abc.345/01DE-35'), '12ABC34501DE35');
  assert.equal(documento('19131243000198'), '');
  assert.equal(vencimento('2028-01', 31, true), '2028-02-29');
  assert.equal(vencimento('2027-02', 31, false), '2027-02-28');
  assert.equal(vencimento('2026-12', 5, true), '2027-01-05');
  const token = (x) => 'fake.' + Buffer.from(JSON.stringify(x)).toString('base64url') + '.fake';
  const anon = token({ role: 'anon', ref: 'xmtgkqecouemctfzstvg' });
  await q("update vault.decrypted_secrets set decrypted_secret=$1 where name='jornada_anon_empresa'", [anon]);
  const req = (b, h = {}) =>
    new Request('https://teste.invalid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...h },
      body: JSON.stringify(b),
    });
  const login = { Authorization: 'Bearer ' + token({ session_id: sessao }) };
  const edge = pessoal(api, 'https://teste.invalid', 'anon', async (a) =>
    a.endsWith('/user') ? Response.json({ id: ana }) : new Response('', { status: 404 }),
  );
  const perfil = { lar, perfil: ana };
  assert.equal((await edge(req({ acao: 'ver' }))).status, 401);
  assert.equal((await edge(req({ ...perfil, acao: 'ver', perfil: bia }, login))).status, 403);
  assert.equal((await edge(req({ ...perfil, acao: 'portal' }, login))).status, 200);
  assert.equal((await edge(req({ ...perfil, acao: 'iniciar' }, login))).status, 409);
  assert.equal((await edge(req({ ...perfil, acao: 'lote' }, login))).status, 401);
  for (const [acao, a, u] of [
    ['iniciar', { perfil: kid }],
    ['iniciar', {}, kid],
    ['ver', { perfil: bia }],
    ['coletiva', { lar }, fora],
    ['ver', { sessao: id() }],
    ['ver', { perfil: kid }],
  ]) {
    await assert.rejects(eu(acao, a, u));
  }
  const hoje = await one('select jornada.hoje()::text');
  const shift = (s, n) => new Date(+new Date(s + 'T12:00Z') + n * 86400000).toISOString().slice(0, 10);
  const semana = await one('select jornada.segunda(jornada.hoje())::text'),
    inicio = shift(semana, -7),
    fim = shift(semana, -1);
  const nova = async (u = ana) => {
    const pedido = await hash(id()),
      chave = await hash(id()),
      dados = { cnpj: '19131243000197', pedido, chave, email: 'teste@exemplo.invalid' };
    assert.deepEqual(await eu('iniciar', dados, u), { pedido });
    assert.equal((await eu('iniciar', dados, u)).erro, 'existente');
    const geracao = (await eu('estado', {}, u)).geracao;
    return { pedido, chave, geracao };
  };
  const segundaSessao = id();
  await q('insert into auth.sessions values ($1,$2,null)', [segundaSessao, ana]);
  const guest = id(),
    sg = id();
  await q('insert into auth.users values ($1)', [guest]);
  await q('insert into auth.sessions values ($1,$2,null)', [sg, guest]);
  await assert.rejects(api('ver', guest, { perfil: ana, lar, sessao: sg }));
  await assert.rejects(api('coletiva', guest, { perfil: guest, lar, sessao: sg }));
  const { pedido, chave, geracao } = await nova();
  assert.deepEqual(
    await one(
      "select public.suiri_jornada_v1('lote',null,jsonb_build_object('rotina',encode(extensions.hmac(floor(extract(epoch from now())/60)::text,jornada.segredo('rotina'),'sha256'),'hex')))",
    ),
    [geracao],
  );
  assert.equal(await api('lote', null, { rotina: '1'.repeat(64) }), null);
  const e2 = await eu('estado', { sessao: segundaSessao });
  assert.equal(e2.geracao, geracao);
  assert.equal(e2.estado, 'pendente');
  assert(!('pedido' in e2 || 'chave' in e2));
  console.log('Sessão 2 recupera o pedido pelo servidor. Convidado sem lar bloqueado.');
  const consultar = publico(api),
    consulta = () => consultar(req({ acao: 'consultar_pedido', pedido }));
  assert.equal((await consultar(req({ acao: 'ver', pedido }))).status, 404);
  assert.equal((await consultar(req({ acao: 'consultar_pedido', pedido, url: 'destino' }))).status, 404);
  const resposta = await consulta();
  assert.equal(resposta.headers.get('cache-control'), 'no-store');
  const c = await resposta.json();
  assert.equal(c.desafio, await hash(chave));
  assert.equal(c.destino, 'A*** • t***@e***');
  assert.deepEqual(Object.keys(c).sort(), ['cnpj', 'desafio', 'destino', 'expira_em']);
  assert.deepEqual(c, await (await consulta()).json());
  assert(await one('select length(chave)>64 from jornada.vinculo'));
  const via = async (d, vid = geracao) =>
    executar(api, vid, async (url, o) => {
      assert.equal(url, 'https://xmtgkqecouemctfzstvg.supabase.co/functions/v1/suiri-familia');
      assert.equal(o.headers.Authorization, 'Bearer ' + anon);
      assert(!new Headers(o.headers).has('Origin'));
      if (vid === geracao) assert.equal(JSON.parse(o.body).chave, chave);
      return Response.json(d);
    });
  await via({ estado: 'sem_vinculo' });
  assert.equal((await eu('estado')).estado, 'pendente');
  const reservada = await api('reservar', null, { id: geracao });
  assert.equal(await api('reservar', null, { id: geracao }), null);
  await api('finalizar', null, { ...reservada, retrato: { estado: 'sem_vinculo' } });
  const orig = id(),
    dia = fim,
    antes = shift(hoje, -89);
  let tempo = Math.max(Date.parse(hoje + 'T00:00:00-03:00'), Date.now() - 60000);
  const folha = {
    id: id(),
    inicio,
    fim,
    data: hoje,
    pago: true,
    bruto_centavos: 300000,
    liquido_centavos: 272000,
  };
  const debitos = ['vale', 'consumo'].map((tipo, j) => ({
    tipo,
    id: tipo + ':1',
    origem: dia,
    data: hoje,
    valor_centavos: j ? 8000 : 20000,
    fechamento: folha.id,
  }));
  const financeiro = { dia: 31, mes_seguinte: true, renda_fixa_centavos: 300000, folhas: [folha], debitos };
  const retrato = () => ({
    estado: 'vinculado',
    versao: 1,
    origem: orig,
    gerado_em: new Date((tempo += 750)).toISOString(),
    empresa: 'Fictícia',
    hoje,
    desde: antes + 'T00:00:00-03:00',
    campos: ['missoes', 'xp', 'tempo', 'folgas', 'contribuicoes', 'financeiro', 'estatisticas', 'retroativo'],
    missoes: [
      {
        id: '1',
        titulo: 'Reposição',
        fim: dia + 'T10:15:00-03:00',
        papel: 'ajudante',
        segundos: 3600,
        subtarefas: [{ titulo: 'Heineken', opcional: false }],
      },
      {
        id: '2',
        titulo: 'Reposição',
        fim: dia + 'T10:30:00-03:00',
        papel: 'responsavel',
        segundos: 1800,
        subtarefas: [],
      },
    ],
    semanas: [
      {
        inicio: semana,
        fim: shift(semana, 6),
        parcial: true,
        segundos_trabalhados: null,
        missoes_concluidas: 1,
      },
      { inicio, fim, parcial: false, segundos_trabalhados: 145800, missoes_concluidas: 18 },
    ],
    dias: [{ dia, xp_centesimos: 3600, segundos: 3600 }],
    folgas: [hoje],
    financeiro,
  });
  const somar = () =>
    one(
      "select coalesce(sum(case when tipo='entrada' then valor else -valor end),0)::int from transacoes where membro_id=$1",
      [ana],
    );
  const mensal = normalizar(
    {
      ...retrato(),
      hoje: '2026-12-28',
      gerado_em: '2026-12-28T15:00:00Z',
      desde: '2026-10-01T03:00:00Z',
      campos: ['financeiro'],
      financeiro: {
        ...financeiro,
        debitos: [],
        folhas: [
          { ...folha, inicio: '2026-11-27', fim: '2026-12-01', data: '2026-12-15', liquido_centavos: 300000 },
        ],
      },
    },
    null,
  );
  assert.equal(
    mensal.itens.filter((i) => i.tipo === 'fixa' && ['2026-11', '2026-12'].includes(i.competencia)).length,
    0,
  );
  const diaria = normalizar(
    { ...retrato(), financeiro: { ...financeiro, folhas: [], debitos: [], renda_fixa_centavos: null } },
    null,
  );
  assert.equal(diaria.itens.length, 0);
  console.log('Fechamento entre meses e diarista sem folha passaram.');
  const semanaSo = normalizar({ ...retrato(), campos: ['contribuicoes'] }, null);
  assert.deepEqual(
    semanaSo.linhas.map((l) => l.tipo),
    ['semana', 'semana'],
  );
  assert(!semanaSo.itens);
  const aberto = {
    ...financeiro,
    folhas: [],
    debitos: debitos.map((d) => ({ ...d, fechamento: null, data: shift(hoje, 1) })),
  };
  await via({ ...retrato(), financeiro: aberto });
  const agenda = () => one("select id from agenda_financeira where categoria='Vale' and membro_id=$1", [ana]);
  const original = await agenda();
  assert(original);
  assert.equal(await somar(), 0);
  assert.equal((await consulta()).status, 404);
  assert.equal((await eu('coletiva')).cartoes.length, 0);
  const primeiro = retrato();
  for (let i = 0; i < 3; i++) {
    await via(primeiro);
    assert.equal(await somar(), 2720);
  }
  await via(retrato());
  assert.equal(await agenda(), original);
  assert.equal(await one('select count(*)::int from transacoes'), 3);
  assert.equal(await one("select count(*)::int from jornada.dados where tipo='dia'"), 1);
  const minha = await eu('ver');
  assert.equal(minha.dados.find((x) => x.tipo === 'dia').valor.xp_centesimos, 3600);
  assert.equal(minha.dados.find((x) => x.tipo === 'dia').valor.segundos, 3600);
  assert.equal(minha.dados.filter((x) => x.tipo === 'missao').length, 2);
  assert.equal((await eu('ver', {}, bia)).dados.length, 0);
  assert.equal(minha.xp_casa, 0);
  await q("select set_config('request.jwt.claim.sub',$1,false)", [bia]);
  await db.exec('set role authenticated');
  await assert.rejects(q('select * from jornada.vinculo'));
  await assert.rejects(api('reservar', null, { id: geracao }));
  assert.equal((await q('select * from agenda_financeira')).length, 0);
  assert.equal((await q('select * from transacoes')).length, 0);
  assert.equal((await one('select suiri_extrato_v7()')).length, 0);
  await db.exec('reset role');
  const missao = id();
  await q(
    "insert into missoes(id,familia_id,titulo,status,escopo,criado_por,recorrencia_tipo) values($1,$2,'Mesa','pendente','casa',$3,'diaria_24h')",
    [missao, lar, ana],
  );
  const op = async (u, action = 'complete', opid = id()) => {
    await q("select set_config('request.jwt.claim.sub',$1,false)", [u]);
    const r = await one("select suiri_operacao_v7($1,'mission',$2,$3)", [opid, u, { action, id: missao }]);
    await q("select set_config('request.jwt.claim.sub','',false)");
    return r;
  };
  const opid = id();
  await op(bia, 'complete', opid);
  await op(bia, 'complete', opid);
  assert.equal((await eu('ver', {}, bia)).casa.length, 1);
  assert.equal((await eu('ver')).casa.length, 0);
  await op(ana);
  await op(bia, 'reopen');
  assert.equal((await eu('ver', {}, bia)).casa.length, 0);
  assert.equal((await eu('ver')).casa.length, 1);
  await op(bia);
  await q("update missoes set proxima_execucao=now()-interval '1 hour'");
  await op(ana, 'reset');
  await op(bia);
  assert.equal((await eu('ver', {}, bia)).casa.length, 2);
  await q('update jornada.casa set fim=$1', [dia + 'T22:40-03']);
  await eu('preferencias', { casa: true }, bia);
  await eu('preferencias', { trabalho: true, inteira: true, semana });
  assert.equal((await eu('coletiva')).cartoes.length, 0);
  await db.exec(
    "update jornada.preferencia set casa=casa-14,trabalho=trabalho-7,semanal=true,folga=true,hora='00:00',silencio_de='00:00',silencio_ate='00:00'",
  );
  for (let i = 0; i < 3; i++) await q('select jornada.destacar($1)', [lar]);
  assert.equal(await one('select count(*)::int from jornada.destaque'), 1);
  assert.equal((await eu('estado')).avisos, true);
  assert.equal((await eu('aviso', { tipo: 'semana' })).enviar, true);
  assert.equal((await eu('aviso', { tipo: 'semana' })).enviar, false);
  assert.equal((await eu('aviso', { tipo: 'folga' })).enviar, true);
  assert.deepEqual(await eu('aviso', { tipo: 'folga' }), { enviar: false, retirar: false });
  assert.deepEqual(await eu('aviso', { tipo: 'folga', sessao: segundaSessao }), {
    enviar: false,
    retirar: false,
  });
  assert.equal((await eu('aviso', { tipo: 'semana', sessao: segundaSessao })).enviar, false);
  const h = await eu('ver', { sessao: segundaSessao });
  assert.equal(h.dados.find((x) => x.tipo === 'dia').valor.xp_centesimos, 3600);
  assert.equal((await eu('coletiva', { sessao: segundaSessao })).cartoes.length, 2);
  // Reutiliza o retrato sincronizado e o histórico de reaberturas, sem popular o resumo à mão.
  const painelDoMes = await eu('ver', { mes_familiar: dia.slice(0,7) + '-01', sessao: segundaSessao });
  const noDia = (membro) => painelDoMes.pessoas.find(p => p.membro === membro)
    .semanas.find(s => s.de <= dia && s.ate >= dia);
  assert.equal(noDia(bia).casa, 2);
  assert.equal(noDia(bia).empresa, null);
  // O retrato simula o formato semanal anterior, sem divisão de uma semana entre meses.
  const mesmaCompetencia = inicio.slice(0,7) === fim.slice(0,7);
  assert.equal(noDia(ana).empresa, mesmaCompetencia ? 18 : null);
  assert.equal(noDia(ana).segundos, mesmaCompetencia ? 145800 : null);
  const cards = (await eu('coletiva')).cartoes;
  assert.deepEqual(cards, [
    {
      membro: ana,
      nome: 'Ana',
      inicio,
      fim,
      segundos_trabalhados: 145800,
      missoes_concluidas: 18,
      parcial: false,
    },
    { membro: bia, nome: 'Bia', inicio, fim, casa: 2 },
  ]);
  assert.equal((await eu('coletiva', {}, fora)).cartoes.length, 0);
  assert.deepEqual((await eu('coletiva', { perfil: kid })).cartoes, cards);
  await assert.rejects(eu('agradecer', { inicio, destino: bia }));
  await eu('agradecer', { inicio, destino: bia, confirmar: true });
  await eu('agradecer', { inicio, destino: bia, confirmar: true });
  assert.equal((await eu('ver', {}, bia)).agradecimentos.length, 1);
  await via({
    ...retrato(),
    semanas: [{ inicio, fim, segundos_trabalhados: null, parcial: true, missoes_concluidas: 2 }],
    folgas: [],
  });
  assert.equal(
    (await eu('ver')).dados.some((x) => x.tipo === 'folga'),
    false,
  );
  assert.deepEqual(await eu('aviso', { tipo: 'folga' }), { enviar: false, retirar: true });
  const semPonto = (await eu('coletiva')).cartoes[0];
  assert(semPonto.parcial);
  assert(!('segundos_trabalhados' in semPonto));
  await executar(api, geracao, async () => {
    throw new TypeError('rede');
  });
  assert.equal((await eu('estado')).estado, 'ativo');
  assert.equal((await eu('coletiva', { sessao: segundaSessao })).cartoes.length, 1);
  await db.exec('update jornada.vinculo set proxima=now()');
  await via(retrato());
  assert.equal((await eu('coletiva', { sessao: segundaSessao })).cartoes.length, 2);
  await eu('preferencias', { trabalho: false }, ana);
  assert.equal((await eu('coletiva', { sessao: segundaSessao })).cartoes.length, 1);
  await eu('preferencias', { trabalho: true, inteira: true, semana }, ana);
  assert.equal((await eu('coletiva', { sessao: segundaSessao })).cartoes.length, 1);
  await db.exec('update jornada.preferencia set trabalho=trabalho-7 where trabalho is not null');
  assert.equal((await eu('coletiva', { sessao: segundaSessao })).cartoes.length, 2);
  console.log(
    'Revogação, falha de rede, recuperação, não retroatividade e deduplicação entre sessões passaram.',
  );
  await executar(api, geracao, async () => new Response('', { status: 401 }));
  assert.equal((await eu('estado')).estado, 'ativo');
  assert.equal((await eu('coletiva')).cartoes.length, 1);
  await db.exec('update jornada.vinculo set proxima=now()');
  await via({ ...retrato(), financeiro: { ...financeiro, folhas: [{ ...folha, liquido_centavos: 4 }] } });
  assert((await eu('ver')).financeiro.some((x) => x.revisao));
  assert.equal(await somar(), 2720);
  await via({
    ...retrato(),
    financeiro: { ...financeiro, folhas: [], debitos: [], renda_fixa_centavos: null },
  });
  assert.equal(await somar(), 0);
  await via({
    ...retrato(),
    financeiro: { ...financeiro, folhas: [{ ...folha, pago: false }], renda_fixa_centavos: null },
  });
  assert.equal(await somar(), 0);
  const pend = await eu('ver');
  await eu('pagamento', {
    item: pend.financeiro.find((x) => x.tipo === 'folha').item,
    escolha: 'confirmar',
    gerado: pend.gerado,
    confirmar: true,
  });
  assert.equal(await somar(), 2720);
  await via(retrato());
  assert.equal(await somar(), 2720);
  await db.exec(`insert into jornada.dados
   select id,membro,origem,'missao','antiga',jornada.hoje()-90,'{"titulo":"antigo","subtarefas":[{"titulo":"teste"}]}'::jsonb from jornada.vinculo where estado='ativo'
   union all select id,membro,origem,'dia','passado',jornada.hoje()-90,'{"xp_centesimos":3600,"segundos":3600}'::jsonb from jornada.vinculo where estado='ativo'
   union all select id,membro,origem,'semana','encerrada',jornada.hoje()-99,'{"missoes_concluidas":3}'::jsonb from jornada.vinculo where estado='ativo';`);
  await q('select jornada.reter()');
  await q('select jornada.reter()');
  assert.equal(
    await one("select count(*)::int from jornada.dados where id in ('antiga','encerrada','passado')"),
    0,
  );
  assert.equal(await one('select sum(tarefas)::int from jornada.mensal'), 1);
  const resumo = await eu('ver');
  assert.equal(resumo.meses[0].xp, 3600);
  assert(!JSON.stringify(resumo.meses).match(/titulo|valor|centavos|salario|antigo/));
  console.log('Limite de 90 dias e totais mensais restritos sem texto e sem valores passaram.');
  await via({ ...retrato(), campos: ['contribuicoes'] });
  assert((await eu('ver')).dados.every((x) => x.tipo === 'semana'));
  await via(retrato());
  assert((await eu('ver')).dados.every((x) => x.tipo === 'semana'));
  await via({ estado: 'sem_vinculo' });
  assert.equal((await eu('estado')).estado, 'livre');
  assert.equal((await eu('coletiva')).cartoes.length, 1);
  assert.equal(await somar(), 2720);
  const outro = await nova();
  await via(retrato(), outro.geracao);
  assert.equal(await somar(), 2720);
  const late = await api('reservar', null, { id: outro.geracao });
  await eu('desvincular', { geracao: outro.geracao });
  assert.equal(await api('finalizar', null, { ...late, retrato: normalizar(retrato(), null) }), null);
  await via({ estado: 'desvinculado' }, outro.geracao);
  assert.equal((await eu('ver')).dados.length, 0);
  await nova(bia);
  await db.exec("update jornada.vinculo set expira=now()-interval '1 minute'");
  assert.equal((await eu('estado', {}, bia)).estado, 'expirado');
  await q('update membros set familia_id=$1 where id=$2', [lar2, bia]);
  assert.equal((await eu('coletiva')).cartoes.length, 0);
  await assert.rejects(eu('ver', {}, bia));
  const reg = await nova(fora);
  const previsao = normalizar({ ...retrato(), financeiro: { ...financeiro, folhas: [], debitos: [] } }, null)
    .itens[0];
  await q(
    "insert into agenda_financeira(id,familia_id,membro_id,tipo_evento,valor,data_vencimento,descricao,pago)values($1,$2,$3,'recebimento',3000,$4,'Renda',false)",
    [id(), lar2, fora, previsao.data],
  );
  const livre = () => ({
    ...retrato(),
    origem: orig,
    financeiro: { ...financeiro, folhas: [], debitos: [] },
  });
  await via(livre(), reg.geracao);
  const anterior = await eu('ver', {}, fora);
  const candidato = anterior.financeiro.find((x) => x.agenda_manual);
  assert(candidato?.revisao);
  await eu(
    'pagamento',
    { escolha: 'associar', item: candidato.item, gerado: anterior.gerado, confirmar: true },
    fora,
  );
  await via(livre(), reg.geracao);
  assert.equal(
    await one('select count(*)::int from agenda_financeira where membro_id=$1 and data_vencimento=$2', [
      fora,
      previsao.data,
    ]),
    1,
  );
  await q(
    "insert into transacoes(id,familia_id,membro_id,tipo,valor,data_transacao,categoria) values($1,$2,$3,'saida',200,$4,'Adiantamento')",
    [id(), lar2, fora, dia],
  );
  await via({ ...retrato(), financeiro: { ...financeiro, renda_fixa_centavos: null } }, reg.geracao);
  const revisao = await eu('ver', {}, fora);
  const vale = revisao.financeiro.find((x) => x.extrato_manual);
  assert(!!vale);
  await eu(
    'pagamento',
    { escolha: 'conciliar', item: vale.item, gerado: revisao.gerado, confirmar: true },
    fora,
  );
  assert.equal(await one('select count(*)::int from transacoes where membro_id=$1 and valor=200', [fora]), 1);
  await eu('desvincular', { geracao: reg.geracao }, fora);
  await via({ estado: 'desvinculado' }, reg.geracao);
  const cancel = await nova(fora);
  await eu('desvincular', { geracao: cancel.geracao }, fora);
  await via({ estado: 'desvinculado' }, cancel.geracao);
  assert.equal(await one('select estado from jornada.vinculo where id=$1', [cancel.geracao]), 'revogar');
  await q('update jornada.vinculo set ate_revogar=now() where id=$1', [cancel.geracao]);
  await via({ estado: 'desvinculado' }, cancel.geracao);
  assert.equal((await q('select from jornada.vinculo where id=$1', [cancel.geracao])).length, 0);
  await q('select jornada.reter()');
  assert.equal(await one("select jornada.segunda(date '2027-01-01')::text"), '2026-12-28');
  assert.equal(await one('select count(*)::int from jornada.mensal'), 0);
  await q("update auth.sessions set not_after=now()-interval '1 second' where id=$1", [segundaSessao]);
  await assert.rejects(eu('ver', { sessao: segundaSessao }));
  // Para testar a liberação, use exclusivamente a pasta da revisão indicada, fora do repositório.
  // Todos os acessos permanecem locais. O teste não escreve nos arquivos de referência.
  if (process.env.SUIRI_PORTAL_TESTE) {
    const lerPortal = pessoal(api, 'https://teste.invalid', 'anon', async (url) => {
      if (url.endsWith('/user')) return Response.json({ id: ana, email: 'teste@exemplo.invalid' });
      assert(url.startsWith('https://fisaroamazon-arch.github.io/Suiri-empresa/'));
      return new Response(
        fs.readFileSync(
          require('node:path').join(
            process.env.SUIRI_PORTAL_TESTE,
            new URL(url).pathname.slice('/Suiri-empresa/'.length),
          ),
        ),
      );
    });
    const checar = await lerPortal(req({ ...perfil, acao: 'portal' }, login));
    assert((await checar.json()).pronto);
    const retorno = await lerPortal(req({ ...perfil, acao: 'iniciar', cnpj: '12.abc.345/01DE-35' }, login));
    const opaco = await retorno.json();
    assert.deepEqual(Object.keys(opaco), ['pedido']);
    assert(/^[0-9a-f]{64}$/.test(opaco.pedido));
    const privada = await api('reservar', null, { id: (await eu('estado')).geracao });
    assert(/^[0-9a-f]{64}$/.test(privada.chave));
    assert(privada.chave !== opaco.pedido);
    const publico2 = await (await consultar(req({ acao: 'consultar_pedido', pedido: opaco.pedido }))).json();
    assert(publico2.cnpj === '12ABC34501DE35');
    assert(publico2.desafio === (await hash(privada.chave)));
    console.log(
      'Fluxo com os arquivos exatos do portal em cópia isolada, CNPJ alfanumérico e sessão vencida passaram.',
    );
  }
  console.log('Jornada OK • duas famílias, permissões, extrato, atrasos, revogação e reconexão');
}
teste()
  .catch((e) => {
    console.error(
      e.message,
      e.detail,
      e.where,
      e.position,
      e.query?.slice(Math.max(0, e.position - 140), +e.position + 120),
      e.stack?.split('\n').slice(-4),
    );
    process.exitCode = 1;
  })
  .finally(() => db.close());
