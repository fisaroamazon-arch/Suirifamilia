/* Mural familiar: segurança e moderação por conta autenticada. */
const muralEsc = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const muralConta=()=>window.usuarioAtual?.id;
async function muralAceito(cli){
    const uid=muralConta(); if(!uid)return false;
    const {data,error}=await cli.from('suiri_mural_termos').select('versao').eq('usuario_id',uid).maybeSingle();
    if(error)throw error;
    return data?.versao===1 && uid===muralConta();
}
window.muralAceitarRegras=async function(){
    const cli=obterClienteSupabase(),uid=muralConta();
    if(!cli||!uid)return;
    if(!confirm('Regras do mural: não publique assédio, discriminação, ameaças, violência, exploração sexual, spam ou dados pessoais de terceiros sem autorização. Você pode denunciar e bloquear autores. Publicações podem ser removidas e contas restringidas após análise. Você aceita estas regras?'))return;
    try{
        if(!await muralAceito(cli)){
            const {error}=await cli.from('suiri_mural_termos').insert({usuario_id:uid,versao:1});
            if(error)throw error;
        }
        if(uid===muralConta())await window.carregarRecadosLar();
    }catch{window.mostrarToast('Não foi possível registrar o aceite. Tente novamente.','erro');}
};
window.muralDenunciar=async function(id){
    const cli=obterClienteSupabase(),uid=muralConta(),r=window.recadosLarLista?.find(x=>x.id===id);
    if(!cli||!uid||!r||r.autor_id===uid)return;
    const motivo=prompt('Motivo: 1 Abuso, 2 Assédio, 3 Discriminação, 4 Conteúdo sexual, 5 Violência, 6 Spam, 7 Outro');
    const tipo=['abuso','assedio','discriminacao','sexual','violencia','spam','outro'][Number(motivo)-1];
    if(!tipo)return;
    const {error}=await cli.from('suiri_mural_denuncias').insert({usuario_id:uid,recado_id:id,motivo:tipo});
    if(uid===muralConta())window.mostrarToast(!error?'Denúncia enviada para análise.':error.code==='23505'?'Você já denunciou este recado.':'Não foi possível enviar a denúncia.',error&&error.code!=='23505'?'erro':undefined);
};
window.muralBloquear=async function(id){
    const cli=obterClienteSupabase(),uid=muralConta(),r=window.recadosLarLista?.find(x=>x.id===id);
    if(!cli||!uid||!r||r.autor_id===uid||!confirm('Bloquear este autor no mural? Seus recados deixarão de aparecer.'))return;
    const {error}=await cli.from('suiri_mural_bloqueios').insert({usuario_id:uid,autor_id:r.autor_id});
    if(uid!==muralConta())return;
    if(error&&error.code!=='23505')return window.mostrarToast('Não foi possível bloquear.','erro');
    await window.carregarRecadosLar();
};
window.muralGerenciarBloqueios=async function(){
    const cli=obterClienteSupabase(),uid=muralConta();
    if(!cli||!uid)return;
    const {data,error}=await cli.from('suiri_mural_bloqueios').select('autor_id').eq('usuario_id',uid);
    if(error||uid!==muralConta())return window.mostrarToast('Não foi possível consultar bloqueios.','erro');
    if(!data.length)return window.mostrarToast('Nenhum autor bloqueado.');
    const nome=id=>window.listaMembrosFamilia?.find(m=>m.id===id)?.nome||'Familiar';
    const n=prompt('Digite o número do autor para desbloquear:\n'+data.map((r,i)=>(i+1)+'. '+nome(r.autor_id)).join('\n'));
    const r=data[Number(n)-1];if(!r)return;
    const {error:falha}=await cli.from('suiri_mural_bloqueios').delete().eq('usuario_id',uid).eq('autor_id',r.autor_id);
    if(!falha&&uid===muralConta())await window.carregarRecadosLar();
};
window.carregarRecadosLar = async function() {
    const cli = obterClienteSupabase();
    const container = document.getElementById('lista-recados-lar');

    if (!cli || !window.familiaAtualId || !container) return;

    const conta=muralConta(),familiaInicial=window.familiaAtualId;
    try {
        const aceito=await muralAceito(cli);
        if(conta!==muralConta()||familiaInicial!==window.familiaAtualId)return;
        if(!aceito){
            window.recadosLarLista=[];
            container.innerHTML='<p>Para usar o mural, aceite as regras de convivência.</p><button type="button" class="btn-principal" onclick="window.muralAceitarRegras()">Ler e aceitar regras</button>';
            return;
        }
    }catch{
        if(conta!==muralConta()||familiaInicial!==window.familiaAtualId)return;
        window.recadosLarLista=[];
        container.textContent='Não foi possível verificar as regras do mural. Tente novamente.';
        return;
    }
    if (!window.listaMembrosFamilia || window.listaMembrosFamilia.length === 0) {
        const { data: membros } = await cli.from('membros')
            .select('id, nome, eh_kids, papel, avatar_url')
            .eq('familia_id', window.familiaAtualId);
        window.listaMembrosFamilia = membros || [];
    }

    const leitor=obterUsuarioId(), familia=window.familiaAtualId;
    const visiveis=[];
    for(let inicio=0;visiveis.length<10;inicio+=40){
        const {data,error}=await cli.from('recados_lar').select('*').eq('familia_id',familia)
            .order('fixado',{ascending:false}).order('criado_em',{ascending:false}).order('id').range(inicio,inicio+39);
        if(leitor!==obterUsuarioId()||familia!==window.familiaAtualId||error||!data)return;
        visiveis.push(...data.filter(r=>!avisoCicloLido(r,leitor)));
        if(data.length<40)break;
    }
    window.recadosLarLista=visiveis.slice(0,10);
    window.renderizarRecadosLar();
};

