/* Suíri Assistente — etapa 1: consultas determinísticas e rascunhos. Sem LLM incorporado. */
(function(root){
'use strict';
const MODELS=[
{id:'essential',name:'Essencial',file:'LFM2.5-350M',mb:219,ram:4,description:'Comandos curtos, formulários e menor consumo. Reserva econômica.'},
{id:'plus',name:'Plus',file:'LFM2.5-1.2B',mb:696,ram:6,description:'Instruções e extração de dados mais elaboradas. Português a validar.'},
{id:'advanced',name:'Avançado',file:'LFM3-1.7B',mb:1100,ram:8,description:'Conversação, análise e comandos mais complexos. Manter Essencial como reserva.'},
{id:'vision',name:'Vision',file:'LFM3-VL-2B',mb:1479,ram:12,description:'Complemento opcional para fotos, documentos e tabelas. Não substitui o modelo textual.'}];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function adult(u,p,k){return !!(u?.id&&p?.id&&u.id===p.id&&!k&&!p.eh_kids&&!['kids','dependente'].includes(p.papel));}
function protection(d){
 if(!d)return 'Aguardando informações do aparelho.';
 if(d.lowMemory||d.thermal>=3||(!d.charging&&d.battery>=0&&d.battery<=5))return 'IA local pausada: '+(d.lowMemory?'memória insuficiente':d.thermal>=3?'aquecimento elevado':'bateria crítica')+'.';
 if(d.thermal>=2||d.powerSave||(!d.charging&&d.battery>=0&&d.battery<=20))return 'Modo econômico recomendado: '+(d.thermal>=2?'aquecimento':d.powerSave?'economia de energia':'bateria baixa')+'.';
 return 'Condições de energia normais. Motor Liquid ainda não incorporado.';
}
function intent(input){
 const s=String(input||'').trim(), n=norm(s);
 const draft=s.match(/^(?:crie|criar|adicione|adicionar|agende|agendar|registre|registrar)\s+(?:(?:uma?|a|o)\s+)?(tarefa|miss[aã]o|compromisso|evento|produto|item|despesa|receita)\s*[:\-]?\s*(.+)$/iu);
 if(draft){const kind=norm(draft[1]);const title=draft[2].trim().slice(0,180);return {kind:'draft',type:kind,title};}
 if(/agenda|compromisso|evento/.test(n))return {kind:'agenda',tomorrow:/amanha/.test(n)};
 if(/missao|missoes|tarefa/.test(n))return {kind:'missions'};
 if(/mercado|compras|lista de compra/.test(n)&&!/gastei|gastos|despesa/.test(n))return {kind:'shopping'};
 if(/gastei|gasto|despesa|receita|saldo|financas/.test(n))return {kind:'money'};
 return {kind:'unknown'};
}
function cent(v){const s=String(v);if(!/^-?\d+(\.\d{1,2})?$/.test(s))throw Error('Valor inválido.');const n=Math.round(Number(s)*100);if(!Number.isSafeInteger(n))throw Error('Valor fora do limite.');return n;}
function totals(rows){return rows.reduce((a,x)=>{const c=cent(x.valor);if(c<0)throw Error('Valor inválido.');if(x.tipo==='entrada')a.in+=c;else if(x.tipo==='saida')a.out+=c;else throw Error('Tipo financeiro não reconhecido.');if(!Number.isSafeInteger(a.in)||!Number.isSafeInteger(a.out))throw Error('Total fora do limite.');return a;},{in:0,out:0});}
const api={MODELS,adult,protection,intent,totals};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
if(!root.document)return;
const $=id=>document.getElementById(id), session=()=>adult(root.usuarioAtual,root.perfilAtual,root.modoKidsAtivo)&&root.familiaAtualId?{id:root.usuarioAtual.id,family:root.familiaAtualId}:null;
const current=s=>{const c=session();return c&&c.id===s.id&&c.family===s.family;};
const permit=k=>String(root.perfilAtual?.permissoes?.[k]).toLowerCase()!=='false';
const money=n=>root.Suiri.money(n/100);
let draft=null, device=null, generation=0;
function clear(){generation++;draft=null;$('suiri-ai-input').value='';$('suiri-ai-answer').textContent='';$('suiri-ai-review').hidden=true;}
function close(){clear();root.Suiri.closeModal('modal-suiri-ai');}
function show(s){$('suiri-ai-answer').textContent=s;}
function requireRows(r){if(r.error||!Array.isArray(r.data))throw Error('Não foi possível consultar os registros.');if(r.data.length>=200)throw Error('Muitos registros para esta consulta. Use o relatório completo.');return r.data;}
async function query(q,s){
 const cli=root.cliente;if(!cli)throw Error('Conexão indisponível.');
 const auth=await cli.auth.getUser();if(auth.error||auth.data?.user?.id!==s.id||!current(s))throw Error('Sessão não confirmada.');
 const today=root.Suiri.today();
 if(q.kind==='agenda'){
 const day=q.tomorrow?root.Suiri.shiftDay(today,1):today;
 const rows=requireRows(await cli.from('compromissos_familia').select('titulo,data_evento,horario_inicio,escopo,eh_privado,criado_por').eq('familia_id',s.family).eq('criado_por',s.id).eq('data_evento',day).limit(200));
 return day.split('-').reverse().join('/')+' — seus compromissos cadastrados:\n'+(rows.map(x=>(x.horario_inicio?.slice(0,5)||'Dia inteiro')+' · '+x.titulo).join('\n')||'Nenhum encontrado.');
 }
 if(q.kind==='missions'){
 if(!permit('missoes'))throw Error('Missões não habilitadas para este perfil.');
 const rows=requireRows(await cli.from('missoes').select('titulo,status,data_limite,atribuido_a').eq('familia_id',s.family).eq('atribuido_a',s.id).limit(200));
 return 'Suas missões individuais:\n'+(rows.map(x=>x.titulo+' · '+x.status+(x.data_limite?' · '+x.data_limite:'')).join('\n')||'Nenhuma encontrada.');
 }
 if(q.kind==='shopping'){
 if(!permit('mercado'))throw Error('Mercado não habilitado para este perfil.');
 const rows=requireRows(await cli.from('itens_mercado').select('nome_item,quantidade,comprado,no_carrinho').eq('familia_id',s.family).eq('comprado',false).limit(200));
 return 'Lista da casa — itens ainda não comprados:\n'+(rows.map(x=>x.nome_item+' × '+x.quantidade+(x.no_carrinho?' (carrinho)':'')).join('\n')||'Nenhum encontrado.');
 }
 if(q.kind==='money'){
 if(!permit('gastos'))throw Error('Finanças não habilitadas para este perfil.');
 const r=await cli.from('transacoes').select('tipo,valor').eq('familia_id',s.family).eq('membro_id',s.id).gte('data_transacao',today.slice(0,7)+'-01').lte('data_transacao',today).limit(200);
 const t=totals(requireRows(r));
 return 'Seus lançamentos no mês até hoje:\nReceitas: '+money(t.in)+'\nDespesas: '+money(t.out)+'\nDiferença: '+money(t.in-t.out)+'\nNão representa saldo total da carteira.';
 }
 return 'Ainda não reconheço esse pedido. Experimente “minha agenda hoje”, “minhas tarefas”, “lista de compras”, “quanto gastei este mês” ou “crie uma tarefa: organizar a casa”.';
}
async function run(){
 const s=session();if(!s){close();return;}const id=++generation;draft=null;$('suiri-ai-review').hidden=true;
 const q=intent($('suiri-ai-input').value);if(q.kind==='draft'){
 if((['tarefa','missao'].includes(q.type)&&!permit('missoes'))||(['receita','despesa'].includes(q.type)&&!permit('gastos'))){show('Esta ação não está habilitada para o perfil.');return;}
 draft={...q,session:s};show('Rascunho: '+q.type+' — '+q.title+'\nConfira e complete os campos na tela original. Nada foi salvo.');$('suiri-ai-review').hidden=false;return;
 }
 show('Consultando…');
 try{const msg=await query(q,s);if(id===generation&&current(s))show(msg);}catch(e){if(id===generation&&current(s))show(e.message||'Consulta indisponível.');}
}
function set(id,v){const e=$(id);if(!e)throw Error('Campo não encontrado.');e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}
async function review(){
 const d=draft;if(!d||!current(d.session))return;
 let type=d.type,title=d.title;close();
 try{
 if(['tarefa','missao'].includes(type)){
 if(!permit('missoes'))return;
 root.Suiri.openModal('modal-nova-missao');set('input-nova-missao-titulo',title);set('select-nova-missao-recorrencia','nenhuma');set('select-nova-missao-responsavel','individual');
 }else if(['evento','compromisso'].includes(type)){
 root.abrirModalNovoEventoCalendario();set('evento-titulo',title);set('evento-escopo','pessoal');
 }else if(['item','produto'].includes(type)){
 if(!permit('mercado'))return;root.navegarParaTela('mercado');set('input-novo-item-mercado',title);
 $('input-novo-item-mercado').focus();
 }else{
 if(!permit('gastos'))return;await root.abrirRegistroRapido();if(!current(d.session))return;root.selecionarTipoRegistroRapido(type==='receita'?'entrada':'saida');set('input-fin-descricao',title);set('input-fin-valor','');
 }
 }catch(e){root.Suiri.notifyError(e);}
}
function open(){if(!session()){root.mostrarToast?.('O assistente é exclusivo de perfis adultos autenticados.','erro');return;}clear();root.Suiri.closeModal('modal-suiri-config');root.Suiri.openModal('modal-suiri-ai');$('suiri-ai-status').textContent=protection(device);}
root.suiriAiDevice=function(d){if(!session())return;device=d;$('suiri-ai-status').textContent=protection(d)+' RAM: '+(d.ramGB||'?')+' GB. Armazenamento livre: '+(d.freeMB||'?')+' MB.';};
function setup(){
 const config=$('suiri-ai-settings'), launch=$('suiri-ai-launch');if(!config||!launch)return;
 const sync=()=>{const active=!!session();config.hidden=!active;launch.hidden=!active;if(!active&&!$('modal-suiri-ai').classList.contains('oculto'))close();};
 config.addEventListener('click',open);launch.addEventListener('click',open);
 $('suiri-ai-close').addEventListener('click',close);$('suiri-ai-ask').addEventListener('click',run);$('suiri-ai-review').addEventListener('click',review);
 $('suiri-ai-device').addEventListener('click',()=>{if(/SuiriFamiliaAndroid/.test(navigator.userAgent)&&session())location.href='suiri-native://ia-device';else $('suiri-ai-status').textContent='Informações completas disponíveis no Android nativo.';});
 $('suiri-ai-receipt').addEventListener('click',()=>{if(!session()||!permit('gastos'))return;close();root.abrirModalOpcoesCupomIA?.();});
 for(const m of MODELS){const e=document.createElement('article');e.className='sai-model';const h=document.createElement('strong');h.textContent=m.name+' · '+m.mb+' MB (estimativa)';const b=document.createElement('p');b.textContent=m.description+' RAM recomendada: '+m.ram+' GB.';const status=document.createElement('small');status.textContent='Não disponível nesta versão experimental: motor e pacote pendentes.';e.append(h,b,status);$('suiri-ai-models').append(e);}
 document.querySelectorAll('[data-suiri-ai-example]').forEach(b=>b.addEventListener('click',()=>{$('suiri-ai-input').value=b.dataset.suiriAiExample;run();}));
 sync();let last=null;setInterval(()=>{const s=session();const key=s?s.id+'|'+s.family:null;if(key!==last){last=key;clear();if(!$('modal-suiri-ai').classList.contains('oculto'))close();}sync();},500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})(typeof window==='undefined'?globalThis:window);
