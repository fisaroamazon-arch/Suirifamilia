const fs=require('fs'),path=require('path'),{chromium}=require('playwright-core');
const uid='10000000-0000-4000-8000-000000000001',fam='20000000-0000-4000-8000-000000000001';
let mock=fs.readFileSync('tests/dom.cjs','utf8').split(' w.__user=')[1].split(' w.Chart=')[0].replaceAll('Teste Adulto','Ana').replaceAll('Teste Kids','Lia').replaceAll('Lar de Teste','Meu lar').replace('{user:w.__user}:null','{user:w.__user,access_token:"teste"}:null');
let seed=`(()=>{const w=window,uid="${uid}",fam="${fam}",logged=true;w.__calls=[];w.__user=${mock}
const date=(n)=>{let d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
const row=(x,i)=>({id:crypto.randomUUID(),familia_id:fam,membro_id:uid,usuario_id:uid,...x});
w.__tables.itens_mercado=['Arroz','Feijão','Café','Leite','Banana'].map((nome_item,i)=>row({nome_item,quantidade:1,valor_unitario:0,valor_total:0,comprado:false,no_carrinho:false,status:'pendente',criado_em:date(-1),criado_por:uid,segmento_categoria:'Mercado',suiri_finalizada:false}));
w.__tables.saude_ciclos=[-14,-44,-74].map(n=>row({data_inicio:date(n),duracao_media:30,duracao_menstruacao:5}));
w.__tables.missoes=['Organizar a despensa','Varrer a cozinha','Ler um capítulo','Planejar a semana','Organizar a mochila'].map((titulo,i)=>row({titulo,escopo:i<2?'casa':'individual',status:'pendente',prioridade:i%3+1,recorrencia_tipo:'nenhuma',xp:25,pontos:25,responsavel_id:uid,criado_em:date(-1)}));
w.__tables.compromissos_familia=[row({data_evento:date(0),titulo:'Planejar a semana',horario_inicio:'18:00'})];
w.__tables.agenda_financeira=[row({descricao:'Internet',valor:109.90,tipo_evento:'conta_pagar',status:'pendente',total_parcelas:1,data_vencimento:date(2)})];
w.__demoTransactions=[['entrada','Salário',3500],['saida','Mercado',620],['saida','Casa',350],['saida','Transporte',220],['saida','Saúde',150],['saida','Lazer',110]].map(([tipo,categoria,valor],i)=>row({tipo,categoria,valor,descricao:categoria,data_transacao:date(-i),criado_em:date(-i),escopo:'casa'}));
Object.defineProperty(w,'__demo', {value:true});})();`;
(async()=>{let browser=await chromium.launch({args:['--no-sandbox']});
for(const [device,width,height] of [['t7',612,1088],['t10',810,1440]]){
let page=await browser.newPage({viewport:{width,height},locale:'pt-BR',deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
page.on('pageerror',e=>console.log('ERR',e.message));
await page.route('**/*',async r=>{let u=new URL(r.request().url());if(u.origin!=='https://suiri.test')return r.abort();if(u.pathname.includes('/vendor/supabase-'))return r.fulfill({contentType:'text/javascript',body:seed});let f=path.resolve('.'+u.pathname);if(!f.startsWith(process.cwd()+'/')||!fs.existsSync(f))return r.abort();return r.fulfill({path:f})});
await page.addInitScript(()=>{localStorage.setItem('suiri:v72:apoio:10000000-0000-4000-8000-000000000001',Date.now());localStorage.setItem('suiri:pense:v73:10000000-0000-4000-8000-000000000001',new Date().toISOString().slice(0,10))});
let out='store-captures';fs.mkdirSync(out,{recursive:true});
const wait=()=>page.waitForTimeout(700);
const take=async(n)=>{await wait();await page.screenshot({path:out+'/'+device+'-'+n+'.png'});console.log(n,(await page.locator('body').innerText()).slice(-500).replaceAll('\n',' '))};
await page.goto('https://suiri.test/index.html',{waitUntil:'domcontentloaded'});await page.evaluate(()=>window.suiriSessaoPronta);await wait();
await page.getByText('Estou Pronto',{exact:false}).first().click({timeout:500}).catch(()=>{});
await page.evaluate(async()=>{const q=new Proxy({},{get(t,k){if(k==='then')return f=>Promise.resolve({data:window.__demoTransactions,error:null}).then(f);return()=>q}});Suiri.transactionQuery=()=>q;Suiri.theme.set('claro');document.querySelector('[data-escolher-paisagem=jardim]')?.click();await carregarMissoesDoDia();await SuiriPainel.atualizar();});
await take('01-dia');
for(let [n,t] of [['02-missoes','missoes'],['03-agenda','calendario'],['04-financas','financeiro'],['05-mercado','mercado']]){await page.evaluate(t=>window.navegarParaTela(t),t);await wait();if(t==='financeiro')await page.evaluate(()=>document.querySelector('#bloco-card-balanco-familiar').open=true);await take(n)}
await page.evaluate(()=>window.navegarParaTela('meuespaco'));await take('06-espaco-pessoal');
await page.goto('https://suiri.test/mulher.html',{waitUntil:'domcontentloaded'});await page.evaluate(()=>window.suiriSessaoPronta);await wait();
await page.evaluate(async()=>{Suiri.theme.set('escuro');await window.abrirEspacoMulher?.();await window.carregarDadosCicloMulher?.()});await take('07-mulher');
const cycle=page.locator('#display-fase-ciclo-atual');if(await cycle.count()){await cycle.evaluate(e=>{e.parentElement.scrollIntoView({block:'start'});window.scrollBy(0,-12)});await take('08-ciclo');}

await page.close();}
await browser.close()})().catch(e=>{console.log(e);process.exit(1)})
