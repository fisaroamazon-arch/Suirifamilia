/* A aparência é local ao aparelho, inclusive antes do login. */
(function () {
    'use strict';
    const tema = Suiri.theme;
    const modos = ['automatico', 'claro', 'escuro'];
    const paisagens = ['lagoa', 'jardim', 'orbita'];
    const chaveModo = 'suiri:v7:aparencia-principal';
    const chavePaisagem = 'suiri:v7:paisagem';
    const chavePausa = 'suiri:v7:pausar-paisagem';
    const sistema = window.matchMedia?.('(prefers-color-scheme: dark)');
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const raiz = document.documentElement;
    const campo = id => document.getElementById(id);

    function ler(chave, opcoes) {
        try {
            const valor = localStorage.getItem(chave);
            if (opcoes.includes(valor)) return valor;
        } catch {}
        return opcoes[0];
    }

    // Mesmo sem espaço para gravação, a escolha vale até sair desta página.
    let modo = ler(chaveModo, modos);
    let paisagem = ler(chavePaisagem, paisagens);
    let movimento = ler(chavePausa, ['auto', '0', '1']);

    function salvar(chave, valor) {
        try {
            if (valor === null) localStorage.removeItem(chave);
            else localStorage.setItem(chave, valor);
        } catch {
            window.mostrarToast?.('A aparência mudou apenas nesta sessão.', 'erro');
        }
        tema.apply();
    }

    tema.apply = function () {
        const escuro = modo === 'escuro' || (modo === 'automatico' && sistema?.matches);
        const esquema = escuro ? 'dark' : 'light';
        const mudou = raiz.dataset.theme !== esquema;
        if (mudou) {
            raiz.dataset.theme = esquema;
            raiz.style.colorScheme = esquema;
        }
        raiz.dataset.paisagem = paisagem;
        raiz.dataset.movimento = movimento === '1' || (movimento === 'auto' && reduzir?.matches) ? 'pausado' : 'ativo';
        tema.desenharPaisagens?.(paisagem);

        const seletor = campo('suiri-config-tema');
        if (seletor) {
            seletor.value = modo;
            document.querySelectorAll('[data-escolher-paisagem]').forEach(botao => {
                botao.setAttribute('aria-pressed', String(botao.dataset.escolherPaisagem === paisagem));
            });
            const animar = campo('suiri-animacoes');
            animar.setAttribute('aria-checked', String(raiz.dataset.movimento === 'ativo'));
            animar.disabled = false;
            campo('suiri-aviso-movimento').hidden = !reduzir?.matches;
            if (reduzir?.matches) animar.setAttribute('aria-describedby', 'suiri-aviso-movimento');
            else animar.removeAttribute('aria-describedby');
        }
        if (mudou) window.renderizarGraficoCategorias?.();
    };

    tema.set = function (preferencia) {
        modo = modos.includes(preferencia) ? preferencia : 'automatico';
        salvar(chaveModo, modo === 'automatico' ? null : modo);
    };
    tema.escolherPaisagem = function (nome) {
        if (!paisagens.includes(nome)) return;
        paisagem = nome;
        salvar(chavePaisagem, nome);
    };

    function acompanhar(consulta) {
        if (consulta?.addEventListener) consulta.addEventListener('change', tema.apply);
        else consulta?.addListener?.(tema.apply);
    }
    acompanhar(sistema);
    acompanhar(reduzir);
    tema.apply();

    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('[data-escolher-paisagem]').forEach(botao => {
            botao.addEventListener('click', () => tema.escolherPaisagem(botao.dataset.escolherPaisagem));
        });
        campo('suiri-animacoes')?.addEventListener('click', () => {
            movimento = raiz.dataset.movimento === 'ativo' ? '1' : '0';
            salvar(chavePausa, movimento);
        });
        campo('suiri-abrir-temas')?.addEventListener('click', () => {
            window.abrirConfiguracoesSuiri();
            campo('modal-suiri-config').querySelector('.modal-conteudo').scrollTop = 0;
        });
        tema.apply();
    });
})();
