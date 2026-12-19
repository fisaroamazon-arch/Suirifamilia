/* A interface usa apenas respostas simuladas; nenhum dado real é consultado. */
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const uid='adulto';
const dados={
  hoje:'2026-12-03', estado:'ativo', atual:true, geracao:'v1', ultima:'2026-12-03T12:00:00Z',
  campos:['missoes','tempo','xp','contribuicoes'], casa:[{dia:'2026-12-02',fim:'2026-12-02T12:00:00Z',titulo:'Arrumar mesa'}],
  meses:[], agradecimentos:[], xp_casa:25,
  dados:[
    {tipo:'semana',dia:'2026-11-30',valor:{missoes_concluidas:3,segundos_trabalhados:10800,parcial:true,por_mes:{'2026-11':{missoes_concluidas:1,segundos_trabalhados:3600},'2026-12':{missoes_concluidas:2,segundos_trabalhados:7200}}}},
    {tipo:'missao',dia:'2026-12-01',valor:{titulo:'Reposição',fim:'2026-12-01T12:00:00Z',papel:'ajudante',subtarefas:[{titulo:'Material'}]}},
    {tipo:'missao',dia:'2026-11-30',valor:{titulo:'Limpar',fim:'2026-11-30T12:00:00Z',papel:'responsavel',subtarefas:[]}},
    {tipo:'dia',dia:'2026-12-01',valor:{segundos:1200,xp_centesimos:1250}}
  ]
};
const familia=mes=>({mes,pessoas:[{membro:uid,nome:'Ana',semanas:mes==='2026-11-01'?
  [{de:'2026-11-30',ate:'2026-11-30',casa:0,empresa:1,segundos:3600}]:
  [{de:'2026-12-01',ate:'2026-12-03',casa:1,empresa:2,segundos:7200,parcial:true}]}]});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox']});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const erros=[]; page.on('pageerror',e=>erros.push(e.message));
    await page.route('https://suiri.test/',r=>r.fulfill({body:'<!doctype html><html lang="pt-BR"><body></body></html>',contentType:'text/html'}));
    await page.goto('https://suiri.test/');
    await page.evaluate(({dados,familiaNov,familiaDez})=>{
      window.esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      window.usuarioAtual={id:'adulto'};window.perfilAtual={id:'adulto'};window.familiaAtualId='lar';
      window.Suiri={};window.SuiriConfig={supabaseUrl:'https://mock.invalid',supabasePublishableKey:'test'};
      window.cliente={auth:{getSession:async()=>({data:{session:{access_token:'teste',user:{id:'adulto'}}}})}};
      window.fetch=async(_url,op)=>{const v=JSON.parse(op.body);return {ok:true,json:async()=>v.mes_familiar?(v.mes_familiar==='2026-11-01'?familiaNov:familiaDez):dados};};
    },{dados,familiaNov:familia('2026-11-01'),familiaDez:familia('2026-12-01')});
    await page.addStyleTag({path:'styles/jornada.css'});
    for(const n of ['jornada-metricas','jornada-familia','jornada'])await page.addScriptTag({path:path.join('src/features/personal',n+'.js')});
    const metricas=await page.evaluate(d=>{
      const M=JornadaMetricas, p=M.periodo(d.hoje,'mes'), c=M.contribuicoes(d,p,'mes');
      const sem=M.periodo(d.hoje,'semana'), s=M.contribuicoes(d,sem,'semana');
      delete d.dados[0].valor.por_mes;
      return [p,c,sem,s,M.contribuicoes(d,p,'mes')];
    },dados);
    assert.equal(metricas[1].segundos,7200); assert.equal(metricas[3].segundos,10800);
    assert.equal(metricas[4].segundos,null); assert.equal(metricas[4].parcial,true);
    await page.evaluate(()=>SuiriJornada.abrir('minha'));
    const modal=page.locator('#jornada');
    await modal.getByText('Resumo semanal',{exact:true}).waitFor();
    assert.equal(await modal.locator('#j-historico').evaluate(e=>e.open),false);
    assert.deepEqual(await modal.locator('.j-kpis strong').allTextContents(),['1','2','3 h 0 min','12,5']);
    assert.equal(await modal.locator('.j-coluna').count(),4);
    await modal.locator('[data-periodo=mes]').click();
    assert.deepEqual(await modal.locator('.j-kpis strong').allTextContents(),['1','1','2 h 0 min','12,5']);
    assert.equal(await modal.locator('.j-coluna').count(),1);
    await modal.locator('#j-historico>summary').click();
    await modal.locator('#j-busca').fill('mAtéRiAl');
    assert.equal(await modal.locator('.j-tarefa').count(),1);
    await modal.locator('.j-tarefa>summary').click();
    assert((await modal.locator('.j-tarefa').innerText()).includes('Ajudante'));
    await modal.locator('[data-modo=casa]').click();
    await modal.locator('.jm-totais').waitFor();
    assert.deepEqual(await modal.locator('.jm-totais strong').allTextContents(),['1','2','2h']);
    await modal.locator('[data-fam-periodo=semana]').click();
    await modal.locator('#j-mes nav strong').filter({hasText:'Esta semana'}).waitFor();
    await modal.locator('.jm-totais').waitFor();
    assert.deepEqual(await modal.locator('.jm-totais strong').allTextContents(),['1','3','3h']);
    assert.equal(await modal.locator('#j-minhas-tarefas').evaluate(e=>e.open),false);
    await modal.locator('[data-modo=geral]').click();
    await modal.locator('[data-periodo=outro]').click();
    await modal.locator('#j-periodo').selectOption('90');
    for(const width of [390,360,320]){
      await page.setViewportSize({width,height:780});
      await page.evaluate(()=>document.documentElement.style.fontSize='150%');
      assert(await modal.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'rolagem horizontal '+width);
    }
    assert.deepEqual(erros,[]);
    console.log('Resumos semanais e mensais, virada de mês, horas sem rateio, busca, recolhimento e largura móvel OK.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
