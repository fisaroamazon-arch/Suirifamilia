/* Suíri · Medicamentos e tratamentos. Somente o titular adulto registra doses. */
(() => {
'use strict';
const A=window.SuiriMedicamentosAgenda, $=(q,el=document)=>el.querySelector(q);
if(!A)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=()=>crypto.randomUUID(), now=()=>new Date().toISOString();
const zone=A.fusoPadrao(), today=()=>A.local(Date.now(),zone).dia;
const datePT=s=>s?.split('-').reverse().join('/')||'';
const display=iso=>new Date(iso).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
const tr=key=>window.suiriTexto?.(key)??key;
const labels={ingerida:'Dose ingerida',nao_ingerida:'Não ingerida',sem_registro:'Sem confirmação',programada:'Programada'};
const tables={tratamentos:'medicamentos_tratamentos',registros:'medicamentos_registros',diario:'medicamentos_diario'};
const empty=()=>({tratamentos:[],registros:[],diario:[],fila:[]});
const context=()=>{const u=window.usuarioAtual,p=window.perfilAtual;
  return u?.id&&p?.id===u.id&&!p.eh_kids&&!['dependente','kids'].includes(p.papel)&&p.familia_id?{u:u.id,lar:p.familia_id}:null;};
const key=u=>'suiri:v7:member:'+u+':medicamentos-v1';
function cached(u){try{return JSON.parse(localStorage.getItem(key(u))||'null');}catch{return null;}}
let owner='',lar='',data=empty(),shared=[],nudges=[],busy=null,modal,view='hoje',period=30,filter='',historyLimit=120,status='',lastSync=0,sessionVersion=0;
let targetDose=null,targetTreatment='',calendarDay='',previousFocus;
function priv(){return !!context()&&context().u===owner&&context().lar===lar;}
function save(){
  if(!priv())throw new Error('Perfil alterado. Abra novamente no seu perfil.');
  try{localStorage.setItem(key(owner),JSON.stringify(data));}
  catch{throw new Error('Não há espaço local para salvar. Libere armazenamento antes de registrar uma dose.');}
}
function show(s,type='info'){status=s;window.mostrarToast?.(s,type);if(modal?.open)renderStatus();}
function renderStatus(){const e=$('[data-med-status]',modal);if(e)e.textContent=(data.fila.length?data.fila.length+' alteração(ões) aguardando sincronização. ':'')+status;}
const current=t=>t.dados.revisoes.at(-1);
const active=t=>!t.dados.encerrado_em&&(!current(t).agenda.fim||current(t).agenda.fim>=A.local(Date.now(),current(t).agenda.fuso).dia);
const ownId=()=>context()?.u;
function ctxMatch(c){return priv()&&owner===c.u&&lar===c.lar&&sessionVersion===c.v;}
function nativeSync(){
  if(navigator.userAgent.includes('SuiriFamiliaMedicamentos/1')){
    // O nativo consulta apenas a agenda futura já calculada e sem dados de saúde.
    if(window.SuiriAndroid)window.SuiriAndroid('sync-medicamentos');
    else location.href='suiri-native://sync-medicamentos';
  }
}
function sessao(){
  const c=context(), u=c?.u||'', l=c?.lar||'';
  if(u!==owner||l!==lar){
    sessionVersion++; owner=u;lar=l;data=u?(cached(u)||empty()):empty();shared=[];nudges=[];busy=null;lastSync=0;status='';close();
    updateShortcut(); nativeSync();
  }
  if(!u)return;
  if(navigator.onLine&&Date.now()-lastSync>30000)void sync();
}
function close(){
  if(!modal)return;
  if(modal.open)modal.close();
  modal.replaceChildren();
  delete window.SuiriPdfAndroid;
  if(previousFocus?.isConnected)previousFocus.focus();
  previousFocus=null;targetDose=null;targetTreatment='';
}
function dosesNoPainel(){
 const box=document.getElementById('doses-painel'), feitas=document.getElementById('doses-feitas');
 if(!box||!feitas)return;
 const lista=priv()?allDoses(today(),today()):[],logs=A.ultimos(data.registros);
 const anteriores=new Map([...box.children,...feitas.children].map(el=>[el.dataset.chave,el]));
 const ativos=new Set();
 for(const d of lista){
  const estado=A.estado(d,logs), encerrada=['ingerida','nao_ingerida'].includes(estado);
  const destino=encerrada?feitas:box, chave=owner+'|'+d.tratamento+'|'+d.chave;
  ativos.add(chave);
  const anterior=anteriores.get(chave);
  if(anterior?.dataset.status===estado)continue;
  const linha=document.createElement('details');
  linha.className='dia-item';linha.style.order=Number(d.hora.replace(':',''));linha.dataset.chave=chave;linha.dataset.status=estado;
  linha.innerHTML='<summary><time>'+esc(d.hora)+'</time><span><b>'+esc(d.nome)+'</b><small>'+esc(d.dose||'Dose prescrita')+(d.agenda.fuso!==zone?' · '+esc(d.agenda.fuso):'')+'</small></span><small>'+esc(tr(encerrada?(estado==='ingerida'?'Tomei':'Não tomei'):'Marcar'))+'</small></summary>'+
    '<div class="med-dose-actions"><button type="button" data-painel-dose="ingerida">'+esc(tr('Tomei'))+'</button><button type="button" data-painel-dose="nao_ingerida">'+esc(tr('Não tomei'))+'</button></div>';
  for(const b of linha.querySelectorAll('[data-painel-dose]')){
   b.disabled=estado===b.dataset.painelDose;
   b.onclick=()=>{
    if(!priv()||!b.isConnected||d.dia!==today()){dosesNoPainel();return}
    registrarDose(d,b.dataset.painelDose,true);
   };
  }
  anterior?.remove();destino.append(linha);
 }
 for(const [chave,el] of anteriores)if(!ativos.has(chave))el.remove();
 for(const grupo of [box,feitas])grupo.hidden=!grupo.childElementCount;
 window.SuiriRotina?.contar?.();
}
function updateShortcut(){
  dosesNoPainel();
  const c=priv(), activeCount=c?data.tratamentos.filter(active).length:0;
  for(const e of document.querySelectorAll('[data-med-open]')){
    e.hidden=!c||(e.dataset.medOpen==='hoje'&&!activeCount);
    if(e.dataset.medOpen==='anticoncepcional'){
      const ts=data.tratamentos.filter(t=>active(t)&&t.dados.tipo==='anticoncepcional'),next=ts.flatMap(t=>{try{return A.doses(t,today(),A.addDays(today(),90));}catch{return [];}}).filter(d=>d.ms>=Date.now()).sort((a,b)=>a.ms-b.ms)[0];
      e.querySelector('small').textContent=next?'Próximo horário: '+datePT(next.dia)+' · '+next.hora:ts.length?'Controle ativo · agenda prescrita':'Sem tratamento cadastrado';
    }
    if(e.dataset.medOpen==='hoje'){const list=allDoses(today(),today()), logs=A.ultimos(data.registros), done=list.filter(d=>A.estado(d,logs)==='ingerida').length;
      e.querySelector('small').textContent=list.length?done+' de '+list.length+' doses ingeridas hoje':activeCount+' tratamento(s) ativo(s)';}
  }
}
function allDoses(de,ate){
  const out=[];
  for(let start=de;start<=ate;){const last=A.addDays(start,365),end=last<ate?last:ate;
    for(const t of data.tratamentos)try{out.push(...A.doses(t,start,end));}catch{}
    start=A.addDays(end,1);
  }
  return out.sort((a,b)=>a.ms-b.ms);
}
function allHistory(de,ate){
  const list=allDoses(de,ate), known=new Set(list.map(d=>d.tratamento+'|'+d.chave));
  // Registros avulsos e confirmações antigas nunca desaparecem quando a agenda muda.
  for(const r of A.ultimos(data.registros).values()){
    if(known.has(r.tratamento_id+'|'+r.chave))continue;
    const t=data.tratamentos.find(t=>t.id===r.tratamento_id);if(!t)continue;
    const rev=t.dados.revisoes.find(v=>r.chave.startsWith(v.id+':'))||current(t), ms=Date.parse(r.previsto_em), l=A.local(ms,rev.agenda.fuso);
    if(l.dia>=de&&l.dia<=ate)list.push({...l,ms,iso:new Date(ms).toISOString(),tratamento:t.id,chave:r.chave,nome:rev.nome,dose:rev.dose,quantidade:rev.quantidade,agenda:rev.agenda,avulsa:true});
  }
  return list.sort((a,b)=>a.ms-b.ms);
}
function queue(table,row,expected=null){
  if(!priv())throw new Error('Acesse o seu perfil adulto.');
  const before=JSON.stringify(data);
  if(table==='tratamentos'){data.tratamentos=data.tratamentos.filter(t=>t.id!==row.id);data.tratamentos.push(row);}
  else data[table].push(row);
  data.fila.push({table,row,expected});
  try{save();}catch(e){data=JSON.parse(before);throw e;}
  updateShortcut();nativeSync();if(navigator.onLine)void sync();
}
async function push(cli,op){
  const {table,row,expected}=op, t=cli.from(tables[table]);
  if(table!=='tratamentos'){
    const r=await t.upsert(row,{onConflict:'id',ignoreDuplicates:true});if(r.error)throw r.error;return true;
  }
  const existing=await cli.from(tables[table]).select('id,versao,ultima_operacao').eq('id',row.id).maybeSingle();
  if(existing.error)throw existing.error;
  if(existing.data?.ultima_operacao===row.ultima_operacao)return true;
  if(expected===null){
    if(existing.data)throw new Error('Conflito no cadastro. Abra o aplicativo em outro dispositivo para conferir.');
    const result=await t.insert(row);if(result.error)throw result.error;return true;
  }
  if(existing.data?.versao!==expected)throw new Error('O tratamento foi alterado em outro dispositivo. A edição local foi preservada, mas não sobrescreverá o outro registro.');
  const result=await t.update(row).eq('id',row.id).eq('versao',expected).select('id').maybeSingle();
  if(result.error)throw result.error;
  if(!result.data)throw new Error('Conflito de sincronização. A alteração local foi preservada.');
  return true;
}
async function fetchRows(cli,table,u){
  const rows=[];for(let start=0;;start+=500){
    const result=await cli.from(tables[table]).select('*').eq('usuario_id',u).order('id').range(start,start+499);
    if(result.error)throw result.error;rows.push(...result.data);if(result.data.length<500)return rows;
  }
}
async function sync(){
 if(!priv()||!navigator.onLine||!window.cliente||busy)return busy;
 const c={u:owner,lar,v:sessionVersion}, cli=window.cliente;
 const task=(async()=>{
   try{
    while(ctxMatch(c)&&data.fila.length){
      const op=data.fila[0]; await push(cli,op);
      if(!ctxMatch(c))return;
      // Remove só a operação enviada; novos registros continuam na fila.
      data.fila.shift();save();
    }
    if(!ctxMatch(c))return;
    const [tratamentos,registros,diario]=await Promise.all(Object.keys(tables).map(t=>fetchRows(cli,t,c.u)));
    if(!ctxMatch(c)||data.fila.length)return;
    data={tratamentos,registros,diario,fila:[]};save();lastSync=Date.now();status='';
    const notices=await cli.from('medicamentos_lembretes').select('id,autor,criado_em').eq('destino',c.u).is('lido_em',null).order('criado_em',{ascending:false}).limit(20);
    if(!ctxMatch(c))return;
    if(!notices.error)nudges=notices.data||[];
    updateShortcut();nativeSync();if(modal?.open&&['hoje','tratamentos','historico','diario'].includes(view))render();
   }catch(e){if(ctxMatch(c)){status='Sincronização indisponível. '+(e instanceof Error?e.message:'Confirme a conexão e a atualização do servidor.');renderStatus();}}
 })();
 busy=task;try{await task;}finally{if(busy===task)busy=null;}
}
function shell(title,body,back=false){
 if(!priv()){close();return;}
 if(!modal){modal=document.createElement('dialog');modal.id='medicamentos-dialog';modal.className='med-dialog';document.body.append(modal);
  modal.addEventListener('cancel',e=>{e.preventDefault();close();});
  modal.addEventListener('click',e=>{if(e.target===modal)close();});
 }
 modal.innerHTML='<header class="med-head">'+(back?'<button type="button" data-act="back" aria-label="Voltar">‹</button>':'<span aria-hidden="true">💊</span>')+'<h2>'+esc(tr(title))+'</h2><button type="button" data-act="close" aria-label="Fechar">×</button></header><p class="med-sync" role="status" data-med-status></p><div class="med-body"><p class="suiri-hint">Organizador de horários e registros. Não substitui orientação médica. Não altere doses ou tratamentos com base no aplicativo; consulte um profissional de saúde.</p>'+body+'</div>';
 if(!modal.open){previousFocus=document.activeElement;modal.showModal();}
 modal.querySelector('[data-act="close"]').onclick=close;
 modal.querySelector('[data-act="back"]')?.addEventListener('click',()=>go('tratamentos'));
 renderStatus();
}
function tabs(){
 return '<nav class="med-tabs" aria-label="Medicamentos">'+[['hoje','Hoje'],['tratamentos','Tratamentos'],['historico','Histórico'],['diario','Diário']].map(([v,l])=>'<button type="button" data-view="'+v+'" aria-pressed="'+(view===v)+'">'+tr(l)+'</button>').join('')+'</nav>';
}
function button(l,action,cls=''){return '<button type="button" class="'+cls+'" data-act="'+action+'">'+tr(l)+'</button>';}
function go(v){if(!priv())return;view=v;targetDose=null;render();}
function doseCard(d,logs){
 const st=A.estado(d,logs), reg=logs.get(d.tratamento+'|'+d.chave);
 const actions='<div class="med-dose-actions"><button type="button" class="med-taken" data-act="dose-taken">'+tr('Tomei')+'</button><button type="button" class="med-not-taken" data-act="dose-not-taken">'+tr('Não tomei')+'</button></div>';
 return '<article class="med-dose" data-status="'+st+'"><div><strong>'+esc(d.nome)+'</strong><small>'+esc(d.hora)+' · '+esc(d.dose||'Dose prescrita')+(d.agenda.fuso!==zone?' · '+esc(d.agenda.fuso):'')+'</small><span class="med-state">'+tr(labels[st])+(reg?.ingerido_em?' às '+esc(A.local(Date.parse(reg.ingerido_em),d.agenda.fuso).hora):'')+'</span></div>'+actions+'</article>';
}
function wireDoses(list){
 modal.querySelectorAll('.med-dose').forEach((card,i)=>{
  const d=list[i];if(!d)return;
  card.querySelector('[data-act="dose-taken"]')?.addEventListener('click',()=>registrarDose(d,'ingerida'));
  card.querySelector('[data-act="dose-not-taken"]')?.addEventListener('click',()=>registrarDose(d,'nao_ingerida'));
 });
}
function registrarDose(d,st,painel=false){
 if(!priv())return;

 try{
  const n=now();
  queue('registros',{id:id(),usuario_id:owner,tratamento_id:d.tratamento,chave:d.chave,previsto_em:d.iso,ingerido_em:st==='ingerida'?n:null,estado:st,alterado_em:n});
  show(st==='ingerida'?'Dose registrada como tomada.':'Dose registrada como não tomada.');
  if(!painel)render();refreshCalendar();
 }catch(e){show(e.message,'erro');}
}
function render(){
 if(!priv()){close();return;}
 if(view==='hoje'){
  const lista=allHistory(today(),today()), logs=A.ultimos(data.registros), taken=lista.filter(d=>A.estado(d,logs)==='ingerida').length;
  const delayed=allHistory(A.addDays(today(),-7),A.addDays(today(),-1)).filter(d=>A.estado(d,logs)==='sem_registro');
  shell('Meus medicamentos',tabs()+nudges.map((n,i)=>'<article class="med-treatment"><div><strong>Lembrete de cuidado de um familiar</strong><small>'+esc(display(n.criado_em))+'</small></div>'+button('Dispensar','nudge','med-edit')+'</article>').join('')+'<section class="med-summary"><strong>'+taken+' de '+lista.length+'</strong><small>'+tr('Doses confirmadas hoje')+'</small><progress max="'+Math.max(1,lista.length)+'" value="'+taken+'"></progress></section>'+
   (lista.length?lista.map(d=>doseCard(d,logs)).join(''):'<p class="med-empty">'+tr('Nenhuma dose programada para hoje.')+'</p>')+
   (delayed.length?'<details class="med-late"><summary>'+delayed.length+' doses anteriores sem confirmação</summary>'+delayed.map(d=>'<p class="med-date">'+datePT(d.dia)+'</p>'+doseCard(d,logs)).join('')+'</details>':'')+
   button('+ Adicionar medicamento','add','med-primary')+button('Registrar dose avulsa','prn'));
  wireDoses([...lista,...delayed]);
  modal.querySelectorAll('[data-act="nudge"]').forEach((b,i)=>b.onclick=async()=>{const n=nudges[i];if(!priv()||!navigator.onLine)return show('Conecte-se para dispensar o lembrete.');
   b.disabled=true;const r=await window.cliente.from('medicamentos_lembretes').update({lido_em:now()}).eq('id',n.id).eq('destino',owner);
   if(!r.error&&priv()){nudges=nudges.filter(x=>x.id!==n.id);render();}else{b.disabled=false;show('Não foi possível dispensar.','erro');}
  }); $('[data-act="prn"]',modal).onclick=manual;
 }else if(view==='tratamentos'){
  const ordered=[...data.tratamentos].sort((a,b)=>Number(active(b))-Number(active(a)));
  shell('Medicamentos e tratamentos',tabs()+button('+ Adicionar medicamento','add','med-primary')+
   (ordered.length?ordered.map(t=>{
    const r=current(t), d=t.dados, quantidade=estoque(t), days=Math.max(0,Math.floor(((d.encerrado_em?Date.parse(d.encerrado_em):Date.now())-Date.parse(d.revisoes[0].agenda.inicio+'T00:00:00'))/86400000)+1);
    return '<article class="med-treatment"><div><strong>'+esc(r.nome)+'</strong><small>'+esc(r.dose||'Dose conforme prescrição')+' · '+(active(t)?'Ativo':'Encerrado')+'</small><small>Início: '+datePT(d.revisoes[0].agenda.inicio)+' · '+days+' dia(s) desde o início do tratamento</small>'+(quantidade!==null?'<small class="'+(quantidade<=Number(d.estoque_minimo||0)?'med-warning':'')+'">'+tr('Estoque estimado')+': '+quantidade+' '+tr('unidade(s)')+'</small>':'')+(d.renovacao?'<small>Renovar receita: '+datePT(d.renovacao)+'</small>':'')+(t.compartilhar_lar===lar?'<small>• Lembrete familiar autorizado</small>':'')+'</div>'+button('Editar','treat','med-edit')+'</article>';
   }).join(''):'<p class="med-empty">Cadastre seu primeiro tratamento. As informações são privadas por padrão.</p>'));
  modal.querySelectorAll('[data-act="treat"]').forEach((el,i)=>el.onclick=()=>form(ordered[i]));
 }else if(view==='historico'){
  const logs=A.ultimos(data.registros), starts=data.tratamentos.filter(t=>!filter||t.id===filter).flatMap(t=>t.dados.revisoes.map(r=>r.agenda.inicio)).sort();
  const de=period?A.addDays(today(),-(period-1)):(starts[0]||today()), all=allHistory(de,today()).filter(d=>!filter||d.tratamento===filter);
  const count=st=>all.filter(d=>A.estado(d,logs)===st).length;
  const full=[...all].reverse(),list=full.slice(0,historyLimit);
  shell('Histórico de tratamentos',tabs()+'<div class="med-grid"><label>Período<select data-period>'+[7,30,90,365,0].map(n=>'<option value="'+n+'" '+(n===period?'selected':'')+'>'+(n?n+' dias':'Todo o tratamento')+'</option>').join('')+'</select></label><label>Medicamento<select data-filter><option value="">Todos</option>'+data.tratamentos.map(t=>'<option value="'+t.id+'" '+(filter===t.id?'selected':'')+'>'+esc(current(t).nome)+'</option>').join('')+'</select></label></div>'+
   '<div class="med-stats">'+['ingerida','nao_ingerida','sem_registro'].map(st=>'<div data-status="'+st+'"><b>'+count(st)+'</b><small>'+tr(labels[st])+'</small></div>').join('')+'</div>'+
   '<div class="med-bars" aria-label="Doses por semana">'+weekly(all,logs,de).map(w=>'<div><small>'+datePT(w.dia).slice(0,5)+'</small><progress max="'+Math.max(w.total,1)+'" value="'+w.taken+'"></progress><small>'+w.taken+'/'+w.total+'</small></div>').join('')+'</div>'+
   button('Gerar relatório PDF','pdf','med-primary')+'<details open><summary>Registros do período ('+full.length+')</summary>'+list.map(d=>'<p class="med-date">'+datePT(d.dia)+'</p>'+doseCard(d,logs)).join('')+(full.length>list.length?button('Mostrar mais','more-history'):'')+'</details>');
  $('[data-period]',modal).onchange=e=>{period=+e.target.value;historyLimit=120;render();};$('[data-filter]',modal).onchange=e=>{filter=e.target.value;historyLimit=120;render()};
  wireDoses(list);$('[data-act="pdf"]',modal).onclick=()=>report(full);$('[data-act="more-history"]',modal)?.addEventListener('click',()=>{historyLimit+=120;render();});
 }else if(view==='diario'){
  const list=[...data.diario].sort((a,b)=>Date.parse(b.registrado_em)-Date.parse(a.registrado_em));
  shell('Diário de tratamento',tabs()+button('+ Registrar como me sinto','note','med-primary')+(list.length?list.map(r=>'<article class="med-treatment"><div><strong>'+esc(current(data.tratamentos.find(t=>t.id===r.tratamento_id)||{dados:{revisoes:[{nome:'Tratamento'}]}}).nome)+'</strong><small>'+esc(display(r.registrado_em))+' · '+(r.bem_estar?['','😞','🙁','😐','🙂','😄'][r.bem_estar]:'Sem avaliação')+'</small><p>'+esc(r.sintomas)+'</p><p>'+esc(r.observacao)+'</p></div></article>').join(''):'<p>Nenhum registro. Escreva como se sente, sem atribuir necessariamente a causa ao medicamento.</p>'));
  $('[data-act="note"]',modal).onclick=note;
 }
 modal.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>go(el.dataset.view));
 $('[data-act="add"]',modal)?.addEventListener('click',()=>form(null));
}
function weekly(list,logs,de){
 const m=new Map();for(const d of list){if(d.ms>Date.now())continue;const delta=Math.round((Date.parse(d.dia)-Date.parse(de))/86400000),dia=A.addDays(de,Math.floor(delta/7)*7);
  const w=m.get(dia)||{dia,total:0,taken:0};w.total++;if(A.estado(d,logs)==='ingerida')w.taken++;m.set(dia,w);}
 return [...m.values()].sort((a,b)=>a.dia.localeCompare(b.dia)).slice(-13);
}
function estoque(t){
 const d=t.dados;if(d.estoque===null||d.estoque===undefined)return null;
 const after=Date.parse(d.estoque_em||0);let consumed=0;
 for(const r of A.ultimos(data.registros).values())if(r.tratamento_id===t.id&&r.estado==='ingerida'&&Date.parse(r.ingerido_em)>after){
  const rev=t.dados.revisoes.find(v=>r.chave.startsWith(v.id+':'))||current(t);consumed+=Number(rev.quantidade||1);
 }
 return Math.max(0,Math.round((d.estoque-consumed)*100)/100);
}
function field(label,name,value='',type='text',extra=''){
 return '<label>'+tr(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
}
function form(t,kind="geral"){
 view='form';targetTreatment=t?.id||'';
 let r=t?current(t):{nome:'',dose:'',quantidade:1,agenda:{inicio:today(),fim:'',modo:'fixos',horarios:['08:00'],intervalo:8,dias:2,semanal:[],dia_mes:1,uso:0,pausa:0,fuso:zone}}, d=t?.dados||{},a=r.agenda;
 shell(t?'Editar tratamento':'Novo tratamento','<form data-med-form>'+
 field('Nome do medicamento','nome',r.nome,'text','required maxlength="120"')+field('Dose / apresentação conforme prescrição','dose',r.dose,'text','maxlength="120" placeholder="Ex.: 1 comprimido"')+
 '<label>Tipo<select name="tipo"><option value="geral">Medicamento / tratamento</option><option value="anticoncepcional" '+((d.tipo||kind)==='anticoncepcional'?'selected':'')+'>Anticoncepcional</option></select></label>'+
 '<div data-contraceptivo><label>Tipo de anticoncepcional<select name="subtipo">'+[['','Prefiro não informar'],['oral','Comprimido / cartela'],['injetavel','Injetável'],['adesivo','Adesivo'],['anel','Anel'],['outro','Outro método']].map(([v,l])=>'<option value="'+v+'" '+(d.subtipo===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><p class="med-help">Programe apenas as datas indicadas na sua prescrição. O ciclo menstrual não determina a agenda automaticamente.</p></div>'+
 '<div class="med-grid">'+field('Início da programação','inicio',a.inicio,'date','required min="1900-01-01" max="2100-12-31"')+field('Fim (vazio = contínuo)','fim',a.fim||'','date','min="1900-01-01" max="2100-12-31"')+'</div>'+
 '<label>Frequência<select name="modo">'+[['fixos','Diariamente, horários fixos'],['intervalo','A cada X horas'],['dias','A cada X dias'],['semanal','Dias da semana'],['mensal','Mensalmente'],['ciclo','Ciclo de uso e pausa'],['necessario','Quando necessário (manual)']].map(([v,l])=>'<option value="'+v+'" '+(a.modo===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
 '<div data-times><label>Horários da prescrição</label><div data-time-list>'+a.horarios.map(h=>timeRow(h)).join('')+'</div>'+button('+ Outro horário','more-time')+'</div>'+
 '<div data-mode="intervalo">'+field('Intervalo em horas','intervalo',a.intervalo||8,'number','min="1" max="168" step="1"')+'</div>'+
 '<div data-mode="dias">'+field('Intervalo em dias','dias',a.dias||2,'number','min="1" max="365" step="1"')+'</div>'+
 '<div data-mode="semanal" class="med-week">'+['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((n,i)=>'<label><input type="checkbox" name="semana" value="'+i+'" '+(a.semanal?.includes(i)?'checked':'')+'>'+n+'</label>').join('')+'</div>'+
 '<div data-mode="mensal">'+field('Dia do mês','dia_mes',a.dia_mes||1,'number','min="1" max="31"')+'<small>Meses sem este dia não terão dose programada.</small></div>'+
 '<div data-mode="ciclo" class="med-grid">'+field('Dias de uso','uso',a.uso||'','number','min="1" max="365"')+field('Dias de pausa','pausa',a.pausa||0,'number','min="0" max="365"')+'</div>'+
 '<p class="med-help">Siga a prescrição. O app apenas organiza os horários; não recomenda doses, compensações nem início ou pausa de anticoncepcionais.</p><div class="med-preview" data-preview aria-live="polite"></div>'+
 '<details><summary>Informações opcionais</summary>'+field('Motivo do tratamento','motivo',d.motivo,'text','maxlength="250"')+field('Médico / profissional','medico',d.medico,'text','maxlength="120"')+'<label>Orientações prescritas<textarea name="orientacoes" maxlength="1500">'+esc(d.orientacoes||'')+'</textarea></label>'+
 '<div class="med-grid">'+field('Unidades por dose','quantidade',r.quantidade||1,'number','min="0.01" max="1000" step="0.01"')+field('Estoque atual (opcional)','estoque',estoque(t||{dados:{}})??'','number','min="0" max="100000" step="0.01"')+field('Avisar quando restarem','estoque_minimo',d.estoque_minimo??5,'number','min="0" max="100000" step="1"')+field('Renovar receita em','renovacao',d.renovacao||'','date')+'</div></details>'+
 '<details open><summary>Lembretes e privacidade</summary><label class="med-check"><input name="notificar" type="checkbox" '+(d.notificar!==false?'checked':'')+'> Ativar lembrete de horário</label><label class="med-check"><input name="repetir" type="checkbox" '+(d.repetir?'checked':'')+'> Repetir após 30 minutos, se não confirmado</label><label class="med-check"><input name="compartilhar" type="checkbox" '+(t?.compartilhar_lar===lar?'checked':'')+'> Mostrar lembretes no calendário do lar</label><label class="med-check"><input name="compartilhar_nome" type="checkbox" '+(t?.compartilhar_lar===lar&&t.compartilhar_nome?'checked':'')+'> Permitir que familiares vejam o nome do medicamento</label><small>Somente adultos do seu lar. O histórico, doses e observações nunca são compartilhados. As notificações no aparelho são discretas. Reabra o app após reiniciar o celular para reativar os lembretes. O Android pode atrasar os alertas. Confira sua prescrição e mantenha outro lembrete para horários críticos. Abra o app regularmente para renovar a agenda de até 90 dias.</small>'+button('Configurar notificações no aparelho','permissoes')+'</details>'+
 '<button type="submit" class="med-primary">Salvar tratamento</button>'+(t&&active(t)?button('Encerrar tratamento','end','med-danger'):'')+'</form>',true);
 const f=$('[data-med-form]',modal), get=()=>new FormData(f);
 $('[data-act="permissoes"]',f).onclick=()=>{
   if(navigator.userAgent.includes('SuiriFamiliaMedicamentos/1'))location.href='suiri-native://medicamentos-permissoes';
   else if(navigator.userAgent.includes('SuiriFamiliaAndroid/1'))show('Atualize o APK para alarmes locais com o aplicativo fechado.');
   else show('No navegador, consulte os lembretes na agenda. Alarmes com o app fechado exigem o aplicativo Android atualizado.');
 };
 function config(){
  const v=get(),mode=v.get('modo'),horarios=[...f.querySelectorAll('[name="hora"]')].map(x=>x.value);
  return {inicio:v.get('inicio'),fim:v.get('fim')||null,modo:mode,horarios:mode==='necessario'?[]:mode==='intervalo'?horarios.slice(0,1):horarios,intervalo:+v.get('intervalo'),dias:+v.get('dias'),semanal:v.getAll('semana').map(Number),dia_mes:+v.get('dia_mes'),uso:+v.get('uso'),pausa:+v.get('pausa'),fuso:a.fuso||zone};
 }
 function preview(){
  const mode=f.elements.modo.value;
  $('[data-contraceptivo]',f).hidden=f.elements.tipo.value!=='anticoncepcional';
  f.querySelectorAll('[data-mode]').forEach(el=>{el.hidden=el.dataset.mode!==mode;el.querySelectorAll('input').forEach(i=>i.disabled=el.hidden);});
  $('[data-times]',f).hidden=mode==='necessario';$('[data-act="more-time"]',f).hidden=mode==='intervalo';
  f.querySelectorAll('[data-time-row]').forEach((row,i)=>{row.hidden=mode==='intervalo'&&i>0;row.querySelector('input').disabled=mode==='necessario'||row.hidden;});
  f.elements.compartilhar_nome.disabled=!f.elements.compartilhar.checked;if(f.elements.compartilhar_nome.disabled)f.elements.compartilhar_nome.checked=false;
  const out=$('[data-preview]',f);
  try{const plan=A.validar(config()), start=plan.inicio>today()?plan.inicio:today(), list=A.gerar(plan,start,A.addDays(start,Math.min(365,Math.max(31,plan.dias||0,(plan.uso||0)+(plan.pausa||0))))).slice(0,6);
    out.innerHTML='<strong>Próximos horários programados</strong>'+ (list.length?list.map(x=>'<span>'+datePT(x.dia)+' · '+x.hora+'</span>').join(''):'<span>Nenhum horário automático neste período.</span>')+'<small>Fuso: '+esc(plan.fuso)+'</small>';
  }catch(e){out.textContent=e.message;}
 }
 function timeRow(h){return '<div data-time-row class="med-time"><input aria-label="Horário" name="hora" type="time" value="'+esc(h)+'"><button type="button" data-remove-time aria-label="Remover horário">×</button></div>';}
 f.onclick=e=>{if(e.target.closest('[data-remove-time]')){if(f.querySelectorAll('[data-time-row]').length>1)e.target.closest('[data-time-row]').remove();preview();}};
 $('[data-act="more-time"]',f).onclick=()=>{if(f.querySelectorAll('[data-time-row]').length<24){$('[data-time-list]',f).insertAdjacentHTML('beforeend',timeRow(''));preview();}};
 f.oninput=preview;f.onchange=preview;preview();
 f.onsubmit=e=>{e.preventDefault();try{
  if(!priv())throw new Error('Perfil alterado.');
  const v=get(),plan=A.validar(config()),nome=v.get('nome').trim(),dose=v.get('dose').trim(),qty=+v.get('quantidade');
  if(!nome||!Number.isFinite(qty)||qty<=0)throw new Error('Confira nome e quantidade.');
  const n=now(), rev={id:id(),desde:t?n:new Date(A.instant(plan.inicio,'00:00',plan.fuso)).toISOString(),nome,dose,quantidade:qty,agenda:plan};
  const changed=!t||JSON.stringify({...r,id:null,desde:null})!==JSON.stringify({...rev,id:null,desde:null});
  const stock=v.get('estoque')===''?null:+v.get('estoque'), beforeStock=t?estoque(t):null;
  const dados={...d,tipo:v.get('tipo'),subtipo:v.get('tipo')==='anticoncepcional'?v.get('subtipo'):'',motivo:v.get('motivo'),medico:v.get('medico'),orientacoes:v.get('orientacoes'),notificar:v.has('notificar'),repetir:v.has('repetir'),estoque:stock===beforeStock?d.estoque??null:stock,estoque_em:stock===beforeStock?d.estoque_em||n:n,estoque_minimo:+v.get('estoque_minimo'),renovacao:v.get('renovacao')||null,revisoes:changed?[...(d.revisoes||[]),rev]:d.revisoes};
  const row={id:t?.id||id(),usuario_id:owner,dados,compartilhar_lar:v.has('compartilhar')?lar:null,compartilhar_nome:v.has('compartilhar')&&v.has('compartilhar_nome'),versao:(t?.versao||0)+1,ultima_operacao:id(),criado_em:t?.criado_em||n};
  queue('tratamentos',row,t?.versao??null);show('Tratamento salvo.');go('tratamentos');refreshCalendar();
 }catch(err){show(err.message,'erro');}};
 $('[data-act="end"]',f)?.addEventListener('click',()=>{
  shell('Encerrar tratamento','<p>Os próximos lembretes serão removidos. Seu histórico será preservado.</p>'+button('Encerrar','confirm-end','med-danger')+button('Cancelar','cancel-end'),true);
  $('[data-act="cancel-end"]',modal).onclick=()=>form(t);
  $('[data-act="confirm-end"]',modal).onclick=()=>{if(!priv())return;try{queue('tratamentos',{...t,dados:{...d,encerrado_em:now()},compartilhar_lar:null,compartilhar_nome:false,versao:t.versao+1,ultima_operacao:id()},t.versao);go('tratamentos');refreshCalendar();}catch(e){show(e.message,'erro');}};
 });
}
function editDose(d){
 if(!priv())return;
 view='dose';targetDose=d;
 const rec=A.ultimos(data.registros).get(d.tratamento+'|'+d.chave), taken=rec?.ingerido_em?A.local(Date.parse(rec.ingerido_em),zone):A.local(Date.now(),zone);
 const corrections=data.registros.filter(x=>x.tratamento_id===d.tratamento&&x.chave===d.chave).sort((a,b)=>Date.parse(b.alterado_em)-Date.parse(a.alterado_em));
 shell('Registrar dose','<div class="med-summary"><strong>'+esc(d.nome)+'</strong><small>Programado: '+datePT(d.dia)+' às '+esc(d.hora)+' · '+esc(d.dose)+'</small></div><p>Registre o que realmente aconteceu. Não use este botão como orientação para tomar uma dose atrasada.</p><form data-dose-form>'+
 '<label>Data e horário em que tomou (se ingerida)<input name="quando" type="datetime-local" value="'+taken.dia+'T'+taken.hora+'"></label>'+
 '<div class="med-grid">'+button('Dose ingerida','ingerida','med-success')+button('Não ingerida','nao_ingerida','med-danger')+'</div>'+'</form>'+
 (corrections.length?'<details><summary>Histórico de edições</summary>'+corrections.map(x=>'<p>'+esc(display(x.alterado_em))+' · '+labels[x.estado]+'</p>').join('')+'</details>':'')+
 '<p class="med-help">Em caso de dúvida sobre dose esquecida, consulte a prescrição ou seu médico/farmacêutico.</p>',true);
 const f=$('[data-dose-form]',modal);
 for(const st of ['ingerida','nao_ingerida'])$('[data-act="'+st+'"]',f).onclick=()=>{
  try{const when=st==='ingerida'?new Date(f.elements.quando.value):null;
   if(when&&(!Number.isFinite(when.getTime())||when.getTime()>Date.now()+60000))throw new Error('Informe uma data e hora de ingestão válida, não futura.');
   if(d.ms>Date.now()&&st!=='ingerida')throw new Error('Este horário ainda é futuro.');
   queue('registros',{id:id(),usuario_id:owner,tratamento_id:d.tratamento,chave:d.chave,previsto_em:d.iso,ingerido_em:when?.toISOString()||null,estado:st,alterado_em:now()});
   show('Registro atualizado.');go('hoje');refreshCalendar();
  }catch(e){show(e.message,'erro');}
 };
}
function manual(){
 const ts=data.tratamentos.filter(active);if(!ts.length){show('Cadastre um tratamento primeiro.');return;}
 view='manual';shell('Registro avulso','<form data-manual><label>Medicamento<select name="tratamento">'+ts.map(t=>'<option value="'+t.id+'">'+esc(current(t).nome)+'</option>').join('')+'</select></label><p>Use somente para registrar uma dose já tomada, conforme sua orientação profissional.</p><button class="med-primary" type="submit">Continuar</button></form>',true);
 $('[data-manual]',modal).onsubmit=e=>{e.preventDefault();const t=ts.find(x=>x.id===e.target.elements.tratamento.value),r=current(t),ms=Date.now();editDose({...A.local(ms,r.agenda.fuso),ms,iso:new Date(ms).toISOString(),tratamento:t.id,chave:r.id+':avulsa:'+id(),nome:r.nome,dose:r.dose});};
}
function note(){
 if(!data.tratamentos.length){show('Cadastre um tratamento primeiro.');return;}
 view='nota';shell('Como você está se sentindo?','<form data-note><label>Medicamento<select name="tratamento">'+data.tratamentos.map(t=>'<option value="'+t.id+'">'+esc(current(t).nome)+'</option>').join('')+'</select></label><label>Bem-estar (opcional)<select name="bem"><option value="">Prefiro não informar</option>'+['😞 Péssimo','🙁 Mal','😐 Regular','🙂 Bem','😄 Ótimo'].map((x,i)=>'<option value="'+(i+1)+'">'+x+'</option>').join('')+'</select></label><label>Sintomas / possíveis reações<textarea name="sintomas" maxlength="500" placeholder="Ex.: dor de cabeça, náusea ou cansaço"></textarea></label><label>Observações<textarea name="observacao" maxlength="3000"></textarea></label><p class="med-help">O registro não determina se o medicamento causou o sintoma.</p><button class="med-primary" type="submit">Salvar registro</button></form>',true);
 $('[data-note]',modal).onsubmit=e=>{e.preventDefault();const v=new FormData(e.target);try{queue('diario',{id:id(),usuario_id:owner,tratamento_id:v.get('tratamento'),registrado_em:now(),bem_estar:v.get('bem')?+v.get('bem'):null,sintomas:v.get('sintomas'),observacao:v.get('observacao')});go('diario');show('Diário atualizado.');}catch(e){show(e.message,'erro');}};
}
async function report(list){
 if(list.length>2000){show('Selecione um período menor ou um medicamento para gerar o relatório.','erro');return;}
 const logs=A.ultimos(data.registros), el=document.createElement('div');el.className='med-report';
 el.innerHTML='<h1>Histórico de medicamentos</h1><p>'+esc(window.perfilAtual.nome)+' · Gerado em '+esc(display(now()))+' · '+(period?'Últimos '+period+' dias':'Todo o tratamento')+'</p><p>Registros informados pela pessoa; não constituem prontuário ou recomendação médica.</p><table><thead><tr><th>Data prevista</th><th>Medicamento</th><th>Dose</th><th>Registro</th></tr></thead><tbody>'+list.map(d=>'<tr><td>'+datePT(d.dia)+' '+esc(d.hora)+'</td><td>'+esc(d.nome)+'</td><td>'+esc(d.dose)+'</td><td>'+labels[A.estado(d,logs)]+(logs.get(d.tratamento+'|'+d.chave)?.ingerido_em?' · '+esc(display(logs.get(d.tratamento+'|'+d.chave).ingerido_em)):'')+'</td></tr>').join('')+'</tbody></table><h2>Diário</h2>'+data.diario.filter(r=>(!filter||filter===r.tratamento_id)&&(!period||Date.parse(r.registrado_em)>=Date.now()-period*86400000)).map(r=>'<p>'+esc(display(r.registrado_em))+' · '+esc(r.sintomas)+' · '+esc(r.observacao)+'</p>').join('');
 if(window.html2pdf){try{const pdf=window.html2pdf().set({filename:'Suiri-Historico-Medicamentos.pdf',margin:10,html2canvas:{scale:1.5},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'}}).from(el);
 if(navigator.userAgent.includes('SuiriFamiliaPDF/1')){
  const uri=await pdf.outputPdf('datauristring');if(!priv())return;
  const base64=uri.slice(uri.indexOf(',')+1);if(base64.length>16000000)throw new Error('Relatório grande demais. Selecione um período menor.');
  window.SuiriPdfAndroid=base64;location.href='suiri-native://save-pdf';
 }else await pdf.save();}catch(e){show(e.message||'Não foi possível gerar o PDF.','erro');}}
 else{document.body.append(el);window.print();el.remove();}
}
async function atualizarAgenda(){
 sessao();if(!priv())return;
 const c={u:owner,lar,v:sessionVersion};
 // Não manter lembretes de terceiros offline ou após mudar o perfil.
 shared=[];
 if(navigator.onLine&&window.cliente)try{const r=await window.cliente.rpc('suiri_medicamentos_agenda_v1');if(!r.error&&ctxMatch(c))shared=r.data||[];}catch{}
 if(busy)await busy;
}
function calendarRows(de,ate){
 if(!priv())return [];
 const own=allDoses(de,ate).map(x=>({...x,meu:true,titulo:x.nome,pessoa:''}));
 const other=(navigator.onLine?shared:[]).flatMap(r=>{try{return A.gerar(r.agenda,de,ate).filter(x=>x.ms>=Date.parse(r.desde)).map(x=>({...x,meu:false,titulo:r.titulo,pessoa:r.pessoa,ref:r.referencia}));}catch{return [];}});
 return [...own,...other].sort((a,b)=>a.ms-b.ms);
}
function appendCalendar(el,day){
 const entries=calendarRows(day,day);if(!entries.length)return;
 const sec=document.createElement('section');sec.className='med-calendar';sec.innerHTML='<h4>💊 Lembretes de cuidado</h4>'+entries.map(x=>'<div class="med-dose"><div><strong>'+esc(x.hora+' · '+x.titulo)+'</strong><small>'+esc(x.meu?'Seu tratamento (privado)':x.pessoa+' · Lembrete autorizado')+'</small></div>'+(x.meu?button('Registrar','cal-dose','med-edit'):button('Lembrar','cal-nudge','med-edit'))+'</div>').join('');
 el.querySelector('.med-calendar')?.remove();
 const emptyText=el.querySelector('.status-texto');if(emptyText&&entries.length)emptyText.remove();
 el.append(sec);let i=0;const mine=entries.filter(x=>x.meu);sec.querySelectorAll('[data-act="cal-dose"]').forEach(b=>{const d=mine[i++];b.onclick=()=>editDose(d);});
 const others=entries.filter(x=>!x.meu);
 sec.querySelectorAll('[data-act="cal-nudge"]').forEach((b,j)=>b.onclick=async()=>{
  if(!priv()||!navigator.onLine)return show('Conecte-se para enviar o lembrete.');
  b.disabled=true;
  try{const r=await window.cliente.rpc('suiri_medicamentos_lembrar_v1',{ref:others[j].ref});
   if(r.error)throw r.error;
   show(r.data===true?'Lembrete discreto enviado ao Espaço Pessoal.':'Lembrete indisponível ou já enviado recentemente.');
  }catch{show('Não foi possível enviar o lembrete.','erro');b.disabled=false;}
 });

}
function refreshCalendar(){if(document.querySelector('#secao-calendario:not(.oculto)'))void window.carregarDadosCalendarioMes?.();}
function reminders(){
 if(!priv())return '[]';
 const from=today(), to=A.addDays(from,90), logs=A.ultimos(data.registros), out=[];
 for(const d of allDoses(from,to)){
  const t=data.tratamentos.find(t=>t.id===d.tratamento);
  if(!t?.dados.notificar||['ingerida','nao_ingerida'].includes(A.estado(d,logs)))continue;
  for(const offset of t.dados.repetir?[0,30*60000]:[0]){
   const ms=d.ms+offset;if(ms>Date.now()+1000)out.push({id:d.tratamento+'|'+d.chave+'|'+offset,at:ms});
  }
 }
 // Lembretes neutros, sem nome, dose ou perfil; agrupados pelo horário.
 for(const t of data.tratamentos.filter(active)){
   const d=t.dados;if(!d.notificar)continue;
   const day=today(), est=estoque(t), low=est!==null&&est<=Number(d.estoque_minimo||0);
   if(low||d.renovacao){for(let i=0;i<=90;i++){
    const dia=A.addDays(day,i);if(!low&&dia!==d.renovacao)continue;
    const ms=A.instant(dia,'09:00',zone);if(ms>Date.now()+1000)out.push({id:'cuidados-'+ms,at:ms});
   }}
 }
 const byTime=new Map();for(const r of out.sort((a,b)=>a.at-b.at))if(!byTime.has(r.at))byTime.set(r.at,{id:String(r.at),at:r.at});
 return JSON.stringify([...byTime.values()].slice(0,4000));
}
function clearLocal(){const u=owner||window.usuarioAtual?.id;if(u)localStorage.removeItem(key(u));owner='';lar='';data=empty();shared=[];nudges=[];sessionVersion++;close();updateShortcut();nativeSync();}
function modoOffline(){
 sessao();if(!priv())return;
 let panel=document.getElementById('med-offline');
 if(!panel){panel=document.createElement('div');panel.id='med-offline';panel.className='med-offline';
 panel.innerHTML='<h2>Sem conexão</h2><p>Seus registros ficam neste dispositivo até a sincronização. Os demais módulos precisam de internet.</p><button type="button" data-med-open="hoje" class="med-atalho"><span>💊</span><span><strong>Meus medicamentos</strong><small>Registros locais</small></span></button><button type="button" class="btn-secundario" data-med-reconnect>Tentar reconectar</button>';
 document.body.append(panel);$('[data-med-reconnect]',panel).onclick=()=>location.reload();}
 open('hoje');
}
function open(v='tratamentos'){sessao();if(!priv()){show('Entre no seu próprio perfil adulto.','erro');return;}
 if(v==='anticoncepcional'){const t=data.tratamentos.find(t=>active(t)&&t.dados.tipo==='anticoncepcional');form(t||null,'anticoncepcional');return;}
 go(v);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-med-open]');if(b)open(b.dataset.medOpen);});
document.addEventListener('suiri:session-ready',()=>{sessao();if(priv())void sync();});
window.addEventListener('online',()=>{sessao();if(priv())void sync();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){sessao();updateShortcut();nativeSync();}});
window.addEventListener('pagehide',()=>close());
setInterval(()=>{sessao();if(priv())updateShortcut();},30000);
window.SuiriMedicamentos={dosesNoPainel,open,modoOffline,sessao,sync,atualizarAgenda,calendarRows,appendCalendar,reminders,clearLocal,cacheDisponivel:u=>!!cached(u),temFila:()=>data.fila.length>0||!!cached(window.usuarioAtual?.id)?.fila?.length};
sessao();
})();
