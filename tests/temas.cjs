const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { JSDOM } = require('jsdom');

const ler = caminho => fs.readFileSync(caminho, 'utf8');
const html = ler('index.html');
const shell = ler('sw.js');

// Uma URL repetida faz Cache.addAll rejeitar a instalação inteira.
const arquivos = JSON.parse(shell.match(/const SHELL\s*=\s*(\[[\s\S]*?\]);/)[1]);
const urls = arquivos.map(arquivo => new URL(arquivo, 'https://suiri.test/Suirifamilia/').href);
assert.equal(new Set(urls).size, urls.length, 'Há URLs duplicadas no cache offline.');

for (const caminho of ['src/ui/tema-principal.js', 'src/ui/paisagens.js', 'styles/temas-familia.css']) {
    const versao = createHash('sha256').update(ler(caminho)).digest('hex').slice(0, 12);
    const recurso = caminho + '?v=' + versao;
    assert(html.includes(recurso) && shell.includes(recurso), 'Atualize as referências de ' + caminho);
}

async function abrir(salvas = {}) {
    const dom = new JSDOM(html, { url: 'https://suiri.test/', runScripts: 'outside-only' });
    const w = dom.window;
    const consultas = new Map();
    w.matchMedia = nome => {
        if (!consultas.has(nome)) consultas.set(nome, Object.assign(new w.EventTarget(), { matches: false }));
        return consultas.get(nome);
    };
    w.Suiri = { theme: {} };
    for (const [chave, valor] of Object.entries(salvas)) w.localStorage.setItem(chave, valor);
    w.eval(ler('src/ui/tema-principal.js'));
    w.eval(ler('src/ui/paisagens.js'));
    await new Promise(resolve => w.document.addEventListener('DOMContentLoaded', resolve, { once: true }));
    return w;
}

function simular(w, nome, ativo) {
    const media = w.matchMedia(nome);
    media.matches = ativo;
    media.dispatchEvent(new w.Event('change'));
}

async function testar() {
    const w = await abrir({ 'suiri:v7:paisagem': 'inexistente', 'suiri:v7:aparencia-principal': 'escuro' });
    const doc = w.document;
    const dados = doc.documentElement.dataset;
    const pausa = doc.getElementById('suiri-animacoes');
    let salvas;
    try {
        assert.equal(dados.theme, 'dark');
        assert.equal(dados.paisagem, 'lagoa');
        for (const nome of ['lagoa', 'jardim', 'orbita']) {
            const botao = doc.querySelector('[data-escolher-paisagem="' + nome + '"]');
            botao.click();
            assert.equal(doc.querySelector('.sf-opcoes button[aria-pressed="true"]'), botao);
            assert.equal(doc.querySelectorAll('.sf-opcoes [aria-pressed="true"]').length, 1);
            for (const modo of ['claro', 'escuro']) {
                w.Suiri.theme.set(modo);
                assert.equal(dados.theme, modo === 'escuro' ? 'dark' : 'light');
                assert.equal(dados.paisagem, nome);
                assert.equal(doc.querySelectorAll('[data-cenario="' + nome + '"] > svg').length, 3);
                const ids = Array.from(doc.querySelectorAll('[id]'), el => el.id);
                assert.equal(ids.length, new Set(ids).size);
            }
        }
        simular(w, '(prefers-color-scheme: dark)', false);
        assert.equal(dados.theme, 'dark');
        w.Suiri.theme.set('automatico');
        assert.equal(dados.theme, 'light');
        simular(w, '(prefers-color-scheme: dark)', true);
        assert.equal(dados.theme, 'dark');
        simular(w, '(prefers-reduced-motion: reduce)', true);
        assert.equal(dados.movimento, 'pausado');
        assert(!pausa.disabled);
        pausa.click();
        assert.equal(dados.movimento, 'ativo');
        simular(w, '(prefers-reduced-motion: reduce)', false);
        assert.equal(dados.movimento, 'ativo');
        assert(!pausa.disabled);
        pausa.click();
        assert.equal(pausa.getAttribute('aria-checked'), 'false');
        salvas = { ...w.localStorage };
    } finally {
        w.close();
    }
    const outra = await abrir(salvas);
    try {
        const dados = outra.document.documentElement.dataset;
        assert.equal(dados.paisagem, 'orbita');
        assert.equal(dados.theme, 'light');
        assert.equal(dados.movimento, 'pausado');
    } finally {
        outra.close();
    }
    console.log('Temas OK — seis combinações, preferência anterior, sistema, pausa, persistência e cache.');
}
testar().catch(erro => { console.error(erro); process.exitCode = 1; });
