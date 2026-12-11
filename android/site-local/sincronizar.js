(async () => {
    const S = window.Suiri;
    function concluir(tentar = false) {
        location.href = 'suiri-native://sincronizacao-concluida?tentar=' + (tentar ? '1' : '0');
    }
    try {
        const salvo = await S.dadosLocais.sessaoLocal();
        if (!salvo) return concluir();
        const config = window.SuiriConfig;
        window.cliente = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
            auth: { storageKey: S.dadosLocais.storageKey, autoRefreshToken: false, detectSessionInUrl: false }
        });
        window.usuarioAtual = salvo.usuario;
        window.familiaAtualId = salvo.familia;
        window.perfilAtual = salvo.membros.find(m => m.id === salvo.conta) || salvo.perfil;
        const retorno = await S.dadosLocais.sincronizar(window.cliente);
        concluir(retorno.tentar === true);
    } catch {
        concluir(true);
    }
})();
