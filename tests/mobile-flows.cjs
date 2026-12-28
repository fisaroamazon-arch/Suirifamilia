const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

async function testarAtualizacoes() {
    const script = fs.readFileSync('src/ui/download-android.js', 'utf8');
    const html = fs.readFileSync('index.html', 'utf8');
    const tick = () => new Promise(resolve => setImmediate(resolve));
    const lancado = { versao: '1.0.9', sha256: 'a'.repeat(64) };
    const oficial = 'https://github.com/fisaroamazon-arch/Suirifamilia/releases/download/android-v1.0.9/suiri-familia-1.0.9.apk';
    const casos = [
        { ua: '', disponivel: '1.2.10', link: 'https://suiri.test/downloads/suiri-familia.apk?v=1.2.10' },
        { ua: 'SuiriFamiliaAndroid/1', disponivel: '1.2.10', link: 'https://raw.githubusercontent.com/' },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.2.9 SuiriFamiliaAtualizacoes/1', disponivel: '1.2.10', link: 'suiri-native://download-update?version=1.2.10' },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.2.10 SuiriFamiliaAtualizacoes/1', disponivel: '1.2.9', link: null },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.2.10 SuiriFamiliaAtualizacoes/1', disponivel: '1.2.10', link: null },
        { ua: '', disponivel: '../../outro.apk', link: null },
        { ua: '', disponivel: '1.0.4', reinstalar: '1.0.3', link: 'https://suiri.test/downloads/suiri-familia.apk?v=1.0.4', aviso: true },
        { ua: 'SuiriFamiliaAndroid/1', disponivel: '1.0.4', reinstalar: '1.0.3', link: 'https://raw.githubusercontent.com/', aviso: true },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.3 SuiriFamiliaAtualizacoes/1', disponivel: '1.0.4', reinstalar: '1.0.3', link: 'https://raw.githubusercontent.com/', aviso: true },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.4 SuiriFamiliaAtualizacoes/1', disponivel: '1.0.4', reinstalar: '1.0.3', link: null },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.4 SuiriFamiliaAtualizacoes/1', disponivel: '1.0.5', reinstalar: '1.0.3', link: 'suiri-native://download-update?version=1.0.5' },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.5 SuiriFamiliaAtualizacoes/1', disponivel: '1.0.5', lancamento: lancado, link: oficial },
        { ua: '', disponivel: '1.0.5', lancamento: lancado, link: oficial },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.8 SuiriFamiliaAtualizacoes/1', disponivel: '1.0.5', lancamento: lancado, link: oficial, local: true },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.8 SuiriFamiliaAtualizacoes/1 SuiriFamiliaLancamentos/1', disponivel: '1.0.5', lancamento: lancado, link: 'suiri-native://download-update?version=1.0.9&lancamento=1', local: true },
        { ua: 'SuiriFamiliaAndroid/1 SuiriFamiliaVersao/1.0.9 SuiriFamiliaAtualizacoes/1 SuiriFamiliaLancamentos/1', disponivel: '1.0.5', lancamento: lancado, link: null, local: true },
        { ua: '', disponivel: '1.0.5', lancamento: { ...lancado, versao: '../1.0.9' }, link: null },
        { ua: '', disponivel: '1.0.5', lancamento: { ...lancado, sha256: '' }, link: null },
        { ua: '', disponivel: '1.0.10', lancamento: lancado, link: 'https://suiri.test/downloads/suiri-familia.apk?v=1.0.10' }
    ];

    for (const { ua, disponivel, reinstalar, lancamento, link, aviso = false, local = false } of casos) {
        const { window } = new JSDOM(html, { runScripts: 'outside-only', url: local ? 'https://suiri.test/suiri-familia-app/' : 'https://suiri.test/' });
        try {
            window.Suiri = { version: '7.10.0', appLocal: local, urlPublica: caminho => new URL(caminho, 'https://suiri.test/') };
            Object.defineProperty(window.navigator, 'userAgent', { value: ua });
            if (ua) window.SuiriAndroid = () => {};
            let consultada = '';
            window.fetch = async url => {
                consultada = url.href;
                return { ok: true, json: async () => ({ versao: disponivel, reinstalar_ate: reinstalar, lancamento }) };
            };
            window.eval(script);
            if (local) {
                assert.equal(consultada, '');
                window.document.getElementById('suiri-verificar-atualizacoes').click();
            }
            await tick();

            assert.equal(consultada, 'https://suiri.test/downloads/android.json');
            assert.equal(window.document.getElementById('suiri-versao-interface').textContent, 'Suíri Organizador Pessoal 7.10.0');
            const botao = window.document.getElementById('link-apk-android-config');
            assert.equal(botao.hidden, !link);
            if (link) assert(botao.href.startsWith(link));
            else assert(!botao.hasAttribute('href'));
            const status = botao.parentElement.querySelector('[data-apk-status]').textContent;
            assert.equal(status.includes('desinstale'), aviso);
            if (link === oficial && ua) assert.match(status, /download no navegador/);
            if (local) {
                assert.match(window.document.getElementById('suiri-status-atualizacao').textContent, /interface.*junto com o APK/);
                assert(window.document.getElementById('suiri-aplicar-atualizacao').hidden);
            }
        } finally {
            window.close();
        }
    }

    const { window } = new JSDOM(html, { runScripts: 'outside-only', url: 'https://suiri.test/' });
    try {
        const workers = new window.EventTarget();
        const registro = { waiting: null, async update() { this.waiting = candidato; } };
        let ativacao = '';
        const candidato = { state: 'installed', postMessage: dados => { ativacao = dados.type; } };
        workers.getRegistration = async () => registro;
        Object.defineProperty(window.navigator, 'serviceWorker', { value: workers });
        window.fetch = async () => ({ ok: true, json: async () => ({ versao: '1.0.3' }) });
        window.eval(script);
        const aplicar = window.document.getElementById('suiri-aplicar-atualizacao');
        assert(aplicar.hidden);
        window.document.getElementById('suiri-verificar-atualizacoes').click();
        await tick();
        assert(!aplicar.hidden);
        assert.match(window.document.getElementById('suiri-status-atualizacao').textContent, /atualização.*pronta/);
        aplicar.click();
        assert.equal(ativacao, 'SKIP_WAITING');
    } finally {
        window.close();
    }
}

