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
        const anel=byId('anel-dia'),roteiro=byId('roteiro'),extras=byId('extras-dia'),mais=byId('mais-dia');
        let compromissos=[],prazos=[],expandido=false;
        mais.onclick=()=>{
            extras.hidden=!extras.hidden;
            mais.setAttribute('aria-expanded',String(!extras.hidden));
            mais.lastChild.textContent=extras.hidden?'Mais':'Menos';
        };
        function desenhar(){
            const itens=[...compromissos,...prazos].sort((a,b)=>a.hora.localeCompare(b.hora));
            roteiro.replaceChildren();
            roteiro.hidden=!itens.length||!!window.modoKidsAtivo;
            if(roteiro.hidden)return;
            const header=document.createElement('div'),titulo=document.createElement('h2');
            titulo.textContent='Agenda e prazos';
            header.append(titulo);
            if(itens.length>3){
                const expandir=document.createElement('button');
                expandir.type='button';
                expandir.setAttribute('aria-expanded',String(expandido));
                expandir.textContent=expandido?'Recolher':'Ver todos ('+itens.length+')';
                expandir.onclick=()=>{expandido=!expandido;desenhar();roteiro.querySelector('button')?.focus({preventScroll:true})};
                header.append(expandir);
            }
            roteiro.append(header);
            const horaAtual=new Date().toTimeString().slice(0,5);
            const proximo=itens.find(x=>x.hora>=horaAtual&&x.hora!=='99:99');
            const inicio=proximo?Math.min(itens.indexOf(proximo),Math.max(0,itens.length-3)):0;
            for(const item of expandido?itens:itens.slice(inicio,inicio+3)){
                const linha=document.createElement('button'),hora=document.createElement('strong'),nome=document.createElement('span'),tipo=document.createElement('small');
                linha.type='button';
                linha.className='passo'+(item===proximo?' seguinte':'');
                hora.textContent=item.hora==='99:99'?'Dia todo':item.hora;
                nome.textContent=item.titulo||'Compromisso';
                tipo.textContent=item.alvo?'Prazo':'Agenda';
                linha.append(hora,nome,tipo);
                linha.onclick=()=>{
                    if(base!==pessoa()||window.modoKidsAtivo)return;
                    if(!item.alvo){hoje.click();return}
                    if(!item.alvo.isConnected)return;
                    window.navegarParaTela('missoes');
                    item.alvo.tabIndex=-1;
                    item.alvo.focus({preventScroll:true});
                    item.alvo.scrollIntoView({block:'center'});
                };
                roteiro.append(linha);
            }
        }
        function atualizarData(){
            if(dia!==S.today()){compromissos=[];prazos=[];desenhar()}
            const h=new Date().getHours(),nome=window.perfilAtual?.nome?.trim().split(/\s+/)[0];
            byId('boas-vindas').textContent=(h<12?'Bom dia':h<18?'Boa tarde':'Boa noite')+(nome?', '+nome:'')+'!';
            dia=S.today();
            const texto=new Date(dia+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
            data.textContent=texto[0].toUpperCase()+texto.slice(1);
        }
        function progresso(feitas,todas,limites=[]){
            prazos=limites;
            desenhar();
            const percentual=Math.round(feitas*100/(todas||1));
            anel.hidden=!todas;
            anel.style.setProperty('--feito',percentual+'%');
            anel.firstElementChild.textContent=percentual+'%';
            barra.hidden=!todas;
            barra.max=todas||1;
            barra.value=feitas;
            total.textContent=todas?feitas+' de '+todas+(todas===1?' missão concluída':' missões concluídas'):'';
            total.hidden=!todas;
        }
        function perfil(){
            atualizarData();
            valor.hidden=!S.podeAbrirTela?.('financeiro');
            if(base!==pessoa()){
                base=pessoa();
                byId('agenda-missoes')?.replaceChildren();
                compromissos=[];expandido=false;
                if(!extras.hidden)mais.click();
                if(window.perfilAtual)window.carregarAlfinetesMeuEspaco?.();
                mesCarregado='';
                hoje.querySelector('small').textContent='';
                mural.querySelector('small').textContent='';
                progresso(0,0);
            }
        }
        function agenda(ano,mes,eventos,resumo=false){
            atualizarData();
            mesCarregado=ano+'-'+String(mes+1).padStart(2,'0');
            dono=resumo?null:pessoa();
            if(!dia.startsWith(mesCarregado))return;
            const destaques=byId('agenda-missoes');
            if(destaques){destaques.replaceChildren();destaques.hidden=true;}
            compromissos=eventos.filter(e=>e.data_evento===dia).map(e=>({
                hora:e.horario_inicio?.slice(0,5)||'99:99',
                titulo:(e.escopo==='pessoal'||e.eh_privado===true)&&e.criado_por!==window.usuarioAtual?.id?'Compromisso particular':e.titulo
            }));
            desenhar();
            if(destaques&&compromissos.length&&!window.modoKidsAtivo){
                destaques.hidden=false;
                const titulo=document.createElement('strong');titulo.textContent='Hoje na agenda';destaques.append(titulo);
                for(const ev of [...compromissos].sort((a,b)=>a.hora.localeCompare(b.hora))){
                    const linha=document.createElement('button');linha.type='button';
                    linha.textContent=(ev.hora==='99:99'?'Dia todo':ev.hora)+' · '+ev.titulo;
                    linha.onclick=()=>hoje.click();destaques.append(linha);
                }
            }
            const n=compromissos.length;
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
            if(conta!==pessoa()||dono!==conta||mesCarregado!==alvo.slice(0,7)||!['inicio','missoes'].includes(window.telaAtualVisivel)||window.modoKidsAtivo)return;
            const anterior=window.filtroCalendarioAtivo;
            try{window.filtroCalendarioAtivo='todos';window.abrirDetalhesDiaCalendario(alvo);}
            finally{window.filtroCalendarioAtivo=anterior;}
        };
        document.addEventListener('visibilitychange',()=>{
            if(!document.hidden&&dia===S.today()){atualizarData();desenhar()}
            if(!document.hidden&&dia!==S.today()&&window.perfilAtual&&!window.modoKidsAtivo){
                atualizarData();mesCarregado='';hoje.querySelector('small').textContent='';
                progresso(0,0);
                window.carregarMissoesDoDia?.();
                if(window.dataCalendarioAtual && S.today(window.dataCalendarioAtual).slice(0,7)===dia.slice(0,7)) window.carregarDadosCalendarioMes?.();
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
