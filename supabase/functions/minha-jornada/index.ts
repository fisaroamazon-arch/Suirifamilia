import {
  type Banco,
  banco,
  type Dados,
  hash,
  hex,
  ler,
  opaco,
  resposta,
} from '../_shared/jornada.ts';
import { normalizar } from './retrato.ts';
const base = 'https://fisaroamazon-arch.github.io/Suiri-empresa/';
const empresa =
  'https://xmtgkqecouemctfzstvg.supabase.co/functions/v1/suiri-familia';
// Revisão b31d6d9. Mudanças no contrato exigem nova conferência antes da liberação.
const arquivos = {
  'vincular-familia.html':
    'ef12b72fee0819bdead626fdf901bcd6a50bb0c09b59e5358c7d9a4bed227dc4',
  'vincular-familia.js':
    '5b071481f4292c321b66330e0caac61c3dde272f8d6b93c16464a570fd523a4c',
  'app-familia.js':
    'd5392fc29d8f8dcc64f500ca5c3530eb734c122c3579727f1fcb12bafaadaf0c',
  'vendor/supabase.js':
    'a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce',
};
async function portal(buscar: typeof fetch) {
  try {
    const get = async (p: string) => {
      const r = await buscar(base + p, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(6500),
      });
      if (!r.ok) throw Error();
      return await r.text();
    };
    if (
      await hash(await get('vincular-familia.html')) !==
        arquivos['vincular-familia.html']
    ) return false;
    const checks = await Promise.all(
      Object.entries(arquivos).slice(1).map(async ([p, h]) =>
        await hash(await get(p)) === h
      ),
    );
    const config = await get('suiri-config.js');
    return checks.every(Boolean) &&
      config.includes('https://xmtgkqecouemctfzstvg.supabase.co');
  } catch {
    return false;
  }
}
export function documento(s: string) {
  const c = String(s).trim().toUpperCase().replace(/[.\/\s-]/g, '');
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(c) || /^(.)\1+$/.test(c)) return '';
  for (let i = 12; i < 14; i++) {
    let soma = 0;
    for (let j = 0; j < i; j++) {
      soma += (c.charCodeAt(j) - 48) * (2 + (i - 1 - j) % 8);
    }
    if ((soma % 11 < 2 ? 0 : 11 - soma % 11) !== Number(c[i])) return '';
  }
  return c;
}
function payload(jwt: string) {
  const s = jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
  return JSON.parse(atob(s.padEnd(Math.ceil(s.length / 4) * 4, '=')));
}
export async function executar(db: Banco, id: string, buscar: typeof fetch) {
  const x = await db('reservar', null, { id });
  if (!x) return;
  const reserva = { id: x.id, reserva: x.reserva };
  try {
    const jwt = payload(x.anon);
    if (
      jwt.role !== 'anon' || jwt.ref !== 'xmtgkqecouemctfzstvg' ||
      !opaco(x.chave)
    ) throw Error();
    const acao = x.estado === 'revogar' ? 'desvincular' : 'sincronizar';
    const r = await buscar(empresa, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20500),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + x.anon,
      },
      body: JSON.stringify({ acao, chave: x.chave }),
    });
    if (!r.ok) throw Error();
    const d = await r.json();
    if (
      !['sem_vinculo', acao === 'desvincular' ? 'desvinculado' : 'vinculado']
        .includes(d.estado)
    ) throw Error();
    const retrato = d.estado === 'vinculado'
      ? normalizar(d, x.campos)
      : { estado: d.estado };
    await db('finalizar', null, { ...reserva, retrato });
  } catch {
    await db('falha', null, reserva);
  }
}
const acoes = [
  'estado',
  'iniciar',
  'sincronizar',
  'desvincular',
  'ver',
  'preferencias',
  'criancas',
  'pagamento',
  'coletiva',
  'destaque',
  'agradecer',
  'aviso',
  'portal',
];
export function pessoal(db: Banco, url: string, pub: string, buscar = fetch) {
  return async (req: Request) => {
    const enviar = (status: number, b: unknown = { erro: 'indisponivel' }) =>
      resposta(status, b, true);
    const origin = req.headers.get('origin');
    if (origin && origin !== 'https://fisaroamazon-arch.github.io') {
      return enviar(403);
    }
    if (req.method === 'OPTIONS') return enviar(200, {});
    if (req.method !== 'POST') return enviar(405);
    try {
      const a = await ler(req);
      if (a.acao === 'lote') {
        const rotina = req.headers.get('x-suiri-rotina');
        if (origin || !opaco(rotina)) return enviar(401);
        const ids = await db('lote', null, { rotina });
        if (!Array.isArray(ids)) return enviar(401);
        for (let i = 0; i < ids.length; i += 6) {
          await Promise.allSettled(
            ids.slice(i, i + 6).map((id) => executar(db, id, buscar)),
          );
        }
        return enviar(200, { ok: true });
      }
      const auth = req.headers.get('authorization') || '';
      if (!/^Bearer [^ ]+$/.test(auth) || !acoes.includes(a.acao)) {
        return enviar(401);
      }
      const r = await buscar(url + '/auth/v1/user', {
        headers: { apikey: pub, Authorization: auth },
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) return enviar(r.status >= 500 ? 503 : 401);
      const user = await r.json(), sessao = payload(auth.slice(7)).session_id;
      if (!user.id || user.is_anonymous || !sessao) return enviar(401);
      const acao = a.acao;
      const contexto = { perfil: a.perfil, lar: a.lar, sessao };
      const chamar = (nome: string, b: Dados = {}) =>
        db(nome, user.id, { ...b, ...contexto });
      if (acao === 'portal' || acao === 'iniciar') {
        const e = await chamar('estado');
        const pronto = e.pronto && e.estado === 'livre' && await portal(buscar);
        if (acao === 'portal') return enviar(200, { pronto: !!pronto });
        if (!pronto) return enviar(409, { erro: 'portal' });
        const cnpj = documento(a.cnpj);
        if (!cnpj) return enviar(400, { erro: 'cnpj' });
        const aleatorio = () => hex(crypto.getRandomValues(new Uint8Array(32)));
        const p = await chamar('iniciar', {
          cnpj,
          email: user.email || '•@•',
          pedido: aleatorio(),
          chave: aleatorio(),
        });
        return enviar(p.erro ? 409 : 200, p);
      }
      if (acao === 'sincronizar') {
        const e = await chamar(acao);
        if (e.erro || e.estado === 'expirado') return enviar(200, e);
        if (e.id) await executar(db, e.id, buscar);
        return enviar(200, await chamar('estado'));
      }
      const resposta = await chamar(acao, a);
      if (acao === 'desvincular' && a.geracao) {
        // A fila persistente cobre interrupções e indisponibilidade do Empresa.
        const tarefa = resposta.revogar
          ? executar(db, resposta.revogar, buscar)
          : Promise.resolve();
        await tarefa.catch(() => {});
        return enviar(200, { ok: true });
      }
      return enviar(200, resposta);
    } catch {
      return enviar(403);
    }
  };
}
if (typeof Deno !== 'undefined') {
  const url = Deno.env.get('SUPABASE_URL')!;
  Deno.serve(
    pessoal(
      banco(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!),
      url,
      Deno.env.get('SUPABASE_ANON_KEY')!,
    ),
  );
}
