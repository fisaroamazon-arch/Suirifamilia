const assert = require('node:assert/strict');
const fs = require('node:fs');
const { IDBFactory } = require('fake-indexeddb');
const { JSDOM } = require('jsdom');

async function testar() {
    const { window } = new JSDOM('', { runScripts: 'outside-only', url: 'https://suiri.test/suiri-familia-app/index.html' });
    try {
        let online = true;
        let requisicoes = 0;
        let dados = [{ titulo: 'Organizar os brinquedos' }];
        const url = 'https://banco.suiri.test/rest/v1/missoes?select=*';
        const perfil = { id: 'adulto-a', familia_id: 'lar-a', nome: 'Adulto' };
        const responder = async () => {
            requisicoes++;
            assert(online);
            return new Response(JSON.stringify(dados), { headers: { 'content-type': 'application/json' } });
        };
        Object.defineProperty(window.navigator, 'onLine', { get: () => online });
        window.indexedDB = new IDBFactory();
        window.fetch = responder;
        window.Response = Response;
        window.Headers = Headers;
        window.SuiriConfig = { supabaseUrl: 'https://banco.suiri.test', supabasePublishableKey: 'teste' };
        window.Suiri = { appLocal: true, parseJSON: (v, fallback) => v ? JSON.parse(v) : fallback, today: () => '2026-12-11' };

        const cliente = {
            from(tabela) {
                if (tabela === 'membros') {
                    return { select() { return this; }, eq() { return this; }, order() { return Promise.resolve({ data: [perfil] }); } };
                }
                return { fetch: responder };
            },
            rpc() { return { fetch: responder }; },
            auth: { getSession: async () => ({ data: { session: { user: { id: perfil.id }, access_token: 'teste' } } }) }
        };
        window.eval(fs.readFileSync('src/core/dados-locais.js', 'utf-8'));
        const local = window.Suiri.dadosLocais;
        local.configurarCliente(cliente);
        assert.equal(await local.sessaoLocal(), null);
        window.usuarioAtual = window.perfilAtual = perfil;
        window.familiaAtualId = perfil.familia_id;
        window.dadosFamiliaAtual = { id: perfil.familia_id, nome_familia: 'Meu lar' };
        window.listaMembrosFamilia = [perfil];
        window.localStorage.setItem(local.storageKey, JSON.stringify({ user: { id: perfil.id } }));
        await local.guardarSessao();
        assert.equal((await local.sessaoLocal()).perfil.id, perfil.id);

        const consultar = () => cliente.from('missoes').fetch(url, { method: 'GET' });
        const extrato = () => cliente.rpc('suiri_extrato_v7').fetch('https://banco.suiri.test/rest/v1/rpc/suiri_extrato_v7', {
            method: 'POST', body: '{"p_membro":null}', headers: { 'content-type': 'application/json' }
        });
        assert.deepEqual(await (await consultar()).json(), dados);
        assert.deepEqual(await (await extrato()).json(), dados);
        online = false;
        assert.deepEqual(await (await consultar()).json(), dados);
        assert.deepEqual(await (await extrato()).json(), dados);
        await assert.rejects(cliente.rpc('suiri_operacao_v7').fetch('https://banco.suiri.test/rest/v1/rpc/suiri_operacao_v7', {
            method: 'POST', body: '{}'
        }), /Conecte-se à internet/);
        assert.equal(requisicoes, 2);

        window.perfilAtual = { id: 'crianca-b' };
        await assert.rejects(consultar(), /Abra esta área com internet/);
        await assert.rejects(extrato(), /Conecte-se à internet/);
        window.perfilAtual = perfil;
        window.localStorage.setItem(local.storageKey, JSON.stringify({ user: { id: 'outra-conta' } }));
        assert.equal(await local.sessaoLocal(), null);
        window.localStorage.setItem(local.storageKey, JSON.stringify({ user: { id: perfil.id } }));

        online = true;
        dados = [{ titulo: 'Guardar os livros' }];
        assert.equal((await local.sincronizar(cliente)).status, 'atualizado');
        assert.equal(requisicoes, 2);
        assert.equal((await local.sincronizar(cliente, true)).status, 'atualizado');
        assert.equal(requisicoes, 4);
        assert.deepEqual(await (await consultar()).json(), dados);
        assert.deepEqual(await (await extrato()).json(), dados);
        assert.equal(requisicoes, 4);
        // Após importar o extrato, nem o conteúdo nem o resultado anterior deve ficar disponível offline.
        dados = [{ suiri_jornada: true, valor: 50 }];
        await new Promise(r => setTimeout(r, 5));
        await local.invalidar('transacoes');
        assert.deepEqual(await (await extrato()).json(), dados);
        online = false;
        await assert.rejects(extrato(), /Abra esta área com internet/);
        assert.deepEqual(await (await consultar()).json(), [{ titulo: 'Guardar os livros' }]);
        await local.limparConta(perfil.id);
        assert.equal(await local.sessaoLocal(), null);
    } finally {
        window.close();
    }
}

testar().then(() => console.log('Dados locais do APK: conta isolada, consulta sem rede e sincronização sob demanda.'))
    .catch(erro => { console.error(erro); process.exitCode = 1; });
