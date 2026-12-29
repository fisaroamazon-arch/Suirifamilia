(() => {
    const blocos = document.querySelectorAll('[data-suiri-download-android]');
    const verificar = document.getElementById('suiri-verificar-atualizacoes');
    const aplicar = document.getElementById('suiri-aplicar-atualizacao');
    const statusSite = document.getElementById('suiri-status-atualizacao');
    if (!verificar || !aplicar || !statusSite) return;

    const versaoValida = /^\d{1,8}\.\d{1,8}\.\d{1,8}$/;
    const instalado = navigator.userAgent.match(/\bSuiriFamiliaVersao\/(\d+\.\d+\.\d+)\b/)?.[1];
    const android = Boolean(window.SuiriAndroid);
    const googlePlay = navigator.userAgent.includes('SuiriPlay/1');
    if(googlePlay) for(const bloco of blocos){bloco.hidden=true;bloco.querySelector('[data-apk-link]')?.removeAttribute('href');}
    const suportaDownloadNativo = android && navigator.userAgent.includes('SuiriFamiliaAtualizacoes/1');
    const suportaLancamentos = android && navigator.userAgent.includes('SuiriFamiliaLancamentos/1');
    const serviceWorker = navigator.serviceWorker;
    const metadados = window.Suiri?.appLocal
        ? window.Suiri.urlPublica('downloads/android.json')
        : new URL('./downloads/android.json', document.baseURI);
    let atualizacaoSite = null;
    let pedidoApk = null;

    const versaoInterface = document.getElementById('suiri-versao-interface');
    if (versaoInterface && window.Suiri?.version) {
        versaoInterface.textContent = `Suíri Organizador Pessoal ${window.Suiri.version}`;
    }

    function compararVersoes(a, b) {
        const atual = a.split('.').map(Number);
        const outra = b.split('.').map(Number);
        return atual[0] - outra[0] || atual[1] - outra[1] || atual[2] - outra[2];
    }

    function mostrarApk(versao, reinstalarAte, lancamento = false) {
        const atual = instalado ? `Versão instalada ${instalado}.` : '';
        const disponivel = versao && (!instalado || compararVersoes(versao, instalado) > 0);
        const reinstalacao = reinstalarAte && (!instalado || compararVersoes(instalado, reinstalarAte) <= 0);
        const downloadNativo = !reinstalacao && (lancamento ? suportaLancamentos : suportaDownloadNativo);
        for (const bloco of blocos) {
            if (android && bloco.closest('#tela-login')) continue;
            const link = bloco.querySelector('[data-apk-link]');
            const status = bloco.querySelector('[data-apk-status]');
            bloco.hidden = false;
            link.hidden = !disponivel;
            if (!versao) {
                link.removeAttribute('href');
                status.textContent = [atual, 'Não foi possível consultar o APK agora.'].filter(Boolean).join(' ');
                continue;
            }
            if (!disponivel) {
                link.removeAttribute('href');
                status.textContent = `${atual} O APK está atualizado.`;
                continue;
            }

            if (downloadNativo) {
                link.href = `suiri-native://download-update?version=${encodeURIComponent(versao)}` +
                    (lancamento ? '&lancamento=1' : '');
                link.removeAttribute('download');
            } else if (lancamento) {
                link.href = `https://github.com/fisaroamazon-arch/Suirifamilia/releases/download/android-v${versao}/suiri-familia-${versao}.apk`;
                link.removeAttribute('download');
            } else if (android) {
                // Os APKs anteriores já enviam links HTTPS de outros sites ao navegador.
                link.href = 'https://raw.githubusercontent.com/fisaroamazon-arch/Suirifamilia/main/downloads/suiri-familia.apk?v=' + encodeURIComponent(versao);
                link.removeAttribute('download');
            } else {
                const arquivo = new URL('./suiri-familia.apk', metadados);
                arquivo.searchParams.set('v', versao);
                link.href = arquivo.href;
                link.download = `suiri-familia-${versao}.apk`;
            }

            link.textContent = android && instalado && !reinstalacao
                ? `Baixar atualização Android ${versao}` : `Baixar APK Android ${versao}`;
            if (reinstalacao) {
                const aviso = android
                    ? 'Baixe o APK pelo navegador. Depois desinstale a versão antiga do Suíri, instale o novo e entre com a mesma conta.'
                    : `Se você já tem a versão ${reinstalarAte} ou anterior, baixe o APK e desinstale a versão antiga antes de instalar.`;
                status.textContent = [atual, aviso].filter(Boolean).join(' ');
                continue;
            }
            status.textContent = android
                ? [atual, downloadNativo ? 'Abra o APK em Downloads para instalar.' : 'O link abre o download no navegador.'].filter(Boolean).join(' ')
                : `Versão Android ${versao}`;
        }
    }

    function consultarApk() {
        if(googlePlay)return Promise.resolve();
        if (!pedidoApk) {
            pedidoApk = (async () => {
                try {
                    const resposta = await fetch(metadados, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
                    if (!resposta.ok) throw new Error('APK indisponível');
                    const { versao, reinstalar_ate: reinstalarAte, lancamento } = await resposta.json();
                    if (typeof versao !== 'string' || !versaoValida.test(versao)) throw new Error('Versão inválida');
                    if (lancamento != null && (typeof lancamento.versao !== 'string' ||
                        !versaoValida.test(lancamento.versao) || typeof lancamento.sha256 !== 'string' ||
                        !/^[a-f0-9]{64}$/.test(lancamento.sha256))) {
                        throw new Error('Lançamento inválido');
                    }
                    const usarLancamento = lancamento != null && compararVersoes(lancamento.versao, versao) >= 0;
                    mostrarApk(usarLancamento ? lancamento.versao : versao,
                        typeof reinstalarAte === 'string' && versaoValida.test(reinstalarAte) ? reinstalarAte : null,
                        usarLancamento);
                } catch {
                    mostrarApk(null);
                }
            })().finally(() => { pedidoApk = null; });
        }
        return pedidoApk;
    }

    function aguardarInstalacao(worker) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => terminar(new Error('Tempo de atualização excedido')), 20000);
            function terminar(erro) {
                clearTimeout(timer);
                worker.removeEventListener('statechange', acompanhar);
                if (erro) reject(erro);
                else resolve();
            }
            function acompanhar() {
                if (worker.state === 'redundant') terminar(new Error('Instalação interrompida'));
                if (['installed', 'activating', 'activated'].includes(worker.state)) terminar();
            }
            worker.addEventListener('statechange', acompanhar);
            acompanhar();
        });
    }

    async function consultarSite() {
        atualizacaoSite = null;
        aplicar.hidden = true;
        if (!navigator.onLine) {
            statusSite.textContent = 'Sem internet para verificar atualizações.';
            return;
        }
        if (window.Suiri?.appLocal) {
            statusSite.textContent = 'A interface é atualizada junto com o APK.';
            return;
        }
        try {
            const registro = await serviceWorker?.getRegistration();
            if (!registro) {
                statusSite.textContent = 'Recarregue o Suíri para buscar a versão mais recente.';
                aplicar.textContent = 'Recarregar Suíri';
                aplicar.hidden = false;
                return;
            }
            if (!registro.waiting && !registro.installing) await registro.update();
            if (registro.installing) await aguardarInstalacao(registro.installing);

            atualizacaoSite = registro.waiting;
            statusSite.textContent = atualizacaoSite ? 'Uma atualização do Suíri está pronta.' : 'A interface do Suíri está atualizada.';
            aplicar.textContent = atualizacaoSite ? 'Aplicar e recarregar' : 'Recarregar Suíri';
            aplicar.hidden = false;
        } catch {
            statusSite.textContent = 'Não foi possível verificar a interface agora. Tente novamente.';
        }
    }

    verificar.addEventListener('click', async () => {
        verificar.disabled = true;
        statusSite.textContent = 'Verificando atualizações…';
        try {
            await Promise.all([consultarSite(), consultarApk()]);
        } finally {
            verificar.disabled = false;
        }
    });

    aplicar.addEventListener('click', async () => {
        if (!navigator.onLine) {
            statusSite.textContent = 'Conecte-se à internet para aplicar a atualização.';
            return;
        }
        if (!atualizacaoSite || atualizacaoSite.state !== 'installed') {
            location.reload();
            return;
        }

        aplicar.disabled = true;
        verificar.disabled = true;
        statusSite.textContent = 'Aplicando atualização…';
        const timer = setTimeout(() => {
            serviceWorker.removeEventListener('controllerchange', recarregar);
            aplicar.disabled = false;
            verificar.disabled = false;
            statusSite.textContent = 'A atualização ainda não foi aplicada. Tente novamente.';
        }, 15000);
        function recarregar() {
            clearTimeout(timer);
            location.reload();
        }
        serviceWorker.addEventListener('controllerchange', recarregar, { once: true });
        atualizacaoSite.postMessage({ type: 'SKIP_WAITING' });
    });

    if (!window.Suiri?.appLocal) consultarApk();
})();
