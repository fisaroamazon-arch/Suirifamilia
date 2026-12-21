/* Suiri Família 7.0 · domínio extraído de app-operacional.js. */
window.inicializarNavegacaoSwipe = function() {
    if (window._swipeJaInicializado) return;
    window._swipeJaInicializado = true;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchEndX = 0;
    let touchEndY = 0;

    let permitido=false;
    window.addEventListener('touchcancel',()=>{ permitido=false; },{passive:true});
    window.addEventListener('touchstart', (e) => {
        permitido=e.touches.length===1 && !e.target.closest('button,a,input,textarea,select,canvas,video,[role="button"],[role="slider"],[contenteditable],dialog,.modal-overlay,[data-suiri-menu-aberto]');
        for(let node=e.target; permitido && node && node!==document.body; node=node.parentElement){
            if(node.scrollWidth>node.clientWidth && /auto|scroll/.test(getComputedStyle(node).overflowX)) permitido=false;
        }
        touchStartX = e.changedTouches[0].screenX;
        touchStartY = e.changedTouches[0].screenY;
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
        if(!permitido || e.touches.length)return;
        permitido=false;
        const telasOrdem=Suiri.telasFamilia.filter(Suiri.podeAbrirTela);
        touchEndX = e.changedTouches[0].screenX;
        touchEndY = e.changedTouches[0].screenY;
        
        const deltaX = touchEndX - touchStartX;
        const deltaY = touchEndY - touchStartY;

        if (Math.abs(deltaY) * 1.4 > Math.abs(deltaX) || Math.abs(deltaX) < 50) {
            return;
        }

        const elementoFocado = document.activeElement;
        if (elementoFocado && (elementoFocado.tagName === 'INPUT' || elementoFocado.tagName === 'TEXTAREA' || elementoFocado.tagName === 'SELECT')) {
            return;
        }

        const algumModalAberto = document.querySelector('.modal-overlay:not(.oculto), dialog[open], #modal-tour-instrucoes:not(.oculto)');
        if (algumModalAberto) return;

        if (window.modoKidsAtivo) return;

        let telaAtual = window.telaAtualVisivel;
        if (!telaAtual) {
            const abaAtivaNav = document.querySelector('.bottom-nav-item.ativo');
            telaAtual = abaAtivaNav ? abaAtivaNav.getAttribute('data-tela') : 'inicio';
        }

        const indexAtual = telasOrdem.indexOf(telaAtual);
        if (indexAtual === -1) return;

        if (deltaX < 0) {
            const proximoIndex = (indexAtual + 1) % telasOrdem.length;
            if (typeof window.navegarParaTela === 'function') {
                window.navegarParaTela(telasOrdem[proximoIndex]);
            }
        } else {
            const anteriorIndex = (indexAtual - 1 + telasOrdem.length) % telasOrdem.length;
            if (typeof window.navegarParaTela === 'function') {
                window.navegarParaTela(telasOrdem[anteriorIndex]);
            }
        }
    }, { passive: true });
};

// =========================================================================
// 7. CRIAÇÃO DE MISSÕES E REATIVAÇÃO
// =========================================================================

