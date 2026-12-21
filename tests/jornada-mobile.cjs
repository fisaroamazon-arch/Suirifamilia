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
    for (const pagina of ['index', 'homem', 'mulher']) {
      const page = await browser.newPage({
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 844 },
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
      await page.evaluate(() => window.suiriSessaoPronta);
      if (pagina === 'index') {
        await page.evaluate(() => {
          localStorage.setItem('suiri:v72:apoio:'+window.perfilAtual.id,Date.now());
          localStorage.setItem('suiri:pense:v73:'+window.perfilAtual.id,window.Suiri.today());
          window.navegarParaTela('meuespaco');
        });
        assert.equal(await page.locator('#secao-meuespaco [data-j=vinculo]').count(),0);
        await page.locator('#secao-meuespaco [data-j=minha]').click();
        const m=page.locator('#jornada');
        const semanas=m.locator('#j-semanas');
        const conferirTopo=async()=>{
          await semanas.waitFor();
          assert.equal(await semanas.locator('[data-periodo=semana]').getAttribute('aria-pressed'),'true');
          assert.equal(await m.locator('#j-periodo-titulo').innerText(),'Esta semana');
          assert.equal(await m.locator('#j-historico').evaluate(x=>x.open),false);
          assert(await m.evaluate(el=>el.querySelector('#j-semanas').getBoundingClientRect().bottom<=el.querySelector('#j-resultados').getBoundingClientRect().top));
        };
        await conferirTopo();
        await page.screenshot({path:'.test-results/semanas-topo.png'});
        await m.locator('[data-modo=trabalho]').click();
        await conferirTopo();
        await m.locator('[data-modo=casa]').click();
        await m.locator('.jm-totais').waitFor();
        assert.deepEqual(await m.locator('.jm-totais strong').allTextContents(),['28','20','62h']);
        assert.deepEqual(await m.locator('.jm-pessoa').evaluateAll(els=>els.map(e=>e.dataset.membro)),[uid,'c','b','l']);
        assert.equal(await m.locator('#j-periodo').isVisible(),false);
        assert.equal(await semanas.isVisible(),false);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        for (const [width,paisagem,theme] of [[390,'lagoa','light'],[360,'jardim','dark'],[320,'orbita','dark']]) {
          await page.setViewportSize({width,height:844});
          await page.evaluate(([p,t])=>{Suiri.theme.escolherPaisagem?.(p);Suiri.theme.set(t==='dark'?'escuro':'claro');},[paisagem,theme]);
          await page.waitForTimeout(500);
          await page.screenshot({path:'.test-results/mes-'+width+'.png'});
          assert(await m.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
          const problemas=await page.evaluate(async ()=>(await axe.run('#jornada',{runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
          assert.deepEqual(problemas,[]);
          if (width===390) {
            await m.locator('.jm-pessoa summary').first().click();
            assert.equal(await m.locator('details[open] tbody tr').count(),2);
            await page.waitForTimeout(440);
            await page.screenshot({path:'.test-results/mes-semanas.png'});
          }
        }
        await page.evaluate(()=>document.documentElement.style.setProperty('font-size','150%','important'));
        assert(await m.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
        await page.setViewportSize({width:390,height:844});
        await m.locator('[data-passo="-1"]').click();
        await m.getByText('Novembro de 2026').waitFor();
        await m.locator('[data-passo="1"]').click();
        await m.getByText('Dezembro de 2026').waitFor();
        await m.locator('[data-modo=geral]').click();
        await conferirTopo();
        await m.locator('[data-periodo=mes]').click();
        await m.getByText('Meus meses',{exact:true}).waitFor();
        await m.locator('[data-periodo=semana]').click();
        await conferirTopo();
        await m.locator('[data-periodo=outro]').click();
        await m.locator('#j-periodo').selectOption('90');
        await page.keyboard.press('Escape');
        await page.evaluate(()=>window.abrirConfiguracoesSuiri());
        await page.locator('#j-config-empresa').click();
        await m.getByText('Vincular Suíri Empresa',{exact:true}).waitFor();
        await page.keyboard.press('Escape');
        await page.evaluate(()=>Suiri.theme.set('claro'));
      }
      if (pagina === 'index') await page.evaluate(() => window.navegarParaTela('familia'));
      await page
        .locator(pagina === 'index' ? '#secao-familia [data-j=coletiva]' : 'main [data-j=minha]')
        .click();
      const modal = page.locator('#jornada');
      await modal.getByText(pagina === 'index' ? 'Ana' : 'Minhas semanas', { exact: true }).waitFor();
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      const ax = await page.context().newCDPSession(page);
      const tree = await ax.send('Accessibility.getFullAXTree');
      assert(
        tree.nodes.find(
          (n) =>
            n.role.value === 'dialog' &&
            n.name.value.includes(pagina === 'index' ? 'Contribuições' : 'Jornada'),
        ),
      );
      for (const tema of pagina === 'homem'
        ? ['xbox', 'playstation']
        : pagina === 'mulher'
          ? ['normal', 'foco']
          : ['light', 'dark']) {
        await page.evaluate(
          ([p, t]) => {
            document.documentElement.dataset[
              p === 'homem' ? 'console' : p === 'mulher' ? 'womenMode' : 'theme'
            ] = t;
          },
          [pagina, tema],
        );
        const violacoes = await page.evaluate(async () =>
          (await axe.run('#jornada', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => [
            v.id,
            v.nodes[0].target,
            v.nodes[0].failureSummary,
          ]),
        );
        console.log(pagina, tema, JSON.stringify(violacoes));
        await page.screenshot({ path: '.test-results/' + tema + '.png' });
        assert.equal(violacoes.length, 0);
      }
      if (pagina === 'index') {
        assert((await modal.innerText()).includes('40 h 30 min'));
        await modal.locator('[data-j=preferencias]').click();
        await modal.locator('#j-preferencias').waitFor();
        assert.equal(await modal.locator('input:checked[name=casa],input:checked[name=trabalho]').count(), 0);
        await modal.locator('input[name=casa]').check();
        assert((await modal.locator('#j-previa').innerText()).includes('tarefa em casa'));
      } else {
        await modal.locator('#j-historico>summary').click();
        await modal.locator('#j-busca').fill('hÉInEken');
        assert((await modal.locator('#j-lista').innerText()).includes('Reposição'));
        await modal.locator('#j-lista summary').click();
        assert((await modal.locator('#j-lista').innerText()).includes('Ajudante'));
        await modal.locator('[data-periodo=outro]').click();
        await modal.locator('#j-periodo').selectOption('90');
      }
      await page.setViewportSize({ width: 320, height: 710 });
      await page.evaluate(() => document.documentElement.style.setProperty('font-size', '150%', 'important'));
      const extra = await modal.evaluate((x) => x.scrollWidth - x.clientWidth);
      assert(extra <= 1, 'rolagem horizontal ' + extra);
      await page.screenshot({ path: '.test-results/grande-' + pagina + '.png' });
      await page.keyboard.press('Escape');
      assert.equal(await modal.isVisible(), false);
      if (pagina === 'index') {
        await page.evaluate(() => window.SuiriJornada.abrir('vinculo'));
        await modal.getByText('Desvincular', { exact: true }).waitFor();
        await page.context().setOffline(true);
        await page.waitForFunction(() => !navigator.onLine);
        await page.evaluate(() => window.SuiriJornada.abrir('vinculo'));
        page.once('dialog', (d) => d.accept());
        await modal.getByText('Desvincular', { exact: true }).click();
        await modal.getByText('Desvinculação pendente', { exact: true }).waitFor();
        assert.equal(
          pedidos.some((p) => p.acao === 'desvincular'),
          false,
        );
        const fila = () =>
          page.evaluate(() =>
            Object.keys(localStorage)
              .filter((k) => k.startsWith('jornada:'))
              .map((k) => localStorage[k]),
          );
        assert.deepEqual(await fila(), ['v1']);
        await page.context().setOffline(false);
        await page.waitForFunction(() => !Object.keys(localStorage).some((k) => k.startsWith('jornada:')));
        assert.equal(pedidos.filter((p) => p.acao === 'desvincular' && p.geracao === 'v1').length, 1);
      } else {
        await page.evaluate(() => window.SuiriJornada.abrir('minha'));
        await modal.getByText('Minhas semanas', { exact: true }).waitFor();
        await page.evaluate(() => {
          window.perfilAtual = { id: 'outra', eh_kids: true };
          window.SuiriJornada.sessao();
        });
        assert.equal(await modal.isVisible(), false);
        assert.equal(await modal.innerHTML(), '');
        await page.evaluate(() => window.SuiriJornada.abrir('minha'));
        assert.equal(await modal.isVisible(), false);
      }
      assert.deepEqual(erros, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
iniciar().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

