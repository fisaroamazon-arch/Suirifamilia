window.ConexaoArcade = (() => {
    let cliente;
    const wifiNoApp = Boolean(window.Suiri?.appLocal && navigator.userAgent.includes('SuiriFamiliaLan/1'));

    function comandoWifi(comando, chave, dados = {}) {
        if (wifiNoApp) location.href = 'suiri-native://arcade-wifi-' + comando + '?' + new URLSearchParams({chave, ...dados});
    }

    async function internet(codigo, receber, conectado, falha, sinal) {
        if (!window.supabase?.createClient || !window.SuiriConfig) {
            throw new Error('Abra o Suíri com internet para usar uma sala online.');
        }
        const {supabaseUrl, supabasePublishableKey} = window.SuiriConfig;
        cliente ||= window.supabase.createClient(supabaseUrl, supabasePublishableKey, {
            auth: {detectSessionInUrl: false}
        });
        const {data: {session}} = await cliente.auth.getSession();
        if (!session) throw new Error('Entre na sua conta do Suíri Família para jogar online.');
        const {data, error} = await cliente.from('membros').select('familia_id').eq('id', session.user.id).maybeSingle();
        if (error || !/^[0-9a-f-]{36}$/.test(data?.familia_id || '')) {
            throw new Error('Não foi possível confirmar a família da sua conta.');
        }
        await cliente.realtime.setAuth(session.access_token);
        if (sinal.aborted) return null;

        // O projeto já autoriza canais privados de família neste formato.
        // O evento "arcade" tem mensagens próprias, separadas do dueto antigo.
        const canal = cliente.channel('piano:' + data.familia_id + ':' + codigo, {config: {private: true}});
        canal.on('broadcast', {event: 'arcade'}, ({payload}) => receber(payload)).subscribe(status => {
            if (sinal.aborted) return;
            if (status === 'SUBSCRIBED') conectado();
            if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) falha();
        });

        return {
            enviar(payload) { canal.send({type:'broadcast', event:'arcade', payload}).catch(falha); },
            fechar() { cliente.removeChannel(canal); }
        };
    }

    async function descricaoCompleta(par, descricao) {
        await par.setLocalDescription(descricao);
        if (par.iceGatheringState !== 'complete') {
            await new Promise(resolve => {
                const checar = () => {
                    if (par.iceGatheringState === 'complete') terminar();
                };
                function terminar() {
                    clearTimeout(timer);
                    par.removeEventListener('icegatheringstatechange', checar);
                    resolve();
                }
                const timer = setTimeout(terminar, 4200);
                par.addEventListener('icegatheringstatechange', checar);
                checar();
            });
        }
        if (!par.localDescription?.sdp?.includes('a=candidate:')) {
            throw new Error('O aparelho ainda não encontrou um endereço no Wi-Fi. Confira a rede e tente novamente.');
        }
        return par.localDescription.sdp;
    }

    function wifi(anfitriao, receber, conectado, falha) {
        if (typeof RTCPeerConnection === 'undefined') throw new Error('Abra o Arcade em um navegador que aceite partidas por Wi-Fi.');
        const par = new RTCPeerConnection({iceServers: []});
        let canal;
        let fechado = false;

        function preparar(novo) {
            canal = novo;
            canal.addEventListener('open', conectado);
            canal.addEventListener('close', () => { if (!fechado) falha(); });
            canal.addEventListener('error', () => { if (!fechado) falha(); });
            canal.addEventListener('message', evento => {
                if (typeof evento.data !== 'string' || evento.data.length > 64000) return;
                try { receber(JSON.parse(evento.data)); } catch (_) {}
            });
        }
        if (anfitriao) preparar(par.createDataChannel('suiri-arcade'));
        else par.addEventListener('datachannel', evento => preparar(evento.channel), {once:true});
        par.addEventListener('connectionstatechange', () => {
            if (!fechado && par.connectionState === 'failed') falha();
        });

        return {
            async convite() { return descricaoCompleta(par, await par.createOffer()); },
            async responder(sdp) {
                await par.setRemoteDescription({type:'offer', sdp});
                return descricaoCompleta(par, await par.createAnswer());
            },
            confirmar(sdp) { return par.setRemoteDescription({type:'answer', sdp}); },
            enviar(payload) {
                if (canal?.readyState === 'open' && canal.bufferedAmount < 96000) canal.send(JSON.stringify(payload));
            },
            fechar() {
                fechado = true;
                canal?.close();
                par.close();
            }
        };
    }

    function codigoWifi(tipo, jogo, codigo, sdp) {
        return 'suiri:' + btoa(JSON.stringify({tipo, jogo, codigo, sdp})).replace(/=+$/, '');
    }

    function lerWifi(valor) {
        const texto = valor.trim();
        if (!/^suiri:[a-zA-Z0-9+/]{64,5600}$/.test(texto)) return null;
        try {
            const dados = JSON.parse(atob(texto.slice(6)));
            const candidatos = dados.sdp?.match(/^a=candidate:.*$/gm);
            return ['convite', 'resposta'].includes(dados.tipo) && /^[0-9a-f]{32}$/.test(dados.codigo) &&
                typeof dados.sdp === 'string' && dados.sdp.startsWith('v=0') &&
                candidatos?.length && candidatos.every(candidato => / typ host(?:\s|$)/.test(candidato))
                ? dados : null;
        } catch (_) {
            return null;
        }
    }

    return {internet, wifi, codigoWifi, lerWifi, wifiNoApp, comandoWifi};
})();
