export type Dados = Record<string, any>;
export type Banco = (acao: string, u: string | null, a: Dados) => Promise<any>;
export const hex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(
    '',
  );
export async function hash(s: string) {
  return hex(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)),
  );
}
export const opaco = (s: unknown) =>
  typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
export function resposta(status: number, d: unknown, cors = false) {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  if (cors) {
    headers.set(
      'Access-Control-Allow-Origin',
      'https://fisaroamazon-arch.github.io',
    );
    headers.set(
      'Access-Control-Allow-Headers',
      'authorization,content-type,apikey,x-client-info',
    );
    headers.set('Access-Control-Allow-Methods', 'POST,OPTIONS');
  }
  return new Response(JSON.stringify(d), { status, headers });
}
export async function ler(req: Request, limite = 3072) {
  if (
    !req.headers.get('content-type')?.toLowerCase().startsWith(
      'application/json',
    ) ||
    Number(req.headers.get('content-length')) > limite || !req.body
  ) throw Error();
  const reader = req.body.getReader(), dec = new TextDecoder();
  let n = 0, body = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limite) {
      await reader.cancel();
      throw Error();
    }
    body += dec.decode(value, { stream: true });
  }
  return JSON.parse(body + dec.decode());
}
export function banco(url: string, key: string): Banco {
  if (url !== 'https://apbqjbrqwulgohcjkxae.supabase.co' || !key) {
    throw Error('projeto');
  }
  return async (acao, u, a) => {
    const r = await fetch(url + '/rest/v1/rpc/suiri_jornada_v1', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(17000),
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ acao, u, a }),
    });
    if (!r.ok) throw Error('indisponivel');
    return await r.json();
  };
}