async function testarMercado(window, field) {
    const casos = {
        'Sabão em pó OMO 2 kg': 'Limpeza doméstica',
        'Água sanitária': 'Limpeza doméstica',
        'Peito de frango': 'Açougue e aves',
        'Camarões frescos': 'Peixaria e frutos do mar',
        'Atum em lata': 'Enlatados e conservas',
        'Linguiça calabresa': 'Frios e embutidos',
        'Pães de queijo congelados': 'Congelados e gelo',
        'Ovos de Páscoa': 'Doces e chocolates',
        'Iogurte natural': 'Laticínios e ovos',
        'Molho de tomate': 'Molhos, temperos e condimentos',
        'MacarRÕES integrais': 'Massas e macarrão',
        'Cerveja sem álcool': 'Bebidas sem álcool',
        'Vinho tinto': 'Bebidas alcoólicas',
        'Óleo de bebê': 'Bebê e infantil',
        'Sachês para gatos': 'Pet shop',
        'Papel alumínio': 'Descartáveis e embalagens',
        'Papel higiênico': 'Higiene pessoal',
        'Produto XYZ': 'Outros'
    };
    for (const [nome, categoria] of Object.entries(casos)) {
        assert.equal(window.identificarSegmentoItem(nome), categoria, nome);
    }

    const registros = [
        { id: 'frango', nome_item: 'Frango', segmento_categoria: 'Açougue', quantidade: 1 },
        { id: 'molho', nome_item: 'Molho de tomate', segmento_categoria: 'Hortifrúti', quantidade: 1 },
        { id: 'oleo', nome_item: 'Óleo de soja', segmento_categoria: 'Mercearia', quantidade: 2, valor_unitario: 7.5, no_carrinho: true },
        { id: 'filtro', nome_item: 'Filtro de papel', segmento_categoria: 'Descartáveis e embalagens', quantidade: 1, valor_unitario: 5, comprado: true },
        { id: 'arroz', nome_item: 'Arroz', quantidade: 1 },
        { id: 'finalizado', nome_item: 'Compra anterior', suiri_finalizada: true }
    ];
    let consultas = 0;
    const banco = {
        from(tabela) {
            const resposta = tabela === 'itens_mercado' ? registros :
                [{ nome_produto: 'Molho de tomate', categoria: 'Hortifrúti', preco_medio: 8 }];
            return {
                select() { return this; },
                eq(coluna, valor) {
                    if (coluna === 'familia_id') assert.equal(valor, 'mercado-familia');
                    if (coluna === 'id') this.id = valor;
                    return this;
                },
                update(dados) {
                    this.edicao = dados;
                    return this;
                },
                order() { return this; },
                ilike(_coluna, nome) {
                    this.nome = nome;
                    return this;
                },
                limit() { return this; },
                then(fim) {
                    consultas++;
                    const selecionados = resposta.filter(i => (!this.nome || i.nome_produto === this.nome) && (!this.id || i.id === this.id));
                    if (this.edicao) selecionados.forEach(item => Object.assign(item, this.edicao));
                    return Promise.resolve({ data: selecionados }).then(fim);
                },
                insert(item) {
                    const novo = { ...item };
                    registros.unshift(novo);
                    this.id = novo.id;
                    return this;
                }
            };
        }
    };
    window.familiaAtualId = 'mercado-familia';
    window.obterClienteSupabase = () => banco;
    window.cliente = banco;
    window.Suiri.number = Number;
    window.Suiri.check = ({ data }, count) => assert.equal(data.length, count);

    const busca = field('busca-mercado');
    const categoria = field('filtro-categoria-mercado');
    const ordem = field('ordem-mercado');
    const lista = field('container-itens-lista-mes');
    const planilha = field('corpo-tabela-planilha-mercado');
    const nomes = bloco => [...bloco.querySelectorAll('strong')].map(item => item.textContent);
    await window.carregarItensMercado();
    assert.deepEqual(nomes(lista), ['Frango', 'Molho de tomate', 'Arroz']);
    assert(!nomes(planilha).includes('Compra anterior'));
    assert([...categoria.options].some(opcao => opcao.value === 'Molhos, temperos e condimentos'));
    assert.match(lista.textContent, /Preço Médio: R\$ 8.00/);

    const consultasIniciais = consultas;
    ordem.value = 'az';
    window.renderizarItensMercado();
    assert.deepEqual(nomes(lista), ['Arroz', 'Frango', 'Molho de tomate']);
    assert.deepEqual(nomes(planilha), ['Arroz', 'Filtro de papel', 'Frango', 'Molho de tomate', 'Óleo de soja']);
    ordem.value = 'za';
    window.renderizarItensMercado();
    assert.deepEqual(nomes(lista), ['Molho de tomate', 'Frango', 'Arroz']);
    ordem.value = 'corredor';
    window.renderizarItensMercado();
    assert.deepEqual(nomes(lista), ['Frango', 'Arroz', 'Molho de tomate']);

    busca.value = 'OLEO soja';
    window.renderizarItensMercado();
    assert.deepEqual(nomes(planilha), ['Óleo de soja']);
    assert.match(lista.textContent, /Nenhum produto encontrado/);
    assert.equal(field('valor-total-carrinho-mercado').textContent, '20');
    assert.match(field('subtotais-segmentos-mercado').textContent, /Descartáveis e embalagens/);
    categoria.value = 'Molhos, temperos e condimentos';
    window.renderizarItensMercado();
    assert.match(planilha.textContent, /Nenhum produto encontrado/);
    busca.value = 'tomate';
    window.renderizarItensMercado();
    assert.deepEqual(nomes(lista), ['Molho de tomate']);
    assert.deepEqual(nomes(planilha), ['Molho de tomate']);
    assert.equal(consultas, consultasIniciais, 'Os filtros só consultam os itens já carregados');
    window.abrirModalEditarMercado('molho');
    assert.equal(field('edit-mercado-categoria').value, 'Molhos, temperos e condimentos');
    window.fecharModalEditarMercado();

    await window.processarItemMercadoLocalFallback('2 molhos de tomate');
    assert.equal(field('input-novo-item-mercado').value, 'Molhos de tomate');
    await window.adicionarItemMercado();
    assert.equal(registros[0].segmento_categoria, 'Molhos, temperos e condimentos');
    assert.equal(registros[0].quantidade, 2);
    assert.equal(categoria.value, 'Molhos, temperos e condimentos');

    field('input-novo-item-mercado').value = 'Produto XYZ';
    field('select-novo-item-categoria').value = 'Hortifrúti e feira';
    await window.adicionarItemMercado();
    assert.equal(registros[0].segmento_categoria, 'Hortifrúti e feira');
    assert.equal(field('select-novo-item-categoria').value, 'auto');

    busca.value = '';
    categoria.value = '';
    window.renderizarItensMercado();
    window.abrirModalEditarMercado('molho');
    for (const id of ['input-novo-item-qtd', 'edit-mercado-qtd', 'quantidade-mercado-oleo']) {
        const campo = field(id);
        assert.equal(campo.inputMode, 'decimal');
        campo.focus();
        assert.deepEqual([campo.selectionStart, campo.selectionEnd], [0, campo.value.length]);
        campo.setSelectionRange(campo.value.length, campo.value.length);
        campo.click();
        assert.deepEqual([campo.selectionStart, campo.selectionEnd], [0, campo.value.length]);
    }
    field('edit-mercado-qtd').value = '0,5';
    await window.salvarEdicaoItemMercado();
    assert.equal(registros.find(item => item.id === 'molho').quantidade, 0.5);
    await window.carregarItensMercado();

    let quantidadeOleo = field('quantidade-mercado-oleo');
    const proximoCampo = field('quantidade-mercado-filtro');
    quantidadeOleo.value = '1,5';
    proximoCampo.focus();
    await window.atualizarQtdOuValorMercado('oleo', 'quantidade', quantidadeOleo.value);
    assert.equal(registros.find(item => item.id === 'oleo').quantidade, 1.5);
    assert.equal(field('valor-total-carrinho-mercado').textContent, '16.25');
    assert.equal(window.document.activeElement, proximoCampo);

    quantidadeOleo = field('quantidade-mercado-oleo');
    quantidadeOleo.value = '2 caixas';
    await window.atualizarQtdOuValorMercado('oleo', 'quantidade', quantidadeOleo.value);
    assert.equal(quantidadeOleo.value, '1.5');
    assert.equal(registros.find(item => item.id === 'oleo').quantidade, 1.5);

    field('input-novo-item-mercado').value = 'Uva';
    field('input-novo-item-qtd').value = '2,75';
    await window.adicionarItemMercado();
    assert.equal(registros[0].quantidade, 2.75);
}

