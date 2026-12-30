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
        let compromissos=[],prazos=[];
        mais.onclick=()=>{
            extras.hidden=!extras.hidden;
            mais.setAttribute('aria-expanded',String(!extras.hidden));
            mais.lastChild.textContent=extras.hidden?'Mais':'Menos';
        };
        const feitos=byId('roteiro-feito');
        const metas=byId('metas-diarias');
        metas.onclick=()=>{
            const aberto=byId('dia-aberto'),fim=byId('dia-feito');
            if(!aberto.querySelector('.dia-item')&&fim.querySelector('.dia-item'))fim.open=true;
            byId('secao-inicio').querySelector('.atalho-missoes').scrollIntoView({block:'start'});
        };
        function contar(){
            const doses=byId('doses-feitas');
            const encerradas=feitos.childElementCount+doses.childElementCount;
            byId('dia-contagem').textContent=String(encerradas);
            // Uma resposta negativa encerra o registro, mas não cumpre a meta.
            const todas=encerradas+roteiro.childElementCount+byId('doses-painel').childElementCount;
            const feitas=encerradas-feitos.querySelectorAll('[data-falhou]').length-doses.querySelectorAll('[data-status="nao_ingerida"]').length;
            const percentual=feitas===todas&&todas?100:Math.min(99,Math.round(feitas*100/(todas||1)));
            anel.style.setProperty('--feito',percentual+'%');
            anel.firstElementChild.textContent=percentual+'%';
            barra.hidden=!todas;
            barra.max=todas||1;
            barra.value=feitas;
            total.textContent=todas?feitas+' de '+todas+(todas===1?' meta cumprida':' metas cumpridas'):'Sem metas para hoje';
            total.hidden=false;
            metas.setAttribute('aria-label','Metas diárias, '+percentual+'%. '+total.textContent+'. Ver meu dia.');
        }
        async function marcarEvento(item,botao){
            const usuario_id=window.usuarioAtual?.id,conta=pessoa(),data=dia;
            if(!usuario_id||window.perfilAtual?.id!==usuario_id||window.modoKidsAtivo||data!==S.today())return;
            botao.disabled=true;
            try{
                const tabela=window.cliente.from('suiri_agenda_feita');
                const q=item.feita?tabela.delete().eq('usuario_id',usuario_id).eq('dia',data).eq('evento_id',item.id)
                    :tabela.insert({usuario_id,dia:data,evento_id:item.id});
                S.check(await q.select('evento_id'),1);
                if(conta!==pessoa()||dia!==data)return;
                item.feita=!item.feita;
                desenhar();
                window.SuiriPainel?.atualizar();
                window.mostrarToast(item.feita?'Compromisso concluído.':'Compromisso reaberto.');
            }catch{window.mostrarToast('Não foi possível atualizar o compromisso. Tente novamente.','erro')}
            finally{botao.disabled=false}
        }
        function desenhar(){
            const itens=[...compromissos,...prazos].sort((a,b)=>a.hora.localeCompare(b.hora));
            const abertos=new Set([...document.querySelectorAll('.dia-atividade[open]')].map(el=>el.parentNode.id+el.dataset.item));
            roteiro.replaceChildren();feitos.replaceChildren();
            for(const item of window.modoKidsAtivo?[]:itens){
                if(item.missao){
                    const linha=document.createElement('article'),hora=document.createElement('time'),nome=document.createElement('b');
                    linha.className='dia-item dia-missao';
                    linha.dataset.item='m'+item.id;
                    linha.style.order=Number(item.hora.replace(':',''));
                    if(item.falhou)linha.dataset.falhou='1';
                    hora.textContent=item.hora==='99:99'?'Missão':item.hora;
                    nome.textContent=item.titulo;
                    linha.append(hora,nome);
                    if(!item.feita&&item.pode){
                        const b=document.createElement('button');
                        b.type='button';b.textContent='Confirmar';
                        b.setAttribute('aria-label','Confirmar missão '+item.titulo);
                        b.dataset.missaoAcao='complete';b.dataset.missaoId=item.id;
                        linha.append(b);
                    }else{
                        const estado=document.createElement('small');
                        estado.textContent=item.falhou?'Não fiz':item.feita?'Concluída':'Só leitura';
                        linha.append(estado);
                    }
                    (item.feita?feitos:roteiro).append(linha);
                    continue;
                }
                const linha=document.createElement('details'),resumo=document.createElement('summary');
                linha.className='dia-item dia-atividade';
                linha.dataset.item='a'+item.id;
                linha.open=abertos.has((item.feita?feitos:roteiro).id+linha.dataset.item);linha.style.order=Number(item.hora.replace(':',''));
                const hora=document.createElement('time'),nome=document.createElement('b'),tipo=document.createElement('small');
                hora.textContent=item.hora==='99:99'?'Dia todo':item.hora;
                nome.textContent=item.titulo||'Compromisso';
                tipo.textContent='Agenda';
                resumo.append(hora,nome,tipo);linha.append(resumo);
                const acoes=document.createElement('div');
                const botao=texto=>{const b=document.createElement('button');b.type='button';b.textContent=texto;acoes.append(b);return b};
                if(item.id&&item.pode){
                    const b=botao(item.feita?'Reabrir':'Concluir');
                    b.onclick=()=>marcarEvento(item,b);
                }
                botao('Ver agenda').onclick=()=>hoje.click();
                linha.append(acoes);(item.feita?feitos:roteiro).append(linha);
            }
            roteiro.hidden=!roteiro.childElementCount;feitos.hidden=!feitos.childElementCount;
            contar();
        }
        function atualizarData(){
            if(dia!==S.today()){
                compromissos=[];prazos=[];desenhar();
                window.SuiriMedicamentos?.dosesNoPainel?.();
            }
            const h=new Date().getHours(),nome=window.perfilAtual?.nome?.trim().split(/\s+/)[0];
            byId('boas-vindas').textContent=(h<12?'Bom dia':h<18?'Boa tarde':'Boa noite')+(nome?', '+nome:'')+'!';
            dia=S.today();
            const texto=new Date(dia+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
            data.textContent=texto[0].toUpperCase()+texto.slice(1);
        }
        function progresso(limites=[]){
            prazos=limites;
            desenhar();
        }
        function perfil(){
            atualizarData();
            valor.hidden=!S.podeAbrirTela?.('financeiro');
            if(base!==pessoa()){
                base=pessoa();
                byId('agenda-missoes')?.replaceChildren();
                compromissos=[];
                if(!extras.hidden)mais.click();
                if(window.perfilAtual)window.carregarAlfinetesMeuEspaco?.();
                mesCarregado='';
                hoje.querySelector('small').textContent='';
                mural.querySelector('small').textContent='';
                progresso();
            }
        }
        function agenda(ano,mes,eventos,resumo=false,concluidos=null){
            atualizarData();
            mesCarregado=ano+'-'+String(mes+1).padStart(2,'0');
            dono=resumo?null:pessoa();
            if(!dia.startsWith(mesCarregado))return;
            const destaques=byId('agenda-missoes');
            if(destaques){destaques.replaceChildren();destaques.hidden=true;}
            const marcados=concluidos??new Set(compromissos.filter(e=>e.feita).map(e=>e.id));
            compromissos=eventos.filter(e=>e.data_evento===dia).map(e=>({
                id:e.id,feita:marcados.has(e.id),pode:e.criado_por===window.usuarioAtual?.id||!(e.escopo==='pessoal'||e.eh_privado),
                hora:e.horario_inicio?.slice(0,5)||'99:99',
                titulo:(e.escopo==='pessoal'||e.eh_privado===true)&&e.criado_por!==window.usuarioAtual?.id?'Compromisso particular':e.titulo
            }));
            desenhar();
            if(destaques&&compromissos.length&&!window.modoKidsAtivo){
                destaques.hidden=false;
                const titulo=document.createElement('strong');titulo.textContent='Hoje na agenda';destaques.append(titulo);
                for(const ev of [...compromissos].sort((a,b)=>a.hora.localeCompare(b.hora))){
                    const linha=document.createElement('button');linha.type='button';
                    linha.textContent=(ev.feita?'✓ ':'')+(ev.hora==='99:99'?'Dia todo':ev.hora)+' · '+ev.titulo;
                    linha.onclick=()=>hoje.click();destaques.append(linha);
                }
            }
            const n=compromissos.length;
            hoje.querySelector('small').textContent=dia.startsWith(mesCarregado)&&n?n+(n===1?' evento':' eventos'):'';
        }
        window.SuiriRotina={perfil,progresso,agenda,contar};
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
                progresso();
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
        if(fem && byId('topo-flora')){
            window.preencherRadarLocal?.();
            const topo=byId('topo-flora');
            const title=fem.querySelector('.cabecalho-espaco-pessoal');
            const actions=fem.querySelector('.atalhos-mulher-compactos');
            if(title && actions){
                topo.replaceChildren(title,actions);
                const hero=cards[0].querySelector('.ciclo-hero');
                if(hero)topo.insertBefore(hero,actions);
            }
            const player=byId('player-suiri');
            if(player && !player.closest('details')){
                const music=grupo(document.querySelector('.container-mulher'),'Música para o seu dia',[player],false);
                music.classList.add('musica-flora');
                byId('secao-espaco-mulher').before(music);
            }
        }
        const saude=fem?[cards[0],cards[2],byId('status-sintomas-hoje'),byId('container-historico-sintomas-ciclos'),cards[4]]:[cards[2],cards[3]];
        grupo(raiz,fem?'Ciclo e bem-estar':'Saúde',saude,!!fem);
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
