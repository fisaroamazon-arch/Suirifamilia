/* Consultas autenticadas, sem acesso do modelo ao cliente Supabase. */
(function(w){
'use strict';
const P=w.PedidosSuiri,S=w.Suiri;
const {norm,add,br,fmt,cent}=P;
const permit=(p,k)=>String(p?.permissoes?.[k]).toLowerCase()!=='false';
const scopes={money:'gastos',sim:'gastos',receita:'gastos',despesa:'gastos',goals:'gastos',missions:'missoes',tarefa:'missoes',kids:'missoes',rotation:'missoes',item:'mercado',shopping:'mercado',pantry:'mercado',meal:'mercado',wall:'familia',recado:'familia',journey:'familia'};
function adult(u,p,k){return !!(u?.id&&u.id===p?.id&&!k&&!p.eh_kids&&!['kids','dependente'].includes(norm(p.papel)));}
function key(){
 const p=w.perfilAtual;
 return !w.sessaoMercadoOffline&&adult(w.usuarioAtual,p,w.modoKidsAtivo)&&w.familiaAtualId&&p.familia_id===w.familiaAtualId?[p.id,p.familia_id,p.papel,JSON.stringify(p.permissoes)].join('|'):'';
}
function requireArea(p,type){
 const k=scopes[type];
 if((k&&!permit(p,k))||(type==='agenda'&&(!permit(p,'agenda')||!permit(p,'calendario'))))throw Error('Módulo desativado para este perfil.');
 if((k==='gastos'||type==='sim')&&S.storage.getItem('dia-ocultar')==='1')throw Error('Valores ocultos. Reative a exibição no Meu Dia para consultar finanças.');
}
function create(expected,valid){
 const cli=w.cliente,user=w.usuarioAtual?.id,family=w.familiaAtualId,today=S.today();
 let member;
 const guard=()=>{if(!expected||key()!==expected||!valid()||cli!==w.cliente)throw Error('A sessão mudou.');};
 async function auth(type){
  guard();
  if(!cli||!navigator.onLine)throw Error('Reconecte para consultar ou salvar. Os rascunhos podem ser preparados sem internet.');
  const a=await cli.auth.getUser();guard();
  if(a.error||a.data?.user?.id!==user)throw Error('Entre novamente para confirmar sua conta.');
  const r=await cli.from('membros').select('id,familia_id,papel,eh_kids,permissoes').eq('id',user).eq('familia_id',family).single();
  guard();member=r.data;
  if(r.error||!member?.papel||member.familia_id!==family||!adult(a.data.user,member,false))throw Error('Não foi possível confirmar este perfil adulto.');
  requireArea(member,type);requireArea(w.perfilAtual,type);
 }
 const can=t=>permit(member,scopes[t])&&permit(w.perfilAtual,scopes[t]);
 async function rows(table,cols,adjust=q=>q,own=false){
  const out=[];
  for(let start=0;start<10000;){
   guard();
   const query=cli.from(table).select(cols).eq(own?'usuario_id':'familia_id',own?user:family);
   const res=await adjust(query).order('id').range(start,start+149);guard();
   if(res.error||!Array.isArray(res.data))throw Error('Consulta indisponível. Verifique o acesso e a conexão.');
   out.push(...res.data);
   if(!res.data.length)return out;
   start+=res.data.length;
  }
  throw Error('Muitos resultados. Restrinja o período.');
 }
 const visible=r=>(r.membro_id||r.criado_por)===user||(!r.eh_privado&&r.escopo==='casa');
 const market=async()=> (await rows('itens_mercado','id,nome_item,quantidade,valor_unitario,no_carrinho,comprado,criado_em,suiri_finalizada,status',q=>q.or('suiri_finalizada.eq.false,suiri_finalizada.is.null'))).filter(t=>!t.suiri_finalizada);
 const missions=()=>rows('missoes','id,titulo,atribuido_a,status,prioridade,data_limite,horario_limite,subitens,recorrente,escopo,concluidos_por_array,falhados_por_array',q=>q.eq('atribuido_a',user));
 const events=async(from,to)=>(await rows('compromissos_familia','id,titulo,data_evento,horario_inicio,horario_fim,criado_por,escopo,eh_privado',q=>q.gte('data_evento',from).lte('data_evento',to))).filter(visible).sort((a,b)=>(a.data_evento+(a.horario_inicio||'')).localeCompare(b.data_evento+(b.horario_inicio||'')));
 const pending=m=>!['concluida','falhou','cancelada'].includes(m.status)&&!m.concluidos_por_array?.includes(user)&&!m.falhados_por_array?.includes(user);
 const compact=(v,max=12)=>v.slice(0,max).join('\n')+(v.length>max?'\n+ '+(v.length-max)+' na tela de origem.':'');
 async function ledger(){
  guard();
  const r=await S.transactionQuery().eq('membro_id',user).eq('familia_id',family).lte('data_transacao',today);
  guard();if(r.error||!Array.isArray(r.data))throw Error('Extrato indisponível.');
  for(const t of r.data){if(!/^\d+(\.\d{1,2})?$/.test(String(t.valor))||!['entrada','saida'].includes(t.tipo))throw Error('Movimento incompleto. Confira o extrato.');}
  return r.data;
 }
 async function finance(q){
  const all=await ledger(),panel=S.resumoPessoal(today,+S.storage.getItem('dia-pagamento'),all,[],user);
  const spend=all.filter(t=>t.tipo==='saida'&&!S.ehTransferenciaInterna(t)&&t.descricao!=='Ajuste de Conciliação Bancária');
  const sum=list=>list.reduce((a,t)=>a+Math.abs(S.centavosMovimento(t)),0);
  if(q.kind==='sim'){
   const amount=P.amount(q.s),n=+(q.s.match(/(\d+)\s*(?:vezes|parcelas|x)\b/)?.[1]||1);
   if(!amount||n<1||n>60||amount<n)throw Error('Exemplo de simulação: R$ 2.300 em 10 vezes.');
   const end=P.dateOf(q.s,today)||S.monthDate(today,n);
   if(end<today)throw Error('Escolha uma data futura.');
   const bills=(await rows('agenda_financeira','id,valor,pago,status,tipo_evento,criado_por,membro_id,escopo,eh_privado,data_vencimento',q=>q.gte('data_vencimento',today).lte('data_vencimento',end))).filter(t=>visible(t)&&(t.membro_id||t.criado_por)===user&&!t.pago&&t.status==='pendente');
   const due=bills.filter(t=>t.tipo_evento==='conta_pagar'),income=sum(bills.filter(t=>t.tipo_evento==='recebimento'));
   let balance=panel.saldo;
   const lines=['Simulação sem juros · primeira parcela hoje','Saldo atual '+fmt(balance)+' · entradas previstas fora da conta '+fmt(income)];
   for(let i=0;i<n;i++){
    const start=S.monthDate(today,i),next=S.monthDate(today,i+1);if(start>end)break;
    const charge=Math.floor(amount/n)+(i<amount%n?1:0);
    const obligations=sum(due.filter(t=>t.data_vencimento>=start&&(i===n-1||t.data_vencimento<next)));
    balance-=charge+obligations;
    lines.push(br(start)+' · '+fmt(charge)+' + contas '+fmt(obligations)+' → '+fmt(balance));
   }
   return lines.join('\n')+'\nAté '+br(end)+'. Só contas próprias já registradas. Não inclui outros gastos futuros.';
  }
  if(/saldo/.test(q.s))return 'Carteira pessoal até '+br(today)+' · '+fmt(panel.saldo);
  if(/duplicad|recorrente|assinaturas?/.test(q.s)){
   const dup=q.s.includes('duplicad'),groups=new Map();
   for(const t of spend.filter(t=>t.data_transacao>=add(today,-120))){
    const k=[norm(t.descricao),t.valor,dup?t.data_transacao:''].join('|');
    if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);
   }
   const list=Array.from(groups.values()).filter(a=>dup?a.length>1:new Set(a.map(t=>t.data_transacao.slice(0,7))).size>=3);
   return 'Para conferir · últimos 121 dias\n'+(compact(list.map(a=>a[0].descricao+' · '+fmt(cent(a[0].valor))+' × '+a.length))||'Sem repetições desse tipo.');
  }
  if(/\b(?:em|com|no|na) [a-z]+/.test(q.s)&&!q.category&&!/semana|mes|hoje|ontem|pagamento|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro/.test(q.s))throw Error('Categoria não identificada. Escolha o filtro no Extrato.');
  const from=q.s.includes('pagamento')?panel.inicio:q.from,to=q.to>today?today:q.to;
  if(from>to)throw Error('Escolha um período já registrado.');
  const cat=t=>!q.category||norm(t.categoria)===norm(q.category)||P.category(t.categoria)===q.category||(!t.categoria||t.categoria==='Geral')&&P.category(t.descricao)===q.category;
  const filter=(a,b,t)=>t.data_transacao>=a&&t.data_transacao<=b&&cat(t);
  const used=spend.filter(t=>filter(from,to,t));
  const income=all.filter(t=>filter(from,to,t)&&t.tipo==='entrada'&&!S.ehTransferenciaInterna(t)&&t.descricao!=='Ajuste de Conciliação Bancária');
  const lines=[br(from)+' a '+br(to)+' · '+(q.category||'Todas as categorias'),'Consumo '+fmt(sum(used))+' · '+used.length+' despesas','Entradas '+fmt(sum(income))+' · '+income.length+' registros'];
  if(/compar|mudou/.test(q.s)){
   const days=(Date.parse(to)-Date.parse(from))/86400000+1;
   const last=add(from,-1),start=from.endsWith('-01')&&!/semana|ultimos/.test(q.s)?last.slice(0,8)+'01':add(from,-days);
   const stop=add(start,days-1)<last?add(start,days-1):last;
   const prev=spend.filter(t=>filter(start,stop,t));
   lines.push('Comparado com '+br(start)+' a '+br(stop)+' · '+fmt(sum(prev)));
   const cats=new Set([...used,...prev].map(t=>t.categoria));
   lines.push(...[...cats].map(k=>[k,sum(used.filter(x=>x.categoria===k))-sum(prev.filter(x=>x.categoria===k))]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,6).map(([k,v])=>(k||'Outros')+' · '+fmt(v)));
   lines.push('Dias sem registros podem afetar a comparação.');
  }else lines.push(compact([...used,...income].sort((a,b)=>b.data_transacao.localeCompare(a.data_transacao)).map(t=>br(t.data_transacao)+' · '+t.descricao+' · '+fmt(S.centavosMovimento(t))),8));
  return lines.join('\n');
 }
 async function query(q){
  await auth(q.kind);const s=q.s;
  if(['money','sim'].includes(q.kind))return {text:await finance(q),source:'Extrato pessoal',screen:'financeiro'};
  if(q.kind==='shopping'){
   const list=(await market()).filter(x=>x.status!=='finalizado');
   const basket=list.filter(x=>x.no_carrinho||x.comprado);
   const total=basket.reduce((n,x)=>n+Math.round(+x.valor_unitario*100*x.quantidade),0);
   const limit=P.amount(s),labels=list.map(x=>(basket.includes(x)?'✓ ':'○ ')+x.quantidade+' × '+x.nome_item);
   return {text:'Carrinho '+fmt(total)+(limit?' · margem '+fmt(limit-total):'')+' · '+list.filter(x=>!(x.valor_unitario>0)).length+' sem preço\n'+(compact(labels,30)||'Lista vazia.'),source:'Mercado da casa',screen:'mercado',shopping:list.map(x=>x.nome_item)};
  }
  if(q.kind==='pantry'){
   const past=await rows('itens_mercado','id,nome_item,criado_em',q=>q.eq('suiri_finalizada',true).gte('criado_em',add(today,-180)));
   const groups=new Map();
   for(const x of past){let k=norm(x.nome_item);if(!groups.has(k))groups.set(k,new Set());groups.get(k).add(x.criado_em.slice(0,10));}
   const next=[];
   for(const [k,set] of groups){
    const days=[...set].sort();if(days.length<3)continue;
    const gap=Math.round((Date.parse(days.at(-1))-Date.parse(days[0]))/86400000/(days.length-1));
    if(add(days.at(-1),gap)<=add(today,3))next.push(k);
   }
   const current=await market();
   return {text:'Confira o estoque. Estimativa pelas datas de inclusão de itens finalizados nos últimos 180 dias.',items:next.filter(k=>!current.some(x=>norm(x.nome_item)===k)).slice(0,12).map(title=>({type:'item',title,qty:1})),source:'Histórico do mercado',screen:'mercado'};
  }
  if(q.kind==='notes'){
   const term=s.replace(/^.*?notas\s*:?\s*/,'');
   const list=await rows('suiri_notas','id,texto,atualizado_em',q=>q.order('atualizado_em',{ascending:false}),true);
   return {source:'Notas pessoais',text:'Selecione uma nota para preparar rascunhos. O original será preservado.',notes:list.filter(x=>norm(x.texto).includes(term)).slice(0,12)};
  }
  if(q.kind==='wall'){
   const terms=await cli.from('suiri_mural_termos').select('versao').eq('usuario_id',user).maybeSingle();guard();
   if(terms.error||terms.data?.versao!==1)throw Error('Confira as regras no mural antes de continuar.');
   const blocked=await cli.from('suiri_mural_bloqueios').select('autor_id').eq('usuario_id',user);guard();
   if(blocked.error)throw Error('Não foi possível conferir bloqueios.');
   const r=await cli.from('recados_lar').select('mensagem,criado_em,autor_id,destinatario_id,fixado').eq('familia_id',family).order('criado_em',{ascending:false}).limit(30);
   guard();if(r.error)throw Error('Mural indisponível.');
   const list=r.data.filter(x=>!x.destinatario_id&&!blocked.data.some(b=>b.autor_id===x.autor_id)&&!/(fase menstrual|ovulat[oó]ria|fase l[úu]tea|fase folicular|libido|ciclo)/i.test(x.mensagem));
   return {source:'Mural da casa',text:compact(list.slice(0,10).map(x=>(x.fixado?'★ ':'')+br(x.criado_em.slice(0,10))+' · '+x.mensagem.slice(0,150)))||'Nenhum recado público recente.',wall:true};
  }
  if(q.kind==='goals'){
   const goals=(await rows('planos_anuais','id,titulo,ano,escopo,criado_por,concluida',q=>q.eq('criado_por',user))).filter(g=>!g.concluida);
   const funds=await rows('metas_compartilhadas','id,titulo,valor_alvo,valor_acumulado',q=>q.eq('ativa',true));
   return {source:'Minhas metas e cofres da casa',goals,funds,screen:'financeiro',text:compact(goals.map(g=>g.ano+' · '+g.titulo))||'Sem metas anuais pessoais em aberto.'};
  }
  if(q.kind==='journey')return {source:'Minha jornada · totais autorizados',text:await w.SuiriJornada.resumoIA(),journey:true};
  const [from,to]=q.kind==='agenda'?[q.from,q.to]:[today,today];
  const list=q.kind==='missions'?[]:await events(from,to);
  const agenda=list.map(t=>br(t.data_evento)+' · '+(t.horario_inicio?.slice(0,5)||'Dia todo')+' · '+t.titulo+(t.criado_por===user?'':' · casa'));
  if(q.kind==='agenda')return {source:'Agenda pessoal e da casa',screen:'calendario',text:br(from)+' a '+br(to)+'\n'+(compact(agenda,30)||'Sem compromissos registrados.')};
  const all=can('missions')?await missions():[];
  const todo=all.filter(pending).sort((a,b)=>(a.data_limite||'9999').localeCompare(b.data_limite||'9999')||a.prioridade-b.prioridade);
  const partial=m=>m.subitens?.some?.(t=>t.concluido)&&m.subitens.some(t=>!t.concluido);
  const task=m=>m.titulo+(m.data_limite?' · até '+br(m.data_limite):'')+(m.horario_limite?' às '+m.horario_limite.slice(0,5):'')+(partial(m)?' · próximo passo: '+m.subitens.find(t=>!t.concluido).texto:'');
  if(q.kind==='missions'){
   const selected=/metade|parei/.test(s)?todo.filter(partial):/atrasad/.test(s)?todo.filter(t=>t.data_limite&&t.data_limite<today):/concluid/.test(s)?all.filter(t=>t.status==='concluida'):todo;
   return {source:'Missões individuais',screen:'missoes',text:compact(selected.map(task),30)||'Nenhuma missão nessa seleção.'};
  }
  const done=await cli.from('suiri_agenda_feita').select('evento_id').eq('usuario_id',user).eq('dia',today);guard();
  if(done.error)throw Error('Não foi possível confirmar as conclusões da agenda.');
  const open=list.filter(e=>!done.data.some(t=>t.evento_id===e.id)),lines=[];
  if(/fech|encerr/.test(s))lines.push('Agenda concluída '+(list.length-open.length)+' de '+list.length+' · '+todo.length+' missões abertas.');
  lines.push('Compromissos em aberto',...open.map(e=>agenda[list.indexOf(e)]));
  if(can('money')&&S.storage.getItem('dia-ocultar')!=='1'){
   const bills=await rows('agenda_financeira','id,membro_id,criado_por,escopo,eh_privado,tipo_evento,status,pago',q=>q.eq('data_vencimento',today));
   const due=bills.filter(t=>visible(t)&&t.tipo_evento==='conta_pagar'&&!t.pago&&t.status==='pendente');
   if(due.length)lines.push('Contas a vencer hoje · '+due.length);
  }
  const active=todo.filter(m=>!m.data_limite||m.data_limite<=today||m.recorrente);
  const top=active.slice(0,s.includes('leve')?1:3);
  for(const item of active)if(+item.prioridade===1&&!top.includes(item))top.push(item);
  lines.push('Prioridades por prazo e urgência',...top.map(task));
  if(active.length>top.length)lines.push('Mais '+(active.length-top.length)+' em aberto.');
  const time=t=>+t.slice(0,2)*60+(+t.slice(3,5)),now=new Date(),delay=+(s.match(/atrasei (\d+)/)?.[1]||0);
  const minutes=+(s.replace(/atrasei \d+ minutos?/,'').match(/(\d+) minutos/)?.[1]||30);
  let cursor=now.getHours()*60+now.getMinutes()+delay;
  const hour=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  let slot='',end=0;
  for(const e of open.filter(t=>t.horario_inicio)){
   const at=time(e.horario_inicio);
   if(at<end)lines.push('Conflito de horário · '+e.titulo);
   if(at-cursor>=minutes&&!slot)slot=hour(cursor);
   end=Math.max(end,e.horario_fim?time(e.horario_fim):at+30);cursor=Math.max(cursor,end);
  }
  if(!slot&&cursor+minutes<=1440)slot=hour(cursor);
  if(open.some(t=>!t.horario_inicio))lines.push('Há eventos sem horário. Confirme sua disponibilidade.');
  if(minutes>0&&minutes<=720)lines.push(slot?'Janela de '+minutes+' min às '+slot+(top.length?' · sugestão: '+top[0].titulo:''):'Sem janela desse tamanho hoje.','Estimativa com 30 min por evento sem término. Confira a duração das missões. Horários fixos preservados.');
  return {source:'Meu Dia · '+br(today),text:lines.join('\n'),screen:'missoes',tasks:top.slice(0,8),slot,minutes};
 }
 async function save(d,confirmDuplicate){
  const type=d.type;
  if(!['tarefa','compromisso','despesa','receita','item','recado'].includes(type))throw Error('Escolha o tipo de registro.');
  const title=d.title.trim();
  if(!title||title.length>180||/[<>]/.test(title))throw Error('Informe um título simples de até 180 caracteres.');
  if(d.date&&(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||add(d.date,0)!==d.date))throw Error('Data inválida.');
  if(d.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time))throw Error('Hora inválida.');
  await auth(type);
  const base={id:d.id,familia_id:family},by={...base,criado_por:user};
  let table,payload;
  if(type==='receita'||type==='despesa'){
   if(!d.date||d.date>today||!Number.isSafeInteger(d.cents)||d.cents<=0||d.cents>9999999999)throw Error('Confira o valor e a data. Para pagamentos futuros use uma tarefa.');
   if(!d.category?.trim()||d.category.length>60||/[<>]/.test(d.category)||['transferencia','privativo'].includes(norm(d.category)))throw Error('Confira a categoria.');
   const tipo=type==='receita'?'entrada':'saida';
   const existing=(await ledger()).filter(t=>t.tipo===tipo&&t.data_transacao===d.date&&Math.abs(S.centavosMovimento(t))===d.cents);
   guard();
   if(existing.some(t=>t.id===d.id))return;
   if(existing.length&&!await confirmDuplicate('Já existe '+existing[0].descricao+' com o mesmo valor e data. Registrar outro?'))throw Error('Duplicidade evitada.');
   table='transacoes';payload={...base,membro_id:user,tipo,valor:d.cents/100,descricao:title,categoria:d.category.trim(),escopo:'pessoal',eh_privado:true,data_transacao:d.date,via_voz:!!d.voice};
  }else if(type==='item'){
   if(!(d.qty>0&&d.qty<=9999))throw Error('Confira a quantidade.');
   const items=await market();guard();
   if(items.some(t=>t.id===d.id))return;
   const same=items.find(t=>norm(t.nome_item).replace(/s$/,'')===norm(title).replace(/s$/,''));
   if(same&&!await confirmDuplicate('Já há '+same.quantidade+' × '+same.nome_item+'. Adicionar outra linha?'))throw Error('Item preservado.');
   table='itens_mercado';payload={...by,nome_item:title,quantidade:d.qty,segmento_categoria:S.categoriasMercado.resolver(title),valor_unitario:0,valor_total:0,status:'pendente',comprado:false,no_carrinho:false,suiri_finalizada:false};
  }else if(type==='compromisso'){
   if(!d.date)throw Error('Informe o dia do compromisso.');
   const matches=await events(d.date,d.date);guard();
   if(matches.some(t=>t.id===d.id))return;
   if(matches.some(t=>norm(t.titulo)===norm(title)||d.time&&t.horario_inicio?.slice(0,5)===d.time)&&!await confirmDuplicate('Já há um compromisso com este nome ou horário. Continuar?'))throw Error('Confira a agenda.');
   table='compromissos_familia';payload={...by,titulo:title,data_evento:d.date,descricao:'',horario_inicio:d.time?d.time+':00':null,horario_fim:null,cor_etiqueta:'#7047cc',escopo:'pessoal',eh_privado:true};
  }else if(type==='recado'){
   if(!await muralAceito(cli))throw Error('Aceite os termos no Mural antes de enviar.');
   table='recados_lar';payload={...base,autor_id:user,mensagem:title,fixado:false,lido_por:[user]};
  }else{
   if(d.kids&&member.papel!=='adm')throw Error('A criação para Kids requer administrador.');
   const steps=(d.steps||'').split('\n').map(x=>x.trim()).filter(Boolean);
   if(steps.length>12||steps.some(x=>x.length>110||/[<>]/.test(x)))throw Error('Confira os passos da missão.');
   const mine=await missions();guard();
   if(mine.some(m=>m.id===d.id))return;
   if(mine.some(m=>pending(m)&&norm(m.titulo)===norm(title))&&!await confirmDuplicate('Você já tem essa missão aberta. Criar outra?'))throw Error('Missão preservada.');
   table='missoes';payload={...by,titulo:title,icone:'⭐',status:'pendente',prioridade:2,escopo:d.kids?'kids':'pessoal',atribuido_a:d.kids?null:user,destinatario_kids:d.kids?'todos_kids':'individual',recorrencia_tipo:'nenhuma',recorrente:false,xp_recompensa:25,data_limite:d.date||null,horario_limite:d.time?d.time+':00':null,horario_reinicio:'04:00:00',concluidos_por_array:[],falhados_por_array:[],subitens:steps.map(texto=>({texto,id:crypto.randomUUID(),concluido:false}))};
  }
  guard();
  const r=await cli.from(table).insert(payload).select('id').single();
  if(r.error?.code==='23505'){
   const check=await cli.from(table).select('id').eq('familia_id',family).eq('id',d.id).maybeSingle();
   if(check.data?.id===d.id)return;
  }
  if(r.error||r.data?.id!==d.id)throw Error('Sem confirmação do servidor. Confira a tela de origem antes de tentar novamente.');
 }
 return {query,save,auth,guard};
}
w.DadosSuiriIA={adult,key,create,requireArea};
if(typeof module!=='undefined')module.exports=w.DadosSuiriIA;
})(typeof window==='undefined'?{PedidosSuiri:require('./pedidos.js')}:window);