async function testarMercadoOffline() {
    const { IDBFactory } = require('fake-indexeddb');
    const banco = new IDBFactory();
    const html = '<p id="mercado-status-offline"></p><button id="mercado-descartar-pendencias"></button>';
    const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://suiri.test/' });
    const { window } = dom;
    Object.defineProperty(window, 'indexedDB', { value: banco });
    let online = false;
    Object.defineProperty(window.navigator, 'onLine', { get: () => online });
    window.usuarioAtual = window.perfilAtual = { id: 'adulto-a' };
    window.familiaAtualId = 'lar-a';
    window.Suiri = {
        once: (_key, fn) => fn(),
        check({ data, error }, count) {
            if (error) throw new Error(error.message);
            if (count !== undefined) assert.equal(data.length, count);
            return data;
        }
    };
    window.eval(fs.readFileSync('src/features/shopping/mercado-offline.js', 'utf8'));
    const offline = window.Suiri.mercadoOffline;
    const inicial = { id: 'arroz', familia_id: 'lar-a', nome_item: 'Arroz', quantidade: 1, valor_unitario: 10, no_carrinho: false, suiri_finalizada: false };
    const novo = { id: 'feijao', familia_id: 'lar-a', nome_item: 'Feijão', quantidade: 1, valor_unitario: 8, suiri_finalizada: false };
    await offline.lista([inicial], false);
    await offline.mudar('editar', inicial, { quantidade: 2.5 });
    await offline.mudar('editar', inicial, { no_carrinho: true });
    await offline.mudar('adicionar', novo, novo);
    assert(await offline.temPendencias());
    const cache = await offline.lista(null, true);
    assert.equal(cache[0].valor_total, 25);
    assert.equal(cache[0].no_carrinho, true);
    assert.equal(cache[1].nome_item, 'Feijão');
    assert.match(window.document.getElementById('mercado-status-offline').textContent, /3 alterações pendentes/);
    window.usuarioAtual = window.perfilAtual = { id: 'adulto-b' };
    assert.equal((await offline.lista(null, true)).length, 0);
    assert(!await offline.temPendencias());
    window.usuarioAtual = window.perfilAtual = { id: 'adulto-a' };
    assert(await offline.restaurar('adulto-a', 'lar-a'));

    const dados = new Map([[inicial.id, { ...inicial }]]);
    let alteracoes = 0;
    window.cliente = {
        from() {
            let condicoes = [], alteracao;
            return {
                select() { return this; },
                eq(chave, valor) { condicoes.push(item => item[chave] === valor); return this; },
                is(chave) { condicoes.push(item => item[chave] == null); return this; },
                async maybeSingle() { return { data: [...dados.values()].find(item => condicoes.every(verificar => verificar(item))) || null }; },
                async upsert(item) {
                    if (!dados.has(item.id)) { dados.set(item.id, item); alteracoes++; }
                    return { data: null };
                },
                update(item) { alteracao = item; return this; },
                then(resolve) {
                    const itens = [...dados.values()].filter(item => condicoes.every(verificar => verificar(item)));
                    itens.forEach(item => { Object.assign(item, alteracao); alteracoes++; });
                    resolve({ data: itens });
                }
            };
        }
    };
    online = true;
    await offline.sincronizar();
    await offline.sincronizar();
    assert(!await offline.temPendencias());
    assert.equal(alteracoes, 3);
    assert.equal(dados.get('arroz').valor_total, 25);
    assert.equal(dados.get('arroz').no_carrinho, true);
    assert.equal(dados.get('feijao').nome_item, 'Feijão');
    window.close();
}

