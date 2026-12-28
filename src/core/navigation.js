/* Histórico das seções e contratos de interação compartilhados. */
(function(){
    const S=window.Suiri;
    if(S.isHome){
        const screens=S.telasFamilia=Object.freeze(Array.from(
            document.querySelectorAll('#barra-navegacao-principal [data-tela]'), b=>b.dataset.tela));
        S.podeAbrirTela=screen=>{
            const p=window.perfilAtual?.permissoes;
            return screens.includes(screen) && !window.modoKidsAtivo &&
                (!window.sessaoMercadoOffline || screen==='mercado') &&
                (screen!=='mercado'||p?.mercado!==false) &&
                (screen!=='financeiro'||p?.gastos!==false);
        };
        window.navegarParaTela=function(screen, options={}){
            if(!S.podeAbrirTela(screen))return;
            window.suiriFecharMenuFlutuante?.();
            if(['inicio','missoes'].includes(screen)&&!options.inicial) window.SuiriPainel?.atualizar();
            if(screen==='financeiro') window.prepararPeriodoFinanceiro();
            window.exibirSecaoFamilia(screen,options.inicial);
            if(screen==='familia'&&!options.inicial) window.carregarRecadosLar?.();
            document.querySelectorAll('#barra-navegacao-principal .bottom-nav-item').forEach(button => {
                if (button.classList.contains('ativo')) button.setAttribute('aria-current', 'page');
                else button.removeAttribute('aria-current');
            });
            if(!options.silent){
                const url='#'+screen;
                if(history.state?.screen!==screen){if(options.replace)history.replaceState({screen},'',url);else history.pushState({screen},'',url);}
            }
        };
        window.addEventListener('popstate',()=>{
            document.querySelectorAll('.modal-overlay:not(.oculto)').forEach(el=>S.closeModal(el.id));
            const screen=location.hash.slice(1);window.navegarParaTela(S.podeAbrirTela(screen)?screen:(window.sessaoMercadoOffline?'mercado':'inicio'),{silent:true});
        });
        document.addEventListener('suiri:session-ready',()=>{
            const screen=location.hash.slice(1);window.navegarParaTela(S.podeAbrirTela(screen)?screen:'inicio',{replace:true,inicial:true});
        });
    }
    window.addEventListener('pagehide', () => S.closeModal('modal-confirmacao-nativo-suiri'));
    if(window.confirmarAcaoSuiri){
        const confirm=window.confirmarAcaoSuiri;let queue=Promise.resolve();
        window.confirmarAcaoSuiri=(...args)=>{const result=queue.then(()=>confirm(...args));queue=result.catch(()=>{});return result;};
    }
    // Bloqueia somente os elementos que disparam gravação, mantendo cancelamento disponível.
    document.addEventListener('click',event=>{
        const button=event.target.closest('button');if(!button)return;
        const action=button.getAttribute('onclick')||'';
        if(!/salvar|adicionar|finalizarCompra|marcarItemAgenda|concluirMissao|resgatarBeneficio|confirmarAporte/.test(action))return;
        button.setAttribute('aria-busy','true');
        setTimeout(()=>{button.removeAttribute('aria-busy');},500);
    });
})();
