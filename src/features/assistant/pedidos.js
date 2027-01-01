/* Interpretação local do Organizador. Somente produz dados para revisão. */
(function(root){
'use strict';
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const pad=n=>String(n).padStart(2,'0');
const add=(date,n)=>new Date(Date.parse(date+'T12:00Z')+n*86400000).toISOString().slice(0,10);
const dow=d=>new Date(d+'T12:00Z').getUTCDay();
const br=d=>d?.split('-').reverse().join('/');
const fmt=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const week=['domingo','segunda','terca','quarta','quinta','sexta','sabado'];
function dateOf(raw,today,past=false){
 const s=norm(raw);
 const literal=s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
 if(literal){
  const d=(literal[3]||today.slice(0,4))+'-'+pad(literal[2])+'-'+pad(literal[1]);
  if(!Number.isFinite(Date.parse(d))||add(d,0)!==d)throw Error('Confira a data informada.');
  return d;
 }
 if(/depois de amanha/.test(s))return add(today,2);
 if(/\bamanha\b/.test(s))return add(today,1);
 if(/\banteontem\b/.test(s))return add(today,-2);
 if(/\bontem\b/.test(s))return add(today,-1);
 if(/\bhoje\b/.test(s))return today;
 let i=week.findIndex(day=>new RegExp('\\b'+day+'\\b').test(s));
 if(i<0)return '';
 const diff=i-dow(today);
 return add(today,past?-((-diff+7)%7):(diff+7)%7||7);
}
function range(s,today,finance=false){
 s=norm(s);
 const pair=s.match(/\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/g);
 if(pair?.length===2){
  const [a,b]=pair.map(x=>dateOf(x,today));if(a>b)throw Error('Início posterior ao fim. Confira o período.');
  return [a,b];
 }
 const months=['janeiro','fevereiro','marco','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
 const month=months.findIndex(m=>new RegExp('\\b'+m+'\\b').test(s));
 if(month>=0){
  if(months.filter(m=>s.includes(m)).length>1)throw Error('Informe o intervalo com duas datas no formato dia/mês/ano.');
  const year=s.match(/\b(20\d{2})\b/)?.[1]||Number(today.slice(0,4))-(finance&&month+1>Number(today.slice(5,7))?1:0);
  const start=year+'-'+pad(month+1)+'-01',day=s.match(/\b(\d{1,2}) de [a-z]+/);
  if(day){const one=start.slice(0,8)+pad(day[1]);if(add(one,0)!==one)throw Error('Confira o dia.');return [one,one];}
  return [start,add(add(start,32).slice(0,8)+'01',-1)];
 }
 if(/\b(ano|trimestre|semestre|quinzena|bimestre|meses|semanas)\b/.test(s))throw Error('Para este período, informe as duas datas com dia/mês/ano.');
 const d=dateOf(s,today,finance);if(d)return [d,d];
 const n=s.match(/ultimos (\d+) dias/);
 if(n&&+n[1]>0&&+n[1]<=366)return [add(today,1-Number(n[1])),today];
 const offset=/passad[ao]|anterior/.test(s)?-1:/proxim[ao]|que vem/.test(s)?1:0;
 if(/semana/.test(s)){
  const start=add(today,-((dow(today)+6)%7)+offset*7);
  return [start,finance&&!offset?today:add(start,6)];
 }
 if(/\bmes\b/.test(s)||finance){
  const first=today.slice(0,8)+'01';
  const start=offset<0?add(first,-1).slice(0,8)+'01':offset>0?add(first,32).slice(0,8)+'01':first;
  return [start,finance&&!offset?today:add(add(start,32).slice(0,8)+'01',-1)];
 }
 return [today,today];
}
const numbers={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12};
function clock(raw){
 const s=norm(raw);
 const m=s.match(/(?:\bas\s+|\ba\s+|\b)(\d{1,2})(?::|h)(\d{2})?\b/)||s.match(/\bas\s+(\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\b/);
 if(!m)return '';
 let h=numbers[m[1]]||Number(m[1]),v=+(m[2]||0);
 if(h<12&&/da (tarde|noite)/.test(s))h+=12;
 if(h>23||v>59)throw Error('Confira a hora do compromisso.');
 return pad(h)+':'+pad(v);
}
function cent(str){
 let raw=String(str).replace(/^R\$\s*/i,'').trim();
 if(/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(raw))raw=raw.replaceAll('.','');
 if(!/^\d{1,8}([.,]\d{1,2})?$/.test(raw))throw Error('Confira o valor em reais.');
 return Math.round(Number(raw.replace(',','.'))*100);
}
const numerals={...numbers,treze:13,catorze:14,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20,trinta:30,quarenta:40,cinquenta:50,sessenta:60,setenta:70,oitenta:80,noventa:90,cem:100,cento:100,duzentos:200,trezentos:300,quatrocentos:400,quinhentos:500,seiscentos:600,setecentos:700,oitocentos:800,novecentos:900};
function price(raw){
 const s=norm(raw).replace(/\d{1,2}\/\d{1,2}(\/\d{4})?|\d+\s*(?:vezes|x|parcelas)\b/g,x=>' '.repeat(x.length));
 if(/\b(?:milhoes|milhao|bilhao|bilhoes)\b/.test(s))throw Error('Digite o valor em números.');
 const thousands=s.match(/\b(\d+(?:,\d+)?) mil\b(?: (?:e )?(\d{1,3})\b)?(?: reais)?(?: e (\d{1,2}) centavos?)?/);
 if(thousands){
  if(/\d|\bmil\b/.test(s.replace(thousands[0],''))||/^(?: e )?(?:[a-z]+ )*reais\b/.test(s.slice(thousands.index+thousands[0].length).trim()))throw Error('Use números para o total em reais.');
  return {match:thousands,value:cent(thousands[1])*1000+Number(thousands[2]||0)*100+Number(thousands[3]||0)};
 }
 const word='(?:'+Object.keys(numerals).join('|')+'|mil|zero)';
 const number='(?:\\d+(?:[.,]\\d+)*|'+word+'(?: (?:e )?'+word+')*)';
 const read=value=>{
  if(/^\d/.test(value))return cent(value);
  const [before,after,...rest]=value.split(/\bmil\b/);
  if(rest.length)throw Error('Confira o valor por extenso.');
  const sum=part=>part.split(/\s+/).reduce((n,k)=>n+(numerals[k]||0),0);
  return (after===undefined?sum(before):(sum(before)||1)*1000+sum(after))*100;
 };
 if(/\bmil (?:e )?\d/.test(s))throw Error('Digite o valor em números.');
 const prices=Array.from(s.matchAll(new RegExp('(?:r\\$\\s*)?\\b('+number+') (reais|real|centavos?)\\b(?: e ('+number+') centavos?\\b)?','g')));
 if(prices.length>1)throw Error('Informe um valor total por lançamento.');
 const given=prices[0];
 if(given){
  if(/r\$|\bmil\b/.test(s.replace(given[0],'')))throw Error('Informe um valor total por lançamento.');
  const part=read(given[1]),extra=given[3]?read(given[3])/100:0,onlyCents=given[2].startsWith('centavo');
  if(!Number.isInteger(extra)||extra>99||extra&&part%100||onlyCents&&(extra||part%100))throw Error('Confira os centavos.');
  return {value:onlyCents?part/100:part+extra,match:given};
 }
 if(/\bmil\b/.test(s))throw Error('Informe o valor em reais.');
 const explicit=Array.from(s.matchAll(/(?:r\$\s*|\bpor\s+(?:r\$\s*)?)(\d+(?:[.,]\d+)*)/g));
 const candidates=explicit.length?explicit:Array.from(s.matchAll(/\b(\d+(?:[.,]\d+)*)\b/g));
 if(candidates.length>1)throw Error('Confira o total e informe apenas um valor com R$.');
 const match=candidates[0];
 if(!match||!explicit.length&&/^(?:\s*(?:kg|g|ml|litros?|unidades?)\b)/.test(s.slice(match.index+match[0].length)))return {value:0};
 return {value:cent(match[1]),match};
}
function amount(raw){return price(raw).value;}
function category(s){
 return [['Supermercado',/mercado|feira|padaria|hortifruti|arroz|leite/],['Transporte',/uber|combustivel|gasolina|posto|onibus/],['Alimentação',/lanche|restaurante|pizza|jantar|almoco|comida/],['Moradia',/aluguel|energia|condominio|agua|internet/],['Lazer',/passeio|cinema|viagem/],['Educação',/escola|livro|curso/],['Salário',/salario/]].find(x=>x[1].test(norm(s)))?.[0]||'';
}
function stripDates(s){
 return s.replace(/\b(?:para\s+|na\s+|no\s+|at[eé]\s+)?(?:depois de amanh[ãa]|amanh[ãa]|hoje|anteontem|ontem|segunda|ter[cç]a|quarta|quinta|sexta|s[áa]bado|domingo)(?:-feira)?/giu,' ')
 .replace(/(?:[aà]s\s+)(?:\d{1,2}(?:h|:)?(?:\d{2})?|uma|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?:\s+horas)?(?:\s+da\s+(?:tarde|noite|manhã))?/giu,' ')
 .replace(/(?:em\s+)?(?:dia\s+)?\d{1,2}\/\d{1,2}(?:\/\d{4})?|\b\d{1,2}(?:h|:)\d{0,2}\b/gu,' ').replace(/\s+/g,' ').trim();
}
function products(raw){
 const clean=raw.replace(/^(?:colo(?:ca|que)|poe|põe|ponha|adicion(?:a|e|ar)|inclua|comprar|compre|anote)\s+(?:a[ií]\s+)?/iu,'')
 .replace(/^(?:um |o |a )?(?:item|produto|lista de compras)\s*[:\-]?\s*/iu,'')
 .replace(/(?:n[ao]|[àa]|para a)\s+(?:minha\s+)?(?:lista|carrinho)(?: de (?:compras|casa|mercado))?\s*:?/giu,' ');
 return clean.split(/[;]|,(?!\d)\s*|\s+e\s+/iu).map(s=>s.trim()).filter(Boolean).map(s=>{
  const m=s.match(/^(\d+(?:[.,]\d+)?|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+(?:(?:unidades?|un)\s+(?:de\s+)?)?(.+)/iu);
  return {type:'item',title:m?m[2]:s,qty:m?numbers[norm(m[1])]||Number(m[1].replace(',','.')):1};
 });
}
function drafts(raw,today){
 const parts=raw.trim().replace(/^(?:su[ií]ri|por favor)[ ,]+/iu,'').split(/[\n;]+|(?:,\s*|\s+e\s+)(?=(?:eu\s+)?(?:paguei|gastei|comprei|recebi|ganhei|registre|adicion(?:a|e|ar)|colo(?:ca|que)|ponha|põe|agend(?:e|ar)|marque|crie|preciso|me lembre|lembrar|tenho|amanh[ãa]|hoje|avis(?:ar|e|a)|pagar|comprar)(?=\s|$))/iu);
 const list=[];
 for(let p of parts){
  p=p.trim().replace(/^eu\s+/i,'').replace(/[.!]$/,'').trim();if(!p)continue;
  const s=norm(p);
  if(/^(?:avise|avisa|avisar|recado|escreva um recado)\b/.test(s)){
   list.push({type:'recado',title:p.replace(/^(?:avise|avisa|avisar|recado|escreva um recado)\s*(?:a fam[ií]lia\s*)?(?:que\s*)?:?\s*/iu,'')});
  }else if(/^(?:paguei|gastei|comprei|recebi|ganhei|vendi|custou|despesa|receita)\b|^(?:registr(?:a|e|ar)|crie|adicione) (?:uma? )?(?:despesa|receita|gasto|entrada|saida)/.test(s)){
   const base=typeof root.interpretarLancamentoPorVoz==='function'?root.interpretarLancamentoPorVoz(p):null;
   const income=/^(recebi|ganhei|vendi)|\b(receita|entrada)\b/.test(s);
   const payment=price(p),hit=payment.match;
   const rest=hit?p.slice(0,hit.index)+' '+p.slice(hit.index+hit[0].length):p;
   let title=stripDates(rest.trim()).replace(/^(?:(?:registr(?:a|e|ar)|crie|adicione) (?:uma? )?)?(paguei|gastei|comprei|recebi|ganhei|vendi|custou|despesa|receita|gasto|entrada|sa[ií]da)\s*[:\-]?\s*/iu,'')
    .trim().replace(/^(?:(?:no|na|de|do|da|em|com|por|para)\s+)+|\s+por$/gi,'').trim();
   list.push({type:income?'receita':'despesa',title:/^(de|do|da|por)$/i.test(title)?'':title,date:dateOf(s,today,true)||today,cents:payment.value,category:category(s)||base?.categoria||'Geral'});
  }else if(/^(?:agend(?:e|ar)|marque|marcar|tenho|compromisso|evento)\b|^(?:crie|adicione|registre) (?:um )?(?:compromisso|evento)|^(amanha|hoje|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b.*(?:tenho| as |\d+h)/.test(s)){
   const title=stripDates(p).replace(/^(?:(?:agend(?:e|ar)|marque|marcar|tenho|crie|adicione|registre)\s+)?(?:um\s+)?(?:compromisso|evento)?\s*[:\-]?\s*/i,'');
   list.push({type:'compromisso',title,date:dateOf(s,today),time:clock(s)});
  }else if(/^(?:crie|criar|adicion(?:a|e|ar)|registr(?:a|e|ar)) (?:uma? )?(?:missao|tarefa)|^(?:tarefa|missao|preciso|me lembre|lembrar|pagar)\b/.test(s)){
   const title=stripDates(p).replace(/^(?:(?:crie|criar|adicion(?:a|e|ar)|registr(?:a|e|ar)) (?:uma? )?)?(?:tarefa|miss[aã]o|preciso|me lembre|lembrar)\s*[:\-]?\s*(?:de\s+)?/iu,'');
   list.push({type:'tarefa',title,date:dateOf(s,today),time:clock(s),payment:/^pagar\b/.test(s)});
  }else if(/^(?:colo(?:ca|que)|poe|ponha|adicion(?:a|e|ar)|inclua|comprar|compre|lista de compras:)/.test(s))list.push(...products(p));
  else if(parts.length>1)list.push({type:'revisar',title:p});
 }
 if(list.length>20)throw Error('Divida o pedido em blocos de até 20 itens.');
 return list;
}
function parse(raw,today,previous){
 let s=norm(raw).replace(/^(?:suiri|por favor)[ ,]+/,'');
 if(/^(?:\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+\D/.test(s)&&/,(?!\d)| e /.test(s)&&!/\b(?:reais?|centavos?|horas?|minutos?|paguei|agende|gastei|recebi|amanha|hoje|por|avisar|pagar)\b|r\$|\n/.test(s)){
  const items=products(raw);if(items.length>1&&items.length<=20)return {kind:'draft',items:items.map(item=>({...item,uncertain:true})),s};
 }
 if(previous&&/^e (?:ontem|hoje|amanha|n[ao] |[oa] |semana|mes|anteontem)/.test(s))s=previous.kind+' '+s.slice(2);
 const is=(r)=>r.test(s);
 if(is(/^(?:simul|posso comprar|se eu |quanto sobra|quanto vai sobrar|projet)/))return {kind:'sim',s};
 if(is(/compar.*(?:kg|ml|grama|litro|\dg\b)|\d+\s*(?:kg|g|ml|l)\b.*\d+\s*(?:kg|g|ml|l)\b/))return {kind:'unit',s};
 if(is(/^(?:organiz[ae]r? (?:o |meu )dia|planeje meu dia|hoje quero uma rotina leve|meu dia|resumo do dia|bom dia|agenda do dia|o que (?:eu )?tenho (?:para )?hoje|prioridades|rotina leve|encerr[ae]|fech[ae]|me atrasei|reorganize|tempo livre|tenho (?:meia hora|\d+ minutos))/))return {kind:'day',s};
 if(is(/^(?:rotina (?:kids|das criancas)|rodizio|divida as tarefas|jornada|minha jornada|resumo da jornada|casa e trabalho|resuma o mural|mural|minhas notas|procure nas notas|buscar nas notas|meus cofres|metas anuais|espaco pessoal|calistenia|estoico|atleta|meu ciclo|meu acervo)/)){
  const kind=is(/notas/)?'notes':is(/rodizio|divida/)?'rotation':is(/kids|criancas/)?'kids':is(/mural/)?'wall':is(/cofre|metas/)?'goals':is(/jornada|trabalho/)?'journey':'personal';return {kind,s};
 }
 if(/^agenda\b/.test(s)){const [from,to]=range(s,today);return {kind:'agenda',s,from,to};}
 if(/^receita (com|para) /.test(s))return {kind:'meal',s};
 if(/^tenho .*?(?:reais|r\$).*?(?:compras?|mercado|carrinho)/.test(s))return {kind:'shopping',s};
 if(/^divida em passos|^quero organizar|^reescreva|^extraia|^resuma (?:o texto|esta nota)/.test(s))return {kind:'chat',s};
 const items=/^(?:money|agenda) /.test(s)?[]:drafts(raw,today);if(items.length)return {kind:'draft',items,s};
 if(is(/(?:refeic|cardapio|cozinhar|ingredientes|receita (?:com|para))/))return {kind:'meal',s};
 if(is(/despensa|reposic|repor|recomprar/))return {kind:'pantry',s};
 if(is(/duplicad|recorrente|assinaturas?|compare.*gasto|o que mudou|gastei|gastos?|despesas?|receitas?|saldo|financas|extrato|^money|pagamento|quanto paguei|quanto recebi/)){
  const [from,to]=range(s,today,true);
  return {kind:'money',s,from,to,category:category(s)||(/^money/.test(s)?previous?.category:'')||''};
 }
 if(is(/agenda|compromisso|evento|o que (?:eu )?tenho/)){const [from,to]=range(s,today);return {kind:'agenda',s,from,to};}
 if(is(/missao|missoes|tarefa|pela metade|onde parei|pendencias/))return {kind:'missions',s};
 if(is(/mercado|compras|carrinho|lista da casa|lista de compra/))return {kind:'shopping',s};
 if(is(/meta|cofre/))return {kind:'goals',s};
 return {kind:'chat',s};
}
function receipt(s){
 const lines=s.split(/\n/).map(a=>a.trim()).filter(Boolean);
 const hits=[];
 for(const [i,l] of lines.entries()){
  const t=norm(l);
  if(!/\b(?:total|valor a pagar|valor pago|valor liquido)\b/.test(t)||/subtotal|desconto|troco|tributo|imposto|itens|produtos|quantidade/.test(t))continue;
  const v=(l.match(/\d[\d.]*,\d\d\b/g)||lines[i+1]?.match(/^\s*(?:R\$\s*)?(\d[\d.]*,\d\d)\s*$/)?.slice(1)||[]);
  hits.push(...v.map(cent));
 }
 const vals=[...new Set(hits)],shop=lines.slice(0,5).find(l=>/[a-z]{3}/i.test(l)&&!/cnpj|danfe|documento|cpf|fiscal|total|consumidor/i.test(l));
 const date=s.match(/\b\d{2}\/\d{2}\/\d{4}\b/)?.[0];
 return {type:'despesa',title:shop?.slice(0,90)||'',date:date?dateOf(date,'2000-01-01'):'',category:category(shop)||'Geral',cents:vals.length===1?vals[0]:0,uncertain:vals.length!==1};
}
function compareUnits(s){
 const rows=Array.from(norm(s).matchAll(/(\d+(?:[,.]\d+)?)\s*(kg|g|ml|l)\b\s*(?:por|a|=|:)?\s*(?:r\$\s*)?(\d+(?:[.,]\d+)*)/g),m=>{
  const base=['kg','g'].includes(m[2])?'kg':'L';
  const qty=Number(m[1].replace(',','.'))/(['g','ml'].includes(m[2])?1000:1);
  if(!(qty>0))throw Error('Confira a quantidade.');
  return {base,cost:cent(m[3]),unit:Math.round(cent(m[3])/qty),size:m[1]+m[2]};
 });
 if(rows.length!==2||rows[0].base!==rows[1].base)throw Error('Use duas embalagens da mesma medida. Exemplo 500g por 12 e 800g por 18.');
 return rows.sort((a,b)=>a.unit-b.unit).map(x=>x.size+' · '+fmt(x.unit)+'/'+x.base+' · embalagem '+fmt(x.cost)).join('\n');
}
root.PedidosSuiri={norm,parse,receipt,products,cent,amount,range,dateOf,clock,add,br,fmt,compareUnits,category};
if(typeof module!=='undefined')module.exports=root.PedidosSuiri;
})(typeof window==='undefined'?globalThis:window);
