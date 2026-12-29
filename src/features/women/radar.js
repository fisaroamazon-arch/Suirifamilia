/* Suiri Família 7.0 · domínio extraído de app-saude-mulher.js. */
window.obterDescricaoTermoFisicoDiario = function(valor) {
    const v = Math.round(Number(valor));
    if (v <= 3) return `Borocochô 🥀`;
    if (v <= 7) return `Mulherão 💃`;
    return `Deusa ✨`;
};

window.atualizarRotuloTermoFisicoDiario = function(val) {
    const badge = document.getElementById('badge-termo-fisico-diario');
    if (badge) {
        badge.textContent = window.obterDescricaoTermoFisicoDiario(val);
    }
};

window.selecionarHumorDiario = function(btn) {
    document.querySelectorAll('.btn-humor-diario-opcao').forEach(b => {
        b.classList.remove('ativo');
        b.style.background = '#ffffff';
        b.style.color = '#5c4426';
        b.style.borderColor = '#d5c3a5';
        b.style.fontWeight = '700';
    });

    btn.classList.add('ativo');
    btn.style.background = '#7c3aed';
    btn.style.color = '#ffffff';
    btn.style.borderColor = '#7c3aed';
    btn.style.fontWeight = '800';

    window.humorDiarioSelecionadoAtual = btn.getAttribute('data-humor') || 'Feliz';
};

// =========================================================================
