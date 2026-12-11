const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const window = { addEventListener() {} };
const fonte = fs.readFileSync('src/pages/arcade.js', 'utf8');
const { MotorFlappy: voo } = vm.runInNewContext(fonte + '\n({ MotorFlappy })', { window });

for (const altura of [360, 400, 560, 690, 900, 1100]) {
    voo.canvas = { width: 390, height: altura };
    for (const troncos of [0, 15, 28, 42]) {
        voo.obstaculosPassados = troncos;
        const aberturas = ['amador', 'moderado', 'avancado'].map(nivel => {
            voo.nivel = nivel;
            return voo.obterEspacoAtual();
        });
        assert(aberturas[0] > aberturas[1] && aberturas[1] > aberturas[2]);

        for (let semente = 0; semente < 32; semente++) {
            voo.estadoSemente = voo.sementeVoo = semente;
            voo.passagensGeradas = 0;
            let faixaAnterior;
            for (let indice = 0; indice < 6; indice++) {
                const passagem = voo.criarPassagem();
                const faixa = [passagem.topo - 22, passagem.base - (voo.p1.h - 22)];
                const contexto = `altura ${altura}, ${troncos} troncos, semente ${semente}, passagem ${indice}`;
                assert(faixa[0] < faixa[1], `A passagem precisa acomodar o Chuíri · ${contexto}`);
                if (faixaAnterior) {
                    assert(faixa[0] > faixaAnterior[1] || faixa[1] < faixaAnterior[0],
                        `Passagens consecutivas precisam mudar a altitude · ${contexto}`);
                }
                faixaAnterior = faixa;
            }
        }
    }
}

console.log('Voador: aberturas distintas por nível e sem faixa reta no Avançado.');

const mapa = new JSDOM(fs.readFileSync('jogos.html', 'utf8'), {
    url: 'https://suiri.test/jogos.html',
    runScripts: 'outside-only'
});
const tela = mapa.window;
try {
    const buscar = id => tela.document.getElementById(id);
    tela.matchMedia = () => ({ matches: true });
    tela.MotorFlappy = { iniciar(modo) { this.modo = modo; } };
    tela.definirNivelAcao = (motor, nivel) => { motor.nivel = nivel; };
    tela.GerenciadorArcade = {
        telaAtiva: 'menu',
        abrirJogo() {},
        voltarAcao() { tela.ArcadeFases.aoVoltar(); }
    };
    tela.eval(fs.readFileSync('src/pages/arcade-sala-conexao.js', 'utf8'));
    tela.eval(fs.readFileSync('src/pages/arcade-sala-jogos.js', 'utf8'));
    const jogosEmDupla = ['flappy', 'pong', 'bolhas', 'velha', 'memoria', 'simon'];
    assert.deepEqual(Object.keys(tela.JogosEmSala), jogosEmDupla);
    const {velha, memoria} = tela.JogosEmSala;
    const tabuleiro = Array(9).fill('');
    const partidaVelha = {tabuleiro, turno:'X', fim:false};
    assert.equal(velha.vez(partidaVelha).jogador, 1);
    assert.equal(velha.vez(partidaVelha).rodada, 0);
    tabuleiro[0] = 'X';
    partidaVelha.turno = 'O';
    assert.equal(velha.vez(partidaVelha).jogador, 2);
    assert.equal(velha.vez(partidaVelha).rodada, 1);

    const partidaMemoria = {turno:2, bloqueado:false, jogadas:3};
    assert.equal(memoria.vez(partidaMemoria).rodada, 3);
    partidaMemoria.bloqueado = true;
    assert.equal(memoria.vez(partidaMemoria), null);
    partidaMemoria.bloqueado = false;
    partidaMemoria.jogadas++;
    assert.equal(memoria.vez(partidaMemoria).rodada, 4);

    let escolhaDaSala;
    tela.SalaArcade = {
        tem: jogo => jogosEmDupla.includes(jogo),
        abrir: (...dados) => { escolhaDaSala = dados; }
    };
    tela.eval(fs.readFileSync('src/pages/arcade-fases.js', 'utf8'));
    tela.document.dispatchEvent(new tela.Event('DOMContentLoaded'));

    const codigo = '0123456789abcdef0123456789abcdef';
    const sdp = 'v=0\r\na=candidate:1 1 udp 2122260223 127.0.0.1 4567 typ host\r\n';
    const {codigoWifi, lerWifi} = tela.ConexaoArcade;
    const convite = lerWifi(codigoWifi('convite', 'flappy', codigo, sdp));
    assert.equal(convite.jogo, 'flappy');
    assert.equal(convite.codigo, codigo);
    assert.equal(convite.sdp, sdp);
    assert.equal(lerWifi(codigoWifi('resposta', 'flappy', codigo, sdp.replace('typ host', 'typ relay'))), null);
    assert.equal(lerWifi('suiri:invalido'), null);

    const trocarPerfil = id => tela.localStorage.setItem('suiri_perfil_ativo', JSON.stringify({ id }));
    trocarPerfil('primeiro');
    assert.equal(buscar('arcade-mapa').hidden, true);
    assert.equal(buscar('arcade-escolher-jogo').hidden, false);
    assert.equal(tela.document.querySelectorAll('[data-arcade-jogo]').length, 10);
    tela.document.querySelector('[data-arcade-jogo="flappy"]').click();
    assert.equal(tela.location.hash, '#fases/flappy');
    assert.equal(buscar('arcade-mapa-sala').hidden, false);
    buscar('arcade-mapa-sala').click();
    assert.deepEqual(escolhaDaSala, ['flappy', 'amador']);
    assert.equal(buscar('arcade-escolher-jogo').hidden, true);
    assert.equal(buscar('rotulo-voltar-arcade').textContent, 'Jogos');
    buscar('arcade-mapa-jogar').click();
    assert.equal(tela.MotorFlappy.nivel, 'amador');
    assert.equal(tela.ArcadeFases.registrar('flappy', 2), false);
    assert.equal(tela.ArcadeFases.registrar('flappy', 3), true);
    assert.match(buscar('arcade-mapa-jogar').textContent, /Continuar · Fase 2/);
    assert.equal(tela.ArcadeFases.registrar('flappy', 3), false);

    const dificuldade = tela.document.querySelector('[data-nivel="moderado"]');
    dificuldade.click();
    assert.equal(dificuldade.getAttribute('aria-pressed'), 'true');
    assert.match(buscar('arcade-mapa-jogar').textContent, /Jogar · Fase 1/);
    buscar('arcade-mapa-jogar').click();
    assert.equal(tela.MotorFlappy.nivel, 'moderado');
    trocarPerfil('segundo');
    assert.equal(tela.ArcadeFases.registrar('flappy', 3), false);
    assert.equal(tela.localStorage.getItem('suiri:arcade:fases:v1:segundo'), null);

    tela.history.replaceState(null, '', 'jogos.html#fases/flappy');
    assert.equal(tela.ArcadeFases.voltarDoMapa(), true);
    assert.equal(tela.location.hash, '');
    assert.equal(buscar('arcade-escolher-jogo').hidden, false);
    tela.document.querySelector('[data-arcade-jogo="quebrablocos"]').click();
    assert.equal(buscar('arcade-mapa-sala').hidden, true);
} finally {
    tela.close();
}
console.log('Mapa: liberação de fases separada por dificuldade e perfil.');
