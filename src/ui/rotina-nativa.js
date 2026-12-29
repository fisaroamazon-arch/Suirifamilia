/* Ponte de rotina para telas Android reais; sem credenciais nem dados persistentes. */
(()=>{
 'use strict';
 const S=window.Suiri, button=document.getElementById('rotina-nativa');
 if(!button||!navigator.userAgent.includes('SuiriRotinaNativa/1'))return;
 button.hidden=false;
 const offline=document.createElement('p');offline.setAttribute('role','status');offline.textContent='Sem internet. Algumas funções podem ficar indisponíveis.';offline.hidden=navigator.onLine;button.before(offline);
 window.addEventListener('offline',()=>offline.hidden=false);window.addEventListener('online',()=>offline.hidden=true);
 button.onclick=()=>{location.href='suiri-native://rotina'};
 let estado=null;
 const dono=()=>{const p=window.perfilAtual;return p&&p.id===window.usuarioAtual?.id&&!p.eh_kids&&!window.modoKidsAtivo&&!['kids','dependente'].includes(p.papel)?p.id:null};
 const chave=()=>JSON.stringify([dono(),window.familiaAtualId]);
 const check=r=>{if(r.error)throw Error('Consulta indisponível');return r.data||[]};
 async function listar(tipo){
  const uid=dono(),familia=window.familiaAtualId,cli=window.cliente,dia=S.today();
  if(!uid||!familia||!cli||!S.podeAbrirTela(tipo))throw Error('Entre em seu perfil pessoal para utilizar esta função.');
  if(tipo==='missoes'){
   const rows=check(await cli.from('missoes').select('*').eq('familia_id',familia));
   return rows.map(window.normalizarMissaoColetivaSuiri).filter(m=>missaoVisivelNoPainelAdulto(m,uid)).filter(m=>{
    const coletiva=(m.escopo==='casa'||!m.escopo)&&!m.atribuido_a;
    return !m.concluidos_por_array?.includes(uid)&&!m.falhados_por_array?.includes(uid)&&(coletiva||!['concluida','falhou'].includes(m.status))&&!window.prazoMissaoVencido(m)&&!(m.data_limite>dia&&(!m.recorrencia_tipo||['nenhuma','unica'].includes(m.recorrencia_tipo)));
   }).map(m=>({id:m.id,titulo:m.titulo,acao:podeOperarMissaoSuiri(m),botao:'Confirmar missão'}));
  }
  if(tipo==='mercado'){
   await window.carregarItensMercado();
   return (window.itensMercadoAtual||[]).map(m=>({id:m.id,titulo:(m.no_carrinho?'✓ ':'')+m.nome_item,acao:true,botao:m.no_carrinho?'Retirar do carrinho':'Colocar no carrinho',feita:!!m.no_carrinho}));
  }
  const [r,m]=await Promise.all([cli.from('compromissos_familia').select('*').eq('familia_id',familia).eq('data_evento',dia),cli.from('suiri_agenda_feita').select('evento_id').eq('usuario_id',uid).eq('dia',dia)]);
  const marcados=new Set(check(m).map(x=>x.evento_id));
  return check(r).filter(e=>e.criado_por===uid||!(e.escopo==='pessoal'||e.eh_privado)).map(e=>({id:e.id,titulo:(marcados.has(e.id)?'✓ ':'')+(e.horario_inicio?.slice(0,5)||'Dia todo')+' · '+e.titulo,acao:true,botao:marcados.has(e.id)?'Reabrir':'Concluir',feita:marcados.has(e.id)}));
 }
 async function solicitar(n,tipo,id){
  const conta=chave();
  if(!['missoes','mercado','agenda'].includes(tipo)||!Number.isSafeInteger(n))return;
  estado={n,conta,resultado:null};
  const atual=()=>estado?.n===n&&chave()===conta&&dono();
  try{
   if(!atual())throw Error('Entre em seu perfil pessoal.');
   const itens=await listar(tipo);
   if(!atual())return;
   if(id!==null){
    const item=itens.find(x=>x.id===id&&x.acao);
    if(!item)throw Error('Item indisponível. Atualize a lista.');
    if(tipo==='missoes'){
     await window.carregarMissoesDoDia();
     if(!atual())return;
     await window.concluirMissaoDomestica(id);
    }else if(tipo==='mercado'){
     await window.atualizarItemMercado(id,'no_carrinho',!item.feita);
    }else{
     const uid=dono(),dia=S.today(),t=window.cliente.from('suiri_agenda_feita');
     const q=item.feita?t.delete().eq('usuario_id',uid).eq('dia',dia).eq('evento_id',id):t.insert({usuario_id:uid,dia,evento_id:id});
     check(await q.select('evento_id'));
     window.SuiriPainel?.atualizar();
    }
   }
   const novas=id===null?itens:await listar(tipo);
   if(atual())estado.resultado={itens:novas.slice(0,50).map(({id,titulo,acao,botao})=>({id,titulo:String(titulo||'').slice(0,300),acao:!!acao,botao}))};
  }catch(e){if(estado?.n===n&&chave()===conta)estado.resultado={erro:e.message||'Não foi possível carregar.'};}
 }
 function voltar(){
  const dialogs=[...document.querySelectorAll('dialog[open]')];
  if(dialogs.length){const d=dialogs.pop();const e=new Event('cancel',{cancelable:true});if(d.dispatchEvent(e)&&d.open)d.close();return true;}
  const modais=[...document.querySelectorAll('.modal-overlay:not(.oculto)')].filter(e=>e.getClientRects().length);
  if(modais.length){S.closeModal(modais.pop().id);return true;}
  if(location.hash&&location.hash!=='#inicio'&&!history.state?.screen){window.navegarParaTela('inicio',{replace:true});return true;}
  return false;
 }
 window.SuiriRotinaNativa={solicitar,resultado:n=>estado?.n===n&&estado.conta===chave()?estado.resultado:null,voltar};
})();
