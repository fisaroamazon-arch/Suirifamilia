// O servidor controla a entrega entre aparelhos. Só o destino chega ao Android.
(async () => {
    const params = new URLSearchParams();
    const fim = () => { location.href = 'suiri-native://sincronizacao-concluida?' + params; };
    try {
        const S = window.Suiri;
        const salvo = await S.dadosLocais.sessaoLocal();
        if (!salvo || salvo.perfil.id !== salvo.conta || salvo.perfil.eh_kids || salvo.perfil.papel === 'dependente') return fim();
        const config = window.SuiriConfig;
        const cliente = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
            auth: {storageKey:S.dadosLocais.storageKey, autoRefreshToken:false, detectSessionInUrl:false}
        });
        const {data} = await cliente.auth.getSession();
        if (data.session?.user?.id !== salvo.conta) return fim();
        const chamar = async (acao, op) => {
            const r = await fetch(config.supabaseUrl+'/functions/v1/minha-jornada',{
                method:'POST', cache:'no-store', redirect:'error',signal:AbortSignal.timeout(25000),
                headers:{'Content-Type':'application/json', apikey:config.supabasePublishableKey,
                    Authorization:'Bearer '+data.session.access_token},
                body:JSON.stringify({acao,lar:salvo.familia,perfil:salvo.conta,...op})
            });
            if (!r.ok) throw Error();
            return await r.json();
        };
        const k = 'jornada:revogar:'+ [salvo.conta,salvo.familia,salvo.conta].join('/');
        const geracao = localStorage.getItem(k);
        if (geracao) {
            await chamar('desvincular',{geracao});
            if (geracao === localStorage.getItem(k)) localStorage.removeItem(k);
        }
        if (location.hash === '#revogar') {
            if ((await chamar('estado')).avisos) params.set('manter','1');
            return fim();
        }
        for (const [tipo,destino] of [['folga','jornada'],['semana','contribuicoes']]) {
            const resposta = await chamar('aviso',{tipo});
            if (resposta.enviar) params.set(destino,'enviar');
            if (resposta.retirar) params.set(destino,'remover');
        }
        const perfil = await S.dadosLocais.sessaoLocal();
        if (perfil?.perfil.id !== salvo.conta || perfil.familia !== salvo.familia) {
            params.delete('jornada');params.delete('contribuicoes');
        }
    } catch {
        params.set('tentar','1');
        if (!params.has('jornada')) params.set('jornada','remover');
        if (!params.has('contribuicoes')) params.set('contribuicoes','remover');
    }
    fim();
})();
