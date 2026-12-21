/* Funções exclusivas das telas de organização. */
(()=>{
    'use strict';
    const S=window.Suiri;
    S.fecharJanelaAtual=()=>{
        const med=document.getElementById('medicamentos-dialog');
        if(med?.open){
            med.dispatchEvent(new Event('cancel',{cancelable:true}));
            return true;
        }
        if(document.getElementById('jornada')?.open){window.SuiriJornada?.limpar();return true;}
        if(document.querySelector('[data-suiri-menu-aberto]')){window.suiriFecharMenuFlutuante?.();return true;}
        if(document.querySelector('dialog[open]'))return false;
        const aberta=modalSuperior();
        if(!aberta)return false;
        if(aberta.id==='modal-confirmacao-nativo-suiri')document.getElementById('btn-cancelar-confirmacao-suiri')?.click();
        else S.closeModal(aberta.id);
        return true;
    };
    function modalSuperior(){
        const modals=[...document.querySelectorAll('.modal-overlay:not(.oculto)')];
        return modals.filter(m=>m.getClientRects().length).sort((a,b)=>(Number(getComputedStyle(a).zIndex)||0)-(Number(getComputedStyle(b).zIndex)||0)).pop();
    }
    const byId=id=>document.getElementById(id);
    const data=byId('rotina-data');
    if(data){
        const hoje=byId('rotina-agenda'),valor=byId('rotina-valor'),mural=byId('rotina-mural');
        const barra=byId('rotina-progresso'),total=byId('rotina-total');
        let base='',dia='',mesCarregado='',dono='';
        const pessoa=()=>[window.familiaAtualId,window.perfilAtual?.id].join('/');
        function atualizarData(){
            dia=S.today();
            const texto=new Date(dia+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
            data.textContent=texto[0].toUpperCase()+texto.slice(1);
        }
        function progresso(feitas,todas){
            barra.hidden=!todas;
            barra.max=todas||1;
            barra.value=feitas;
            total.textContent=todas?feitas+' de '+todas+' concluídas':'';
            total.hidden=!todas;
        }
        function perfil(){
            atualizarData();
            valor.hidden=!S.podeAbrirTela?.('financeiro');
            if(base!==pessoa()){
                base=pessoa();
                if(window.perfilAtual)window.carregarAlfinetesMeuEspaco?.();
                mesCarregado='';
                hoje.querySelector('small').textContent='';
                mural.querySelector('small').textContent='';
                progresso(0,0);
            }
        }
        function agenda(ano,mes,eventos){
            atualizarData();
            mesCarregado=ano+'-'+String(mes+1).padStart(2,'0');
            dono=pessoa();
            const n=eventos.filter(e=>e.data_evento===dia).length;
            hoje.querySelector('small').textContent=dia.startsWith(mesCarregado)&&n?n+(n===1?' evento':' eventos'):'';
        }
        window.SuiriRotina={perfil,progresso,agenda};
        const cabecalho=byId('bloco-card-mural-recados').firstElementChild;
        const conteudo=byId('mural-recados-conteudo');
        const estado=()=>cabecalho.setAttribute('aria-expanded',String(!conteudo.classList.contains('oculto')));
        cabecalho.tabIndex=0;
        cabecalho.setAttribute('role','button');
        cabecalho.setAttribute('aria-controls',conteudo.id);
        cabecalho.addEventListener('keydown',e=>{
            if(e.target===cabecalho&&['Enter',' '].includes(e.key)){e.preventDefault();cabecalho.click();}
        });
        new MutationObserver(estado).observe(conteudo,{attributes:true,attributeFilter:['class']});
        estado();
        const avisos=byId('contador-recados-pendentes');
        const lerAvisos=()=>{mural.querySelector('small').textContent=/^0\b/.test(avisos.textContent)?'':avisos.textContent;};
        new MutationObserver(lerAvisos).observe(avisos,{childList:true,characterData:true,subtree:true});
        valor.onclick=()=>{if(S.podeAbrirTela('financeiro'))window.abrirRegistroRapido();};
        mural.onclick=()=>{
            if(!S.podeAbrirTela('familia'))return;
            window.navegarParaTela('familia');
            if(byId('mural-recados-conteudo').classList.contains('oculto'))
                window.alternarSecaoRetratil('mural-recados-conteudo','seta-mural-recados');
            requestAnimationFrame(()=>byId('bloco-card-mural-recados').scrollIntoView({block:'start'}));
        };
        hoje.onclick=async()=>{
            atualizarData();
            if(!S.podeAbrirTela('calendario'))return;
            const conta=pessoa(),alvo=dia;
            if(mesCarregado!==dia.slice(0,7)||dono!==conta){
                hoje.disabled=true;
                try{
                    window.dataCalendarioAtual=new Date(dia+'T12:00:00');
                    await window.carregarDadosCalendarioMes();
                }catch{window.mostrarToast('Não foi possível abrir a agenda.','erro');return;}
                finally{hoje.disabled=false;}
            }
            if(conta!==pessoa()||dono!==conta||mesCarregado!==alvo.slice(0,7)||window.telaAtualVisivel!=='inicio'||window.modoKidsAtivo)return;
            const anterior=window.filtroCalendarioAtivo;
            try{window.filtroCalendarioAtivo='todos';window.abrirDetalhesDiaCalendario(alvo);}
            finally{window.filtroCalendarioAtivo=anterior;}
        };
        document.addEventListener('visibilitychange',()=>{
            if(!document.hidden&&dia!==S.today()&&window.perfilAtual&&!window.modoKidsAtivo){
                atualizarData();mesCarregado='';hoje.querySelector('small').textContent='';
                window.carregarMissoesDoDia?.();
            }
        });
        document.addEventListener('suiri:session-ready',()=>{
            perfil();lerAvisos();
            if(!window.modoKidsAtivo && window.meusAlfinetes?.length)window.renderizarMeuEspaco?.();
        });
        perfil();
    }
    function grupo(destino,titulo,itens,aberto){
        const bloco=document.createElement('details'),sum=document.createElement('summary');
        bloco.className='rotina-grupo';bloco.open=aberto;sum.textContent=titulo;
        bloco.append(sum,...itens.filter(Boolean));destino.append(bloco);
        return bloco;
    }
    function organizar(){
        const fem=byId('vista-principal-espaco-mulher'),raiz=fem||byId('secao-espaco-masculino');
        if(!raiz||raiz.querySelector(':scope > .rotina-grupo'))return;
        const cards=[...raiz.querySelectorAll(':scope > .cartao-geral')];
        if(cards.length!==(fem?7:8))return;
        const nav=raiz.querySelector('.navegacao-espacos');
        if(!fem&&!nav)return;
        const saude=fem?[cards[0],cards[2],byId('status-sintomas-hoje'),byId('container-historico-sintomas-ciclos'),cards[4]]:[cards[2],cards[3]];
        grupo(raiz,'Saúde',saude,!!fem);
        grupo(raiz,'Jornada e metas',[fem?cards[3]:cards[1]],false);
        grupo(raiz,'Bem-estar',fem?[cards[1]]:[cards[0],cards[4]],!fem);
        grupo(raiz,'Entretenimento',[cards[5],cards[6]],false);
        if(!fem)grupo(raiz,'Oficina',[cards[7]],false);
        function revelar(id){
            const alvo=byId(id);
            if(!alvo||!raiz.contains(alvo))return;
            const grupo=alvo.closest('.rotina-grupo');
            if(grupo)grupo.open=true;
        }
        nav?.addEventListener('click',e=>revelar(e.target.closest('a')?.hash.slice(1)));
        revelar(location.hash.slice(1));
    }
    const espaco=byId('secao-espaco-mulher')||byId('secao-espaco-masculino');
    if(espaco&&!data){
        new MutationObserver(organizar).observe(espaco,{childList:true,subtree:true});
        window.addEventListener('hashchange',()=>{const g=byId(location.hash.slice(1))?.closest('.rotina-grupo');if(g)g.open=true;});
        organizar();
    }
})();
