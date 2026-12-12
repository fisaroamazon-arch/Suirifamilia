window.JogosEmSala = (() => {
    const campo = {largura: 350, altura: 580};
    const ids = new WeakMap();
    let ultimoId = 0;
    const numero = (valor, maximo) => Number.isFinite(valor) && valor >= 0 && valor <= maximo;
    const indice = (valor, total) => Number.isInteger(valor) && valor >= 0 && valor < total;
    const texto = (id, valor) => {
        const el = document.getElementById(id);
        const novo = String(valor);
        if (el && el.textContent !== novo) el.textContent = novo;
    };
    const evoluir = (antes, atual, fracao) => Number.isFinite(antes) && Math.abs(atual - antes) < 140
        ? antes + (atual - antes) * fracao : atual;

    function posicao(antes, atual, fracao) {
        return {...atual, x:evoluir(antes?.x, atual.x, fracao), y:evoluir(antes?.y, atual.y, fracao)};
    }

    function listar(itens) {
        return itens.map(item => {
            if (!ids.has(item)) ids.set(item, ++ultimoId);
            return {...item, quadroId:ids.get(item)};
        });
    }

    function moverLista(antes, atual, fracao) {
        const anteriores = new Map((antes || []).map(item => [item.quadroId, item]));
        return atual.map(item => posicao(anteriores.get(item.quadroId), item, fracao));
    }

    function jogadorVoo(jogador) {
        const {x, y, vy, vivo, renascerPendente, bateuNoTronco} = jogador;
        return {x, y, vy, vivo, renascerPendente, bateuNoTronco};
    }

    const jogos = {
        flappy: {
            nome:'Chuíri Voador', tela:'flappy', motor:() => MotorFlappy, campo, papeis:['Chuíri','Gato'],
            preparar(motor, config, anfitriao) {
                if (!anfitriao) motor.preverCenario('viagem');
                motor.nivel = config.nivel;
                motor.iniciar(2);
                texto('flappy-primeiro-toque', 'Toque para fazer seu personagem voar');
            },
            jogar(motor, jogador, comando) { if (comando === 'pulo') motor.pular(jogador, true); },
            quadro(motor) {
                return {p1:jogadorVoo(motor.p1), p2:jogadorVoo(motor.p2), troncos:listar(motor.obstaculos),
                    itens:listar(motor.moedasNoAr), vidas:listar(motor.vidasNoAr), pontos:motor.obstaculosPassados,
                    moedas:motor.moedasGanhasPartida, esperando:motor.aguardandoPrimeiroToque, cenario:motor.cenarioEscolhido};
            },
            desenhar(motor, estado, anterior, fracao) {
                for (const nome of ['p1','p2']) {
                    const p = motor[nome];
                    const caiu = nome === 'p1' && p.vivo && !estado[nome].vivo && estado[nome].bateuNoTronco === true;
                    Object.assign(p, posicao(anterior?.[nome], estado[nome], fracao));
                    if (caiu) motor.mostrarQuedaChuiri(p);
                    if (nome === 'p1' && p.vivo && motor.quedaChuiri) motor.limparQuedaChuiri();
                    p.el.style.display = p.vivo || p.renascerPendente ? 'block' : 'none';
                    p.el.style.opacity = p.vivo ? '1' : '.42';
                    p.el.style.left = p.x + 'px';
                    p.el.style.top = p.y + 'px';
                    p.el.style.transform = 'rotate(' + Math.max(-10, Math.min(6, p.vy * .9)) + 'deg)';
                }
                if (motor.cenarioEscolhido !== estado.cenario && Object.hasOwn(cenariosVoo, estado.cenario)) {
                    motor.preverCenario(estado.cenario);
                }
                motor.obstaculos = moverLista(anterior?.troncos, estado.troncos, fracao);
                motor.moedasNoAr = moverLista(anterior?.itens, estado.itens, fracao);
                motor.vidasNoAr = moverLista(anterior?.vidas, estado.vidas, fracao);
                motor.obstaculosPassados = estado.pontos;
                motor.moedasGanhasPartida = estado.moedas;
                document.getElementById('flappy-primeiro-toque').hidden = !estado.esperando;
                texto('placar-flappy', estado.pontos);
                texto('placar-moedas-ganhas-flappy', estado.moedas);
                motor.atualizarBadgesVidas2P();
                motor.desenhar();
            },
            resultado(m) { return 'Troncos superados · ' + m.obstaculosPassados; }
        },
        pong: {
            nome:'Skate Pong', tela:'quebrablocos', motor:() => MotorQuebraBlocos, campo, papeis:['Base','Topo'],
            preparar(motor, config) {
                motor.nivel = config.nivel;
                motor.iniciar(2);
                document.querySelector('#hud-skate-pong-2p .lbl-j1-nome').textContent = 'Jogador 1';
                document.querySelector('#hud-skate-pong-2p .lbl-j2-nome').textContent = 'Jogador 2';
            },
            jogar(motor, jogador, comando, x) {
                if (comando === 'skate' && numero(x, motor.canvas.width)) motor.moverSkate(jogador === 2, x);
            },
            quadro(m) {
                return {bola:{...m.bola}, base:{...m.skate}, topo:{...m.skateTopo}, blocos:listar(m.blocos),
                    pontos1:m.pontosJ1, pontos2:m.pontosJ2};
            },
            desenhar(m, estado, anterior, fracao, controle) {
                m.bola = posicao(anterior?.bola, estado.bola, fracao);
                m.skate = posicao(anterior?.base, estado.base, fracao);
                m.skateTopo = posicao(anterior?.topo, estado.topo, fracao);
                if (controle !== null) m.moverSkate(true, controle);
                m.blocos = estado.blocos;
                m.pontosJ1 = estado.pontos1;
                m.pontosJ2 = estado.pontos2;
                texto('placar-pong-j1', m.pontosJ1);
                texto('placar-pong-j2', m.pontosJ2);
                m.desenhar();
            },
            resultado(m) { return 'Base · ' + m.pontosJ1 + ' × ' + m.pontosJ2 + ' · Topo'; }
        },
        bolhas: {
            nome:'Estourar Bolhas', tela:'bolhas', motor:() => MotorBolhas, campo, papeis:['Azul','Rosa'],
            preparar(motor, config) {
                motor.nivel = config.nivel;
                motor.iniciarModo(config.bolhas);
                texto('lbl-nome-j1-bolhas', 'Azul:');
                texto('lbl-nome-j2-bolhas', 'Rosa:');
            },
            jogar(motor, jogador, comando, x, y) {
                if (comando === 'bolha' && numero(x, motor.canvas.width) && numero(y, motor.canvas.height)) {
                    motor.estourarNaPosicao(x, y, jogador);
                }
            },
            quadro(m) {
                return {bolhas:listar(m.bolhas), bomba:m.bomba && {...m.bomba}, onda:m.onda && {...m.onda},
                    pontos1:m.estouradasJ1, pontos2:m.estouradasJ2, vidas1:m.vidasJ1, vidas2:m.vidasJ2, tempo:m.segundosRestantesRush};
            },
            desenhar(m, estado, anterior, fracao) {
                if (estado.pontos2 > m.estouradasJ2) AudioMotor.tocarEfeito('bolha', 4);
                m.bolhas = moverLista(anterior?.bolhas, estado.bolhas, fracao);
                m.bomba = estado.bomba && posicao(anterior?.bomba, estado.bomba, fracao);
                m.onda = estado.onda;
                m.estouradasJ1 = estado.pontos1;
                m.estouradasJ2 = estado.pontos2;
                m.vidasJ1 = estado.vidas1;
                m.vidasJ2 = estado.vidas2;
                m.segundosRestantesRush = estado.tempo;
                texto('placar-bolhas-estouradas', m.estouradasJ1);
                texto('placar-bolhas-estouradas-j2', m.estouradasJ2);
                if (m.modo === 'duelo') {
                    texto('placar-bolhas-vidas-j1', '❤️ ' + m.vidasJ1);
                    texto('placar-bolhas-vidas-j2', '❤️ ' + m.vidasJ2);
                } else m.atualizarDisplayTimerRush();
                m.desenhar();
            },
            resultado(m) { return 'Azul · ' + m.estouradasJ1 + ' × ' + m.estouradasJ2 + ' · Rosa'; }
        },
        velha: {
            nome:'Jogo da Velha', tela:'velha', motor:() => MotorVelha, papeis:['X','O'],
            preparar(m) { m.proximoInicio['2p'] = 'X'; m.trocarModo('2p'); },
            vez(m) {
                if (m.fim) return null;
                return {jogador:m.turno === 'X' ? 1 : 2, rodada:m.tabuleiro.filter(Boolean).length};
            },
            jogar(m, jogador, comando, casa) {
                if (comando === 'casa' && indice(casa, 9) && m.turno === (jogador === 1 ? 'X' : 'O')) m.jogada(casa, true);
            },
            quadro(m) { return {casas:[...m.tabuleiro], turno:m.turno, fim:m.fim}; },
            desenhar(m, estado) {
                estado.casas.forEach((p, i) => {
                    if (['X', 'O'].includes(p) && m.tabuleiro[i] !== p) m.marcar(i, p);
                });
                m.turno = estado.turno;
                m.fim = estado.fim;
                const vitoria = m.fim && (m.checarVitoria('X') || m.checarVitoria('O'));
                if (vitoria) m.riscarLinhaVitoria(vitoria);
                if (!m.fim) texto('status-velha', 'Vez de ' + m.turno);
            },
            resultado(m) {
                return m.checarVitoria('X') ? 'X fechou a trinca!' : m.checarVitoria('O') ? 'O fechou a trinca!' : 'Deu velha!';
            }
        },
        memoria: {
            nome:'Memória 3D', tela:'memoria', motor:() => MotorMemoria, papeis:['Azul','Vermelho'],
            preparar(m, config) { m.totalPares = config.pares; m.trocarModo('2p'); },
            vez(m) {
                return m.bloqueado ? null : {jogador:m.turno, rodada:m.jogadas};
            },
            jogar(m, jogador, comando, carta) {
                if (comando === 'carta' && indice(carta, m.cartas.length) && m.turno === jogador) m.virar(carta, true);
            },
            quadro(m) {
                const visiveis = new Set(m.viradas.map(carta => carta.idx));
                return {p1:m.paresJ1, p2:m.paresJ2, turno:m.turno, bloqueado:m.bloqueado, jogadas:m.jogadas,
                    cartas:m.cartas.map((carta, i) => {
                        const par = document.getElementById('carta-memoria-' + i)?.classList.contains('pareada');
                        return par || visiveis.has(i) ? [carta.id, par] : null;
                    })};
            },
            desenhar(m, estado) {
                const catalogo = m.catalogo();
                estado.cartas.forEach((valor, i) => {
                    const el = document.getElementById('carta-memoria-' + i);
                    if (!el) return;
                    if (!valor) {
                        m.ocultarCarta(el, i);
                        delete el.dataset.salaFigura;
                        return;
                    }
                    const carta = catalogo.find(carta => carta.id === valor[0]);
                    if (!carta) return;
                    if (el.dataset.salaFigura !== carta.id) {
                        m.cartas[i] = carta;
                        m.revelarCarta(el, i);
                        el.dataset.salaFigura = carta.id;
                        el.setAttribute('data-v', '1');
                    }
                    el.classList.toggle('pareada', valor[1] === true);
                });
                m.paresJ1 = estado.p1;
                m.paresJ2 = estado.p2;
                m.turno = estado.turno;
                m.bloqueado = estado.bloqueado;
                m.jogadas = estado.jogadas;
                m.atualizarPlacar();
            },
            resultado(m) { return 'Azul · ' + m.paresJ1 + ' × ' + m.paresJ2 + ' · Vermelho'; }
        },
        simon: {nome:'Piano & Dueto', tela:'simon'}
    };
    return jogos;
})();
