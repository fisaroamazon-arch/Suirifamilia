(()=>{
'use strict';
const S=globalThis.window?.Suiri;
function periodo(dia,valor,movimentos){
 const fim=dia.slice(0,8)+'01';
 if(valor){
  const base=dia.slice(0,8)+String(valor).padStart(2,'0');
  const inicio=S.monthDate(base,0);
  return inicio<=dia?inicio:S.monthDate(base,-1);
 }
 return movimentos.filter(t=>t.tipo==='entrada'&&/^sal[aá]rio$/i.test(t.categoria?.trim())&&!S.ehTransferenciaInterna(t)&&t.data_transacao<=dia)
  .map(t=>t.data_transacao).sort().pop()||fim;
}
function resumo(dia,valor,rows,agenda,user){
 const meus=rows.filter(t=>t.membro_id===user&&t.data_transacao<=dia);
 const inicio=periodo(dia,valor,meus);
 const saldo=meus.reduce((sum,t)=>sum+S.centavosMovimento(t),0);
 const gastosDesde=desde=>meus.filter(t=>t.data_transacao>=desde&&t.tipo==='saida'&&!S.ehTransferenciaInterna(t)&&t.descricao!=='Ajuste de Conciliação Bancária')
 .reduce((sum,t)=>sum-S.centavosMovimento(t),0);
 const fim=S.shiftDay(dia,4);
 const fixas=agenda.filter(t=>t.data_vencimento>=dia&&t.data_vencimento<=fim&&!t.pago&&t.status==='pendente'&&
  (t.eh_perpetua||t.recorrencia_grupo_id||t.total_parcelas>1)&&['recebimento','conta_pagar'].includes(t.tipo_evento)&&
  ((t.membro_id||t.criado_por)===user||(!t.eh_privado&&t.escopo!=='pessoal')))
 .sort((a,b)=>a.data_vencimento.localeCompare(b.data_vencimento));
 return {inicio,saldo,gastos:gastosDesde(inicio),mes:gastosDesde(dia.slice(0,8)+'01'),fixas};
}
function ciclo(dia,rows,manual){
 const datas=[...new Set(rows.map(r=>r.data_inicio).filter(x=>x&&x<=dia))].sort().reverse();
 if(!datas.length)return null;
 const dias=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
 const intervalos=datas.slice(1,7).map((x,i)=>dias(datas[i],x)).filter(n=>n>=18&&n<=50);
 const total=manual>=20&&manual<=45?+manual:intervalos.length?Math.round(intervalos.reduce((a,b)=>a+b)/intervalos.length):28;
 const atual=dias(dia,datas[0])+1, fluxo=+rows.find(r=>r.data_inicio===datas[0]).duracao_sangramento||5;
 const fase=atual>total?'Revisar datas':atual<=fluxo?'Menstrual':atual<total-18?'Folicular':atual<=total-13?'Ovulatória':'Lútea';
 return {atual,total,fase};
}
if(typeof module!=='undefined'){module.exports={resumo,ciclo};return}
S.resumoPessoal=resumo;
const $=id=>document.getElementById(id),root=$('meu-painel'),dlg=$('bloco-pessoal');
if(!root)return;
const dono=()=>{const p=window.perfilAtual;return p&&p.id===window.usuarioAtual?.id&&!p.eh_kids&&!window.modoKidsAtivo&&!['kids','dependente'].includes(p.papel)?p.id:null};
const item=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
const dinheiro=c=>S.money(c/100),data=d=>d.slice(8)+'/'+d.slice(5,7);
let uid,versao=0,notas=[],editando=null,ultimoDia,gravando=false;
function limpar(){
 window.coresDoCiclo?.(null);
 versao++;uid=null;notas=[];editando=null;
 root.hidden=true;$('abrir-notas').textContent='Minhas notas';
 if(dlg.open)dlg.close();
 for(const id of ['dia-financas','dia-ciclo','dia-fixadas','lista-notas','erro-nota'])$(id).replaceChildren();
 $('texto-nota').value=$('busca-nota').value='';
 $('nota-fixa').checked=false;
}
function financeiro(r,oculto){
 const box=$('dia-financas');
 box.replaceChildren();
 const cab=item('div','');cab.className='dia-flex';
 const ver=item('button',oculto?'Mostrar valores':'Ocultar valores');
 ver.onclick=()=>{S.storage.setItem('dia-ocultar',oculto?'0':'1');financeiro(r,!oculto)};
 cab.append(item('strong','Controle financeiro pessoal'),ver);
 const valores=item('div','');valores.className='dia-flex dia-valores';
 for(const [titulo,v] of [['Saldo registrado',r.saldo],['Gastos desde '+data(r.inicio),r.gastos]]){
  const col=item('div','');col.append(item('small',titulo),item('b',oculto?'••••':dinheiro(v)));valores.append(col);
 }
 const periodo=item('details','');periodo.append(item('summary','Dia do pagamento'));
 const select=document.createElement('select');select.setAttribute('aria-label','Dia mensal do pagamento');
 select.add(new Option('Último salário ou início do mês',''));
 for(let n=1;n<=31;n++)select.add(new Option('Todo dia '+n,String(n)));
 select.value=S.storage.getItem('dia-pagamento')||'';
 select.onchange=()=>{S.storage.setItem('dia-pagamento',select.value);atualizar()};
 periodo.append(select);
 box.append(cab,valores);
 if(r.inicio!==ultimoDia.slice(0,8)+'01')box.append(item('small','Gastos no mês · '+(oculto?'••••':dinheiro(r.mes))));
 box.append(periodo);
 const fix=item('details','');fix.open=true;
 fix.append(item('summary','Fixas · hoje até '+data(S.shiftDay(ultimoDia,4))));
 if(!r.fixas.length)fix.append(item('small','Nenhuma entrada ou despesa fixa pendente.'));
 if(r.fixas.length>1){
  const total=tipo=>oculto?'••••':dinheiro(r.fixas.filter(t=>t.tipo_evento===tipo).reduce((n,t)=>n+Math.round(100*Number(t.valor)),0));
  fix.append(item('small','Entradas '+total('recebimento')+' · Saídas '+total('conta_pagar')));
 }
 for(const t of r.fixas){
  const linha=item('div','');linha.className='dia-fixa';
  const entrada=t.tipo_evento==='recebimento';
  const pessoal=(t.membro_id||t.criado_por)===uid;
  linha.append(item('time',data(t.data_vencimento)),item('span',(pessoal?'':'Lar · ')+(t.descricao||t.categoria||'Agendamento')),item('b',(entrada?'+ ':'− ')+(oculto?'••••':S.money(Number(t.valor)))));
  linha.lastChild.className=entrada?'entrada':'saida';fix.append(linha);
 }
 box.append(fix);
}
function roda(c){
 window.coresDoCiclo?.(c?.fase);
 const link=item('a','');link.href='mulher.html';link.className='dia-roda';
 if(c){
 const anel=item('b',c.atual);anel.style.setProperty('--progresso',Math.min(100,100*c.atual/c.total)+'%');
 const texto=item('span','Dia '+c.atual+' do ciclo');
 texto.append(item('small',c.atual>c.total?'Estimativa ultrapassada · revisar datas':'Fase estimada · '+c.fase+' · média de '+c.total+' dias'));
 link.append(anel,texto);
 }else link.textContent='Registrar meu ciclo →';
 $('dia-ciclo').replaceChildren(link);
}
function listar(){
 const lista=$('lista-notas'),pins=$('dia-fixadas');lista.replaceChildren();pins.replaceChildren();
 const filtro=$('busca-nota').value.trim().toLocaleLowerCase();
 let n=0;
 for(const nota of notas){
  const botao=()=>{const b=item('button',(nota.fixada?'★ ':'')+nota.texto.slice(0,120));b.type='button';b.onclick=()=>abrir(nota);return b};
  if(nota.fixada&&n++<2)pins.append(botao());
  if(nota.texto.toLocaleLowerCase().includes(filtro))lista.append(botao());
 }
 if(!lista.childElementCount)lista.append(item('small',filtro?'Nenhum resultado.':'Escreva sua primeira nota.'));
 $('abrir-notas').textContent='Minhas notas · '+notas.length;
}
function abrir(nota){
 if(!uid||dono()!==uid||gravando)return;
 if(dlg.open&&mudou()&&!confirm('Descartar alterações desta nota?'))return;
 editando=nota;$('texto-nota').value=nota?.texto||'';$('nota-fixa').checked=!!nota?.fixada;
 $('apagar-nota').hidden=!nota;$('erro-nota').textContent='';
 if(!dlg.open)dlg.showModal();
 $('texto-nota').focus();
}
function mudou(){return $('texto-nota').value!==(editando?.texto||'')||$('nota-fixa').checked!==!!editando?.fixada}
function fechar(e){if(gravando||(mudou()&&!confirm('Descartar alterações?'))){e?.preventDefault();return}dlg.close()}
$('fechar-notas').onclick=fechar;dlg.oncancel=fechar;
$('abrir-notas').onclick=$('nova-nota').onclick=()=>abrir(null);
$('busca-nota').oninput=listar;
async function salvar(apagar){
 const user=uid,texto=$('texto-nota').value.trim(),fixada=$('nota-fixa').checked;
 if(!user||user!==dono()||gravando)return;
 if(apagar&&(!editando||!confirm('Excluir esta nota?')))return;
 if(!apagar&&!texto){$('erro-nota').textContent='Digite uma nota.';return}
 gravando=true;$('texto-nota').disabled=$('nota-fixa').disabled=true;
 const alvo=editando;
 try{
  let q=cliente.from('suiri_notas');
  if(alvo)q=(apagar?q.delete():q.update({texto,fixada})).eq('id',alvo.id).eq('usuario_id',user).eq('versao',alvo.versao);
  else q=q.insert({usuario_id:user,texto,fixada});
  const {data,error}=await q.select('id').maybeSingle();
  if(user!==dono()||uid!==user)return;
  if(error||!data)throw Error();
  dlg.close();editando=null;$('texto-nota').value='';atualizar();
 }catch{if(user===dono())$('erro-nota').textContent='Não foi possível salvar. Confira a conexão e se a nota mudou em outro aparelho. Seu texto está aqui.'}
 finally{gravando=false;$('texto-nota').disabled=$('nota-fixa').disabled=false}
}
$('salvar-nota').onclick=()=>salvar(false);$('apagar-nota').onclick=()=>salvar(true);
async function atualizar(){
 const user=dono();
 if(user!==uid)limpar();
 if(!user||!window.cliente)return;
 uid=user;root.hidden=false;
 const v=++versao,dia=ultimoDia=S.today(),familia=window.familiaAtualId;
 const ok=()=>v===versao&&user===dono()&&familia===window.familiaAtualId;
 async function carregar(id,fn){
  try{await fn()}catch{if(ok()&&id==='dia-ciclo')window.coresDoCiclo?.(null);if(ok())$(id).replaceChildren(item('small','Indisponível no momento.'))}
 }
 const check=r=>{if(r.error||!Array.isArray(r.data))throw Error();return r.data};
 $('dia-financas').hidden=!S.podeAbrirTela('financeiro');
 if(!$('dia-financas').hidden)carregar('dia-financas',async()=>{
  const [rows,agenda]=await Promise.all([S.transactionQuery().eq('membro_id',user).eq('familia_id',familia).lte('data_transacao',dia),
   cliente.from('agenda_financeira').select('*').eq('familia_id',familia).gte('data_vencimento',dia).lte('data_vencimento',S.shiftDay(dia,4))]);
  if(ok())financeiro(resumo(dia,+S.storage.getItem('dia-pagamento'),check(rows),check(agenda),user),S.storage.getItem('dia-ocultar')==='1');
 });
 $('dia-ciclo').replaceChildren();
 const p=window.perfilAtual;
 if(String(p.genero||p.sexo).toLowerCase()==='feminino')carregar('dia-ciclo',async()=>{
  const r=await cliente.from('saude_ciclos').select('data_inicio,duracao_sangramento').eq('usuario_id',user).lte('data_inicio',dia).order('data_inicio',{ascending:false}).limit(7);
  if(ok())roda(ciclo(dia,check(r),+S.storage.getItem('suiri_ciclo_duracao_media_manual')));
 });
 carregar('dia-fixadas',async()=>{
  const r=await cliente.from('suiri_notas').select('*').eq('usuario_id',user).order('fixada',{ascending:false}).order('atualizado_em',{ascending:false});
  if(ok()){notas=check(r);listar()}
 });
 carregar('dia-agenda',async()=>{
  const [r,marcas]=await Promise.all([
   cliente.from('compromissos_familia').select('*').eq('familia_id',familia).eq('data_evento',dia),
   cliente.from('suiri_agenda_feita').select('evento_id').eq('usuario_id',user).eq('dia',dia)
  ]);
  if(ok()){
   const eventos=check(r).filter(e=>e.data_evento===dia);
   window.SuiriRotina?.agenda(+dia.slice(0,4),+dia.slice(5,7)-1,eventos,true,marcas.error?null:new Set(marcas.data.map(m=>m.evento_id)));
   $('dia-agenda').textContent=marcas.error?'Não foi possível conferir as conclusões da agenda.':'';
  }
 });
}
window.SuiriPainel={atualizar,limpar,perfil(){if(uid!==dono())limpar();if(dono()&&window.usuarioAtual?.id)atualizar()}};
document.addEventListener('suiri:session-ready',()=>{if(!uid)atualizar()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dono())atualizar()});
setInterval(()=>{if(document.hidden||!dono())return;if(ultimoDia!==S.today())atualizar();},60000);
})();
