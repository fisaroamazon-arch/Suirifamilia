// Teste opcional com Chromium local. Nenhuma requisição sai do navegador.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const uid = '10000000-0000-4000-8000-000000000001';
const card = {
  nome: 'Ana',
  membro: uid,
  inicio: '2026-11-30',
  fim: '2026-12-06',
  missoes_concluidas: 18,
  segundos_trabalhados: 145800,
  casa: 7,
  parcial: true,
};
const dados = {
  lar: 'Nosso lar',
  nome: 'Ana',
  hoje: '2026-12-13',
  estado: 'ativo',
  geracao: 'v1',
  ultima: '2026-12-13T16:00:00Z',
  atual: true,
  campos: ['missoes', 'xp', 'tempo', 'contribuicoes', 'financeiro', 'folgas'],
  xp_casa: 23,
  empresa: 'Estabelecimento fictício',
  meses: [],
  agradecimentos: [],
  financeiro: [],
  historico: [],
  casa: [{ dia: '2026-12-12', fim: '2026-12-12T20:00:00Z', titulo: 'Arrumar a mesa', categoria: 'Cozinha' }],
  dados: [
    { tipo: 'semana', dia: card.inicio, valor: card },
    { tipo: 'dia', dia: '2026-12-11', valor: { segundos: 3600, xp_centesimos: 3600 } },
    {
      tipo: 'missao',
      dia: '2026-12-11',
      valor: {
        titulo: 'Reposição',
        papel: 'ajudante',
        fim: '2026-12-11T15:00:00Z',
        subtarefas: [{ titulo: 'Heineken' }],
      },
    },
    { tipo: 'folga', dia: '2026-12-13', valor: {} },
  ],
};
const semana = {
  inicio: card.inicio,
  fim: card.fim,
  primeira: '2026-09-14',
  mais_recente: card.inicio,
  cartoes: [card, { membro: 'testeb', nome: 'Bia', casa: 1 }],
};
function familia(mes) {
  const linha=(nome,membro,casa,empresa,segundos)=>({nome,membro,semanas:[0,1].map(i=>({
    de: mes.slice(0,8)+(i?'07':'01'), ate: mes.slice(0,8)+(i?'13':'06'),
    casa:casa[i], empresa:empresa[i], segundos:segundos[i],
  }))});
  return {mes,pessoas:[
    linha('Bia','b',[0,0],[0,0],[0,0]),
    linha('Lia','l',[null,null],[null,null],[null,null]),
    linha('Carlos','c',[12,7],[null,null],[null,null]),
    linha('Ana',uid,[4,5],[13,7],[108000,115200])
  ]};
}
async function iniciar() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
    headless: true,
    args: ['--no-sandbox'],
  });
  try {
    fs.mkdirSync('.test-results', { recursive: true });
    for (const pagina of ['index','homem','mulher','jogos','arte']) {
      const page = await browser.newPage({
        isMobile: true,
        hasTouch: true,
        viewport: { width: 360, height: 844 },
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(8500);
      const erros = [],
        pedidos = [];
      page.on('pageerror', (e) => erros.push(e.message));
      const setup = fs
        .readFileSync('tests/dom.cjs', 'utf8')
        .split('function setup(w,logged=true){')[1]
        .split('class Resources')[0]
        .split(' w.__user=')[1]
        .split(' w.Chart=')[0]
        .replaceAll('feminino', pagina === 'homem' ? 'masculino' : 'feminino')
        .replace('{user:w.__user}:null', '{user:w.__user,access_token:"teste"}:null');
      const script =
        '(()=>{const w=window,uid="' +
        uid +
        '",fam="20000000-0000-4000-8000-000000000001",logged=true;w.__calls=[];w.__user=' +
        setup +
        '})();';
      await page.route('**/*', (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.pathname === '/functions/v1/minha-jornada') {
          const b = req.postDataJSON();
          pedidos.push(b);
          const r = {
            coletiva: semana,
            estado: { estado: 'ativo', geracao: 'v1', ultima: dados.ultima },
            sincronizar: { estado: 'ativo', geracao: 'v1', ultima: dados.ultima },
            ver: b.mes_familiar ? familia(b.mes_familiar) : dados,
            criancas: [],
            destaque: { mostrar: true },
            portal: { pronto: false },
          }[b.acao] || { ok: true };
          return route.fulfill({
            json: r,
            headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
          });
        }
        if (url.origin !== 'https://suiri.test') return route.abort();
        if (url.pathname.includes('/vendor/supabase-'))
          return route.fulfill({ contentType: 'text/javascript', body: script });
        const f = path.resolve('.' + url.pathname);
        if (!f.startsWith(process.cwd() + '/') || !fs.existsSync(f)) return route.abort();
        return route.fulfill({ path: f });
      });
      await page.goto('https://suiri.test/' + pagina + '.html', { waitUntil: 'domcontentloaded' });
await page.evaluate(()=>{localStorage.setItem('suiri:v72:apoio:10000000-0000-4000-8000-000000000001',Date.now());localStorage.setItem('suiri:pense:v73:10000000-0000-4000-8000-000000000001',window.Suiri?.today?.()||'');return window.suiriSessaoPronta});
await page.waitForTimeout(550)
await page.getByText('Estou Pronto',{exact:false}).first().click({timeout:350}).catch(()=>{});
await page.waitForTimeout(300)
for(const width of [320,360,412]){
await page.setViewportSize({width,height:800})
for(const t of pagina==='index'?['inicio','missoes','meuespaco','mercado','financeiro','calendario','familia']:[pagina]){
if(pagina==='index')await page.evaluate(t=>window.navegarParaTela(t),t)
await page.waitForTimeout(360)
const state=await page.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector('.bottom-nav-item[aria-current=page]')?.dataset.tela,Array.from(document.querySelectorAll('button')).filter(b=>b.offsetWidth&&b.getBoundingClientRect().right>innerWidth+1).map(b=>b.id||b.innerText.slice(0,20))])
assert.equal(state[0],width,t);assert.deepEqual(state[2],[],t)
if(pagina==='index')assert.equal(state[1],t)
if(process.env.SHOTS)await page.screenshot({path:'/tmp/'+width+t+'.png'})
}
}
if(['homem','mulher'].includes(pagina)){
 const grupos=page.locator('.rotina-grupo')
 assert.equal(await grupos.count(),pagina==='homem'?5:4)
 await page.locator('.rotina-grupo summary').filter({hasText:'Entretenimento'}).first().click()
 assert.equal(await page.locator('[id^=card-carrossel-midia]').first().isVisible(),true)
}
if(pagina==='index'){
await page.evaluate(()=>window.navegarParaTela('inicio'))
await page.locator('#rotina-agenda').click()
await page.locator('#modal-detalhes-dia-calendario').waitFor()
await page.evaluate(()=>Suiri.fecharJanelaAtual())
await page.locator('#rotina-valor').click()
await page.locator('#modal-registro-rapido-financas').waitFor()
await page.evaluate(()=>Suiri.fecharJanelaAtual())
await page.locator('#rotina-mural').click()
await page.locator('#input-novo-recado').waitFor()
assert.equal(await page.evaluate(()=>window.telaAtualVisivel),'familia')
await page.evaluate(async()=>{
  window.navegarParaTela('inicio');
  const perfil=window.perfilAtual;
  window.__tables.missoes=[0,1,2,3].map(i=>({
    id:crypto.randomUUID(),titulo:'Tarefa '+i,horario_limite:'1'+i+':00:00',familia_id:perfil.familia_id,escopo:'casa',
    status:'pendente',concluidos_por_array:i<2?[perfil.id]:[],falhados_por_array:[],subitens:[],
    prioridade:2,criado_em:new Date().toISOString()
  }));
  await window.carregarMissoesDoDia();
})
assert.equal(await page.locator('#rotina-progresso').evaluate(el=>el.position),0.5)
assert.equal(await page.locator('#anel-dia').innerText(),'50%')
await page.evaluate(()=>{
 const data_evento=Suiri.today(),hoje=new Date(data_evento+'T12:00:00')
 SuiriRotina.agenda(hoje.getFullYear(),hoje.getMonth(),[
  {titulo:'PrivadoXYZ',escopo:'pessoal',data_evento,horario_inicio:'09:30'},
  {titulo:'Feira',data_evento,horario_inicio:'08:30'},
  {titulo:'Amanhã',data_evento:'2050-04-30'}
 ])
})
assert.deepEqual(await page.locator('#roteiro b').allTextContents(),['Feira','Compromisso particular','Tarefa 2','Tarefa 3'])
assert.equal(await page.locator('#roteiro .dia-missao button').count(),2)
assert.equal(await page.locator('#anel-dia').innerText(),'33%')
await page.locator('#mais-dia').click()
assert.equal(await page.locator('#extras-dia').isVisible(),true)
await page.locator('#mais-dia').click()
for(const width of [320,390,1280]){
 await page.setViewportSize({width,height:840})
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
 await page.waitForTimeout(360)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 if(process.env.SHOTS)await page.screenshot({path:'/tmp/'+width+'dia.png'})
}
await page.setViewportSize({width:412,height:800})
await page.locator('#secao-inicio .atalho-missoes button').click()
assert.equal(await page.locator('#secao-missoes').isVisible(),true)

await page.evaluate(()=>{window.navegarParaTela('inicio');document.querySelector('#modal-nova-missao').classList.remove('oculto')})
assert.equal(await page.locator('#barra-navegacao-principal').isVisible(),false)
assert.equal(await page.evaluate(()=>Suiri.fecharJanelaAtual()),true)
assert.equal(await page.locator('#modal-nova-missao').isVisible(),false)
await page.evaluate(()=>window.SuiriMedicamentos.open('tratamentos'))
assert.equal(await page.locator('#medicamentos-dialog').isVisible(),true)
assert.equal(await page.evaluate(()=>Suiri.fecharJanelaAtual()),true)
assert.equal(await page.locator('#medicamentos-dialog').isVisible(),false)
await page.evaluate(()=>{window.perfilAtual.permissoes.gastos=false;window.perfilAtual.permissoes.mercado=false;window.aplicarRegrasPerfilKidsOuAdulto();})
assert.equal(await page.locator('[data-tela=mercado].bottom-nav-item').isVisible(),false)
assert.equal(await page.locator('#rotina-valor').isVisible(),false)
await page.evaluate(()=>{window.perfilAtual.permissoes.gastos=true;window.aplicarRegrasPerfilKidsOuAdulto()})
const swipe=selector=>page.evaluate(sel=>{const el=document.querySelector(sel);for(const type of ['touchstart','touchend']){const e=new Event(type,{bubbles:true});e.touches=type==='touchstart'?[{}]:[];e.changedTouches=[{screenX:type==='touchstart'?260:60,screenY:240}];el.dispatchEvent(e)}return window.telaAtualVisivel},selector)
assert.equal(await swipe('#btn-filtro-missao-todas'),'inicio')
assert.equal(await swipe('#secao-inicio'),'financeiro')
}
console.log('errors',pagina,erros);assert.equal(erros.length,0);await page.close()
}
}finally{await browser.close()}}
iniciar()
