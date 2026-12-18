// Limite de confiança entre o contrato do Empresa e as tabelas do Família.
// Nunca repassar um objeto externo inteiro, mesmo em uma categoria autorizada.
type Json = Record<string, any>;
const campos = [
  'missoes',
  'tempo',
  'xp',
  'financeiro',
  'folgas',
  'contribuicoes',
  'retroativo',
  'estatisticas',
];
const sp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' });
function exigir(ok: unknown): asserts ok {
  if (!ok) throw new Error('formato');
}
function numero(n: number) {
  exigir(Number.isSafeInteger(n) && n >= 0);
  return n;
}
function chave(id: string) {
  exigir(typeof id === 'string' && id.length > 0 && id.length <= 160);
  return id;
}
function data(s: string) {
  exigir(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      new Date(s + 'T12:00Z').toISOString().slice(0, 10) === s,
  );
  return s;
}
function instante(s: string) {
  exigir(
    typeof s === 'string' && /(Z|[+-]\d\d:\d\d)$/.test(s) &&
      Number.isFinite(Date.parse(s)),
  );
  return s;
}
function deslocar(s: string, n: number) {
  return new Date(Date.parse(data(s) + 'T12:00Z') + 86400000 * n).toISOString()
    .slice(0, 10);
}
export function vencimento(mes: string, dia: number, seguinte: boolean) {
  const dt = new Date(data(mes + '-01') + 'T12:00Z');
  dt.setUTCMonth(dt.getUTCMonth() + (seguinte ? 2 : 1), 0);
  dt.setUTCDate(Math.min(dt.getUTCDate(), dia));
  return dt.toISOString().slice(0, 10);
}
function fin(f: Json, hoje: string, desde: string) {
  exigir(
    Array.isArray(f.folhas) && Array.isArray(f.debitos) && numero(f.dia) > 0 &&
      f.dia <= 31 && typeof f.mes_seguinte === 'boolean',
  );
  const itens: Json[] = [],
    folhas = new Map<string, Json>(),
    descontos = new Map<string, number>();
  for (const a of f.folhas) {
    exigir(data(a.inicio) <= data(a.fim) && typeof a.pago === 'boolean');
    if (data(a.data) < desde) continue;
    const id = chave(a.id);
    exigir(!folhas.has(id));
    folhas.set(id, a);
  }
  for (const d of f.debitos) {
    exigir(
      ['vale', 'consumo'].includes(d.tipo) &&
        chave(d.id).startsWith(d.tipo + ':'),
    );
    if (data(d.data) < desde || (!d.fechamento && data(d.origem) < desde)) {
      continue;
    }
    const folha = folhas.get(d.fechamento), valor = numero(d.valor_centavos);
    exigir(d.fechamento === null || !!folha);
    if (folha) {
      descontos.set(
        d.fechamento,
        numero((descontos.get(d.fechamento) || 0) + valor),
      );
    }
    itens.push({
      id: d.id,
      tipo: d.tipo,
      origem: data(d.origem),
      data: folha?.data ?? d.data,
      centavos: valor,
      grupo: d.fechamento,
      pago: folha?.pago ?? false,
    });
  }
  for (const [id, a] of folhas) {
    const bruto = numero(a.bruto_centavos);
    const revisar = !Number.isSafeInteger(a.liquido_centavos) ||
      bruto - (descontos.get(id) || 0) !== a.liquido_centavos;
    itens.push({
      id: 'folha:' + id,
      tipo: 'folha',
      inicio: a.inicio,
      fim: a.fim,
      data: a.data,
      centavos: bruto,
      liquido: a.liquido_centavos,
      pago: a.pago,
      grupo: id,
      revisar,
    });
  }
  // Uma previsão por competência em aberto. Fechamentos parciais prevalecem.
  if (f.renda_fixa_centavos != null && numero(f.renda_fixa_centavos) > 0) {
    const base = new Date(hoje.slice(0, 7) + '-01T12:00Z');
    for (let i = f.mes_seguinte ? -1 : 0; i < 12; i++) {
      const dt = new Date(base);
      dt.setUTCMonth(dt.getUTCMonth() + i);
      const mes = dt.toISOString().slice(0, 7),
        dataPg = vencimento(mes, f.dia, f.mes_seguinte);
      if (
        dataPg < desde ||
        [...folhas.values()].some((x) =>
          x.inicio.slice(0, 7) <= mes && x.fim.slice(0, 7) >= mes
        )
      ) continue;
      itens.push({
        id: 'fixa:' + mes,
        tipo: 'fixa',
        competencia: mes,
        data: dataPg,
        centavos: f.renda_fixa_centavos,
        pago: false,
      });
    }
  }
  exigir(new Set(itens.map((x) => x.id)).size === itens.length);
  return itens;
}
// Apenas os totais dos dois meses em uma semana dividida. A versão antiga continua aceita.
function corteMensal(s: Json) {
  const a = s.inicio.slice(0, 7), b = s.fim.slice(0, 7);
  if (a === b || !s.por_mes || typeof s.por_mes !== 'object') return;
  const partes: Json = {};
  let missoes = 0, tempo = 0;
  for (const mes of [a,b]) {
    const parte = s.por_mes[mes];
    if (!parte) continue;
    const n = parte.missoes_concluidas, t = parte.segundos_trabalhados;
    if (!Number.isSafeInteger(n) || n < 0 || !(t === null || (Number.isSafeInteger(t) && t >= 0))) return;
    if (s.segundos_trabalhados == null && t !== null) return;
    partes[mes] = { missoes_concluidas: n, segundos_trabalhados: t };
    missoes += n;
    tempo += t || 0;
  }
  // Ao separar um intervalo com frações de segundo, o arredondamento para baixo pode perder um segundo.
  const diferenca = (s.segundos_trabalhados ?? 0) - tempo;
  if (s.missoes_concluidas === missoes && diferenca >= 0 && diferenca <= 1) return partes;
}