async function testarExtracaoDoCupom() {
    const { runInNewContext } = require('node:vm');
    const { stripTypeScriptTypes } = require('node:module');
    const fonte = stripTypeScriptTypes(fs.readFileSync('supabase/functions/suiri-ia/index.ts', 'utf8'), { mode: 'strip' })
        .replace(/^import .*supabase-js.*;$/m, '');
    let receber;
    let respostaDoGemini;
    let chamadas = 0;
    let avisos = [];
    const carregar = configurada => runInNewContext(fonte, {
        Deno: { env: { get: nome => nome === 'GEMINI_API_KEY' && configurada ? 'somente-teste' : undefined },
            serve: handler => { receber = handler; } },
        createClient: () => ({
            auth: { getUser: async () => ({ data: { user: { id: 'teste' } }, error: null }) },
            rpc: async () => ({ data: true, error: null })
        }),
        Response, AbortSignal, TextDecoder,
        console: { warn: (...args) => avisos.push(args) },
        fetch: async (_url, opcoes) => {
            chamadas++;
            const prompt = JSON.parse(opcoes.body).contents[0].parts[0].text;
            assert.match(prompt, /valor total final/);
            assert.match(prompt, /lista de produtos é opcional/);
            return Response.json({ candidates: [{ content: { parts: [
                { text: 'orientação interna', thought: true },
                { text: JSON.stringify(respostaDoGemini) }
            ] } }] });
        }
    });
    const enviar = (consent = true) => receber(new Request('https://teste.invalid', {
        method: 'POST',
        headers: { Origin: 'https://fisaroamazon-arch.github.io', Authorization: 'Bearer teste' },
        body: JSON.stringify({ action: 'receipt', consent, mimeType: 'image/png', image: 'dGVzdGU=' })
    }));
    carregar(false);
    assert.equal((await enviar()).status, 503);
    assert(avisos.some(([mensagem]) => mensagem.includes('GEMINI_API_KEY não configurada')));
    assert.equal(chamadas, 0);
    carregar(true);
    assert.equal((await enviar(false)).status, 400);
    respostaDoGemini = { total: 143.85, estabelecimento: '  Mercado do Bairro  ' };
    const semProdutos = await enviar();
    assert.equal(semProdutos.status, 200);
    assert.deepEqual((await semProdutos.json()).receipt, { total: 143.85, estabelecimento: 'Mercado do Bairro', itens: [] });

    respostaDoGemini = { total: 23.56, estabelecimento: null, itens: [
        { nome: 'Pão', quantidade: .5, valor_unitario: 10 },
        null,
        { nome: 'Café', quantidade: 1, valor_unitario: null }
    ] };
    const parcial = await enviar();
    assert.equal(parcial.status, 200);
    assert.deepEqual((await parcial.json()).receipt, { total: 23.56, estabelecimento: '',
        itens: [{ nome: 'Pão', quantidade: .5, valor_unitario: 10 }] });
    respostaDoGemini = { total: null, estabelecimento: 'Mercado' };
    assert.equal((await enviar()).status, 422);
}

