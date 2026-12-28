/* Operações que exigem confirmação transacional no banco. Não há fallback parcial. */
(function(){
    const S=window.Suiri;
    const refresh=async()=>{
        await Promise.allSettled([window.carregarCarteiraIndividual?.(),window.carregarExtratoPeriodo?.(),window.carregarCofresCompartilhados?.(),window.carregarDadosCalendarioMes?.(),window.carregarListaMembrosPainel?.()]);
    };
    window.marcarItemAgendaComoLiquidado=(id)=>S.once(`bill:${id}`,async()=>{
        try{
            if(!await window.confirmarAcaoSuiri('Confirmar a baixa desta conta e o lançamento correspondente na carteira?'))return;
            const r=await S.operation('bill',{id},`bill:${id}`);
            window.mostrarToast(r.repeated?'Esta conta já estava liquidada.':'Conta e lançamento confirmados.');
            await refresh();
        }catch(error){S.notifyError(error);}
    });
    window.finalizarCompraMercado=()=>S.once('checkout',async()=>{
        try{
            if (!navigator.onLine) throw new Error('A lista está disponível neste aparelho. Para lançar o débito, finalize a compra quando a internet voltar.');
            if (S.mercadoOffline && await S.mercadoOffline.temPendencias().catch(() => false)) {
                await window.carregarItensMercado();
                if (await S.mercadoOffline.temPendencias()) throw new Error('Sincronize as alterações do carrinho antes de finalizar a compra.');
            }
            const items=(window.itensMercadoAtual||[]).filter(i=>(i.no_carrinho||i.comprado)&&i.status!=='finalizado');
            if(!items.length)throw new Error('Marque os produtos da compra.');
            if(items.some(i=>!Number.isFinite(Number(i.quantidade))||Number(i.quantidade)<=0||!Number.isFinite(Number(i.valor_unitario))||Number(i.valor_unitario)<0))throw new Error('Confira os valores e quantidades.');
            const ids=items.map(i=>i.id).sort();
            if(!await window.confirmarAcaoSuiri('Confirmar esta compra e registrar uma única despesa na carteira?'))return;
            const r=await S.operation('checkout',{ids},ids.join(','));
            const total=document.getElementById('resumo-total-gasto-mercado');if(total)total.textContent=S.money(r.total);
            S.openModal('modal-fechamento-mercado');
            window.gerarGraficosFechamentoMercado?.(r.segments||{});
            await window.carregarItensMercado?.();await refresh();
            window.mostrarToast('Compra registrada. Os itens foram preservados no histórico.');
            window.gerarSugestoesCardapioMesIA?.();
        }catch(error){S.notifyError(error);}
    });
    window.confirmarAporteMeta=()=>S.once('contribution',async()=>{
        try{
            const amount=S.number(document.getElementById('input-valor-aporte')?.value);
            const destination=document.getElementById('select-destino-aporte')?.value||'pessoal';
            if(!Number.isFinite(amount)||amount<=0)throw new Error('Informe um valor positivo.');
            await S.operation('contribution',{amount,destination});
            window.fecharModalAporteMeta();await refresh();window.mostrarToast('Aporte confirmado.');
        }catch(error){S.notifyError(error);}
    });
    window.converterXPParaMesada = () => S.once('allowance', async () => {
        try {
            const seletor = document.getElementById('select-kid-conversao-xp');
            const kid = seletor?.value;
            const nome = seletor?.selectedOptions[0]?.textContent;
            const { quantidade, valor } = seletor?.dataset || {};
            if (!kid || !quantidade) throw new Error('Selecione a criança e aguarde o carregamento da taxa.');
            if (!await window.confirmarAcaoSuiri(`Converter o saldo elegível de ${nome} na taxa de ${quantidade} XP por ${S.money(valor)}?`)) return;
            if (seletor.value !== kid) return;
            const resultado = await S.operation('allowance', { kid, rate: { qtd: Number(quantidade), valor: Number(valor) } }, kid);
            window.mostrarToast(`${resultado.xp} XP convertidos em ${S.money(resultado.amount)} para ${nome}.`);
            await refresh();
            window.renderizarHistoricoMissoesKidsADM?.();
        } catch (error) {
            S.notifyError(error);
        }
    });
    window.resgatarBeneficioLoja=(id,cost,title)=>S.once(`reward:${id}`,async()=>{
        try{
            if(!await window.confirmarAcaoSuiri(`Confirmar o resgate de “${title}”?`))return;
            const r=await S.operation('reward',{id});
            window.perfilAtual.xp_total=r.xp;await refresh();
            window.mostrarToast('Recompensa resgatada e registrada no histórico.');
            window.renderizarListaBeneficiosLoja?.();window.carregarERenderizarRankingTop3?.();
        }catch(error){S.notifyError(error);}
    });
    async function mission(action,id,informar = () => {}){
        return S.once(`mission:${id}`,async()=>{
            try{
                const m = cacheMissoes.find(x => x.id === id);
                const perfilId = window.perfilAtual?.id;
                if (!m || !podeOperarMissaoSuiri(m)) {
                    const mensagem = 'Esta missão não está disponível para o seu perfil.';
                    informar(mensagem);
                    window.mostrarToast(mensagem, 'erro');
                    return;
                }
                if (action!=='reopen' && window.prazoMissaoVencido(m)) {
                    informar('Prazo encerrado. Escolha uma nova data.');
                    window.renderizarMissoesTela();
                    return;
                }
                if (action === 'fail') {
                    informar('Aguardando confirmação…');
                    if (!await window.confirmarAcaoSuiri('Marcar esta missão como não realizada? A regra de pontos será aplicada uma vez.')) {
                        informar('');
                        return;
                    }
                }
                if (window.perfilAtual?.id !== perfilId) return;
                informar('Salvando missão…');
                const r=await S.operation('mission',{id,action},`${id}:${perfilId}:${m.suiri_ocorrencia||0}:${action}`);
                if (window.perfilAtual?.id !== perfilId) return;
                const atual = cacheMissoes.find(item => item.id === id);
                if (atual && (atual.suiri_ocorrencia || 0) <= (r.mission.suiri_ocorrencia || 0)) {
                    ++versaoCarregamentoMissoes;
                    Object.assign(atual, window.normalizarMissaoColetivaSuiri(r.mission));
                }
                window.perfilAtual.xp_total=r.xp;
                if(r.streak!==undefined)window.perfilAtual.ofensiva_atual=r.streak;
                window.renderizarMissoesTela();window.carregarMissoesKidsExclusiva();window.renderizarHistoricoMissoesKidsADM();
                const xp=document.getElementById('contador-xp-kids');if(xp)xp.textContent=`${r.xp} XP`;
                const streak=document.getElementById('contador-ofensiva-topo');if(streak && r.streak!==undefined)streak.textContent=r.streak;
                const mensagem = r.repeated ? 'Esta ação já foi registrada nesta ocorrência.'
                    : action === 'reopen' ? 'Missão reaberta; a recompensa desta ocorrência não será duplicada.'
                    : action === 'complete' ? `Missão confirmada! ${r.delta > 0 ? '+' : ''}${r.delta} XP.`
                    : action === 'partial' ? `Missão feita em partes! +${r.delta} XP.`
                    : 'Resultado da missão confirmado.';
                informar(mensagem);
                window.mostrarToast(mensagem);
                if (action === 'complete' && !r.repeated) {
                    try {
                        window.SonsSuiri?.sucessoMissao?.();
                        window.TamagotchiKids?.aoCompletarMissao?.();
                        window.SistemaEmblemas?.adicionarProgresso('primeiro_passo', 1);
                        if (['🧹', '🧽', 'vassoura', 'louca'].includes(m.icone)) {
                            window.SistemaEmblemas?.adicionarProgresso('guardiao_limpeza', 1);
                        }
                        window.SistemaEmblemas?.avaliarEmblemas();
                    } catch (error) {
                        console.warn('Missão confirmada, mas houve falha na comemoração.', error);
                    }
                }
            } catch (error) {
                informar(error?.message || 'Não foi possível salvar a missão. Tente novamente.');
                S.notifyError(error);
            }
        });
    }
    window.concluirMissaoDomestica=(id, informar)=>mission('complete',id,informar);
    window.concluirMissaoParcialSuiri=(id, informar)=>mission('partial',id,informar);
    window.falharMissaoDomestica=(id, informar)=>mission('fail',id,informar);
    window.reabrirMissaoDomestica=(id, informar)=>mission('reopen',id,informar);
    window.verificarReativacaoAutomaticaMissoes = async () => {
        const perfil = window.perfilAtual;
        const familiaId = window.familiaAtualId;
        if (!perfil?.id || !window.usuarioAtual?.id || !familiaId) return;
        const perfilContinuaAtivo = () => window.familiaAtualId === familiaId && window.perfilAtual?.id === perfil.id;
        const agora = Date.now();
        const recorrencias = ['diaria_24h', 'semanal_7d', 'quinzenal_15d', 'mensal_30d'];
        const vencidas = cacheMissoes.filter(m => recorrencias.includes(m.recorrencia_tipo) &&
            m.proxima_execucao && Date.parse(m.proxima_execucao) <= agora && podeOperarMissaoSuiri(m, perfil));
        let alterou = false;
        for (const m of vencidas) {
            if (!perfilContinuaAtivo()) return;
            const ocorrencia = m.suiri_ocorrencia || 0;
            const proximaExecucao = m.proxima_execucao;
            const chave = `${perfil.id}:${m.id}:${ocorrencia}:reset`;
            try {
                const r = await S.once(chave, () => perfilContinuaAtivo() && podeOperarMissaoSuiri(m)
                    ? S.operation('mission', { id: m.id, action: 'reset' }, chave)
                    : null);
                if (!r || !perfilContinuaAtivo()) continue;
                const atual = cacheMissoes.find(item => item.id === m.id);
                if (atual && (atual.suiri_ocorrencia || 0) === ocorrencia && atual.proxima_execucao === proximaExecucao) {
                    ++versaoCarregamentoMissoes;
                    Object.assign(atual, window.normalizarMissaoColetivaSuiri({ ...atual, ...r.mission }));
                    alterou = true;
                }
            } catch (error) {
                if (!['Missões não permitidas', 'Missão ainda não pode reiniciar', 'Missão não encontrada',
                    'Missão atribuída a outra pessoa', 'Missão do Espaço Kids', 'Missão pessoal', 'Esta missão não foi atribuída à criança'].includes(error.message)) {
                    console.warn('Reativação pendente', error.message);
                }
            }
        }
        if (alterou && perfilContinuaAtivo()) {
            window.renderizarMissoesTela();
            window.carregarMissoesKidsExclusiva();
            window.renderizarHistoricoMissoesKidsADM();
            if (document.querySelector('#secao-inicio:not(.oculto)')) window.renderizarMeuEspaco?.();
        }
    };
})();
