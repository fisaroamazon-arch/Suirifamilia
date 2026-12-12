window.SalaArcade = (() => {
    const intervaloQuadro = 90;
    const nomes = window.JogosEmSala;
    const idValido = /^[0-9a-f]{32}$/;
    const id = chave => document.getElementById('sala-arcade-' + chave);
    const wifiNoApp = ConexaoArcade.wifiNoApp;
    let sala;
    let escolha;
    let camera;
    let wifi;
    let exibirQr = false;
    function dizer(texto) {
        id('estado').textContent = texto;
    }

    function atualizar() {
        const emSala = Boolean(sala);
        const conectada = Boolean(sala?.par);
        const jogando = Boolean(sala?.partida && !sala.partida.fim);
        const descoberta = wifiNoApp && id('tipo').value === 'wifi';
        const entrando = wifi?.modo === 'entrando';
        const buscando = wifi?.modo === 'busca';
        id('entrada').hidden = (descoberta && !exibirQr) || (emSala && !sala.lendoResposta) || entrando;
        id('tipo').disabled = emSala || entrando;
        id('criar').hidden = emSala || entrando;
        id('amigos').hidden = emSala || entrando || !window.ArcadeAmigos?.perfilKids();
        id('reagir').hidden = !sala?.amigos || !conectada;
        id('criar').textContent = descoberta ? 'Criar sala no Wi-Fi' : 'Criar sala';
        id('buscar').hidden = !descoberta || emSala || entrando;
        id('buscar').disabled = buscando;
        id('buscar').textContent = buscando ? 'Buscando…' : 'Buscar salas';
        id('lista').hidden = !buscando || !wifi.salas.size;
        id('usar-qr').hidden = !descoberta || exibirQr || entrando || (emSala && !sala.lendoResposta);
        id('confirmar').hidden = id('entrada').hidden;
        id('jogar').hidden = !conectada || !sala.anfitriao || jogando;
        id('jogar').textContent = sala?.partida?.fim ? 'Jogar de novo' : 'Jogar';
        id('sair').hidden = !emSala;
        id('voltar').textContent = jogando ? 'Voltar ao jogo' : 'Fechar';
        id('opcoes').hidden = id('tipo').value !== 'internet' && !conectada;
        id('modo-bolhas').parentElement.hidden = escolha?.jogo !== 'bolhas' || Boolean(sala && !sala.anfitriao);
        id('pares').parentElement.hidden = escolha?.jogo !== 'memoria' || Boolean(sala && !sala.anfitriao);
        id('copiar').hidden = !sala?.codigoExibido;
        id('ler').hidden = id('tipo').value !== 'wifi' || id('entrada').hidden || !navigator.mediaDevices?.getUserMedia;
        if (!sala?.codigoExibido) id('qr').hidden = true;
    }

    function abrir(jogo, nivel = 'amador') {
        if (!Object.hasOwn(nomes, jogo)) return;
        if (sala && sala.jogo !== jogo) encerrar('', true);
        if (!sala && escolha?.jogo !== jogo) {
            pararWifi();
            exibirQr = false;
            dizer('');
        }
        escolha = {jogo, nivel};
        id('titulo').textContent = nomes[jogo].nome + ' em dois celulares';
        id('codigo').value = '';
        atualizar();
        if (!id('dialogo').open) id('dialogo').showModal();
    }

    function pararWifi(notificar = true) {
        if (!wifi) return;
        if (notificar) ConexaoArcade.comandoWifi('parar', wifi.chave);
        wifi = null;
        id('lista').replaceChildren();
    }

    function iniciarWifi(modo) {
        wifi = {modo, chave:crypto.randomUUID().replaceAll('-', ''), salas:new Map()};
        return wifi;
    }

    function buscarWifi() {
        if (sala || wifi || !escolha || id('tipo').value !== 'wifi') return;
        fecharCamera();
        exibirQr = false;
        const busca = iniciarWifi('busca');
        dizer('Buscando salas do ' + nomes[escolha.jogo].nome + ' no mesmo Wi-Fi…');
        atualizar();
        ConexaoArcade.comandoWifi('buscar', busca.chave, {jogo:escolha.jogo});
    }

    function rotuloSala(nome) {
        return 'Sala ' + nome.slice(-4).toUpperCase();
    }

    function listarWifi(evento, nome) {
        const busca = wifi;
        if (!nome.startsWith('Suiri-1-' + escolha.jogo + '-') || !/-[0-9a-f]{8}$/.test(nome)) return;
        if (evento === 'encontrada' && !busca.salas.has(nome)) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.textContent = rotuloSala(nome);
            botao.addEventListener('click', () => {
                if (wifi !== busca || busca.modo !== 'busca') return;
                busca.modo = 'entrando';
                dizer('Entrando na ' + rotuloSala(nome).toLowerCase() + '…');
                atualizar();
                ConexaoArcade.comandoWifi('entrar', busca.chave, {nome});
            });
            busca.salas.set(nome, botao);
            id('lista').append(botao);
        } else if (evento === 'perdida') {
            busca.salas.get(nome)?.remove();
            busca.salas.delete(nome);
        }
        dizer(busca.salas.size ? 'Toque na sala para entrar.' : 'Aguardando salas no mesmo Wi-Fi…');
        atualizar();
    }

    function receberWifi(chave, evento, dado) {
        if (wifi?.chave !== chave || !id('dialogo').open) return;
        if (evento === 'erro') {
            pararWifi(false);
            if (sala && !sala.anfitriao) encerrar(dado);
            else dizer(dado);
            atualizar();
        } else if (wifi.modo === 'busca' && ['encontrada', 'perdida'].includes(evento)) {
            listarWifi(evento, dado);
        } else if (wifi.modo === 'anfitriao' && evento === 'publicada') {
            dizer(rotuloSala(dado) + ' aberta. No outro celular, toque em Buscar salas.');
        } else if (wifi.modo === 'entrando' && evento === 'oferta' && !sala) {
            const convite = ConexaoArcade.lerWifi(dado);
            if (convite?.tipo === 'convite' && convite.jogo === escolha.jogo) conectarWifi(convite, wifi);
            else encerrar('O convite da sala é inválido. Busque salas novamente.');
        } else if (wifi.modo === 'anfitriao' && evento === 'resposta') {
            pararWifi(false);
            usarCodigo(dado);
        } else if (wifi.modo === 'entrando' && evento === 'enviada') {
            pararWifi(false);
            atualizar();
        }
    }

    function abrirQr() {
        pararWifi();
        exibirQr = true;
        if (sala?.conviteWifi && sala.lendoResposta) {
            mostrarCodigo(sala.conviteWifi, true);
            dizer('A outra pessoa lê este QR. Depois, leia aqui o QR de resposta que aparecer no celular dela.');
        } else {
            dizer('Leia o QR do anfitrião ou cole o código da sala.');
            atualizar();
        }
    }

    function mostrarCodigo(valor, comQr) {
        sala.codigoExibido = valor;
        const canvas = id('qr');
        canvas.hidden = true;
        if (comQr && window.qrcode) {
            try {
                const qr = window.qrcode(0, 'L');
                qr.addData(valor);
                qr.make();
                const modulos = qr.getModuleCount();
                const escala = Math.max(3, Math.floor(376 / (modulos + 8)));
                canvas.width = canvas.height = (modulos + 8) * escala;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.fillStyle = '#161d19';
                for (let y = 0; y < modulos; y++) {
                    for (let x = 0; x < modulos; x++) {
                        if (qr.isDark(y, x)) ctx.fillRect((x + 4) * escala, (y + 4) * escala, escala, escala);
                    }
                }
                canvas.hidden = false;
            } catch (_) {}
        }
        atualizar();
    }

    function conviteOnline(atual) {
        const url = window.Suiri?.appLocal ? window.Suiri.urlPublica('jogos.html') : new URL(location.href);
        url.search = '';
        url.hash = new URLSearchParams({sala:atual.codigo, jogo:atual.jogo}).toString();
        return url.href;
    }

    function lerConviteOnline(valor) {
        try {
            const url = new URL(valor);
            const convite = new URLSearchParams(url.hash.slice(1));
            const jogo = convite.get('jogo');
            const codigo = convite.get('sala');
            const caminhoPublico = window.Suiri?.urlPublica?.('jogos.html')?.pathname;
            if (url.origin === location.origin && (url.pathname === location.pathname || url.pathname === caminhoPublico) &&
                Object.hasOwn(nomes, jogo) && idValido.test(codigo || '')) return {jogo,codigo};
        } catch (_) {}
        return null;
    }

    function enviar(tipo, dados = {}) {
        sala?.conexao?.enviar({de:sala.eu, tipo, ...dados});
    }

    function criarEstado(jogo, codigo, anfitriao, tipo) {
        const atual = {jogo, codigo, anfitriao, tipo, eu:crypto.randomUUID().replaceAll('-', ''),
            rede:new AbortController(), ultimoSinal:performance.now(), latencia:Infinity, diferenca:0, controle:null};
        sala = atual;
        atualizar();
        return atual;
    }

    function conectado(atual) {
        if (sala !== atual || atual.conectado) return;
        atual.conectado = true;
        atual.lendoResposta = false;
        clearTimeout(atual.timerConexao);
        if (atual.tipo === 'wifi') {
            pararWifi();
            atual.codigoExibido = '';
            exibirQr = false;
        }
        if (atual.anfitriao) {
            if (atual.tipo === 'internet' && !atual.amigos) mostrarCodigo(conviteOnline(atual), false);
            dizer('Sala aberta. Aguarde a outra pessoa.');
        } else {
            dizer('Encontrando o anfitrião…');
            enviar('cheguei', {hora:Date.now()});
            atual.timerConexao = setTimeout(() => {
                if (sala === atual && !atual.par) encerrar('Sala não encontrada. Peça ao anfitrião para manter a sala aberta.');
            }, 18000);
        }
        atual.relogio = setInterval(() => {
            if (sala !== atual) return;
            if (!atual.par && !atual.anfitriao) enviar('cheguei', {hora:Date.now()});
            if (atual.par) {
                if (performance.now() - atual.ultimoSinal > 11000) encerrar('A outra pessoa perdeu a conexão.');
                else enviar('ping', {hora:Date.now()});
            }
        }, 1700);
        atualizar();
    }

    async function conectarInternet(codigo, anfitriao, amigos) {
        pararWifi();
        const atual = criarEstado(escolha.jogo, codigo, anfitriao, 'internet');
        atual.amigos = amigos;
        const sessaoAmigos = amigos && {
            figura: dado => { if (atual === sala) ArcadeAmigos.receberFigura(amigos, dado); },
            fim: () => { if (atual === sala) encerrar('A sala de amigos foi encerrada.'); }
        };
        atualizar();
        dizer('Conectando à sala pela internet…');
        try {
            if (amigos) await ArcadeAmigos.verificar(amigos);
            if (atual !== sala) return;
            atual.conexao = await ConexaoArcade.internet(codigo, msg => receber(atual, msg),
                () => conectado(atual), () => { if (atual === sala && (!amigos || !atual.par)) encerrar('A conexão com a sala caiu.'); },
                atual.rede.signal, sessaoAmigos);
            if (atual !== sala) { atual.conexao?.fechar(); return; }
            if (amigos) atual.timerValidacao = setInterval(() => {
                ArcadeAmigos.verificar(amigos).catch(erro => {
                    if (atual === sala && erro.code === 'P0001') encerrar('A sala de amigos foi encerrada.');
                });
            }, 8000);
        } catch (erro) {
            if (atual === sala) encerrar(erro.message);
        }
    }

    function abrirEntreAmigos(convite) {
        if (!Object.hasOwn(nomes, convite.jogo) || !idValido.test(String(convite.id || '').replaceAll('-', ''))) return;
        if (sala?.amigos?.id === convite.id) return;
        if (sala) encerrar('', true);
        if (GerenciadorArcade.telaAtiva !== 'menu') GerenciadorArcade.voltarAcao();
        abrir(convite.jogo, convite.nivel);
        id('tipo').value = 'internet';
        conectarInternet(convite.id, convite.anfitriao, convite);
    }

    async function conectarWifi(convite, descoberta) {
        const anfitriao = !convite;
        const publicarWifi = anfitriao && wifiNoApp && !exibirQr;
        if (!descoberta) pararWifi();
        const atual = criarEstado(escolha.jogo, convite?.codigo || crypto.randomUUID().replaceAll('-', ''), anfitriao, 'wifi');
        dizer('Preparando a conexão direta…');
        try {
            atual.conexao = ConexaoArcade.wifi(anfitriao, msg => receber(atual, msg),
                () => conectado(atual), () => { if (sala === atual) encerrar('A conexão Wi-Fi com o outro celular caiu.'); });
            if (anfitriao) {
                const sdp = await atual.conexao.convite();
                if (sala !== atual) return;
                atual.lendoResposta = true;
                atual.conviteWifi = ConexaoArcade.codigoWifi('convite', atual.jogo, atual.codigo, sdp);
                if (publicarWifi) {
                    const anuncio = iniciarWifi('anfitriao');
                    dizer('Abrindo a sala para quem estiver no mesmo Wi-Fi…');
                    atualizar();
                    ConexaoArcade.comandoWifi('publicar', anuncio.chave, {jogo:atual.jogo, codigo:atual.conviteWifi});
                } else abrirQr();
            } else {
                const sdp = await atual.conexao.responder(convite.sdp);
                if (sala !== atual) return;
                const resposta = ConexaoArcade.codigoWifi('resposta', atual.jogo, atual.codigo, sdp);
                if (descoberta) {
                    if (wifi !== descoberta) return;
                    ConexaoArcade.comandoWifi('responder', descoberta.chave, {codigo:resposta});
                    dizer('Conectando os dois celulares…');
                } else {
                    mostrarCodigo(resposta, true);
                    dizer('Mostre este QR de resposta ao anfitrião.');
                }
                atual.timerConexao = setTimeout(() => {
                    if (sala === atual && !atual.conectado) encerrar('Os celulares não se encontraram no Wi-Fi. Busque a sala novamente.');
                }, descoberta ? 18000 : 90000);
            }
        } catch (erro) {
            if (sala === atual) encerrar(erro.message);
        }
    }

    async function usarCodigo(valor) {
        if (id('tipo').value === 'internet') {
            if (sala) return;
            const convite = lerConviteOnline(valor);
            if (!convite) return dizer('Cole o link de convite da sala do Arcade.');
            escolha.jogo = convite.jogo;
            id('titulo').textContent = nomes[convite.jogo].nome + ' em dois celulares';
            return conectarInternet(convite.codigo, false);
        }
        const dados = ConexaoArcade.lerWifi(valor);
        if (!dados || !Object.hasOwn(nomes, dados.jogo)) return dizer('Leia ou cole um código Wi-Fi do Arcade.');
        id('codigo').value = '';
        if (!sala && dados.tipo === 'convite') {
            escolha.jogo = dados.jogo;
            id('titulo').textContent = nomes[dados.jogo].nome + ' em dois celulares';
            return conectarWifi(dados);
        }
        const atual = sala;
        if (atual?.confirmando) return;
        if (!atual?.lendoResposta || dados.tipo !== 'resposta' || dados.codigo !== atual.codigo || dados.jogo !== atual.jogo) {
            return dizer('Este código pertence a outra etapa ou sala.');
        }
        try {
            atual.confirmando = true;
            await atual.conexao.confirmar(dados.sdp);
            if (sala !== atual) return;
            atual.lendoResposta = false;
            pararWifi();
            atualizar();
            if (!atual.conectado) {
                dizer('Conectando os dois celulares…');
                atual.timerConexao = setTimeout(() => {
                    if (sala === atual && !atual.conectado) encerrar('Os celulares não se encontraram no Wi-Fi. Crie uma nova sala.');
                }, 16000);
            }
        } catch (_) {
            if (sala === atual) dizer('Não foi possível ler a resposta. Confira o código enviado.');
        } finally {
            atual.confirmando = false;
        }
    }

    function fecharCamera() {
        if (!camera) return;
        camera.getTracks().forEach(track => track.stop());
        camera = null;
        const video = id('video');
        video.srcObject = null;
        video.hidden = true;
    }

    async function lerCamera() {
        if (camera) return fecharCamera();
        try {
            const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
            const video = id('video');
            if (!id('dialogo').open) return stream.getTracks().forEach(track => track.stop());
            camera = stream;
            video.srcObject = stream;
            video.hidden = false;
            await video.play();
            const pixels = document.createElement('canvas');
            const ctx = pixels.getContext('2d', {willReadFrequently:true});
            function ler() {
                if (camera !== stream) return;
                if (video.videoWidth) {
                    pixels.width = Math.min(640, video.videoWidth);
                    pixels.height = Math.round(video.videoHeight * pixels.width / video.videoWidth);
                    ctx.drawImage(video, 0, 0, pixels.width, pixels.height);
                    const bytes = ctx.getImageData(0, 0, pixels.width, pixels.height);
                    const codigo = window.jsQR?.(bytes.data, bytes.width, bytes.height)?.data;
                    if (codigo?.startsWith('suiri:')) {
                        fecharCamera();
                        usarCodigo(codigo);
                        return;
                    }
                }
                setTimeout(ler, 125);
            }
            ler();
        } catch (_) {
            fecharCamera();
            dizer('Não foi possível usar a câmera. Você ainda pode colar o código da sala.');
        }
    }

    function configValida(config) {
        return config && ['amador','moderado','avancado'].includes(config.nivel)
            && ['duelo','rush'].includes(config.bolhas) && [4,6,8,12,16,24,32].includes(config.pares);
    }

    function iniciar() {
        if (!sala?.par || !sala.anfitriao || (sala.partida && !sala.partida.fim)) return;
        const partida = {chave:crypto.randomUUID(), inicio:Date.now() + 950,
            config:{nivel:escolha.nivel, bolhas:id('modo-bolhas').value, pares:Number(id('pares').value)}};
        enviar('partida', partida);
        agendar(sala, partida);
    }

    function agendar(atual, partida) {
        const espera = partida.inicio - (atual.anfitriao ? 0 : atual.diferenca) - Date.now();
        if (!configValida(partida.config) || !Number.isFinite(espera) || espera > 6500 || espera < -7000) return;
        clearTimeout(atual.timerPartida);
        dizer('Preparando a partida…');
        atual.timerPartida = setTimeout(() => {
            if (sala !== atual) return;
            const jogo = nomes[atual.jogo];
            if (GerenciadorArcade.telaAtiva !== 'menu' && GerenciadorArcade.telaAtiva !== jogo.tela) {
                encerrar('Volte ao mapa para abrir a sala.');
                return;
            }
            atual.partida = {chave:partida.chave, jogo, motor:jogo.motor?.(), ultimoQuadro:0, numero:0};
            atual.controle = null;
            document.body.dataset.arcadeSala = atual.jogo;
            id('dialogo').close();
            id('hud').hidden = false;
            id('papel').textContent = 'Você · ' + (jogo.papeis?.[atual.anfitriao ? 0 : 1] || 'Piano');
            GerenciadorArcade.abrirJogo(jogo.tela, atual.jogo === 'simon' && MotorMusica.telaInteiraNativa());
            if (atual.amigos) ArcadeAmigos.ativarPartida(atual.amigos);

            if (atual.jogo === 'simon') {
                MotorMusica.trocarModo('dueto');
                const ampliarId = valor => valor.slice(0, 8) + '-' + valor.slice(8, 12) + '-' + valor.slice(12, 16) + '-' + valor.slice(16, 20) + '-' + valor.slice(20);
                DuetoPiano.usarSalaArcade(atual.anfitriao, ampliarId(atual.eu), ampliarId(atual.par), atual.diferenca, dados => enviar('piano', {dados}));
                return;
            }
            jogo.preparar(atual.partida.motor, partida.config, atual.anfitriao);
            if (atual.anfitriao) {
                publicar(atual, true);
                if (!jogo.campo) atual.timerQuadros = setInterval(() => publicar(atual), 130);
            }
        }, Math.max(0, espera));
    }

    function publicar(atual, forcar = false) {
        const partida = atual.partida;
        if (!partida?.motor || !atual.anfitriao) return;
        const agora = performance.now();
        if (!forcar && (partida.fim || agora - partida.ultimoQuadro < intervaloQuadro)) return;
        partida.ultimoQuadro = agora;
        const quadro = partida.jogo.quadro(partida.motor);
        if (!partida.jogo.campo) {
            const serial = JSON.stringify(quadro);
            if (!forcar && partida.estado === serial) return;
            partida.estado = serial;
        }
        enviar('quadro', {chave:partida.chave, numero:++partida.numero, quadro, fim:Boolean(partida.fim)});
    }

    function receber(atual, msg) {
        if (sala !== atual || !msg || !idValido.test(msg.de || '') || msg.de === atual.eu) return;
        if (msg.tipo === 'cheguei' && atual.anfitriao && (!atual.par || atual.par === msg.de)) {
            atual.par = msg.de;
            atual.ultimoSinal = performance.now();
            enviar('aceito', {para:msg.de, eco:msg.hora, hora:Date.now()});
            dizer('A dupla chegou. Inicie a partida quando estiverem prontos.');
            atualizar();
            return;
        }
        if (!atual.anfitriao && msg.tipo === 'aceito' && msg.para === atual.eu && !atual.par) {
            atual.par = msg.de;
            clearTimeout(atual.timerConexao);
            medirRede(atual, msg);
            dizer('A dupla chegou. Aguardando o anfitrião iniciar.');
            atualizar();
            return;
        }
        if (msg.de !== atual.par) return;
        atual.ultimoSinal = performance.now();
        if (msg.tipo === 'ping') enviar('pong', {eco:msg.hora, hora:Date.now()});
        if (msg.tipo === 'pong') medirRede(atual, msg);
        if (msg.tipo === 'sair') encerrar('A outra pessoa saiu da sala.');
        if (msg.tipo === 'partida' && !atual.anfitriao && (!atual.partida || atual.partida.fim)) {
            agendar(atual, msg);
            return;
        }
        const partida = atual.partida;
        if (!partida) return;
        if (msg.tipo === 'piano' && atual.jogo === 'simon') DuetoPiano.receberSalaArcade(msg.dados);
        if (msg.chave !== partida.chave || partida.fim) return;
        if (msg.tipo === 'comando' && atual.anfitriao && Array.isArray(msg.dados) && msg.dados.length <= 2) {
            const vez = partida.jogo.vez?.(partida.motor);
            if (partida.jogo.vez && (vez?.jogador !== 2 || msg.rodada !== vez.rodada)) return;
            partida.jogo.jogar(partida.motor, 2, msg.comando, ...msg.dados);
            if (!partida.jogo.campo) publicar(atual, true);
        }
        if (msg.tipo === 'quadro' && !atual.anfitriao && Number.isInteger(msg.numero) &&
            msg.numero > partida.numero && msg.quadro) {
            partida.numero = msg.numero;
            partida.anterior = partida.quadro;
            partida.quadro = msg.quadro;
            partida.recebido = performance.now();
            if (!partida.jogo.campo || msg.fim) partida.jogo.desenhar(partida.motor, msg.quadro, null, 1, null);
            if (msg.fim) terminar(atual);
        }
    }

    function medirRede(atual, msg) {
        if (!Number.isFinite(msg.eco) || !Number.isFinite(msg.hora)) return;
        const atraso = Date.now() - msg.eco;
        if (atraso < 0 || atraso > 11000) return;
        id('atraso').textContent = atraso + ' ms';
        if (atraso < atual.latencia) {
            atual.latencia = atraso;
            atual.diferenca = msg.hora - msg.eco - atraso / 2;
        }
    }

    function comando(motor, nome, ...dados) {
        const partida = sala?.partida;
        if (!partida || partida.motor !== motor) return false;
        if (partida.fim) return true;
        const vez = partida.jogo.vez?.(motor);
        if (partida.jogo.vez && vez?.jogador !== (sala.anfitriao ? 1 : 2)) return true;
        if (sala.anfitriao) {
            partida.jogo.jogar(motor, 1, nome, ...dados);
            if (!partida.jogo.campo) publicar(sala, true);
        } else if (nome === 'skate') {
            sala.controle = dados[0];
            if (!sala.timerControle) {
                const atual = sala;
                atual.timerControle = setTimeout(() => {
                    atual.timerControle = null;
                    if (atual === sala && partida === atual.partida && !partida.fim) {
                        enviar('comando', {chave:partida.chave, comando:nome, dados:[atual.controle]});
                    }
                }, 55);
            }
        } else enviar('comando', {chave:partida.chave, comando:nome, dados, rodada:vez?.rodada});
        return true;
    }

    function reproduzir(motor, agora) {
        const partida = sala?.partida;
        if (sala?.anfitriao || partida?.motor !== motor || !partida.jogo.campo) return false;
        if (partida.quadro) {
            const fracao = Math.min(1, Math.max(0, (agora - partida.recebido) / intervaloQuadro));
            partida.jogo.desenhar(motor, partida.quadro, partida.anterior, fracao, sala.controle);
        }
        return true;
    }

    function terminar(atual) {
        const partida = atual.partida;
        if (partida.fim) return;
        partida.fim = true;
        clearInterval(atual.timerQuadros);
        partida.motor.parar();
        if (atual.anfitriao) publicar(atual, true);
        dizer(partida.jogo.resultado(partida.motor));
        atualizar();
        if (!id('dialogo').open) id('dialogo').showModal();
    }

    function finalizar(motor) {
        if (sala?.partida?.motor !== motor) return false;
        terminar(sala);
        return true;
    }

    function encerrar(texto = '', avisar = false, voltando = false) {
        const atual = sala;
        if (atual && avisar && atual.par) enviar('sair');
        sala = null;
        pararWifi();
        exibirQr = false;
        fecharCamera();
        delete document.body.dataset.arcadeSala;
        id('hud').hidden = true;
        if (atual) {
            atual.rede.abort();
            clearInterval(atual.relogio);
            clearInterval(atual.timerQuadros);
            clearInterval(atual.timerValidacao);
            clearTimeout(atual.timerConexao);
            clearTimeout(atual.timerPartida);
            clearTimeout(atual.timerControle);
            atual.conexao?.fechar();
            if (atual.amigos) ArcadeAmigos.finalizarPartida(atual.amigos);
            if (lerConviteOnline(location.href)?.codigo === atual.codigo) {
                history.replaceState(null, '', '#fases/' + atual.jogo);
            }
        }
        if (atual?.jogo === 'simon') DuetoPiano.sair('', false);
        if (atual?.partida && !voltando && GerenciadorArcade.telaAtiva !== 'menu') {
            GerenciadorArcade.voltarAcao();
        }
        dizer(texto);
        atualizar();
        if (texto && !id('dialogo').open) id('dialogo').showModal();
    }

    function entrarPeloLink() {
        const convite = lerConviteOnline(location.href);
        if (!convite || sala?.codigo === convite.codigo) return;
        if (GerenciadorArcade.telaAtiva !== 'menu') GerenciadorArcade.voltarAcao();
        if (sala) encerrar('', true);
        abrir(convite.jogo);
        id('tipo').value = 'internet';
        conectarInternet(convite.codigo, false);
    }

    function montar() {
        if (!id('dialogo')) return;
        if (wifiNoApp) id('tipo').value = 'wifi';
        id('criar').addEventListener('click', () => id('tipo').value === 'wifi' ? conectarWifi() :
            conectarInternet(crypto.randomUUID().replaceAll('-', ''), true));
        id('buscar').addEventListener('click', buscarWifi);
        id('amigos').addEventListener('click', () => {
            id('dialogo').close();
            ArcadeAmigos.abrir(escolha);
        });
        id('reagir').addEventListener('click', () => {
            if (sala?.amigos) ArcadeAmigos.mostrarFiguras(sala.amigos);
        });
        id('usar-qr').addEventListener('click', abrirQr);
        id('tipo').addEventListener('change', () => {
            pararWifi();
            fecharCamera();
            exibirQr = false;
            dizer('');
            atualizar();
        });
        id('confirmar').addEventListener('click', () => usarCodigo(id('codigo').value));
        id('jogar').addEventListener('click', iniciar);
        id('ler').addEventListener('click', lerCamera);
        id('copiar').addEventListener('click', async () => {
            if (!sala?.codigoExibido) return;
            try { await navigator.clipboard.writeText(sala.codigoExibido); dizer('Convite copiado.'); }
            catch (_) {
                id('entrada').hidden = false;
                id('codigo').value = sala.codigoExibido;
                id('codigo').select();
            }
        });
        id('mostrar').addEventListener('click', () => { if (sala && !id('dialogo').open) id('dialogo').showModal(); });
        id('voltar').addEventListener('click', () => id('dialogo').close());
        id('sair').addEventListener('click', () => { encerrar('', true); id('dialogo').close(); });
        id('dialogo').addEventListener('close', () => {
            fecharCamera();
            if (sala?.amigos && (!sala.partida || sala.partida.fim)) encerrar('', true);
            else if (wifiNoApp && (!sala || (sala.tipo === 'wifi' && !sala.conectado))) encerrar();
        });
        window.addEventListener('pagehide', () => { if (sala || wifi) encerrar('', true, true); });
        window.addEventListener('hashchange', entrarPeloLink);
        entrarPeloLink();
    }

    window.addEventListener('DOMContentLoaded', montar);
    return {
        abrir, abrirEntreAmigos, comando, reproduzir, finalizar, receberWifi,
        tem(jogo) { return Object.hasOwn(nomes, jogo); },
        jogador(motor) { return sala?.partida?.motor === motor ? (sala.anfitriao ? 1 : 2) : 0; },
        campo(motor) { return sala?.partida?.motor === motor ? sala.partida.jogo.campo : null; },
        atualizarMotor(motor) { if (sala?.partida?.motor === motor) publicar(sala); },
        sairDoPiano() { if (sala?.jogo === 'simon') encerrar('', true); },
        aoVoltar() { if (sala || wifi) encerrar('', true, true); }
    };
})();