async function main() {
    await testarAtualizacoes();
    await testarExtracaoDoCupom();
    await testarMercadoOffline();
    const dom = new JSDOM(fs.readFileSync('index.html', 'utf8'), { runScripts: 'outside-only', url: 'https://suiri.test/' });
    const { window } = dom;
    const field = id => window.document.getElementById(id);
    const input = id => field('input-fin-' + id);
    window.mostrarToast = () => {};
    window.eval('let reconhecimentoVoz = null;');
    window.eval(fs.readFileSync('src/features/finances/voice-and-entry.js', 'utf8'));

    window.processarTextoTranscrito('Recebi 1200 de salário');
    assert.equal(input('valor').value, '1200.00');
    assert.equal(field('select-fin-tipo').value, 'entrada');
    assert.equal(field('btn-toggle-tipo-receita').getAttribute('aria-pressed'), 'true');
    assert.equal(input('descricao').dataset.viaVoz, 'true');

    window.processarTextoTranscrito('Paguei o dentista por 25 reais e 50 centavos');
    assert.equal(input('valor').value, '25.50');
    assert.equal(field('select-fin-tipo').value, 'saida');
    assert.equal(field('select-fin-categoria').value, 'Saúde');

    window.processarTextoTranscrito('Comprei arroz');
    assert.equal(input('valor').value, '');

    let called = 0;
    const client = { functions: { invoke: async (_name, request) => {
        called++;
        assert.equal(request.body.consent, true);
        return { data: { receipt: { estabelecimento: 'Mercado de Teste', total: 37.90, itens: [] } } };
    } } };
    window.obterClienteSupabase = () => client;
    window.obterUsuarioId = () => 'user-test';
    window.SuiriConfig = { aiFunction: 'suiri-ia' };
    window.Suiri = {
        once: (_key, fn) => fn(),
        notifyError: error => { throw error; },
        money: value => String(value),
        openModal: id => field(id).classList.remove('oculto')
    };
    window.esc = value => String(value ?? '').replaceAll('<', '&lt;');
    window.eval(fs.readFileSync('src/core/feature-state.js', 'utf8'));
    window.eval(fs.readFileSync('src/features/shopping/categorias.js', 'utf8'));
    window.eval(fs.readFileSync('src/features/shopping/mercado.js', 'utf8'));
    await testarMercado(window, field);
    delete window.familiaAtualId;
    delete window.cliente;
    window.obterClienteSupabase = () => client;
    const image = new window.File(['imagem simulada'], 'cupom.jpg', { type: 'image/jpeg' });
    window.confirmarAcaoSuiri = async () => false;
    await window.lerFotoCupomFiscal(image);
    assert.equal(called, 0);
    window.confirmarAcaoSuiri = async () => true;
    await window.lerFotoCupomFiscal(image);
    assert.equal(called, 1);
    assert.equal(input('valor').value, '37.90');
    assert.equal(input('descricao').dataset.viaVoz, undefined);
    assert.equal(field('select-fin-escopo').value, 'pessoal');

    const filhos = [{ id: 'kid-test', nome: 'Criança', eh_kids: true }];
    window.listaMembrosFamilia = filhos;
    window.perfilAtual = window.usuarioAtual = { id: 'user-test', papel: 'adm' };
    window.obterPrimeiroNomeSeguro = nome => nome;
    window.Suiri.check = ({ data, error }, count) => {
        if (error || (count && data?.length !== count)) throw new Error('Atualização não confirmada');
        return data;
    };
    window.Suiri.closeModal = id => field(id).classList.add('oculto');
    window.eval(fs.readFileSync('src/features/missions/state-and-ui.js', 'utf8'));
    window.eval(fs.readFileSync('src/features/missions/missoes.js', 'utf8'));
    window.eval(`cacheMissoes = [{ id: 'task-test', titulo: 'Tarefa Kids', atribuido_a: 'kid-test', escopo: 'casa', recorrencia_tipo: 'unica' }];`);
    let alteracao;
    client.from = () => ({
        update: dados => {
            alteracao = dados;
            return { eq() { return this; }, select: async () => ({ data: [{ id: 'task-test' }] }) };
        }
    });
    window.carregarMissoesDoDia = async () => {};
    window.iniciarEdicaoMissao('task-test');
    assert(!field('modal-editar-missao').classList.contains('oculto'));
    assert.equal(field('edit-missao-responsavel').value, 'kid-test');
    field('edit-missao-titulo').value = 'Tarefa corrigida';
    await window.salvarEdicaoMissao();
    assert.equal(alteracao.titulo, 'Tarefa corrigida');
    assert.equal(alteracao.recorrencia_tipo, 'nenhuma');
    assert.equal(alteracao.recorrente, false);
    assert.equal(alteracao.proxima_execucao, null);
    assert.equal(alteracao.atribuido_a, 'kid-test');
    assert(field('modal-editar-missao').classList.contains('oculto'));

    window.matchMedia = () => ({ matches: true });
    window.eval(fs.readFileSync('src/services/transactions.js', 'utf8'));
    window.eval(fs.readFileSync('src/features/finances/graficos.js', 'utf8'));
    window.eval(fs.readFileSync('src/features/finances/planejamento.js', 'utf8'));
    window.eval(fs.readFileSync('src/features/reports/relatorios.js', 'utf8'));
    const relatorio = window.eval(`agrupamentoCategoriasRelatorio([
        { tipo: 'saida', valor: 10.1, categoria: 'Mercado', subcategoria: 'Feira' },
        { tipo: 'saida', valor: 2.2, categoria: 'Mercado', subcategoria: 'Feira' },
        { tipo: 'saida', valor: 5, categoria: 'Oculta', subcategoria: 'Sigilo', eh_privado: true, membro_id: 'outro' },
        { tipo: 'entrada', valor: 15, categoria: 'Transferência', transferencia_interna: true },
        { tipo: 'entrada', valor: 20, categoria: 'Recorrente', subcategoria: 'Projeto' }
    ], 'user-test')`);
    assert.equal(relatorio.saida.get('Mercado').subcategorias.get('Feira'), 1230);
    assert.equal(relatorio.saida.get('Privativo').subcategorias.has('Sigilo'), false);
    assert.equal(relatorio.entrada.has('Transferência'), false);
    window.ultimoResumoRelatorio = { categorias: relatorio };
    window.HTMLCanvasElement.prototype.getContext = () => ({});
    let grafico;
    window.Chart = class {
        constructor(_contexto, config) { grafico = config; }
        destroy() {}
    };
    field('relatorio-grupo-grafico').value = 'subcategoria';
    for (const [formato, tipo, eixo] of [['colunas', 'bar', 'x'], ['barras', 'bar', 'y'], ['pizza', 'doughnut', undefined]]) {
        field('relatorio-formato-grafico').value = formato;
        window.renderizarGraficoCategorias();
        assert.equal(grafico.type, tipo);
        assert.equal(grafico.options.indexAxis, eixo);
        assert.equal(grafico.data.labels[0], 'Mercado › Feira');
        assert.match(field('legenda-grafico-categorias').textContent, /Mercado › Feira.*71,1%/);
    }
    window.Suiri.today = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((value, index) => String(value).padStart(index ? 2 : 4, '0')).join('-');
    const previsao = window.Suiri.planejamentoFinanceiro.calcular([
        { tipo: 'saida', categoria: 'Mercado', valor: 190, data_transacao: '2026-09-07' },
        { tipo: 'saida', categoria: 'Mercado', valor: 210, data_transacao: '2026-10-07' },
        { tipo: 'saida', categoria: 'Mercado', valor: 145, data_transacao: '2026-11-14' },
        { tipo: 'saida', categoria: 'Transferência', valor: 100000, data_transacao: '2026-11-14' }
    ], new Date(2026, 10, 15));
    assert.equal(previsao.ritmo, 29000);
    assert.deepEqual(Array.from(previsao.faixa), [19000, 21000]);
    assert.match(previsao.alerta, /podem ultrapassar/);

    assert(field('lbl-saldo-carteira-membro').parentElement.parentElement.querySelector('.carteira-correcao'));
    window.familiaAtualId = 'family-test';
    window.usuarioAtual = { id: 'user-test' };
    window.eval(fs.readFileSync('src/features/shopping/nota-fiscal.js', 'utf8'));
    window.Suiri.today = () => '2026-11-24';
    const chave = '422611' + '0'.repeat(14) + '65' + '0'.repeat(22);
    window.abrirNotaFiscal();
    field('nfce-codigo').value = 'https://sat.sef.sc.gov.br/nfce/consulta?p=' + chave + '|3|1';
    window.lerCodigoNotaFiscal();
    assert.equal(field('nfce-chave').textContent, chave);
    assert.equal(field('nfce-total').value, '');
    assert(field('nfce-consulta').href.startsWith('https://sat.sef.sc.gov.br/'));
    field('nfce-codigo').value = `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${chave}"><ide><mod>65</mod><tpAmb>1</tpAmb><dhEmi>2026-11-20T12:00:00-03:00</dhEmi></ide><emit><xNome>Mercado</xNome></emit><det><prod><xProd>Frango</xProd><qCom>0.375</qCom><vUnCom>33.81</vUnCom><vProd>12.68</vProd></prod></det><total><ICMSTot><vNF>12.50</vNF></ICMSTot></total></infNFe></NFe></nfeProc>`;
    window.lerCodigoNotaFiscal();
    assert.equal(field('nfce-total').value, '12,50');
    assert.equal(field('nfce-data').value, '2026-11-20');
    assert.match(field('nfce-itens').textContent, /Frango.*Açougue/);
    let importada;
    window.cliente = { rpc: async (nome, payload) => {
        assert.equal(nome, 'suiri_importar_nfce');
        importada = payload;
        return { data: { ok: true } };
    } };
    window.Suiri.check = result => result.data;
    field('nfce-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(importada.p_total, 12.5);
    assert.equal(importada.p_itens[0].quantidade, .375);

    // Uma receita com centavos só aparece como concluída depois da confirmação do banco.
    window.familiaAtualId = 'family-test';
    window.Suiri.today = () => '2026-11-24';
    const gravadas = [];
    let confirmar = true;
    const respostas = {
        from: tabela => ({
            select() { return this; }, eq() { return this; }, order: async () => ({ data: [] }),
            insert(dados) {
                assert.equal(tabela, 'transacoes');
                return {
                    select() { return this; },
                    async single() {
                        if (!confirmar) return { data: null };
                        gravadas.push({ ...dados, id: 'receita-1' });
                        return { data: { id: 'receita-1' } };
                    }
                };
            }
        })
    };
    window.obterClienteSupabase = () => respostas;
    window.Suiri.transactionQuery = () => ({
        select() { return this; }, eq() { return this; },
        order() { return this; },
        then(resolve) {
            resolve({ data: [...gravadas, {
                id: 'privada-1', tipo: 'entrada', descricao: 'Segredo privado',
                categoria: 'Informação restrita', eh_privado: true, membro_id: 'outro'
            }] });
        }
    });

    window.selecionarTipoRegistroRapido('entrada');
    assert.equal(field('fin-confirmar-registro').textContent, 'Registrar receita');
    input('descricao').value = 'Projeto de fotografia';
    input('valor').value = 'R$ 1.234,56';
    field('select-fin-categoria').value = 'Trabalhos por fora';
    field('select-fin-subcategoria').value = 'Fotografia';
    confirmar = false;
    assert.equal(await window.salvarTransacaoManual(), undefined);
    assert.equal(input('valor').value, 'R$ 1.234,56');
    confirmar = true;
    assert.equal(await window.salvarTransacaoManual(), true);
    assert.equal(gravadas[0].tipo, 'entrada');
    assert.equal(gravadas[0].valor, 1234.56);
    assert.equal(gravadas[0].subcategoria, 'Fotografia');

    await window.abrirRegistroRapido();
    input('descricao').value = 'Trabalho de fotografia';
    window.atualizarSugestaoFinanceira();
    assert.equal(field('fin-aplicar-sugestao').textContent, 'Trabalhos por fora › Fotografia');
    field('fin-aplicar-sugestao').click();
    assert.equal(field('select-fin-categoria').value, 'Trabalhos por fora');
    assert.equal(field('select-fin-subcategoria').value, 'Fotografia');
    window.selecionarTipoRegistroRapido('saida');
    assert.equal(field('fin-sugestao-contexto').hidden, true);
    window.selecionarTipoRegistroRapido('entrada');
    input('descricao').value = 'Segredo privado';
    window.atualizarSugestaoFinanceira();
    assert.equal(field('fin-sugestao-contexto').hidden, true);

    window.processarTextoTranscrito('Vendi 89,90 de bolo');
    assert.equal(field('select-fin-tipo').value, 'entrada');
    assert.equal(field('select-fin-categoria').value, 'Vendas');
    assert.equal(input('valor').value, '89.90');

    let reminders = 0;
    window.familiaAtualId = 'family-test';
    window.Notification = { permission: 'denied' };
    Object.defineProperty(window.navigator, 'serviceWorker', {
        value: { getRegistration: async () => ({
            active: true,
            showNotification: async (_title, notification) => {
                assert.equal(notification.tag, 'suiri-agenda');
                reminders++;
            }
        }) }
    });
    window.eval(fs.readFileSync('src/features/notifications/painel.js', 'utf8'));
    await window.exibirLembreteAgenda('family-test', '2026-11-24');
    assert.equal(reminders, 0);
    window.Notification.permission = 'granted';
    await Promise.all([
        window.exibirLembreteAgenda('family-test', '2026-11-24'),
        window.exibirLembreteAgenda('family-test', '2026-11-24')
    ]);
    assert.equal(reminders, 1);
    await window.exibirLembreteAgenda('family-test', '2026-11-25');
    assert.equal(reminders, 2);

    Object.defineProperty(window.navigator, 'userAgent', {value: 'SuiriFamiliaAlertas/1'});
    window.SuiriAndroid = () => {};
    window.usuarioAtual = {id: 'adulto'};
    window.perfilAtual = {id: 'adulto'};
    window.listaMembrosFamilia = [{id: 'adulto', nome: 'Ana'}];
    window.missaoVisivelNoPainelAdulto = missao => missao.escopo === 'casa';
    window.missaoVisivelNoPainelKids = missao => missao.atribuido_a === 'kid';
    window.Suiri.transactionQuery = () => ({
        select: () => ({eq: () => ({eq: () => ({limit: async () => ({
            data: [
                {id: 'receita', tipo: 'entrada', descricao: 'Aula', valor: 120, categoria: 'Trabalho', subcategoria: 'Aulas', data_transacao: '2026-11-24'},
                {id: 'outra', tipo: 'saida', descricao: 'Despesa de outro adulto', membro_id: 'outro', escopo: 'pessoal', valor: 80}
            ]
        })})})})
    });
    window.eval(fs.readFileSync('src/features/notifications/android.js', 'utf8'));
    const ler = () => JSON.parse(window.SuiriAlertasAndroid.ler());
    window.SuiriAlertasAndroid.atualizarMissoes([
        {id: 'casa', escopo: 'casa', status: 'pendente', titulo: 'Organizar a mochila', xp_recompensa: 35, subitens: [{texto: 'Guardar livros'}]},
        {id: 'pessoal', escopo: 'pessoal', status: 'pendente', titulo: 'Tarefa de outro perfil'}
    ]);
    window.SuiriAlertasAndroid.atualizarContas([
        {id: 'internet', descricao: 'Internet', valor: 90, data_vencimento: '2026-11-24', tipo_evento: 'conta_pagar'},
        {id: 'privada', descricao: 'Conta de outra pessoa', valor: 800, escopo: 'pessoal', membro_id: 'outro', tipo_evento: 'conta_pagar'}
    ]);
    window.document.dispatchEvent(new window.CustomEvent('suiri:session-ready'));
    await new Promise(resolve => setImmediate(resolve));
    const adulto = ler();
    assert.equal(adulto.missoes.length, 1);
    assert.match(adulto.missoes[0].corpo, /35 XP\n• Guardar livros/);
    assert.equal(adulto.contas.length, 1);
    assert.match(adulto.contas[0].corpo, /Internet.*[\s\S]*24\/11\/2026/);
    assert.equal(adulto.lancamentos.length, 1);
    assert.match(adulto.lancamentos[0].corpo, /Trabalho › Aulas/);

    window.perfilAtual = {id: 'kid', eh_kids: true};
    window.SuiriAlertasAndroid.atualizarMissoes([
        {id: 'para-kid', atribuido_a: 'kid', status: 'pendente', titulo: 'Ler'},
        {id: 'para-adulto', atribuido_a: 'adulto', status: 'pendente', titulo: 'Tarefa adulta'}
    ]);
    window.SuiriAlertasAndroid.atualizarContas([{id: 'nao-visivel', tipo_evento: 'conta_pagar'}]);
    const crianca = ler();
    assert.notEqual(crianca.perfil, adulto.perfil);
    assert.equal(crianca.missoes[0].titulo, 'Ler');
    assert.equal(crianca.contas, undefined);
    assert.equal(crianca.lancamentos, undefined);
    window.perfilAtual = null;
    assert.deepEqual(ler(), {perfil: ''});

    dom.window.close();
    console.log('Atualizações, ditado, filtros do mercado, cupom, receitas, categorias aprendidas, edição Kids, relatórios e notificações verificados.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
