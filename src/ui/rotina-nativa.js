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
 const chave=()=>JSON.stringify([dono(),window.familiaAtualId,window.perfilAtual?.papel,window.perfilAtual?.permissoes]);
 const pode=tipo=>{
  const tela=tipo==='agenda'?'calendario':tipo;
  const campo=tela==='financeiro'?'gastos':tela;
  return !!dono()&&!!window.familiaAtualId&&S.podeAbrirTela(tela)&&
   String(window.perfilAtual?.permissoes?.[campo]).toLowerCase()!=='false'&&
   (tela!=='calendario'||String(window.perfilAtual?.permissoes?.agenda).toLowerCase()!=='false');
 };
 const check=r=>{if(r.error)throw Error('Consulta indisponível');return r.data||[]};
 async function listar(tipo){
  const uid=dono(),familia=window.familiaAtualId,cli=window.cliente,dia=S.today();
  if(!uid||!familia||!cli||!pode(tipo))throw Error('Entre em seu perfil pessoal para utilizar esta função.');
  if(tipo==='missoes'){
   const rows=check(await cli.from('missoes').select('*').eq('familia_id',familia));
   return rows.map(window.normalizarMissaoColetivaSuiri).filter(m=>missaoVisivelNoPainelAdulto(m,uid)).filter(m=>{
    const coletiva=(m.escopo==='casa'||!m.escopo)&&!m.atribuido_a;
    return !m.concluidos_por_array?.includes(uid)&&!m.falhados_por_array?.includes(uid)&&(coletiva||!['concluida','falhou'].includes(m.status))&&!window.prazoMissaoVencido(m)&&!(m.data_limite>dia&&(!m.recorrencia_tipo||['nenhuma','unica'].includes(m.recorrencia_tipo)));
   }).map(m=>({id:m.id,titulo:m.titulo,acao:podeOperarMissaoSuiri(m),botao:'Confirmar missão'}));
  }
  if(tipo==='mercado'){
   const carregou=await window.carregarItensMercado();
   if(carregou===false)throw Error('Não foi possível carregar esta lista.');
   return (window.itensMercadoAtual||[]).map(m=>({id:m.id,titulo:(m.no_carrinho?'✓ ':'')+m.nome_item,acao:true,botao:m.no_carrinho?'Retirar do carrinho':'Colocar no carrinho',feita:!!m.no_carrinho}));
  }
  const [r,m]=await Promise.all([cli.from('compromissos_familia').select('id,titulo,data_evento,horario_inicio,criado_por,escopo,eh_privado').eq('familia_id',familia).eq('data_evento',dia),cli.from('suiri_agenda_feita').select('evento_id').eq('usuario_id',uid).eq('dia',dia)]);
  const marcados=new Set(check(m).map(x=>x.evento_id));
  return check(r).filter(e=>e.criado_por===uid||(!e.eh_privado&&e.escopo==='casa')).map(e=>({id:e.id,titulo:(marcados.has(e.id)?'✓ ':'')+(e.horario_inicio?.slice(0,5)||'Dia todo')+' · '+e.titulo,acao:true,botao:marcados.has(e.id)?'Reabrir':'Concluir',feita:marcados.has(e.id)}));
 }
 async function solicitar(n,tipo,id,feito,moderna=false){
  const conta=chave(),diaInicial=S.today();
  if(!['missoes','mercado','agenda'].includes(tipo)||!Number.isSafeInteger(n))return;
  estado={n,conta,tipo,resultado:null};
  const atual=()=>estado?.n===n&&chave()===conta&&pode(tipo)&&diaInicial===S.today();
  const confirmar=async()=>{
   if(!atual())throw Error('Perfil indisponível.');
   if(!moderna||(!navigator.onLine&&tipo==='mercado'))return;
   const dados=window.DadosSuiriIA;
   await dados.create(dados.key(),atual).auth(({missoes:'missions',mercado:'shopping',agenda:'agenda'})[tipo]);
  };
  try{
   if(!atual())throw Error('Entre em seu perfil pessoal.');
   await confirmar();
   const itens=await listar(tipo);
   if(!atual())return;
   if(id!==null){
    const item=itens.find(x=>x.id===id&&x.acao);
    if(!item||(moderna&&!!item.feita!==feito))throw Error('Item indisponível. Atualize a lista.');
    await confirmar();
    if(!atual())return;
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
   if(!atual())return;
   const novas=id===null?itens:await listar(tipo);
   await confirmar();
   if(atual())estado.resultado={total:novas.length,itens:novas.slice(0,moderna?120:50).map(({id,titulo,acao,botao,feita})=>({id,titulo:String(titulo||'').slice(0,300),acao:!!acao,botao,feita:!!feita}))};
  }catch(e){if(estado?.n===n&&chave()===conta)estado.resultado={erro:moderna?'Não foi possível confirmar os dados. Confira sua conexão e atualize a lista.':e.message||'Não foi possível carregar.'};}
 }
 function voltar(){
  const dialogs=[...document.querySelectorAll('dialog[open]')];
  if(dialogs.length){const d=dialogs.pop();const e=new Event('cancel',{cancelable:true});if(d.dispatchEvent(e)&&d.open)d.close();return true;}
  const modais=[...document.querySelectorAll('.modal-overlay:not(.oculto)')].filter(e=>e.getClientRects().length);
  if(modais.length){S.closeModal(modais.pop().id);return true;}
  if(location.hash&&location.hash!=='#inicio'&&!history.state?.screen){window.navegarParaTela('inicio',{replace:true});return true;}
  return false;
 }
 window.SuiriRotinaNativa={solicitar,resultado:n=>estado?.n===n&&estado.conta===chave()&&(estado.resultado?.erro||pode(estado.tipo))?estado.resultado:null,voltar};
 // Apenas o WebView do Android novo instala este canal na janela principal.
 const compat=navigator.userAgent.includes('SuiriRotinaCompat/1');
 const fila=new Map();
 const canal=compat?{postMessage(texto){
  const dado=JSON.parse(texto);
  fila.set(dado.type,dado);
  location.href='suiri-native://rotina-estado';
 }}:window.SuiriCompose;
 if(!canal?.postMessage||(!compat&&!navigator.userAgent.includes('SuiriCompose/1')))return;
 const nav=document.getElementById('barra-navegacao-principal');
 const rotas=['meuespaco','missoes','mercado','inicio','financeiro','calendario','familia'];
 const permitida=rota=>rotas.includes(rota)&&pode(rota);
 const emitir=data=>canal.postMessage(JSON.stringify(data));
 let anterior='',escopo='',sessao='',versao=0;
 const itensNav=()=>nav?[...nav.querySelectorAll('[data-tela]')].filter(b=>!b.hidden&&!b.classList.contains('oculto')&&permitida(b.dataset.tela)):[];
 function assumir(ativo){
  if(!nav)return;
  if(ativo){
   nav.style.setProperty('opacity','0','important');
   nav.style.setProperty('pointer-events','none','important');
   nav.setAttribute('inert','');
  }else if(nav.hasAttribute('inert')){
   nav.style.removeProperty('opacity');nav.style.removeProperty('pointer-events');nav.removeAttribute('inert');
  }
 }
 function sincronizar(forcar=false){
  const atual=window.DadosSuiriIA?.key()||'';
  if(atual!==escopo){
   estado=null;fila.clear();escopo=atual;sessao=atual?crypto.randomUUID():'';
   assumir(false);
  }
  const secoes=sessao?['missoes','mercado','agenda'].filter(pode):[];
  button.hidden=!secoes.length;
  const vista=nav&&getComputedStyle(nav);
  const mostrar=!compat&&sessao&&nav&&!nav.hidden&&!nav.classList.contains('oculto')&&vista.display!=='none'&&vista.visibility!=='hidden'&&
    !document.hidden&&!document.querySelector('dialog[open],.modal-overlay:not(.oculto):not([hidden])')&&
    !document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
  const botoes=mostrar?itensNav():[];
  const abas=botoes.map(b=>({id:b.dataset.tela,nome:b.querySelector('span')?.textContent.trim().slice(0,36)}));
  const ativa=botoes.find(b=>b.classList.contains('ativo'))?.dataset.tela||'';
  const msg=JSON.stringify({type:'shell',sessao,abas,ativa,secoes,tema:document.documentElement.dataset.paisagem,escuro:document.documentElement.dataset.theme==='dark'});
  if(!forcar&&anterior===msg)return;
  anterior=msg;
  if(!abas.length)assumir(false);
  try{canal.postMessage(msg);}catch{anterior='';assumir(false);}
 }
 canal.onmessage=e=>{
  try{
   const ack=JSON.parse(e.data);
   if(ack.sessao===sessao&&sessao&&escopo===window.DadosSuiriIA?.key())assumir(ack.ativa===true);
  }catch{assumir(false);}
 };
 const valido=s=>!!s&&s===sessao&&escopo===window.DadosSuiriIA?.key();
 const ponte=window.SuiriRotinaNativa;
 if(compat)ponte.retirar=()=>{
  const dados=[...fila.values()].filter(m=>m.sessao===sessao&&(!sessao||valido(sessao)));
  fila.clear();
  return dados;
 };
 ponte.sincronizar=()=>sincronizar(true);
 ponte.cancelar=n=>{if(estado?.n===n)estado=null;};
 ponte.ir=(s,rota)=>{
  if(valido(s)&&permitida(rota)&&itensNav().some(b=>b.dataset.tela===rota)&&!document.querySelector('dialog[open],.modal-overlay:not(.oculto):not([hidden])')){
   window.navegarParaTela(rota);
  }
  sincronizar(true);
 };
 ponte.pedir=async(s,n,tipo,id,feito)=>{
  if(!valido(s)||!pode(tipo)){sincronizar(true);return;}
  await solicitar(n,tipo,id,feito,true);
  if(!valido(s)||!pode(tipo)){sincronizar(true);return;}
  const resultado=ponte.resultado(n);
  if(resultado)emitir({type:'routine',sessao:s,n,tipo,resultado});
  ponte.cancelar(n);
 };
 const instalar=()=>{
  const status=document.getElementById('suiri-ai-status');
  if(status&&!document.getElementById('suiri-diagnostico-local')){
   const botao=document.createElement('button');
   botao.id='suiri-diagnostico-local';botao.type='button';botao.textContent='Diagnóstico do aparelho';
   botao.onclick=()=>{if(valido(sessao))location.href='suiri-native://diagnostico';};
   status.after(botao);
  }
  sincronizar(true);
 };
 const atualizar=()=>{
  if(versao)return;
  versao=requestAnimationFrame(()=>{versao=0;sincronizar();});
 };
 const observer=new MutationObserver(atualizar);
 if(nav)observer.observe(nav,{subtree:true,attributes:true,childList:true,characterData:true,attributeFilter:['class','hidden','aria-current']});
 for(const el of [document.body,document.documentElement,...document.querySelectorAll('.modal-overlay,dialog')]){
  observer.observe(el,{attributes:true,attributeFilter:['class','open','hidden','data-theme','data-paisagem']});
 }
 for(const name of ['focusin','focusout','visibilitychange','suiri:session-ready','suiri:scope-changed','toggle','close']){
  document.addEventListener(name,()=>sincronizar(),true);
 }
 window.addEventListener('pagehide',()=>{estado=null;fila.clear();assumir(false);anterior='';});
 window.addEventListener('pageshow',instalar);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',instalar,{once:true});
 else instalar();
})();