export function normalizar(r: Json, antigos: string[] | null) {
  exigir(
    r.versao === 1 && r.estado === 'vinculado' && Array.isArray(r.campos) &&
      typeof r.origem === 'string',
  );
  const autorizados = campos.filter((c) =>
    r.campos.includes(c) && (!antigos || antigos.includes(c))
  );
  const tem = (c: string) => autorizados.includes(c);
  const hoje = data(r.hoje),
    gerado = instante(r.gerado_em),
    desde = instante(r.desde);
  exigir(
    sp.format(new Date(gerado)) === hoje &&
      Date.parse(desde) <= Date.parse(gerado),
  );
  const inicio = [deslocar(hoje, -89), sp.format(new Date(desde))].sort()
    .pop()!;
  const linhas: Json[] = [];
  if (tem('missoes')) {
    for (const m of r.missoes ?? []) {
      const dia = sp.format(new Date(instante(m.fim)));
      if (
        dia < inicio || Date.parse(m.fim) < Date.parse(desde) ||
        Date.parse(m.fim) > Date.parse(gerado)
      ) continue;
      exigir(['responsavel', 'ajudante', 'finalizou'].includes(m.papel));
      const duracao = (x: Json) =>
        tem('tempo') && x.segundos != null ? numero(x.segundos) : undefined;
      linhas.push({
        tipo: 'missao',
        id: chave(m.id),
        dia,
        valor: {
          titulo: String(m.titulo ?? 'Missão').slice(0, 240),
          fim: m.fim,
          papel: m.papel,
          segundos: duracao(m),
          subtarefas: (m.subtarefas ?? []).map((s: Json) => ({
            titulo: String(s.titulo ?? 'Item').slice(0, 240),
            opcional: s.opcional === true,
            fim: s.fim ? instante(s.fim) : undefined,
            segundos: duracao(s),
          })),
        },
      });
    }
  }
  if (tem('tempo') || tem('xp')) {
    for (const d of r.dias ?? []) {
      if (data(d.dia) < inicio || d.dia > hoje) continue;
      const valor: Json = {};
      if (tem('xp') && d.xp_centesimos != null) {
        valor.xp_centesimos = numero(d.xp_centesimos);
      }
      if (tem('tempo') && d.segundos != null) {
        valor.segundos = numero(d.segundos);
      }
      if (Object.keys(valor).length) {
        linhas.push({ tipo: 'dia', id: d.dia, dia: d.dia, valor });
      }
    }
  }
  if (tem('contribuicoes')) {
    for (const s of r.semanas ?? []) {
      exigir(
        deslocar(s.inicio, 6) === s.fim &&
          new Date(s.inicio + 'T12:00Z').getUTCDay() === 1 &&
          typeof s.parcial === 'boolean',
      );
      if (s.inicio > hoje || s.fim < inicio) continue;
      linhas.push({
        tipo: 'semana',
        id: s.inicio,
        dia: s.inicio,
        valor: {
          inicio: s.inicio,
          fim: s.fim,
          por_mes: corteMensal(s),
          parcial: s.parcial || s.inicio < inicio || s.fim >= hoje,
          missoes_concluidas: numero(s.missoes_concluidas),
          segundos_trabalhados: s.segundos_trabalhados == null
            ? null
            : numero(s.segundos_trabalhados),
        },
      });
    }
  }
  if (tem('folgas')) {
    for (const dia of new Set<string>(r.folgas ?? [])) {
      if (data(dia) >= hoje && dia <= deslocar(hoje, 30)) {
        linhas.push({ tipo: 'folga', id: dia, dia, valor: {} });
      }
    }
  }
  return {
    estado: 'vinculado',
    versao: 1,
    empresa: String(r.empresa ?? '').slice(0, 120),
    origem: r.origem,
    hoje,
    desde,
    gerado_em: gerado,
    campos: autorizados,
    linhas,
    itens: tem('financeiro') && r.financeiro
      ? fin(r.financeiro, hoje, inicio)
      : undefined,
  };
}
