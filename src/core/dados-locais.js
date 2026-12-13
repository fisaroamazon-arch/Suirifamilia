(() => {
    const S = window.Suiri;
    if (!S.appLocal) return;

    const HORA = 21;
    const base = new URL(window.SuiriConfig.supabaseUrl);
    const storageKey = 'sb-' + base.hostname.split('.')[0] + '-auth-token';
    const tabelas = new Set([
        'agenda_financeira', 'beneficios_loja', 'catalogo_produtos', 'catalogo_produtos_compra',
        'compromissos_familia', 'espaco_fem_checkins', 'espaco_fem_radar', 'espaco_masc_listas',
        'espaco_masc_radar', 'metas_compartilhadas', 'missoes',
        'planos_anuais', 'recados_lar', 'saude_ciclos', 'saude_diario', 'saude_sintomas',
        'suiri_categorias_financeiras', 'suiri_taxas_xp_kids', 'transacoes', 'transacoes_financeiras'
    ]);
    const cabecalhos = ['accept', 'accept-profile', 'content-profile', 'content-type', 'prefer', 'range', 'range-unit'];
    const camposPerfil = ['id', 'familia_id', 'nome', 'genero', 'sexo', 'papel', 'eh_kids',
        'avatar_url', 'xp_total', 'ofensiva_atual', 'possui_cartao', 'permissoes', 'parentesco'];
    let abertura, sincronizando;

    function banco() {
        if (!abertura) abertura = new Promise((resolve, reject) => {
            const pedido = indexedDB.open('SuiriDadosPrivados', 1);
            pedido.onupgradeneeded = () => {
                const registros = pedido.result.createObjectStore('registros', { keyPath: 'chave' });
                registros.createIndex('conta', 'conta');
            };
            pedido.onsuccess = () => resolve(pedido.result);
            pedido.onerror = () => reject(pedido.error);
        });
        return abertura;
    }

    async function transacao(modo, operacao) {
        const db = await banco();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('registros', modo);
            const pedido = operacao(tx.objectStore('registros'));
            tx.oncomplete = () => resolve(pedido.result);
            tx.onerror = tx.onabort = () => reject(tx.error || new Error('Gravação local interrompida.'));
        });
    }

    const ler = chave => transacao('readonly', s => s.get(chave));
    const gravar = valor => transacao('readwrite', s => s.put(valor));
    const apagar = chave => transacao('readwrite', s => s.delete(chave));
    const daConta = conta => transacao('readonly', s => s.index('conta').getAll(conta));
    const usuarioSalvo = () => S.parseJSON(localStorage.getItem(storageKey), {})?.user;
    const sessaoChave = conta => 'sessao:' + conta;
    const rodadaChave = (conta, familia) => JSON.stringify(['rodada', conta, familia]);

    function perfilLocal(membro) {
        return Object.fromEntries(camposPerfil.map(campo => [campo, membro[campo]]));
    }

    function contexto() {
        const conta = window.usuarioAtual?.id;
        const perfil = window.perfilAtual?.id;
        const familia = window.familiaAtualId;
        if (!conta || !perfil || !familia || usuarioSalvo()?.id !== conta) return null;
        return { conta, perfil, familia, escopo: JSON.stringify([conta, familia, perfil]) };
    }

    async function guardarSessao() {
        const atual = contexto();
        if (!atual) return;
        await gravar({
            chave: sessaoChave(atual.conta), conta: atual.conta, familia: atual.familia,
            perfil: perfilLocal(window.perfilAtual), membros: window.listaMembrosFamilia.map(perfilLocal),
            dadosFamilia: { id: atual.familia, nome_familia: window.dadosFamiliaAtual?.nome_familia }
        });
        const chave = rodadaChave(atual.conta, atual.familia);
        if (!await ler(chave)) await gravar({ chave, conta: atual.conta, dia: fechamento() });
        window.SuiriAndroid?.('programar-sincronizacao');
    }

    async function sessaoLocal() {
        const usuario = usuarioSalvo();
        if (!usuario?.id) return null;
        const salvo = await ler(sessaoChave(usuario.id));
        if (!salvo || usuarioSalvo()?.id !== usuario.id || salvo.perfil.familia_id !== salvo.familia) return null;
        if (salvo.perfil.id !== usuario.id && !salvo.perfil.eh_kids && salvo.perfil.papel !== 'dependente') return null;
        return { ...salvo, usuario };
    }

    function mesmaConta(ctx) {
        return usuarioSalvo()?.id === ctx.conta;
    }

    function mesmaConsulta(ctx) {
        return contexto()?.escopo === ctx.escopo;
    }

    const invalidacaoChave = (ctx, tabela) => JSON.stringify(['alteracao', ctx.escopo, tabela]);

    async function invalidar(...nomes) {
        const ctx = contexto();
        if (!ctx) return;
        const agora = Date.now();
        await Promise.all(nomes.map(tabela => gravar({
            chave: invalidacaoChave(ctx, tabela), conta: ctx.conta, tipo: 'alteracao', atualizado: agora
        }).catch(() => {})));
    }

    function requisicao(url, init) {
        const endereco = new URL(url);
        if (endereco.origin !== base.origin || !endereco.pathname.startsWith('/rest/v1/')) return null;
        const caminho = endereco.pathname.slice('/rest/v1/'.length);
        const metodo = init?.method || 'GET';
        const extrato = caminho === 'rpc/suiri_extrato_v7' && metodo === 'POST' &&
            typeof init.body === 'string' && init.body.length < 1024;
        const tabela = extrato ? 'transacoes' : caminho;
        if (!tabelas.has(tabela) || caminho.startsWith('rpc/') && !extrato) return null;
        const headers = new Headers(init?.headers);
        return {
            tabela, url: endereco.href, metodo, corpoPedido: extrato ? init.body : undefined,
            headers: Object.fromEntries(cabecalhos.filter(h => headers.has(h)).map(h => [h, headers.get(h)]))
        };
    }

    const leitura = pedido => ['GET', 'HEAD'].includes(pedido.metodo) || pedido.corpoPedido !== undefined;

    function respostaLocal(registro) {
        return new Response(registro.corpo, {
            status: registro.status, statusText: registro.texto, headers: registro.resposta
        });
    }

    async function persistir(registro, resposta) {
        if (!resposta.ok || !mesmaConta(registro)) return;
        if (Number(resposta.headers.get('content-length')) > 2_000_000) return;
        const corpo = registro.metodo === 'HEAD' || resposta.status === 204 || resposta.status === 205
            ? null : await resposta.clone().text();
        if (corpo?.length > 2_000_000 || !mesmaConta(registro)) return;
        // Consultas com itens do trabalho nunca ficam no IndexedDB, nem para outro perfil no aparelho.
        if (corpo && /"suiri_jornada"\s*:\s*true/.test(corpo)) {
            await apagar(registro.chave);
            return;
        }
        const respostaHeaders = ['content-type', 'content-range', 'range-unit'];
        await gravar({
            ...registro, tipo: 'leitura', corpo, status: resposta.status, texto: resposta.statusText,
            resposta: Object.fromEntries(respostaHeaders.filter(h => resposta.headers.has(h))
                .map(h => [h, resposta.headers.get(h)])),
            atualizado: Date.now()
        });
    }

    function configurarCliente(cliente) {
        if (!cliente) return;
        function configurarConsulta(consulta) {
            if (typeof consulta?.fetch !== 'function') return consulta;
            const original = consulta.fetch;
            consulta.fetch = async (url, init) => {
                const ctx = contexto();
                const pedido = requisicao(url, init);
                const extratoDeOutroPerfil = pedido?.corpoPedido !== undefined && ctx?.perfil !== ctx?.conta;
                if (!ctx || !pedido || !leitura(pedido) || extratoDeOutroPerfil) {
                    if (!navigator.onLine) throw new Error('Conecte-se à internet para usar esta função.');
                    const resposta = await original(url, init);
                    if (ctx && pedido && !leitura(pedido) && resposta.ok && mesmaConsulta(ctx)) await invalidar(pedido.tabela);
                    return resposta;
                }
                const chave = JSON.stringify(['leitura', ctx.escopo, pedido.metodo, pedido.url, pedido.headers, pedido.corpoPedido ?? null]);
                const salvo = await ler(chave).catch(() => null);
                const alteracao = await ler(invalidacaoChave(ctx, pedido.tabela)).catch(() => null);
                if (!mesmaConsulta(ctx)) throw new Error('O perfil ativo mudou.');
                if (salvo && (!navigator.onLine || salvo.atualizado >= (alteracao?.atualizado || 0))) return respostaLocal(salvo);
                if (!navigator.onLine) throw new Error('Abra esta área com internet para baixar os dados.');
                let resposta;
                try { resposta = await original(url, init); }
                catch (erro) {
                    if (salvo && mesmaConsulta(ctx)) return respostaLocal(salvo);
                    throw erro;
                }
                if (!mesmaConsulta(ctx)) throw new Error('O perfil ativo mudou.');
                if (salvo && resposta.status >= 500) return respostaLocal(salvo);
                if ([401, 403].includes(resposta.status)) await apagar(chave).catch(() => {});
                await persistir({ ...ctx, ...pedido, chave }, resposta).catch(() => {});
                return resposta;
            };
            return consulta;
        }
        const from = cliente.from.bind(cliente);
        cliente.from = (...args) => configurarConsulta(from(...args));
        if (typeof cliente.rpc === 'function') {
            const rpc = cliente.rpc.bind(cliente);
            cliente.rpc = (...args) => configurarConsulta(rpc(...args));
        }
    }

    function fechamento() {
        const dia = new Date();
        if (dia.getHours() < HORA) dia.setDate(dia.getDate() - 1);
        return S.today(dia);
    }

    async function buscar(cliente, perfil, salvo, forcar) {
        const ctx = { conta: salvo.conta, familia: salvo.familia };
        const chave = rodadaChave(ctx.conta, ctx.familia);
        const anterior = await ler(chave);
        if (!forcar && anterior?.dia === fechamento()) return { status: 'atualizado', ...anterior };
        if (!navigator.onLine || !mesmaConta(ctx)) return { status: 'sem-conexao' };
        const { data, error } = await cliente.auth.getSession();
        if (error || !data?.session) return { status: 'sessao', tentar: Boolean(error?.status === 0 || error?.status >= 500) };
        if (data.session.user.id !== ctx.conta || !mesmaConta(ctx)) return { status: 'sessao' };
        const { data: membros, error: erroPerfil, status: statusPerfil } = await cliente.from('membros')
            .select('*').eq('familia_id', ctx.familia).order('nome');
        if (erroPerfil) return { status: 'erro', tentar: statusPerfil === 0 || statusPerfil >= 500 };
        const grupo = membros || [];
        const membro = grupo.find(m => m.id === ctx.conta);
        const escolhido = grupo.find(m => m.id === salvo.perfil.id &&
            (m.id === ctx.conta || m.eh_kids || m.papel === 'dependente'));
        if (!mesmaConta(ctx)) return { status: 'sessao' };
        if (!membro || !escolhido) {
            await apagar(sessaoChave(ctx.conta));
            return { status: 'sessao' };
        }
        const vigente = await ler(sessaoChave(ctx.conta));
        if (vigente?.perfil.id === escolhido.id) {
            await gravar({ ...vigente, perfil: perfilLocal(escolhido), membros: grupo.map(perfilLocal) });
        }

        let falhas = 0;
        let conflito = false;
        if (perfil?.id === ctx.conta && membro.permissoes?.mercado !== false && S.mercadoOffline) {
            try {
                await S.mercadoOffline.sincronizar();
                const estado = await S.mercadoOffline.situacao();
                conflito = estado.conflito;
                if (estado.pendentes && !conflito) falhas++;
                await S.mercadoOffline.atualizar();
            } catch { falhas++; }
        }
        const permitidos = new Set(grupo.filter(m => m.id === ctx.conta || m.eh_kids || m.papel === 'dependente').map(m => m.id));
        const consultas = (await daConta(ctx.conta)).filter(r => r.tipo === 'leitura' && r.familia === ctx.familia);
        const headersBase = { apikey: window.SuiriConfig.supabasePublishableKey, Authorization: 'Bearer ' + data.session.access_token };
        const inicio = new Date();
        if (inicio.getHours() < HORA) inicio.setDate(inicio.getDate() - 1);
        inicio.setHours(HORA, 0, 0, 0);
        async function atualizar(registro) {
            if (!permitidos.has(registro.perfil)) {
                await apagar(registro.chave);
                return;
            }
            if (!forcar && registro.atualizado >= inicio.getTime()) return;
            const seguro = requisicao(registro.url, { method: registro.metodo, headers: registro.headers, body: registro.corpoPedido });
            if (!seguro || !leitura(seguro) || seguro.corpoPedido !== undefined && registro.perfil !== ctx.conta) return;
            try {
                const resposta = await fetch(seguro.url, {
                    method: seguro.metodo, body: seguro.corpoPedido, headers: { ...seguro.headers, ...headersBase },
                    signal: AbortSignal.timeout(10000)
                });
                if ([401, 403].includes(resposta.status)) {
                    await apagar(registro.chave);
                    return resposta.status;
                }
                if (resposta.ok) await persistir(registro, resposta);
                else if (resposta.status >= 500 || resposta.status === 429) falhas++;
            } catch { falhas++; }
        }
        for (let i = 0; i < consultas.length; i += 4) {
            if (!mesmaConta(ctx) || !navigator.onLine) return { status: 'sem-conexao', tentar: true };
            const resultados = await Promise.all(consultas.slice(i, i + 4).map(atualizar));
            if (resultados.includes(401)) return { status: 'sessao' };
        }
        if (falhas) return { status: 'pendencias', tentar: true };
        const controle = { chave, conta: ctx.conta, dia: fechamento(), em: Date.now(),
            status: conflito ? 'conflito' : 'atualizado' };
        await gravar(controle);
        return { ...controle, mudou: true };
    }

    async function sincronizar(cliente, forcar = false) {
        const salvo = await sessaoLocal();
        if (!salvo) return { status: 'sessao' };
        if (sincronizando) return sincronizando;
        const tarefa = () => buscar(cliente, window.perfilAtual, salvo, forcar);
        sincronizando = Promise.resolve().then(() => navigator.locks
            ? navigator.locks.request('suiri-sync:' + salvo.conta, tarefa)
            : tarefa()).finally(() => { sincronizando = null; });
        return sincronizando;
    }

    async function limparConta(conta) {
        for (const registro of await daConta(conta)) await apagar(registro.chave);
    }

    async function mostrarStatus(retorno) {
        const status = document.getElementById('suiri-sincronizacao-status');
        if (!status) return;
        const ctx = contexto();
        const ultima = ctx ? await ler(rodadaChave(ctx.conta, ctx.familia)).catch(() => null) : null;
        const partes = [];
        if (!navigator.onLine) partes.push('Sem internet. Usando os dados do aparelho.');
        if (ultima?.em) partes.push('Última sincronização em ' + new Date(ultima.em).toLocaleString('pt-BR') + '.');
        const mercado = await S.mercadoOffline?.situacao().catch(() => null);
        if (mercado?.pendentes) partes.push(mercado.pendentes + ' alterações do Mercado aguardam envio.');
        if (mercado?.conflito || retorno?.status === 'conflito') partes.push('A lista mudou em outro aparelho. Revise o Mercado.');
        if (retorno?.status === 'pendencias' || retorno?.status === 'erro') partes.push('Ainda há dados aguardando nova tentativa.');
        if (retorno?.status === 'sessao') partes.push('Entre na conta para sincronizar.');
        status.textContent = partes.join(' ');
    }

    async function atualizarTela(forcar = false) {
        const botao = document.getElementById('suiri-sincronizar-agora');
        if (botao?.disabled) return;
        if (botao) botao.disabled = true;
        try {
            let retorno;
            if (navigator.onLine && window.cliente && window.usuarioAtual) {
                retorno = await sincronizar(window.cliente, forcar);
                if (retorno.mudou) {
                    await Promise.allSettled([window.carregarItensMercado?.(), window.carregarMissoesDoDia?.(),
                        window.carregarCarteiraIndividual?.(), window.carregarDadosCalendarioMes?.()]);
                }
            }
            await mostrarStatus(retorno);
        } catch {
            await mostrarStatus({ status: 'erro' });
        } finally {
            if (botao) botao.disabled = false;
        }
    }

    if (S.isHome) document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('suiri-jogar-sem-conta')?.removeAttribute('hidden');
        document.getElementById('suiri-fila-web')?.setAttribute('hidden', '');
        document.getElementById('suiri-sincronizacao-apk')?.removeAttribute('hidden');
        document.getElementById('suiri-sincronizar-agora')?.addEventListener('click', () => atualizarTela(true));
        document.addEventListener('suiri:session-ready', () => atualizarTela());
        window.addEventListener('online', () => atualizarTela());
        window.addEventListener('offline', () => mostrarStatus().catch(() => {}));
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) atualizarTela();
        });
        function agendarNaTela() {
            const agora = new Date(), horario = new Date(agora);
            horario.setHours(HORA, 0, 0, 0);
            if (horario <= agora) horario.setDate(horario.getDate() + 1);
            setTimeout(() => {
                atualizarTela();
                agendarNaTela();
            }, horario - agora);
        }
        agendarNaTela();
    });

    S.dadosLocais = {
        storageKey, guardarSessao, sessaoLocal, configurarCliente, invalidar, sincronizar, limparConta,
        contaAtiva: () => usuarioSalvo()?.id || null
    };
})();
