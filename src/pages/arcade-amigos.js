window.ArcadeAmigos = (() => {
    const id = sufixo => document.getElementById('amigos-' + sufixo);
    const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
    const figuras = {
        risada:['😂','Risada'], alegria:['😄','Alegria'], raiva:['😠','Raiva'],
        tristeza:['😢','Tristeza'], surpresa:['😮','Surpresa'], medo:['😨','Medo'], nojo:['🤢','Nojo'],
        oi:['👋','Oi!'], jogar:['🎮','Bora jogar?'], boa:['🎉','Boa!'], valeu:['💛','Valeu!'], de_novo:['🔁','De novo?']
    };
    let painel;
    let partida;
    let alvoFigura;
    let autorizacao;
    let timerFigura;

    function perfilKids() {
        const perfil = window.Suiri?.cachedProfile();
        return (perfil?.eh_kids || perfil?.papel === 'dependente') && uuid.test(perfil.id) ? perfil.id : null;
    }

    async function rpc(acao, kid, alvo = null, valor = null, cliente = ConexaoArcade.clienteOnline()) {
        if (!navigator.onLine) throw new Error('Conecte-se à internet para usar Amigos Kids.');
        const {data, error} = await cliente.rpc('suiri_arcade_amigos', {p_acao:acao, p_kid:kid, p_alvo:alvo, p_valor:valor});
        if (error) {
            if (['PGRST202', '42883'].includes(error.code)) throw new Error('Amigos Kids está aguardando a ativação online.');
            throw error;
        }
        return data;
    }

    function falar(texto) { id('status').textContent = texto; }
    function formatarCodigo(codigo) { return String(codigo || '').replace(/^(.{5})(.{5})$/, '$1-$2'); }

    function botao(texto, usar, primario = false) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = texto;
        if (primario) b.className = 'sala-arcade-primario';
        b.onclick = () => {
            b.disabled = true;
            Promise.resolve().then(usar).catch(erro => falar(erro.message || 'Tente novamente.'))
                .finally(() => { b.disabled = false; });
        };
        return b;
    }

    async function executar(acao, alvo = null, valor = null) {
        const atual = painel;
        if (!atual?.kid || atual.ocupado) return;
        atual.ocupado = true;
        try {
            const resultado = await rpc(acao, atual.kid, alvo, valor);
            if (painel === atual) return resultado;
        } finally {
            atual.ocupado = false;
        }
    }

    async function atualizar(atual = painel) {
        if (!atual?.kid || atual.ocupado || atual.consulta || !id('dialogo').open) return;
        const kid = atual.kid;
        atual.consulta = true;
        try {
            const dados = await rpc('listar', kid);
            if (painel !== atual || kid !== atual.kid || !id('dialogo').open) return;
            const aceito = !atual.adulto && atual.espera && dados.convites.find(c => c.id === atual.espera && c.aceita);
            if (aceito) return entrar(aceito);
            const serial = JSON.stringify(dados);
            if (serial !== atual.serial) {
                atual.serial = serial;
                renderizar(atual, dados);
            }
        } catch (erro) {
            if (painel === atual && !atual.serial) falar(erro.message || 'Não foi possível carregar os amigos.');
        } finally {
            atual.consulta = false;
        }
    }

    function alterarContato(acao, amigo) {
        const textos = {remover:'Remover esta amizade?', bloquear:'Bloquear os convites deste contato?',
            denunciar:'Denunciar e bloquear este contato?'};
        return async () => {
            if (!window.confirm(textos[acao])) return;
            if (await executar(acao, amigo.id)) {
                falar(acao === 'denunciar' ? 'Denúncia registrada. Contato bloqueado.' : 'Lista atualizada.');
                await atualizar();
            }
        };
    }

    function cartaoContato(amigo, adulto, liberado) {
        const card = document.createElement('article');
        card.className = 'amigos-contato';
        const cabecalho = document.createElement('div');
        cabecalho.className = 'amigos-contato-titulo';
        const nome = document.createElement('strong');
        nome.textContent = amigo.nome || formatarCodigo(amigo.codigo);
        if (amigo.nome) {
            const avatar = document.createElement('img');
            avatar.src = 'assets/images/kids/feliz-parado.webp';
            avatar.alt = '';
            avatar.width = avatar.height = 36;
            cabecalho.append(avatar);
        }
        cabecalho.append(nome);
        card.append(cabecalho);
        const acoes = document.createElement('div');
        acoes.className = 'sala-arcade-linha';
        if (amigo.bloqueado) {
            const aviso = document.createElement('small');
            aviso.textContent = 'Bloqueado';
            acoes.append(aviso);
            if (adulto) acoes.append(botao('Desbloquear', () => pedirSenha('desbloquear', amigo.id, 'Desbloquear contato')));
        } else {
            if (amigo.nome && !adulto && liberado) acoes.append(botao('Convidar para jogar', async () => {
                const jogo = id('jogo').value;
                const nivel = id('nivel').value;
                const sala = await executar('convidar', amigo.id, jogo + ':' + nivel);
                if (sala) {
                    painel.espera = sala.id;
                    falar('Convite enviado. Peça ao amigo para abrir Amigos Kids.');
                    await atualizar();
                }
            }, true));
            if (!amigo.nome) {
                const aviso = document.createElement('small');
                aviso.textContent = amigo.aprovado ? 'Aguardando o outro responsável' : (amigo.enviado ? 'Pedido enviado' : 'Pedido recebido');
                acoes.append(aviso);
                if (adulto && liberado && !amigo.aprovado) acoes.append(botao('Aprovar', () => pedirSenha('aprovar', amigo.id, 'Aprovar amizade'), true));
            }
            const opcoes = document.createElement('details');
            const resumo = document.createElement('summary');
            resumo.textContent = 'Opções';
            const controles = document.createElement('div');
            controles.className = 'sala-arcade-linha';
            if (adulto) controles.append(botao('Remover', alterarContato('remover', amigo)));
            controles.append(botao('Bloquear', alterarContato('bloquear', amigo)), botao('Denunciar', alterarContato('denunciar', amigo)));
            opcoes.append(resumo, controles);
            card.append(acoes, opcoes);
            return card;
        }
        card.append(acoes);
        return card;
    }

    function entrar(convite) {
        if (!painel?.kid || !convite.aceita) return;
        const dados = {...convite, kid:painel.kid};
        fechar();
        SalaArcade.abrirEntreAmigos(dados);
    }

    function conviteCard(convite) {
        const card = document.createElement('div');
        card.className = 'amigos-contato';
        const mensagem = document.createElement('p');
        const nomeJogo = window.JogosEmSala[convite.jogo]?.nome || 'Partida';
        mensagem.textContent = convite.anfitriao ? 'Convite a ' + convite.nome + ' · ' + nomeJogo
            : convite.nome + ' chamou para ' + nomeJogo;
        const acoes = document.createElement('div');
        acoes.className = 'sala-arcade-linha';
        if (convite.aceita) acoes.append(botao('Abrir partida', () => entrar(convite), true));
        if (!convite.aceita && !convite.anfitriao) acoes.append(botao('Aceitar', async () => {
            if (await executar('aceitar', convite.id)) entrar({...convite, aceita:true});
        }, true));
        acoes.append(botao(convite.anfitriao ? 'Cancelar' : 'Recusar', async () => {
            if (await executar('sair', convite.id)) await atualizar();
        }));
        card.append(mensagem, acoes);
        return card;
    }

    function renderizar(atual, dados) {
        id('conteudo').hidden = false;
        id('codigo').textContent = formatarCodigo(dados.codigo);
        id('adulto').hidden = !atual.adulto;
        id('pedir').hidden = !dados.liberado;
        id('jogos').hidden = atual.adulto || !dados.amigos.some(amigo => amigo.nome);
        id('contatos').replaceChildren(...dados.amigos.map(amigo => cartaoContato(amigo, atual.adulto, dados.liberado)));
        id('convites').replaceChildren(...(atual.adulto ? [] : dados.convites.map(conviteCard)));
        id('liberar').textContent = dados.liberado ? 'Pausar Amigos Kids' : 'Liberar Amigos Kids';
        id('liberar').onclick = async () => {
            if (!dados.liberado) return pedirSenha('ativar', null, 'Liberar Amigos Kids');
            try {
                if (await executar('desativar')) { falar('Amigos Kids está pausado.'); await atualizar(); }
            } catch (erro) { falar(erro.message); }
        };
        id('ajuda').textContent = !dados.liberado ? 'Um responsável do lar libera os pedidos e as partidas.' :
            'Os responsáveis dos dois lados aprovam a amizade.';
    }

    function pedirSenha(tarefa, alvo, texto) {
        if (!painel?.adulto || !painel.kid) return;
        autorizacao = {painel, tarefa, alvo, kid:painel.kid};
        id('senha-titulo').textContent = texto;
        id('senha-status').textContent = '';
        id('senha-texto').value = '';
        id('senha').showModal();
    }

    async function confirmarSenha(evento) {
        evento.preventDefault();
        const atual = autorizacao;
        const senha = id('senha-texto').value;
        if (!atual || atual.painel !== painel || !senha) return;
        const botao = id('senha-confirmar');
        botao.disabled = true;
        id('senha-status').textContent = 'Confirmando…';
        id('senha-texto').value = '';
        let isolado;
        try {
            const online = ConexaoArcade.clienteOnline();
            const {data:{session}} = await online.auth.getSession();
            if (!session?.user?.email) throw new Error('Entre na conta do responsável.');
            const {desafio} = await rpc('preparar', atual.kid, atual.alvo, atual.tarefa);
            const {supabaseUrl, supabasePublishableKey} = window.SuiriConfig;
            isolado = window.supabase.createClient(supabaseUrl, supabasePublishableKey, {auth:{
                persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:'suiri-amigos-confirmacao'
            }});
            const {data, error} = await isolado.auth.signInWithPassword({email:session.user.email, password:senha});
            if (error || data.user?.id !== session.user.id) throw new Error('Confira a senha do responsável.');
            if (autorizacao !== atual || atual.painel !== painel) return;
            await rpc('confirmar', atual.kid, desafio, null, isolado);
            id('senha').close();
            falar('Confirmado pelo responsável.');
            await atualizar();
        } catch (erro) {
            id('senha-status').textContent = erro.message || 'Confira a senha e tente novamente.';
        } finally {
            if (isolado) await isolado.auth.signOut({scope:'local'}).catch(() => {});
            botao.disabled = false;
        }
    }

    function fechar() {
        clearInterval(painel?.timer);
        painel = null;
        if (id('dialogo').open) id('dialogo').close();
    }

    async function abrir(escolha = {}) {
        if (id('dialogo').open) return;
        const kid = perfilKids();
        const atual = {kid, adulto:!kid};
        painel = atual;
        id('conteudo').hidden = true;
        id('perfil-label').hidden = true;
        id('jogo').value = Object.hasOwn(window.JogosEmSala, escolha.jogo) ? escolha.jogo : 'flappy';
        id('nivel').value = escolha.nivel || 'amador';
        falar('Carregando…');
        id('dialogo').showModal();
        try {
            const {data:{session}} = await ConexaoArcade.clienteOnline().auth.getSession();
            if (!session) throw new Error('Entre no Suíri para usar Amigos Kids.');
            if (painel !== atual) return;
            if (atual.adulto) {
                const perfis = await rpc('perfis', null);
                if (painel !== atual) return;
                if (!perfis.length) throw new Error('Abra Amigos Kids com a conta de administrador do lar.');
                id('perfil').replaceChildren(...perfis.map(p => new Option(p.nome, p.id)));
                id('perfil-label').hidden = false;
                atual.kid = perfis[0].id;
            }
            falar('');
            await atualizar(atual);
            if (painel === atual) atual.timer = setInterval(() => atualizar(atual), 4500);
        } catch (erro) {
            if (painel === atual) falar(erro.message || 'Verifique a internet e tente novamente.');
        }
    }

    function ativarPartida(convite) {
        partida = convite;
        id('figuras-jogo').hidden = convite.jogo === 'simon';
        id('figuras-piano').hidden = convite.jogo !== 'simon';
    }

    function finalizarPartida(convite) {
        if (partida?.id === convite.id) {
            partida = null;
            id('figuras-jogo').hidden = true;
            id('figuras-piano').hidden = true;
        }
        if (alvoFigura?.id === convite.id && id('figuras').open) id('figuras').close();
        clearTimeout(timerFigura);
        id('reacao').hidden = true;
        rpc('sair', convite.kid, convite.id).catch(() => {});
    }

    function mostrarFiguras(convite) {
        if (id('figuras').open) return;
        alvoFigura = convite;
        id('figuras-status').textContent = '';
        id('silenciar').hidden = !convite;
        id('silenciar').setAttribute('aria-pressed', String(Boolean(Suiri.storage.getItem('amigos:figuras-silenciadas'))));
        id('figuras').showModal();
    }

    function receberFigura(convite, dado) {
        if (typeof dado?.anfitriao !== 'boolean' || !Object.hasOwn(figuras, dado.figura)) return;
        const eu = dado.anfitriao === convite.anfitriao;
        if (!eu && Suiri.storage.getItem('amigos:figuras-silenciadas')) return;
        const [icone, texto] = figuras[dado.figura];
        id('reacao-icone').textContent = icone;
        id('reacao-texto').textContent = (eu ? 'Você' : convite.nome) + ' · ' + texto;
        id('reacao').hidden = false;
        clearTimeout(timerFigura);
        timerFigura = setTimeout(() => { id('reacao').hidden = true; }, 2600);
    }

    function montar() {
        id('abrir').onclick = () => abrir();
        id('fechar').onclick = fechar;
        id('ver-figuras').onclick = () => mostrarFiguras(null);
        id('dialogo').addEventListener('close', () => { if (!id('dialogo').open) fechar(); });
        id('perfil').onchange = () => {
            if (!painel) return;
            painel.kid = id('perfil').value;
            painel.serial = '';
            id('conteudo').hidden = true;
            atualizar();
        };
        id('copiar').onclick = async () => {
            try { await navigator.clipboard.writeText(id('codigo').textContent); falar('Código copiado.'); }
            catch (_) { falar('Seu código é ' + id('codigo').textContent + '.'); }
        };
        id('pedir').onsubmit = async evento => {
            evento.preventDefault();
            try {
                if (await executar('pedir', null, id('entrada').value)) {
                    id('entrada').value = '';
                    falar('Se o código estiver disponível, os responsáveis poderão aprovar o pedido.');
                    await atualizar();
                }
            } catch (erro) { falar(erro.message); }
        };
        id('jogo').append(...Object.entries(window.JogosEmSala).map(([chave, jogo]) => new Option(jogo.nome, chave)));
        id('senha-form').onsubmit = confirmarSenha;
        id('senha-voltar').onclick = () => id('senha').close();
        id('senha').addEventListener('close', () => { autorizacao = null; id('senha-texto').value = ''; });
        id('figuras-piano').onclick = id('figuras-jogo').onclick = () => mostrarFiguras(partida);
        id('figuras-fechar').onclick = () => id('figuras').close();
        id('silenciar').onclick = () => {
            const silenciado = Boolean(Suiri.storage.getItem('amigos:figuras-silenciadas'));
            if (silenciado) Suiri.storage.removeItem('amigos:figuras-silenciadas');
            else Suiri.storage.setItem('amigos:figuras-silenciadas', '1');
            id('silenciar').setAttribute('aria-pressed', String(!silenciado));
        };
        id('figuras-lista').append(...Object.entries(figuras).map(([chave, [icone, texto]]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.figura = chave;
            const face = document.createElement('span');
            face.setAttribute('aria-hidden','true');
            face.textContent = icone;
            const titulo = document.createElement('strong');
            titulo.textContent = texto;
            b.append(face, titulo);
            b.onclick = async () => {
                if (!alvoFigura) {
                    id('figuras-status').textContent = icone + ' ' + texto;
                    return;
                }
                b.disabled = true;
                try {
                    await rpc('reagir', alvoFigura.kid, alvoFigura.id, chave);
                    id('figuras').close();
                } catch (erro) { id('figuras-status').textContent = erro.message || 'Tente novamente.'; }
                finally { b.disabled = false; }
            };
            return b;
        }));
        if (new URLSearchParams(location.search).get('amigos') === '1') abrir();
    }

    window.addEventListener('DOMContentLoaded', montar);
    return {abrir, perfilKids, mostrarFiguras, receberFigura, ativarPartida, finalizarPartida,
        verificar: convite => rpc('verificar', convite.kid, convite.id)};
})();
