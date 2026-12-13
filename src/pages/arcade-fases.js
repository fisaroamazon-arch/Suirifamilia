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
    let rolagemCatalogo = 0;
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

    function jogoDaRota() {
        const jogo = /^#fases\/([a-z]+)$/.exec(location.hash)?.[1];
        return Object.hasOwn(jogos, jogo) ? jogo : null;
    }

    function mostrarTela(fasesVisiveis) {
        elemento('arcade-mapa').hidden = !fasesVisiveis;
        elemento('arcade-escolher-jogo').hidden = fasesVisiveis;
        elemento('menu-arcade').setAttribute('aria-labelledby', fasesVisiveis ? 'arcade-mapa-jogo' : 'arcade-titulo');
        if (GerenciadorArcade.telaAtiva === 'menu') {
            elemento('rotulo-voltar-arcade').textContent = fasesVisiveis ? 'Jogos' : 'Vila';
        }
    }

    function mostrarRota(focar = false) {
        const jogo = jogoDaRota();
        if (jogo && (escolha?.jogo !== jogo || escolha.perfil !== chave())) {
            const ultimo = ler().ultimo;
            escolher(jogo, ultimo?.jogo === jogo ? ultimo.nivel : 'amador');
        } else if (jogo) mostrarMapa();
        else mostrarTela(false);

        if (!focar) return;
        elemento('menu-arcade').scrollTop = jogo ? 0 : rolagemCatalogo;
        const destino = jogo ? elemento('arcade-mapa-jogo') :
            document.querySelector(`[data-arcade-jogo="${escolha?.jogo}"]`) || elemento('arcade-titulo');
        destino.focus({ preventScroll: true });
    }

    function voltarDoMapa() {
        if (!montado || elemento('arcade-mapa').hidden) return false;
        if (history.state?.arcadeVeioDoCatalogo) history.back();
        else {
            history.replaceState(null, '', location.pathname + location.search);
            mostrarRota(true);
        }
        return true;
    }

    function mostrarMapa({ moverDe = null, mensagem = '' } = {}) {
        if (!montado) return;
        mostrarTela(true);
        const { jogo, nivel } = escolha;
        const { lista, feitas, pendente } = progresso();
        const atual = escolha.indice ?? (pendente < 0 ? lista.length - 1 : pendente);
        const inicio = Math.max(0, Math.min(atual - 1, lista.length - 3));
        const fim = Math.min(lista.length, inicio + 3);
        elemento('arcade-mapa-jogo').textContent = jogos[jogo].nome;
        elemento('arcade-mapa-capa').className = 'arcade-capa arcade-capa-' + jogo;
        const dificuldades = elemento('arcade-mapa-niveis');
        dificuldades.hidden = !jogos[jogo].niveis;
        dificuldades.querySelectorAll('[data-nivel]').forEach(botao => {
            botao.setAttribute('aria-pressed', String(botao.dataset.nivel === nivel));
        });
        const seletorFases = elemento('arcade-mapa-fases');
        const liberadas = lista.flatMap((fase, i) => i === pendente || feitas.includes(fase.id)
            ? [new Option('Fase ' + (i + 1), i)] : []);
        seletorFases.replaceChildren(...liberadas);
        seletorFases.value = atual;
        seletorFases.closest('label').hidden = liberadas.length <= 3;
        elemento('arcade-mapa-status').textContent = mensagem || (pendente < 0
            ? 'Você completou este trecho!'
            : feitas.length + ' de ' + lista.length + (feitas.length === 1 ? ' concluída' : ' concluídas'));
        const fase = lista[atual];
        elemento('arcade-mapa-meta-titulo').textContent = 'Meta da fase ' + (atual + 1);
        elemento('arcade-mapa-meta').textContent = fase.nome ? fase.nome + ' · ' + fase.meta : fase.meta;
        const acao = feitas.includes(fase.id) ? 'Rejogar' : atual > 0 ? 'Continuar' : 'Jogar';
        elemento('arcade-mapa-jogar').textContent = acao + ' · Fase ' + (atual + 1);
        elemento('arcade-mapa-avulsa').textContent = nomesModos[jogo] || 'Partida livre';
        elemento('arcade-mapa-sala').hidden = !window.SalaArcade?.tem(jogo);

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
            if (i === atual) placa.setAttribute('aria-current', 'step');
            const ponto = document.createElement('span');
            ponto.className = 'arcade-ponto-fase';
            ponto.setAttribute('aria-hidden', 'true');
            if (feita || bloqueada) ponto.dataset.sinal = feita ? 'concluida' : 'bloqueada';
            else ponto.textContent = i + 1;
            const texto = document.createElement('span');
            texto.className = 'arcade-placa-texto';
            const numero = document.createElement('strong');
            numero.textContent = 'Fase ' + (i + 1);
            const status = document.createElement('small');
            status.textContent = feita ? 'Concluída' : bloqueada ? 'Bloqueada' : 'Disponível';
            texto.append(numero, status);
            placa.append(ponto, texto);
            if (i === atual) {
                personagem = document.createElement('img');
                personagem.className = 'arcade-mapa-chuiri';
                personagem.src = 'assets/images/kids/chuiri/padrao-parado.webp';
                personagem.alt = '';
                personagem.width = 43;
                personagem.height = 52;
                placa.append(personagem);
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
        const origem = moverDe === null ? null : placas[moverDe - inicio]?.querySelector('.arcade-ponto-fase');
        if (origem && personagem && moverDe !== atual &&
            !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const destino = personagem.parentElement.querySelector('.arcade-ponto-fase').getBoundingClientRect();
            const anterior = origem.getBoundingClientRect();
            const x = anterior.left - destino.left;
            const y = anterior.top - destino.top;
            personagem.animate?.([
                { transform: `translate(${x}px, ${y}px)` },
                { transform: `translate(${x * .3}px, ${y * .6}px)` },
                { transform: 'translate(0, 0)' }
            ], { duration: 600, easing: 'ease-in-out' });
        }
    }

    function escolher(jogo, nivel) {
        if (!Object.hasOwn(jogos, jogo)) return;
        escolha = { jogo, nivel: Object.hasOwn(niveis, nivel) && jogos[jogo].niveis ? nivel : 'amador', indice: null, perfil: chave() };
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
        if (montado) mostrarRota(true);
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
        const url = new URL(location.href);
        const desenho = url.searchParams.get('desenho');
        if (desenho) {
            url.searchParams.delete('desenho');
            url.hash = 'fases/arte';
            history.replaceState(null, '', url);
            mostrarRota();
            const indice = fases('arte', 'amador').findIndex(fase => fase.id === desenho);
            if (indice >= 0 && concluidas('arte', 'amador').includes(desenho)) {
                mostrarMapa({ moverDe: indice, mensagem: 'Desenho concluído!' });
            }
        } else mostrarRota();
        elemento('arcade-escolher-jogo').addEventListener('click', evento => {
            const entrada = evento.target.closest('[data-arcade-jogo]');
            if (!entrada || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
            evento.preventDefault();
            rolagemCatalogo = elemento('menu-arcade').scrollTop;
            history.pushState({ arcadeVeioDoCatalogo: true }, '', entrada.hash);
            mostrarRota(true);
        });
        elemento('arcade-mapa-niveis').addEventListener('click', evento => {
            const botao = evento.target.closest('[data-nivel]');
            if (botao && botao.dataset.nivel !== escolha.nivel) escolher(escolha.jogo, botao.dataset.nivel);
        });
        elemento('arcade-mapa-fases').addEventListener('change', evento => {
            escolha.indice = Number(evento.target.value);
            mostrarMapa();
        });
        elemento('arcade-mapa-jogar').addEventListener('click', () => iniciar());
        elemento('arcade-mapa-sala').addEventListener('click', () => window.SalaArcade?.abrir(escolha.jogo, escolha.nivel));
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
        window.addEventListener('popstate', () => {
            if (GerenciadorArcade.telaAtiva === 'menu') mostrarRota(true);
            else GerenciadorArcade.voltarAcao();
        });
        window.addEventListener('pageshow', evento => {
            if (evento.persisted && GerenciadorArcade.telaAtiva === 'menu') mostrarRota();
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
    else montar();

    return { aoVoltar, voltarDoMapa, ativa, registrar, falhou, lerFaseArte, concluirArte };
})();
