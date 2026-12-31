const fs=require('fs'),path=require('path'),{chromium}=require('playwright-core');
const uid='10000000-0000-4000-8000-000000000001',fam='20000000-0000-4000-8000-000000000001';
let mock=fs.readFileSync('tests/dom.cjs','utf8').split(' w.__user=')[1].split(' w.Chart=')[0].replaceAll('Teste Adulto','Ana').replaceAll('Teste Kids','Lia').replaceAll('Lar de Teste','Meu lar').replace('{user:w.__user}:null','{user:w.__user,access_token:"teste"}:null');
let seed=`(()=>{const w=window,uid="${uid}",fam="${fam}",logged=true;w.__calls=[];w.__user=${mock}
const date=(n)=>{let d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
const row=(x,i)=>({id:crypto.randomUUID(),familia_id:fam,membro_id:uid,usuario_id:uid,...x});
w.__tables.saude_ciclos=[-14,-44,-74].map(n=>row({data_inicio:date(n),duracao_media:30,duracao_menstruacao:5}));
w.__tables.missoes=['Organizar a despensa','Varrer a cozinha','Ler um capítulo','Planejar a semana','Organizar a mochila'].map((titulo,i)=>row({titulo,escopo:i<2?'casa':'individual',status:'pendente',prioridade:i%3+1,recorrencia_tipo:'nenhuma',xp:25,pontos:25,responsavel_id:uid,criado_em:date(-1)}));
w.__tables.compromissos_familia=[row({data_evento:date(0),titulo:'Planejar a semana',horario_inicio:'18:00'})];
w.__tables.agenda_financeira=[row({descricao:'Internet',valor:109.90,tipo_evento:'conta_pagar',status:'pendente',total_parcelas:1,data_vencimento:date(2)})];
w.__demoTransactions=[['entrada','Salário',3500],['saida','Mercado',620],['saida','Casa',350],['saida','Transporte',220],['saida','Saúde',150],['saida','Lazer',110]].map(([tipo,categoria,valor],i)=>row({tipo,categoria,valor,descricao:categoria,data_transacao:date(-i),criado_em:date(-i),escopo:'casa'}));
Object.defineProperty(w,'__demo', {value:true});})();`;
(async()=>{let browser=await chromium.launch({args:['--no-sandbox']});
let page=await browser.newPage({viewport:{width:390,height:740},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
page.on('pageerror',e=>console.log('ERR',e.message));
await page.route('**/*',async r=>{let u=new URL(r.request().url());if(u.origin!=='https://suiri.test')return r.abort();if(u.pathname.includes('/vendor/supabase-'))return r.fulfill({contentType:'text/javascript',body:seed});let f=path.resolve('.'+u.pathname);if(!f.startsWith(process.cwd()+'/')||!fs.existsSync(f))return r.abort();return r.fulfill({path:f})});
await page.addInitScript(()=>{localStorage.setItem('suiri:pense:v73:10000000-0000-4000-8000-000000000001',new Date().toISOString().slice(0,10))});
let out='store-captures';fs.mkdirSync(out,{recursive:true});
const wait=()=>page.waitForTimeout(480);
const check=require('node:assert/strict');
await page.goto('https://suiri.test/mulher.html',{waitUntil:'domcontentloaded'});
await page.evaluate(()=>window.suiriSessaoPronta);await wait();
await page.evaluate(async()=>{await window.carregarDadosCicloMulher()});
page.setDefaultTimeout(5000);
async function snap(name){
 await wait();await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'});
 const stats=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth,document.querySelector('#aro-ciclo b')?.textContent]);
 console.log(name,stats);check(stats[0]<=stats[1]+1);check(stats[2]);
}
for(const [width,mode] of [[390,'normal'],[360,'foco'],[320,'normal'],[768,'foco']]){
 await page.setViewportSize({width,height:880});
 await page.evaluate(m=>{window.escolherModoMulherSuiri(m);window.scrollTo(0,0)},mode);
 await snap('topo-'+width);
}
await page.setViewportSize({width:390,height:850});
await page.locator('#aro-ciclo').click();await snap('ciclo');
await page.evaluate(()=>window.Suiri.fecharJanelaAtual());
await page.locator('#seguir-ciclo').check();await snap('cores');
check(await page.getAttribute('html','data-estacao'));
await page.locator('#btn-toggle-radar-bloco').click();
await page.locator('#bloco-corpo-radar-retratil').evaluate(e=>e.scrollIntoView({block:'center'}));await snap('radar');
await page.locator('#nota-pessoal').selectOption('4');
await page.locator('#nota-percepcao').selectOption('3');
await page.evaluate(async()=>window.salvarRadarFeminilidadeCompleto());
check(await page.evaluate(()=>window.dadosRadarFeminilidade.historico[0].pessoal===4));
seed=seed.replaceAll("'feminino'","'masculino'");
await page.goto('https://suiri.test/homem.html',{waitUntil:'domcontentloaded'});
await page.evaluate(()=>window.suiriSessaoPronta);await wait();
await page.locator('#tom-ativo').waitFor({state:'visible'});
for(const [width,mode] of [[390,'atleta'],[360,'estoico'],[320,'atleta'],[768,'estoico']]){
 await page.setViewportSize({width,height:860});
 await page.evaluate(m=>{window.escolherEstiloMasculino(m);window.scrollTo(0,0)},mode);
 await wait();
 await page.screenshot({path:out+'/'+mode+'-'+width+'.png',animations:'disabled'});
 const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
 console.log(mode,sizes);check(sizes[0]<=sizes[1]+1);
}
await page.setViewportSize({width:390,height:860});
await page.locator('[aria-controls="painel-radar-homem"]').click();
await page.locator('#painel-radar-homem').evaluate(e=>e.scrollIntoView({block:'start'}));await wait();
await page.screenshot({path:out+'/radar-homem.png',animations:'disabled'});
await page.evaluate(()=>window.salvarRadarIntimoCompleto());
check(await page.evaluate(()=>window.dadosRadarIntimo.historico.length===1));
await browser.close()})().catch(e=>{console.log(e);process.exit(1)})
