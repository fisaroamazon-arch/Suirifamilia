'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const file=path=>fs.readFileSync(path,'utf8');
const P=require('../src/features/assistant/pedidos.js'),date='2026-12-31',parse=(s,prev)=>P.parse(s,date,prev);
let n=0;
for(const [template,kind] of [
 ['quanto gastei no mercado','money'],['quais os gastos','money'],['meus compromissos','agenda'],['agenda','agenda'],
 ['me mostre a agenda','agenda'],['meu extrato','money'],['entradas e despesas','money'],['minha agenda','agenda'],
 ['quanto recebi','money'],['quais os eventos','agenda'],['quanto paguei','money'],['minhas despesas','money']
])for(const day of ['hoje','ontem','anteontem','na semana passada','no mês passado','em setembro','em 20/12/2026','na sexta','na segunda','nos últimos 7 dias']){
 const s=template+' '+day;assert.equal(parse(s).kind,kind,s);n++;
}
assert.equal(n,120);
for(const [text,cents] of [['50 centavos',50],['vinte centavos',20],['mil e duzentos reais',120000],['dois mil e vinte reais e cinco centavos',202005],['10 reais e 5 centavos',1005],['R$ 42,90',4290],['1 real',100],['um real e um centavo',101],['R$ 2.300,67',230067]]){
 assert.equal(parse('Gastei '+text+' no mercado').items[0].cents,cents,text);
}
assert.equal(parse('Comprei 2 leites por 8,50').items[0].cents,850);
assert.equal(parse('Comprei 2 leites por 8,50').items[0].title,'2 leites');
assert.throws(()=>P.amount('2 e 5'));
assert.deepEqual(parse('comprar pão, avisar a família e pagar a luz sexta').items.map(x=>x.type),['item','recado','tarefa']);
assert.deepEqual(parse('Dois leites, um quilo de arroz e café').items.map(x=>x.qty),[2,1,1]);
assert.equal(parse('Hoje quero uma rotina leve').kind,'day');
assert.equal(parse('Organizar o dia').kind,'day');
assert.equal(parse('Pagar luz sexta').items[0].payment,true);
assert.equal(P.amount('2 mil reais'),200000);
assert.equal(P.amount('2 mil e 300 reais'),230000);
assert.throws(()=>P.amount('2 mil e duzentos reais'));
assert.equal(parse('Paguei 1,50 de café em 02/12/2026').items[0].title,'café');
assert.equal(parse('Coloque na lista arroz').items[0].title,'arroz');
assert.equal(parse('Tenho R$ 150 para a compra').kind,'shopping');
assert.equal(parse('Compare meus gastos de novembro').from,'2026-11-01');
assert.equal(parse('Divida em passos: limpar a casa').kind,'chat');
assert.equal(parse('Meu ciclo').kind,'personal');
assert.equal(parse('Minha jornada').kind,'journey');
assert.equal(parse('Fechar o dia').kind,'day');
const sample='Suíri, gastei 180 reais no supermercado, coloca leite e café na lista de compras, amanhã tenho dentista às três da tarde e preciso lavar o carro até sábado.';
let drafts=parse(sample).items;
assert.deepEqual(drafts.map(d=>d.type),['despesa','item','item','compromisso','tarefa']);
assert.equal(drafts[0].cents,18000);assert.equal(drafts[3].date,'2027-01-01');assert.equal(drafts[3].time,'15:00');assert.equal(drafts[4].date,'2027-01-02');
assert.equal(parse('Paguei R$ 42,90 no mercado').items[0].cents,4290);
assert.equal(parse('agende dentista amanhã às 15h').items[0].title,'dentista');
assert.equal(parse('Quanto gastei no mercado ontem?').from,'2026-12-30');
assert.equal(parse('e ontem?',parse('Quanto gastei no mercado?')).category,'Supermercado');
assert.equal(parse('minha agenda da semana').to,'2027-01-03');
assert.equal(P.amount('quarenta e dois reais e noventa centavos'),4290);
assert.equal(P.amount('Simule R$ 2.300 em 10 vezes'),230000);
assert.match(P.compareUnits('500g por 12 e 800g por 18'),/22,50/);
assert.throws(()=>parse('Agende encontro 31/02/2027'));
assert.throws(()=>P.compareUnits('2kg por 20 e 1L por 10'));
for(let i=1;i<=50;i++){
 const amount=i*107,raw='Loja '+i+'\nNFC-e\n31/12/2026\nSubtotal 111,22\nDesconto 1,00\nTotal R$ '+(amount/100).toFixed(2).replace('.',',')+'\nTroco 1,00';
 assert.equal(P.receipt(raw).cents,amount);assert(P.receipt(raw+'\nValor pago 999,00').uncertain);
}
console.log('120 combinações de intenção, 50 totais e 50 conflitos em texto, datas, centavos e pedidos compostos OK');
const uid='a',family='fam',member={id:uid,papel:'adm',familia_id:family,permissoes:{}};
let writes=[],deny=false,holding=false,paused=false;
const ledger=[{valor:80,categoria:'Supermercado',descricao:'Mercado'},{valor:150,categoria:'Transferência'},{valor:10,descricao:'Ajuste de Conciliação Bancária'}].map((x,i)=>({...x,id:i,tipo:'saida',data_transacao:'2026-12-30',membro_id:uid,familia_id:family}));
const cli={
 auth:{getUser:async()=>({data:{user:{id:uid}}})},
 rpc:async()=>({data:ledger}),
 from(name){
  const chain={select(){return this},eq(){return this},order(){return this},or(){return this},gte(){return this},lte(){return this},limit(){return this},
   insert(payload){this.payload=payload;return this},
   range(a,b){return {data:name==='compromissos_familia'&&a<300?Array.from({length:150},(_,i)=>({id:a+i,criado_por:uid,data_evento:date,titulo:'Evento'})):[]}},
   async single(){
    if(this.payload){writes.push([name,this.payload]);return {data:{id:this.payload.id}};}
    return {data:deny?{...member,permissoes:{gastos:false}}:member};
   }
  };return chain;
 }
};
function context(){
 const ctx={console,crypto:global.crypto,Suiri:{today:()=>date,shiftDay:P.add,storage:{getItem(){return paused?'1':null}},categoriasMercado:{resolver:()=> 'Alimentos'}},navigator:{onLine:true},usuarioAtual:{id:uid},perfilAtual:member,familiaAtualId:family,cliente:cli,PedidosSuiri:P,document:{getElementById(){return null;}}};
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(file('src/core/foundation.js').split('S.monthDate = ')[1].split('S.shiftDay =')[0].replace(/^/,'Suiri.monthDate = ').replace('const first', 'const first').replace('S.today(first)','first.toISOString().slice(0,10)'),ctx);
 for(const f of ['services/transactions','ui/painel-dia','features/assistant/registros','features/assistant/motor'])vm.runInContext(file('src/'+f+'.js'),ctx);
 return ctx;
}
(async()=>{
 const ctx=context(),D=ctx.DadosSuiriIA,db=D.create(D.key(),()=>!holding);
 const money=await db.query(parse('Quanto gastei ontem?'));
 assert.match(money.text,/80,00/);assert.doesNotMatch(money.text,/240,00/);
 assert.match((await db.query(parse('Meu saldo'))).text,/240,00/);
 assert.match((await db.query(parse('Agenda hoje'))).text,/270 na tela/);
 assert.match((await db.query(parse('Simule R$ 2.300 em 10 vezes'))).text,/230,00/);
 assert.equal(writes.length,0);
 deny=true;await assert.rejects(db.query(parse('Meu saldo')),/desativado/);deny=false;
 paused=true;await assert.rejects(db.query(parse('Meu saldo')),/ocultos/);paused=false;
 ctx.modoKidsAtivo=true;await assert.rejects(db.save(drafts[0]),/sessão/);ctx.modoKidsAtivo=false;
 ctx.familiaAtualId='outro';await assert.rejects(db.query(parse('minha agenda')),/sessão/);ctx.familiaAtualId=family;
 holding=true;await assert.rejects(db.save(drafts[1]),/sessão/);holding=false;
 for(const d of drafts)await db.save({...d,id:crypto.randomUUID()},()=>true);
 assert.equal(writes.length,5);assert.equal(writes[0][1].eh_privado,true);assert.equal(writes[3][1].eh_privado,true);
 assert.equal(writes[4][1].atribuido_a,uid);
 const d={engine:true,models:['advanced','essential','vision'].map(id=>({id,installed:true,compatible:true}))};
 const choose=ctx.MotorSuiri.choose;
 assert.equal(choose(d,'auto',true,false),'vision');assert.equal(choose(d,'auto',false,true),'advanced');
 d.economic=true;assert.equal(choose(d,'auto',true,false),'');assert.equal(choose(d,'advanced',false,true),'essential');
 d.paused=true;assert.equal(choose(d,'auto',false,false),'');
 console.log('Saldo e consumo, 300 registros, autorização, 5 gravações simuladas e energia OK');
 if(!process.argv.includes('--dom'))return;
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM(file('index.html'),{url:'https://example.invalid/Suirifamilia/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,$=id=>w.document.getElementById(id);
 try{
  Object.assign(w,{cliente:cli,usuarioAtual:{id:uid},perfilAtual:member,familiaAtualId:family,confirm:()=>true});
  for(const name of ['core/foundation','services/transactions','features/shopping/categorias','features/assistant/pedidos','features/assistant/registros','features/assistant/motor','features/assistant/assistente-suiri'])w.eval(file('src/'+name+'.js'));
  const wait=()=>new Promise(r=>setTimeout(r,60));
  $('suiri-ai-launch').click();$('suiri-ai-input').value=sample;$('suiri-ai-ask').click();await wait();
  assert.equal($('sai-cards').children.length,5,$('sai-state').textContent);
  $('sai-cards').children[1].querySelector('input').checked=false;
  $('suiri-ai-review').click();await wait();
  assert.equal(writes.length,9,$('sai-state').textContent);
  $('suiri-ai-review').click();await wait();assert.equal(writes.length,9);
  w.modoKidsAtivo=true;await new Promise(r=>setTimeout(r,450));
  assert.equal($('suiri-ai-input').value,'');assert.equal($('sai-cards').children.length,0);assert($('suiri-ai-launch').hidden);
  console.log('DOM do painel, revisão seletiva, prevenção de duplicatas e troca para Kids OK');
 }finally{dom.window.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