function avisoCiclo(r){
    return /Aviso com carinho: A .+ (?:iniciou a fase menstrual|entrou na fase (?:lútea|folicular)|está na fase ovulatória)/i.test(r.mensagem);
}
function avisoCicloLido(r,id){
    return avisoCiclo(r)&&Array.isArray(r.lido_por)&&r.lido_por.includes(id);
}
window.renderizarRecadosLar = function() {
    const container = document.getElementById('lista-recados-lar');
    if (!container) return;

    const meuId = obterUsuarioId();

    window.recadosLarLista=(window.recadosLarLista||[]).filter(r=>!avisoCicloLido(r,meuId));
    const contador=document.getElementById('contador-recados-pendentes'), n=window.recadosLarLista.length;
    if(contador)contador.textContent=n+(n===1?' aviso':' avisos');
    if (window.recadosLarLista.length === 0) {
        container.innerHTML = '<button type="button" class="btn-secundario" onclick="window.muralGerenciarBloqueios()">Autores bloqueados</button><span style="font-size:11.5px; color:var(--texto-suave); text-align:center; display:block; padding:8px 0;">Nenhum recado no mural hoje.</span>';
        return;
    }

    container.innerHTML = '<button type="button" class="btn-secundario" onclick="window.muralGerenciarBloqueios()">Autores bloqueados</button>' + window.recadosLarLista.map(r => {
        let autorNome = 'Familiar';
        if (window.listaMembrosFamilia) {
            const m = window.listaMembrosFamilia.find(x => x.id === r.autor_id);
            if (m) autorNome = obterPrimeiroNomeSeguro(m.nome);
        }

        const lidosArray = Array.isArray(r.lido_por) ? r.lido_por : [];
        const jaLi = lidosArray.includes(meuId);
        const souAutor = r.autor_id === meuId;

        let nomesQuemLeu = [];
        if (window.listaMembrosFamilia && lidosArray.length > 0) {
            nomesQuemLeu = window.listaMembrosFamilia
                .filter(m => lidosArray.includes(m.id))
                .map(m => m.id === meuId ? 'Você' : obterPrimeiroNomeSeguro(m.nome));
        }

        const infoQuemLeu = nomesQuemLeu.length > 0
            ? `<div style="font-size:10.5px; color:var(--cor-sucesso, #10b981); margin-top:3px; font-weight:700;">✓ Lido por: ${muralEsc(nomesQuemLeu.join(', '))}</div>`
            : '';

        const dataFmt = r.criado_em ? new Date(r.criado_em).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
        const msgSegura = muralEsc(r.mensagem);

        return `
            <div style="background:#ffffff; border:1px solid rgba(226, 232, 240, 0.9); border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; box-shadow:0 1px 3px rgba(15,23,42,0.02);">
                <div style="flex:1; min-width:0;">
                    <div style="display:flex; align-items:center; gap:6px; margin-bottom:2px;">
                        <span style="font-size:11px; font-weight:800; color:var(--cor-primaria, #f97316);">${muralEsc(autorNome)}</span>
                        <span style="font-size:10px; color:var(--texto-suave);">${dataFmt}</span>
                    </div>
                    <div style="font-size:12.5px; color:var(--texto-principal, #0f172a); word-break:break-word; line-height:1.4;">
                        ${msgSegura}
                    </div>
                    ${infoQuemLeu}
                </div>

                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; max-width:48%; justify-content:flex-end;">
                    ${avisoCiclo(r)?'':`<button type="button" class="btn-secundario" style="padding:4px 7px; font-size:11px; border-radius:8px; display:inline-flex; align-items:center;" onclick="if(window.alfinetarItemEspecifico) window.alfinetarItemEspecifico('recado', '${r.id}')" title="Fixar no Meu Espaço">
                        <img src="assets/icons-modern/icone-alfinete.svg" alt="Fixar" style="width:13px; height:13px; object-fit:contain;">
                    </button>`}
                    ${!jaLi ? `
                        <button type="button" class="btn-secundario" style="padding:5px 9px; font-size:10.5px; font-weight:800; border-radius:8px;" onclick="window.marcarRecadoLido('${r.id}')" title="Marcar como lido">
                            Marcar Lido
                        </button>
                    ` : `
                        <span style="font-size:10.5px; font-weight:800; color:var(--cor-sucesso, #10b981);">Lido</span>
                    `}
                    ${!souAutor ? `<button type="button" class="btn-secundario" onclick="window.muralDenunciar('${r.id}')">Denunciar</button><button type="button" class="btn-secundario" onclick="window.muralBloquear('${r.id}')">Bloquear</button>` : ''}
                    ${souAutor ? `
                        <button type="button" class="btn-erro" style="padding:4px 7px; font-size:11px; border-radius:8px; display:inline-flex; align-items:center;" onclick="window.excluirRecadoLar('${r.id}')" title="Eliminar recado">
                            ${obterIconeSeguro('excluir')}
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
};

window.publicarRecadoLar = async function() {
    const input = document.getElementById('input-novo-recado');
    const msg = input?.value?.trim();
    const cli = obterClienteSupabase();
    const meuId = obterUsuarioId();

    if (!msg) return window.mostrarToast("Escreva o recado antes de enviar.", "erro");
    if (!cli || !meuId) return window.mostrarToast("Erro de sessão.", "erro");

    if(meuId!==muralConta())return window.mostrarToast('Use seu perfil pessoal para publicar.','erro');
    try{if(!await muralAceito(cli)){await window.muralAceitarRegras();if(!await muralAceito(cli))return;}}
    catch{return window.mostrarToast('Não foi possível conferir as regras.','erro');}
    if(msg.length>2000)return window.mostrarToast('Limite de 2.000 caracteres.','erro');
    const payload = {
        familia_id: window.familiaAtualId,
        autor_id: meuId,
        mensagem: msg,
        fixado: false,
        lido_por: [meuId]
    };

    const { error } = await cli.from('recados_lar').insert([payload]);

    if (!error) {
        if (input) input.value = '';
        window.mostrarToast("Recado afixado no mural!");
        await window.carregarRecadosLar();
    } else {
        window.mostrarToast("Erro ao publicar: " + error.message, "erro");
    }
};

window.marcarRecadoLido = async function(recadoId) {
    const cli = obterClienteSupabase();
    const meuId = obterUsuarioId();
    if (!cli || !meuId) return;

    const recado = window.recadosLarLista.find(r => r.id === recadoId);
    if (!recado) return;

    const lidosArray = Array.isArray(recado.lido_por) ? [...recado.lido_por] : [];
    if (!lidosArray.includes(meuId)) {
        lidosArray.push(meuId);
        const {error,data}=await cli.from('recados_lar').update({lido_por:lidosArray}).eq('id',recadoId).select('id');
        if(meuId!==obterUsuarioId())return;
        if(error||!data?.length)return window.mostrarToast('Não foi possível salvar a leitura. Tente novamente.','erro');
        recado.lido_por = lidosArray;
        window.renderizarRecadosLar();
        if(avisoCiclo(recado)){window.renderizarMeuEspaco?.();await window.carregarRecadosLar();}
    }
};

window.excluirRecadoLar = async function(recadoId) {
    const confirmado = window.confirmarAcaoSuiri
        ? await window.confirmarAcaoSuiri("Tem certeza de que deseja retirar este recado do mural?")
        : confirm("Tem certeza de que deseja retirar este recado do mural?");
    if (!confirmado) return;

    const cli = obterClienteSupabase();
    if (!cli) return;

    const { error } = await cli.from('recados_lar').delete().eq('id', recadoId);
    if (!error) {
        window.mostrarToast("Recado removido.");
        window.recadosLarLista = window.recadosLarLista.filter(r => r.id !== recadoId);
        window.renderizarRecadosLar();
    }
};

// =========================================================================
// 17. GESTOR DE PLANOS & METAS ANUAIS
// =========================================================================

