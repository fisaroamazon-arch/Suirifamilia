window.ArcadeFases = (() => {
    const niveis = { amador: 'Amador', moderado: 'Moderado', avancado: 'Avançado' };
    const nomesModos = {
        flappy: 'Voo livre ou em dupla',
        quebrablocos: 'Partida livre',
        pong: 'Duelo em dupla',
        simon: 'Treino, livre e dueto',
        bolhas: 'Solo, duelo e corrida',
        velha: 'Contra Chuíri ou em dupla',
        memoria: 'Jogar só ou em dupla',
        arte: 'Abrir ateliê livre'
    };
    const jogos = {
        flappy: { nome: 'Chuíri Voador', tela: 'flappy', niveis: true, fases: [3, 6, 10],
            meta: valor => 'Passe por ' + valor + ' troncos', contador: true },
        quebrablocos: { nome: 'Quebra-Blocos', tela: 'quebrablocos', niveis: true, fases: [1, 2, 3],
            meta: () => 'Quebre todos os blocos da fase' },
        pong: { nome: 'Skate Pong', tela: 'quebrablocos', niveis: true, fases: [3, 5, 8],
            meta: valor => 'Façam ' + valor + ' rebatidas seguidas em dupla', contador: true },
        simon: { nome: 'Piano', tela: 'simon', niveis: true },
        bolhas: { nome: 'Estourar Bolhas', tela: 'bolhas', niveis: true, fases: [8, 12, 16],
            meta: valor => 'Estoure ' + valor + ' bolhas', contador: true },
        velha: { nome: 'Jogo da Velha', tela: 'velha', fases: [1, 2, 3],
            meta: valor => ['Termine uma partida contra o Chuíri', 'Bloqueie uma trinca do Chuíri',
                'Empate ou vença no Desafio'][valor - 1] },
        memoria: { nome: 'Memória 3D', tela: 'memoria', fases: [4, 6, 8, 12, 16, 24, 32],
            meta: valor => 'Encontre os ' + valor + ' pares' },
        eco: { nome: 'Eco Musical', tela: 'eco', fases: [2, 3, 4, 5, 6],
            meta: valor => 'Repita uma sequência de ' + valor + ' notas', contador: true },
        campo: { nome: 'Campo Minado', tela: 'campo', fases: [1, 2, 3],
            meta: valor => 'Abra todas as casas seguras no nível ' + Object.values(niveis)[valor - 1] },
        arte: { nome: 'Espaço Arte', fases: [1, 2, 3],
            meta: valor => ['Pinte com as cores que você mais gosta', 'Experimente cores e pincéis',
                'Crie um desenho na folha em branco'][valor - 1] }
    };

    const estadosTemporarios = new Map();
    let piano;
    let escolha;
    let tentativa;
    let montado = false;
    const elemento = id => document.getElementById(id);
    const chave = () => {
        let perfil = 'visitante';
        try { perfil = JSON.parse(localStorage.getItem('suiri_perfil_ativo') || '{}')?.id || perfil; } catch {}
        return 'suiri:arcade:fases:v1:' + perfil;
    };

    function ler(chavePerfil = chave()) {
        if (estadosTemporarios.has(chavePerfil)) return estadosTemporarios.get(chavePerfil);
        try {
            const salvo = JSON.parse(localStorage.getItem(chavePerfil));
            if (salvo?.concluidas && typeof salvo.concluidas === 'object') return salvo;
        } catch {}
        return { ultimo: null, concluidas: {} };
    }

    function salvar(chavePerfil, dados) {
        try {
            localStorage.setItem(chavePerfil, JSON.stringify(dados));
            estadosTemporarios.delete(chavePerfil);
        } catch {
            estadosTemporarios.set(chavePerfil, dados);
        }
    }

    function fases(jogo, nivel) {
        if (jogo === 'simon') {
            piano ||= window.FasesPiano.montar(window.CATALOGO_MUSICAS);
            return piano[nivel];
        }
        const dados = jogos[jogo];
        return dados.fases.map(valor => ({ id: String(valor), valor, meta: dados.meta(valor) }));
    }

    function concluidas(jogo, nivel, dados = ler()) {
        const lista = dados.concluidas[jogo + ':' + nivel];
        return Array.isArray(lista) ? lista : [];
    }

    function registrarConclusao({ jogo, nivel, fase, perfil }) {
        const dados = ler(perfil);
        const feitas = concluidas(jogo, nivel, dados);
        const primeiraVez = !feitas.includes(fase.id);
        dados.concluidas[jogo + ':' + nivel] = [...new Set([...feitas, fase.id])];
        dados.ultimo = { jogo, nivel };
        salvar(perfil, dados);
        return primeiraVez;
    }

    function progresso() {
        const { jogo, nivel } = escolha;
        const lista = fases(jogo, nivel);
        const feitas = concluidas(jogo, nivel);
        const pendente = lista.findIndex(fase => !feitas.includes(fase.id));
        return { lista, feitas, pendente };
    }

    function mostrarMapa({ moverDe = null, mensagem = '' } = {}) {
        if (!montado) return;
        const mapa = elemento('arcade-mapa');
        mapa.hidden = false;
        elemento('arcade-escolher-jogo').hidden = true;
        const { jogo, nivel } = escolha;
        const { lista, feitas, pendente } = progresso();
        const atual = escolha.indice ?? (pendente < 0 ? lista.length - 1 : pendente);
        const inicio = Math.max(0, Math.min(atual - 1, lista.length - 3));
        const fim = Math.min(lista.length, inicio + 3);
        elemento('arcade-mapa-jogo').textContent = jogos[jogo].nome;
        const seletor = elemento('arcade-mapa-nivel');
        seletor.closest('label').hidden = !jogos[jogo].niveis;
        seletor.value = nivel;
        const seletorFases = elemento('arcade-mapa-fases');
        const liberadas = lista.flatMap((fase, i) => i === pendente || feitas.includes(fase.id)
            ? [new Option('Fase ' + (i + 1), i)] : []);
        seletorFases.replaceChildren(...liberadas);
        seletorFases.value = atual;
        seletorFases.closest('label').hidden = liberadas.length <= 3;
        elemento('arcade-mapa-status').textContent = mensagem || (pendente < 0
            ? 'Você completou este trecho!'
            : feitas.length + ' de ' + lista.length + ' fases concluídas');
        const fase = lista[atual];
        elemento('arcade-mapa-meta').textContent = fase.nome ? fase.nome + ' · ' + fase.meta : fase.meta;
        const acao = feitas.includes(fase.id) ? 'Rejogar' : atual > 0 ? 'Continuar' : 'Jogar';
        elemento('arcade-mapa-jogar').textContent = acao + ' · Fase ' + (atual + 1);
        elemento('arcade-mapa-avulsa').textContent = nomesModos[jogo] || 'Partida livre';

        let personagem;
        const placas = [];
        for (let i = inicio; i < fim; i++) {
            const feita = feitas.includes(lista[i].id);
            const bloqueada = !feita && i !== pendente;
            const placa = document.createElement('button');
            placa.type = 'button';
            placa.className = 'arcade-placa-fase';
            placa.disabled = bloqueada;
            placa.dataset.estado = i === atual ? 'atual' : feita ? 'feita' : 'bloqueada';
            placa.setAttribute('aria-current', i === atual ? 'step' : 'false');
            placa.setAttribute('aria-label', 'Fase ' + (i + 1) + (feita ? ', concluída' : bloqueada ? ', bloqueada' : ', disponível'));
            const numero = document.createElement('strong');
            numero.textContent = 'Fase ' + (i + 1);
            const status = document.createElement('span');
            status.textContent = feita ? '✓ Concluída' : bloqueada ? 'Bloqueada' : 'Disponível';
            placa.append(numero, status);
            if (i === atual) {
                personagem = document.createElement('img');
                personagem.src = 'assets/images/kids/padrao-parado.webp';
                personagem.alt = 'Chuíri';
                placa.prepend(personagem);
            }
            placa.addEventListener('click', () => {
                escolha.indice = i;
                mostrarMapa();
                elemento('arcade-mapa-jogar').focus({ preventScroll: true });
            });
            placas.push(placa);
        }
        const rua = elemento('arcade-mapa-rua');
        rua.replaceChildren(...placas);
        if (personagem && moverDe !== null && moverDe >= inicio && moverDe !== atual &&
            !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const deslocamento = placas[moverDe - inicio]?.offsetTop - personagem.parentElement.offsetTop;
            if (Number.isFinite(deslocamento)) {
                personagem.animate?.([{ transform: 'translateY(' + deslocamento + 'px)' }, { transform: 'translateY(0)' }],
                    { duration: 560, easing: 'ease-in-out' });
            }
        }
    }

    function escolher(jogo, nivel) {
        if (!Object.hasOwn(jogos, jogo)) return;
        escolha = { jogo, nivel: Object.hasOwn(niveis, nivel) && jogos[jogo].niveis ? nivel : 'amador', indice: null };
        mostrarMapa();
    }

    function cancelar() {
        tentativa = null;
        delete document.body.dataset.arcadeFase;
        elemento('arcade-meta-partida')?.remove();
        if (elemento('arcade-fase-fim')?.open) elemento('arcade-fase-fim').close();
    }

    function aoVoltar() {
        cancelar();
        mostrarMapa();
        if (montado) elemento('arcade-mapa-jogar').focus();
    }

    function iniciar(indiceEscolhido) {
        const { jogo, nivel } = escolha;
        const { lista, pendente, feitas } = progresso();
        const indice = indiceEscolhido ?? escolha.indice ?? (pendente < 0 ? lista.length - 1 : pendente);
        const fase = lista[indice];
        if (!fase || (indice !== pendente && !feitas.includes(fase.id))) return;
        const perfil = chave();
        const dados = ler(perfil);
        dados.ultimo = { jogo, nivel };
        salvar(perfil, dados);
        if (jogo === 'arte') {
            location.href = 'arte.html?fase=' + encodeURIComponent(fase.id);
            return;
        }
        tentativa = { jogo, nivel, fase, indice, perfil };
        document.body.dataset.arcadeFase = jogo;
        const tela = jogos[jogo].tela;
        GerenciadorArcade.abrirJogo(tela);
        if (jogo !== 'simon') {
            const meta = document.createElement('div');
            meta.id = 'arcade-meta-partida';
            meta.className = 'arcade-meta-partida';
            const texto = document.createElement('span');
            texto.textContent = 'Fase ' + (indice + 1) + ' · ' + fase.meta;
            const voltar = document.createElement('button');
            voltar.type = 'button';
            voltar.textContent = 'Mapa';
            voltar.addEventListener('click', () => GerenciadorArcade.voltarAcao());
            meta.append(texto, voltar);
            elemento('tela-' + tela).prepend(meta);
        }
        switch (jogo) {
            case 'flappy':
                definirNivelAcao(MotorFlappy, nivel);
                MotorFlappy.iniciar(1);
                break;
            case 'quebrablocos':
            case 'pong':
                definirNivelAcao(MotorQuebraBlocos, nivel);
                MotorQuebraBlocos.iniciar(jogo === 'pong' ? 2 : 1, fase.valor);
                break;
            case 'simon':
                window.MotorMusica.prepararFase(fase);
                window.MotorMusica.ativarTelaInteira(true);
                break;
            case 'bolhas':
                definirNivelAcao(MotorBolhas, nivel);
                MotorBolhas.iniciarModo('solo');
                break;
            case 'memoria':
                MotorMemoria.trocarModo('solo');
                MotorMemoria.trocarNivel(fase.valor);
                break;
            case 'velha':
                MotorVelha.prepararFase(fase.valor);
                break;
            case 'eco':
                window.MotorEco.iniciar(fase.valor);
                break;
            case 'campo':
                elemento('campo-nivel').value = Object.keys(niveis)[fase.valor - 1];
                window.MotorCampo.montar();
                break;
        }
    }

    function ativa(jogo) {
        return tentativa?.jogo === jogo && tentativa.perfil === chave() ? tentativa.fase : null;
    }

    function registrar(jogo, valor = 1) {
        const fase = ativa(jogo);
        if (!fase) return false;
        if (jogos[jogo].contador) {
            const texto = elemento('arcade-meta-partida')?.querySelector('span');
            if (texto) texto.textContent = fase.meta + ' · ' + Math.min(valor, fase.valor) + '/' + fase.valor;
        }
        if (valor < (fase.valor ?? 1)) return false;
        const anterior = tentativa;
        const primeiraVez = registrarConclusao(anterior);
        escolha.indice = primeiraVez ? null : anterior.indice;
        GerenciadorArcade.voltarAcao();
        mostrarMapa({ moverDe: primeiraVez ? anterior.indice : null, mensagem: 'Fase concluída!' });
        return true;
    }

    function falhou(jogo) {
        const fase = ativa(jogo);
        const dialogo = elemento('arcade-fase-fim');
        if (!fase || !dialogo?.showModal) return false;
        elemento('arcade-fase-fim-meta').textContent = fase.meta;
        if (!dialogo.open) dialogo.showModal();
        return true;
    }

    function lerFaseArte() {
        const id = new URLSearchParams(location.search).get('fase');
        const lista = fases('arte', 'amador');
        const feitas = concluidas('arte', 'amador');
        const fase = lista.find(item => item.id === id);
        return fase && (feitas.includes(id) || lista.find(item => !feitas.includes(item.id)) === fase) ? fase : null;
    }

    function concluirArte(fase) {
        if (lerFaseArte()?.id !== fase.id) return;
        registrarConclusao({ jogo: 'arte', nivel: 'amador', fase, perfil: chave() });
        location.href = 'jogos.html?desenho=' + encodeURIComponent(fase.id);
    }

    function montar() {
        if (montado || !elemento('arcade-mapa')) return;
        montado = true;
        const parametros = new URLSearchParams(location.search);
        const desenho = parametros.get('desenho');
        const ultimo = ler().ultimo;
        escolher(desenho ? 'arte' : Object.hasOwn(jogos, ultimo?.jogo) ? ultimo.jogo : 'flappy', ultimo?.nivel);
        if (desenho) {
            const indice = fases('arte', 'amador').findIndex(fase => fase.id === desenho);
            if (indice >= 0 && concluidas('arte', 'amador').includes(desenho)) {
                mostrarMapa({ moverDe: indice, mensagem: 'Desenho concluído!' });
            }
            history.replaceState(null, '', location.pathname + location.hash);
        }
        elemento('arcade-ver-jogos').addEventListener('click', () => {
            elemento('arcade-mapa').hidden = true;
            elemento('arcade-escolher-jogo').hidden = false;
            elemento('arcade-todos-titulo').focus();
        });
        elemento('arcade-fechar-jogos').addEventListener('click', () => {
            mostrarMapa();
            elemento('arcade-ver-jogos').focus();
        });
        elemento('arcade-escolher-jogo').addEventListener('click', evento => {
            const entrada = evento.target.closest('[data-arcade-jogo]');
            if (!entrada) return;
            evento.preventDefault();
            const anterior = ler().ultimo;
            escolher(entrada.dataset.arcadeJogo,
                anterior?.jogo === entrada.dataset.arcadeJogo ? anterior.nivel : 'amador');
            elemento('arcade-mapa-jogo').focus();
        });
        elemento('arcade-mapa-nivel').addEventListener('change', evento => escolher(escolha.jogo, evento.target.value));
        elemento('arcade-mapa-fases').addEventListener('change', evento => {
            escolha.indice = Number(evento.target.value);
            mostrarMapa();
        });
        elemento('arcade-mapa-jogar').addEventListener('click', () => iniciar());
        elemento('arcade-mapa-avulsa').addEventListener('click', () => {
            const jogo = escolha.jogo;
            if (jogo === 'arte') {
                location.href = 'arte.html';
                return;
            }
            GerenciadorArcade.abrirJogo(jogos[jogo].tela, jogo === 'simon');
        });
        elemento('arcade-fase-repetir').addEventListener('click', () => {
            const indice = tentativa?.indice;
            GerenciadorArcade.voltarAcao();
            iniciar(indice);
        });
        elemento('arcade-fase-fim').addEventListener('cancel', evento => {
            evento.preventDefault();
            GerenciadorArcade.voltarAcao();
        });
        window.addEventListener('pageshow', evento => {
            if (evento.persisted && GerenciadorArcade.telaAtiva === 'menu') mostrarMapa();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
    else montar();

    return { aoVoltar, ativa, registrar, falhou, lerFaseArte, concluirArte };
})();
