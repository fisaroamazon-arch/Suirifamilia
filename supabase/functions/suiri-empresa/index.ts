import {
  type Banco,
  banco,
  hash,
  ler,
  opaco,
  resposta,
} from '../_shared/jornada.ts';
export function publico(db: Banco) {
  return async (req: Request) => {
    const erro = () => resposta(404, { erro: 'pedido_invalido' });
    try {
      if (
        req.method !== 'POST' || req.headers.has('origin') ||
        new URL(req.url).search
      ) return erro();
      const b = await ler(req, 256);
      if (
        b?.acao !== 'consultar_pedido' || !opaco(b.pedido) ||
        Object.keys(b).length !== 2
      ) return erro();
      const ip = await hash(
        req.headers.get('cf-connecting-ip') ||
          req.headers.get('x-forwarded-for')?.split(',')[0] || '',
      );
      const r = await db('consultar_pedido', null, { pedido: b.pedido, ip });
      if (!r || !opaco(r.desafio)) return erro();
      const { cnpj, destino, desafio, expira_em } = r;
      return resposta(200, { cnpj, destino, desafio, expira_em });
    } catch {
      return erro();
    }
  };
}
if (typeof Deno !== 'undefined') {
  Deno.serve(
    publico(
      banco(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      ),
    ),
  );
}
