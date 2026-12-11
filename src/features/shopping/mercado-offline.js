/* Rascunho do mercado por conta e família. A compra só é lançada após sincronizar. */
(function () {
    const S = window.Suiri;
    let abertura;
    function abrirBanco() {
        if (!abertura) abertura = new Promise((resolve, reject) => {
            const pedido = indexedDB.open('SuiriMercadoOffline', 1);
            pedido.onupgradeneeded = () => pedido.result.createObjectStore('Listas');
            pedido.onsuccess = () => resolve(pedido.result);
            pedido.onerror = () => reject(pedido.error);
        });
        return abertura;
    }

    function contexto() {
        const dono = window.usuarioAtual?.id;
        const membro = window.perfilAtual;
        const familia = window.familiaAtualId;
        if (!dono || membro?.id !== dono || !familia || membro.eh_kids || membro.papel === 'dependente'
            || membro.permissoes?.mercado === false) return null;
        if (S.appLocal && S.dadosLocais?.contaAtiva() !== dono) return null;
        return { chave: JSON.stringify([dono, familia]), familia };
    }

    async function registro(ctx, alterar) {
        const db = await abrirBanco();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('Listas', alterar ? 'readwrite' : 'readonly');
            const lista = tx.objectStore('Listas');
            const leitura = lista.get(ctx.chave);
            let valor;
            leitura.onsuccess = () => {
                valor = leitura.result || { itens: null, pendentes: [] };
                if (alterar) {
                    try {
                        alterar(valor);
                        lista.put(valor, ctx.chave);
                    } catch (error) {
                        reject(error);
                        tx.abort();
                    }
                }
            };
            tx.oncomplete = () => resolve(valor);
            tx.onabort = tx.onerror = () => reject(tx.error || new Error('A gravação local foi interrompida.'));
        });
    }

    function aplicar(itens, mudanca) {
        if (mudanca.tipo === 'adicionar') return [...itens.filter(i => i.id !== mudanca.id), mudanca.dados];
        if (mudanca.tipo === 'excluir') return itens.filter(i => i.id !== mudanca.id);
        return itens.map(i => {
            if (i.id !== mudanca.id) return i;
            const atual = { ...i, ...mudanca.dados };
            atual.valor_total = Math.round(Number(atual.quantidade) * Number(atual.valor_unitario) * 100) / 100;
            return atual;
        });
    }

    function mostrarStatus(dados, semConexao = !navigator.onLine) {
        const status = document.getElementById('mercado-status-offline');
        if (!status) return;
        const quantidade = dados?.pendentes.length || 0;
        const partes = [];
        if (semConexao) partes.push(dados?.itens ? 'Sem internet. Lista salva neste aparelho.' : 'Conecte-se para carregar sua lista neste aparelho.');
        if (quantidade) partes.push(quantidade === 1 ? '1 alteração pendente.' : quantidade + ' alterações pendentes.');
        if (dados?.conflito) partes.push('A lista mudou em outro aparelho. Revise as alterações pendentes.');
        status.textContent = partes.join(' ');
        status.hidden = !status.textContent;
        const descartar = document.getElementById('mercado-descartar-pendencias');
        if (descartar) descartar.hidden = !dados?.conflito;
    }

    function filtro(query, atual, campos) {
        for (const campo of campos) query = atual[campo] == null
            ? query.is(campo, null) : query.eq(campo, atual[campo]);
        return query;
    }

    async function enviar(ctx, mudanca) {
        const tabela = window.cliente.from('itens_mercado');
        const base = () => window.cliente.from('itens_mercado').select('*').eq('familia_id', ctx.familia).eq('id', mudanca.id);
        const remoto = S.check(await base().maybeSingle());
        if (mudanca.tipo === 'adicionar') {
            if (remoto) return;
            S.check(await tabela.upsert(mudanca.dados, { onConflict: 'id', ignoreDuplicates: true }));
            return;
        }
        if (!remoto && mudanca.tipo === 'excluir') return;
        if (!remoto || remoto.suiri_finalizada) throw new Error('Item alterado na lista compartilhada.');
        const campos = Object.keys(mudanca.anterior);
        const igual = (campo, valor) => String(remoto[campo] ?? '') === String(valor ?? '');
        if (mudanca.tipo === 'editar' && Object.entries(mudanca.dados).every(([campo, valor]) => igual(campo, valor))) return;
        if (campos.some(campo => !igual(campo, mudanca.anterior[campo]))) throw new Error('Item alterado na lista compartilhada.');

        let query;
        if (mudanca.tipo === 'editar') {
            const dados = { ...mudanca.dados };
            if ('quantidade' in dados || 'valor_unitario' in dados) {
                const qtd = dados.quantidade ?? remoto.quantidade;
                const preco = dados.valor_unitario ?? remoto.valor_unitario;
                dados.valor_total = Math.round(Number(qtd) * Number(preco) * 100) / 100;
                campos.push('quantidade', 'valor_unitario');
            }
            query = tabela.update(dados);
        } else query = tabela.delete();
        query = filtro(query.eq('familia_id', ctx.familia).eq('id', mudanca.id).eq('suiri_finalizada', false), remoto, new Set(campos));
        S.check(await query.select('id'), 1);
    }

    function sincronizar(ctx = contexto()) {
        if (!ctx || !navigator.onLine) return Promise.resolve();
        return S.once('mercado-sync:' + ctx.chave, async () => {
            const tarefa = async () => {
                const dados = await registro(ctx);
                for (const mudanca of dados.pendentes) {
                    if (!navigator.onLine || contexto()?.chave !== ctx.chave) break;
                    try {
                        await enviar(ctx, mudanca);
                    } catch (error) {
                        if (navigator.onLine && /alterado na lista|não confirmou a alteração/i.test(error.message)) {
                            await registro(ctx, local => { local.conflito = true; });
                        }
                        break;
                    }
                    await registro(ctx, local => {
                        local.itens = aplicar(local.itens || [], mudanca);
                        local.pendentes = local.pendentes.filter(m => m.operacao !== mudanca.operacao);
                        local.conflito = false;
                    });
                }
            };
            if (navigator.locks) await navigator.locks.request('suiri-mercado:' + ctx.chave, tarefa);
            else await tarefa();
        });
    }

    async function lista(atual, semConexao) {
        const ctx = contexto();
        if (!ctx) return atual;
        try {
            const dados = await registro(ctx, atual && (local => { local.itens = atual; }));
            if (contexto()?.chave !== ctx.chave) return null;
            mostrarStatus(dados, semConexao);
            return dados.pendentes.reduce(aplicar, dados.itens || []);
        } catch {
            if (atual) return atual;
            mostrarStatus(null, true);
            return null;
        }
    }

    async function mudar(tipo, item, dados) {
        const ctx = contexto();
        if (!ctx) throw new Error('Entre no perfil com acesso ao Mercado.');
        const estado = await registro(ctx, local => {
            if (!local.itens) throw new Error('Carregue a lista com internet antes de fazer alterações offline.');
            const efetivo = local.pendentes.reduce(aplicar, local.itens).find(i => i.id === item.id);
            if (tipo !== 'adicionar' && !efetivo) throw new Error('O produto já saiu da lista.');
            const campos = tipo === 'editar' ? Object.keys(dados)
                : tipo === 'excluir' ? ['nome_item', 'segmento_categoria', 'quantidade', 'valor_unitario', 'comprado', 'no_carrinho'] : [];
            const anterior = Object.fromEntries(campos.map(k => [k, efetivo[k]]));
            local.pendentes.push({ tipo, id: item.id, dados, anterior, operacao: crypto.randomUUID() });
        });
        if (contexto()?.chave !== ctx.chave) return false;
        mostrarStatus(estado);
        return true;
    }

    async function temPendencias() {
        const ctx = contexto();
        return ctx ? (await registro(ctx)).pendentes.length > 0 : false;
    }

    window.descartarPendenciasMercado = async () => {
        const ctx = contexto();
        if (!ctx || !navigator.onLine || !await window.confirmarAcaoSuiri('Descartar as alterações locais ainda pendentes e recarregar a lista compartilhada?')) return;
        if (contexto()?.chave !== ctx.chave) return;
        await sincronizar(ctx);
        await registro(ctx, local => { local.pendentes = []; local.conflito = false; });
        await window.carregarItensMercado();
    };

    async function confirmarLocal(tipo, item, dados) {
        const ctx = contexto();
        if (!ctx) return;
        await registro(ctx, local => {
            if (local.itens) local.itens = aplicar(local.itens, { tipo, id: item.id, dados });
        });
    }

    async function restaurar(dono, familia) {
        return !!(await registro({ chave: JSON.stringify([dono, familia]) })).itens;
    }

    async function atualizar() {
        const ctx = contexto();
        if (!ctx) return;
        const resultado = await window.cliente.from('itens_mercado').select('*').eq('familia_id', ctx.familia)
            .order('criado_em', { ascending: false });
        const novos = S.check(resultado).filter(item => !item.suiri_finalizada);
        if (contexto()?.chave !== ctx.chave) return;
        await registro(ctx, local => {
            const anteriores = new Map((local.itens || []).map(item => [item.id, item]));
            local.itens = novos.map(item => ({
                ...item, ref_ultimo_preco: anteriores.get(item.id)?.ref_ultimo_preco,
                ref_preco_medio: anteriores.get(item.id)?.ref_preco_medio
            }));
        });
    }

    async function situacao() {
        const ctx = contexto();
        const dados = ctx ? await registro(ctx) : null;
        return { pendentes: dados?.pendentes.length || 0, conflito: !!dados?.conflito };
    }

    async function apagarConta(conta) {
        if (!conta) return;
        const db = await abrirBanco();
        await new Promise((resolve, reject) => {
            const tx = db.transaction('Listas', 'readwrite');
            const cursor = tx.objectStore('Listas').openCursor();
            cursor.onsuccess = () => {
                const atual = cursor.result;
                if (!atual) return;
                if (S.parseJSON(atual.key, [])?.[0] === conta) atual.delete();
                atual.continue();
            };
            tx.oncomplete = resolve;
            tx.onerror = tx.onabort = () => reject(tx.error);
        });
    }

    S.mercadoOffline = { lista, mudar, sincronizar, temPendencias, confirmarLocal, restaurar, atualizar, situacao, apagarConta };
    window.addEventListener('online', () => {
        if (S.appLocal) return;
        if (window.sessaoMercadoOffline) window.verificarSessao?.();
        else window.carregarItensMercado?.();
    });
    window.addEventListener('offline', () => {
        if (contexto()) lista(null, true);
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && contexto() && window.telaAtualVisivel === 'mercado') window.carregarItensMercado?.();
    });
})();
