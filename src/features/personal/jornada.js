(() => {
  'use strict';
  const { dia, segunda, duracao, hora, busca, recorte, comparar, sugestao, periodo, contribuicoes, atividadePorPeriodo } = window.JornadaMetricas;
  const $ = (s) => document.querySelector(s),
    esc = window.esc;
  const fmt = (d) => d.split('-').reverse().join('/');
  const datahora = (d) =>
    new Date(d).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      dateStyle: 'short',
      timeStyle: 'short',
    });
  const money = (c) => Suiri.money(c / 100);
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const tipos = {
    tempo: 'Tempo em missões',
    missoes: 'Missões',
    folgas: 'Folgas',
    financeiro: 'Finanças',
    contribuicoes: 'Contribuições',
    retroativo: 'Histórico',
    estatisticas: 'Estatísticas',
    xp: 'XP',
  };
  const dialog = document.createElement('dialog');
  dialog.id = 'jornada';
  dialog.setAttribute('aria-labelledby', 'j-titulo');
  document.body.append(dialog);
  const button = (acao, label, atrib = '') =>
    `<button type="button" data-j="${acao}" ${atrib}>${label}</button>`;
  const hint = (s) => `<p class="j-info">${s}</p>`;
  let painelMes;
  let pagina = '',
    versao = 0,
    conteudo = null,
    inicio,
    estado,
    atualizando = false,
    timer,
    contexto = '',
    tentativa = 0,
    pendente = '';
  const ident = () => [window.usuarioAtual?.id, window.familiaAtualId, window.perfilAtual?.id].join('/');
  const adulto = () =>
    window.usuarioAtual?.id &&
    window.usuarioAtual.id === window.perfilAtual?.id &&
    !window.perfilAtual?.eh_kids &&
    window.perfilAtual?.papel !== 'dependente';
  const fila = () => 'jornada:revogar:' + ident();
  const erros = {
    cnpj: 'Confira o CNPJ e os dois dígitos finais.',
    portal: 'A página de autorização ainda não está disponível.',
    limite: 'Aguarde um minuto antes de tentar outra vez.',
    existente: 'Há um pedido ou vínculo nesta conta. Atualize o estado.',
  };
  async function api(acao, op = {}) {
    const antes = ident();
    if (!navigator.onLine) throw Error('Sem internet. Reconecte e tente de novo.');
    const { data } = await window.cliente.auth.getSession();
    if (!data?.session?.access_token || data.session.user.id !== window.usuarioAtual?.id || antes !== ident())
      throw Error('Entre novamente no seu perfil.');
    const r = await fetch(SuiriConfig.supabaseUrl + '/functions/v1/minha-jornada', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(35000),
      headers: {
        'Content-Type': 'application/json',
        apikey: SuiriConfig.supabasePublishableKey,
        Authorization: 'Bearer ' + data.session.access_token,
      },
      body: JSON.stringify({ ...op, acao, lar: window.familiaAtualId, perfil: window.perfilAtual.id }),
    });
    const d = await r.json();
    if (antes !== ident() || contexto !== antes) throw Error('O perfil mudou.');
    if (!r.ok || d?.erro)
      throw Error(erros[d?.erro] || 'Não foi possível confirmar. Confira o acesso e tente novamente.');
    return d;
  }
  function limpar() {
    painelMes = null;
    versao++;
    pagina = '';
    conteudo = null;
    inicio = undefined;
    pendente = '';
    clearTimeout(timer);
    dialog.replaceChildren();
    document.body.classList.remove('j-rolagem');
    if (dialog.open) dialog.close();
  }
  function sessao() {
    const config = $('#j-config-empresa');
    if (config) config.hidden = !adulto();
    if (contexto === ident()) return;
    limpar();
    estado = null;
    contexto = ident();
    for (const k of ['contasCalendarioAtual', 'cacheTransacoesExtrato'])
      if (Array.isArray(window[k])) window[k] = window[k].filter((x) => !x.suiri_jornada);
    document.querySelectorAll('[data-profissional]').forEach((n) => n.remove());
    document.querySelectorAll('[data-j-destaque],[data-j-folga]').forEach((n) => {
      n.hidden = true;
    });
  }
  function tela(titulo, miolo) {
    painelMes = null;
    dialog.innerHTML = `<header><h2 id="j-titulo" tabindex="-1">${titulo}</h2>${button('fechar', '×', 'aria-label="Fechar"')}</header><div class="j-miolo"><p role="status" id="j-aviso"></p>${miolo}</div>`;
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('j-rolagem');
    dialog.scrollTop = 0;
    $('#j-titulo').focus({ preventScroll: true });
  }
  function aviso(t) {
    if ($('#j-aviso')) $('#j-aviso').textContent = t;
  }
  function falha(e) {
    if (!dialog.open || contexto !== ident()) return;
    const msg =
      e instanceof TypeError || e.name === 'TimeoutError'
        ? 'Não foi possível conectar. Tente novamente.'
        : e.message;
    if (pagina === 'coletiva') dialog.querySelector('.j-miolo').replaceChildren();
    tela('Tente novamente', hint(esc(msg)) + button('repetir', 'Tentar novamente'));
  }
  function semanaPessoal(d, s) {
    const w = d.dados.find((x) => x.tipo === 'semana' && x.dia === s)?.valor;
    const casa = d.casa.filter((x) => x.dia >= s && x.dia <= dia(s, 6)).length;
    return { ...w, casa };
  }
  function indicadores(x, privado = false) {
    const item = (icone, a, b) =>
      `<div><span aria-hidden="true">${icone}</span><b>${a}</b><small>${b}</small></div>`;
    return `<div class="j-stats">
  ${x.segundos_trabalhados != null || (privado && x.segundos_trabalhados === null) ? item('◷', duracao(x.segundos_trabalhados), 'de trabalho fora') : ''}
  ${x.missoes_concluidas || (privado && x.missoes_concluidas === 0) ? item('▣', x.missoes_concluidas, x.missoes_concluidas === 1 ? 'missão no trabalho' : 'missões no trabalho') : ''}
  ${x.casa || (privado && x.casa === 0) ? item('⌂', x.casa, x.casa === 1 ? 'tarefa em casa' : 'tarefas em casa') : ''}</div>
  ${x.parcial ? '<small>Dados parciais do trabalho</small>' : ''}`;
  }
  function cartao(x, previa = false) {
    const foto = x.avatar
      ? `<img alt="" referrerpolicy="no-referrer" src="${esc(Suiri.imageUrl(x.avatar))}">`
      : `<i aria-hidden="true">${esc(x.nome?.[0] || '•')}</i>`;
    return `<article class="j-cartao"><div class="j-row">${foto}<h3>${esc(x.nome)}</h3>
   ${!previa && x.membro !== window.perfilAtual.id ? button('agradecer', '♡ Agradecer', `data-id="${esc(x.membro)}" aria-label="Agradecer a ${esc(x.nome)}"`) : ''}</div>
   ${indicadores(x)}</article>`;
  }
  async function coletiva(s, quiet = false) {
    const v = ++versao;
    pagina = 'coletiva';
    if (!quiet) tela('Contribuições da semana', hint('Consultando a semana…'));
    const d = await api('coletiva', { inicio: s });
    if (v !== versao) return;
    inicio = d.inicio;
    if (quiet && JSON.stringify(d) === JSON.stringify(conteudo)) return;
    conteudo = d;
    tela(
      'Contribuições da semana',
      `<p class="j-chamada">Cada pessoa ajuda de um jeito. Veja o que fizemos nesta semana.</p>
  <nav aria-label="Semana" class="j-row">
  ${button('anterior', '‹', `aria-label="Semana anterior" ${inicio <= d.primeira ? 'disabled' : ''}`)}
  <strong>${fmt(inicio)} a ${fmt(d.fim)}</strong>
  ${button('proxima', '›', `aria-label="Semana seguinte" ${inicio >= d.mais_recente ? 'disabled' : ''}`)}</nav>
  ${inicio !== d.mais_recente ? button('recente', 'Voltar à última semana encerrada') : hint('Última semana encerrada')}
  ${d.cartoes.map((x) => cartao(x)).join('') || hint('Ainda não há contribuições compartilhadas nesta semana.')}
  <footer>Nem todo cuidado fica registrado. Estudar, descansar e cuidar de alguém também têm valor.</footer>
  ${adulto() ? button('preferencias', 'O que minha família pode ver') : ''}`,
    );
    document.querySelectorAll('[data-j-destaque]').forEach((n) => (n.hidden = true));
  }
  const check = (nome, label, v, attrs = '') =>
    `<label class="j-check"><input type="checkbox" name="${nome}" ${v ? 'checked' : ''} ${attrs}>${label}</label>`;
  function preferencias(d, kids, alvo) {
    const k = kids.find((x) => x.id === alvo),
      p = k || d.preferencia || {},
      s = segunda(d.hoje);
    const pode = !k && d.atual && d.campos?.includes('contribuicoes');
    const time = (nome, label, padrao) =>
      `<label>${label}<input type="time" name="${nome}" value="${(p[nome] || padrao).slice(0, 5)}" required></label>`;
    tela(
      'O que minha família pode ver',
      `<form id="j-preferencias">
   <p class="j-chamada">Prévia para ${esc(d.lar)}</p>
   ${kids.length ? `<label>Perfil<select id="j-kid"><option value="">Meu perfil</option>${kids.map((c) => `<option value="${c.id}" ${k?.id === c.id ? 'selected' : ''}>${esc(c.nome)} · Kids</option>`).join('')}</select></label>` : ''}
   ${check('casa', 'Tarefas em casa', !!p.casa)}
   ${k ? '' : check('trabalho', 'Horas e missões no trabalho', !!p.trabalho, pode ? '' : 'disabled')}
   ${!k && !pode ? hint('Para compartilhar o trabalho, confirme o vínculo e autorize Contribuições no Empresa. Se já vinculou sem essa opção, desvincule e autorize novamente.') : ''}
   <small>Em Família, cada pessoa vê os totais do mês e de cada semana que você compartilhar.</small>
   <div id="j-previa" aria-live="polite"></div>
   ${check('inteira', `Incluir a semana inteira de ${fmt(s)} a ${fmt(dia(s, 6))}`, false)}
   ${hint('Novas permissões começam na próxima segunda, salvo se você incluir a semana inteira. Semanas anteriores ficam privadas. Desmarcar uma categoria também a retira dos cartões anteriores.')}
   ${
     k
       ? ''
       : `<details><summary>Avisos e lazer</summary>
    ${check('semanal', 'Avisar quando houver um novo destaque', p.semanal)}
    ${check('folga', 'Receber aviso de folga', p.folga, d.campos?.includes('folgas') ? '' : 'disabled')}
    <div class="j-row">${time('hora', 'A partir de', '09:00')}${time('silencio_de', 'Silêncio das', '22:00')}${time('silencio_ate', 'Até', '08:00')}</div>
    <fieldset><legend>Sugestões de folga</legend>${Object.entries({
      livre: 'Ao ar livre',
      casa: 'Em casa',
      familia: 'Em família',
      descanso: 'Descanso',
    })
      .map(([x, l]) => check('lazer-' + x, l, !p.lazer || p.lazer.includes(x)))
      .join('')}</fieldset></details>`
   }
   <button class="j-primary" type="submit">Salvar escolhas</button></form>`,
    );
    const form = $('#j-preferencias'),
      ativo = (x) => !!form.elements.namedItem(x)?.checked;
    function preview() {
      const w = k ? { casa: k.tarefas } : semanaPessoal(d, s);
      if (!ativo('casa')) delete w.casa;
      if (!ativo('trabalho') || !pode) {
        delete w.segundos_trabalhados;
        delete w.missoes_concluidas;
        delete w.parcial;
      }
      $('#j-previa').innerHTML =
        w.casa || w.segundos_trabalhados != null || w.missoes_concluidas
          ? cartao({ ...w, nome: k?.nome || d.nome, avatar: k ? null : d.avatar }, true)
          : hint('Sem dados visíveis no cartão desta semana.');
    }
    form.onchange = preview;
    preview();
    if ($('#j-kid')) $('#j-kid').onchange = (e) => preferencias(d, kids, e.target.value);
    form.onsubmit = async (e) => {
      e.preventDefault();
      form.querySelector('button').disabled = true;
      try {
        const op = {
          ...Object.fromEntries(new FormData(form)),
          casa: ativo('casa'),
          trabalho: pode && ativo('trabalho'),
          semana: s,
          inteira: ativo('inteira'),
          kid: k?.id,
          semanal: ativo('semanal'),
          folga: ativo('folga'),
          lazer: ['livre', 'casa', 'familia', 'descanso'].filter((x) => ativo('lazer-' + x)),
        };
        await api('preferencias', op);
        if (op.semanal || op.folga) nativo('optar');
        if (!op.semanal && !op.folga && !k) limparAlertas();
        tela(
          'Escolhas salvas',
          hint('As permissões foram atualizadas para este lar.') +
            button('coletiva', 'Contribuições da semana'),
        );
      } catch (e) {
        falha(e);
      }
    };
  }
  function barras(titulo, pares) {
    const max = Math.max(...pares.map((t) => t[1]), 1);
    return pares.length
      ? `<h4>${titulo}</h4>${pares.map(([k, n]) => `<div class="j-bar"><span>${esc(k)}</span><meter min="0" max="${max}" value="${n}" aria-label="${esc(k)}"></meter><strong>${n}</strong></div>`).join('')}`
      : '';
  }
  const numero = n => n == null ? '—' : n.toLocaleString('pt-BR', {maximumFractionDigits: 2});
  const mesNome = d => new Date(d + 'T12:00Z').toLocaleDateString('pt-BR', {month: 'long', year: 'numeric', timeZone: 'UTC'});
  const curto = d => fmt(d).slice(0, 5);
  const semanaDia = d => ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][new Date(d + 'T12:00Z').getUTCDay()];
  function graficoAtividade(a, p, tipo, modo, temMissoes) {
    if (modo === 'trabalho' && !temMissoes) return '';
    const grupos = atividadePorPeriodo(a, p, tipo);
    const max = Math.max(1, ...grupos.map(g => g.casa + g.trabalho));
    return `<section class="j-cartao j-atividade" aria-label="Conclusões registradas">
      <h3>Conclusões por ${tipo === 'semana' ? 'dia' : 'semana'}</h3>
      <div class="j-legenda">${modo !== 'trabalho' ? '<span><i class="j-cor-casa"></i> Casa</span>' : ''}${modo !== 'casa' && temMissoes ? '<span><i class="j-cor-trabalho"></i> Trabalho</span>' : ''}</div>
      <div class="j-colunas" style="--colunas:${Math.min(grupos.length,7)}">${grupos.map(g => {
        const total = g.casa + g.trabalho;
        const rotulo = tipo === 'semana' ? semanaDia(g.de) : curto(g.de) + (g.de === g.ate ? '' : '–' + curto(g.ate));
        return `<div class="j-coluna" role="img" aria-label="${fmt(g.de)} a ${fmt(g.ate)}: ${[modo!=='trabalho'?g.casa+' em casa':'',modo!=='casa'&&temMissoes?g.trabalho+' no trabalho':''].filter(Boolean).join(', ')}"><b>${total}</b><div class="j-coluna-trilho" aria-hidden="true"><i class="j-cor-trabalho" style="height:${100*g.trabalho/max}%"></i><i class="j-cor-casa" style="height:${100*g.casa/max}%"></i></div><small>${rotulo}</small></div>`;
      }).join('')}</div>
      ${!a.missoes.length ? hint('Nenhuma conclusão detalhada no período.') : ''}
    </section>`;
  }
  function detalhesAvancados(d, a, modo, p, b) {
    const marco = [
      [a.missoes.length >= 100, '100 conclusões'],
      [a.partes >= 1000, '1.000 subtarefas'],
      [a.segundos >= 360000, '100 horas em missões'],
      [a.maior >= 30, '30 dias de constância'],
      [a.trabalho.some(x => x.papel === 'ajudante'), 'Colaboração'],
    ].filter(x => x[0]).map(x => x[1]);
    const xp = d.campos?.includes('xp')
      ? d.dados.reduce((v,x)=>v+(x.tipo==='dia' ? x.valor.xp_centesimos || 0 : 0),0) + d.meses.reduce((v,x)=>v+(x.xp||0),0) : null;
    return `<details class="j-extra"><summary>Estatísticas e evolução</summary>
      <p>${plural(Object.keys(a.atividade).length,'dia ativo','dias ativos')} · maior sequência: ${plural(a.maior,'dia','dias')}.</p>
      ${a.partes ? '<p>'+plural(a.partes,'subtarefa','subtarefas')+'</p>' : ''}
      ${barras('Categorias e participação',Object.entries(a.categorias))}
      ${barras('Horário das conclusões',Object.entries(a.horas).sort())}
      ${b ? comparar(a,b).map(x=>hint(esc(x.titulo)+' · média de '+duracao(x.agora)+'. Antes, '+duracao(x.antes)+'.')).join('') : ''}
      ${marco.length ? hint('Conquistas: '+marco.join(' · ')) : ''}
      <h4>XP acumulado no histórico disponível</h4>
      <p>Casa · ${numero(d.xp_casa || 0)} XP</p>
      ${xp == null ? hint('XP profissional indisponível.') : '<p>Trabalho · '+numero(xp/100)+' XP</p><strong>Total pessoal · '+numero((d.xp_casa||0)+xp/100)+' XP</strong>'}
      ${hint('Só o XP da casa entra no ranking familiar.')}
      ${d.meses.length && modo !== 'casa' ? '<h4>Arquivo mensal profissional</h4>'+d.meses.map(x=>'<p>'+esc(x.mes.slice(0,7).split('-').reverse().join('/'))+' · '+plural(x.tarefas,'conclusão','conclusões')+(x.segundos!=null?' · '+duracao(x.segundos)+' em missões':'')+(x.xp!=null?' · '+numero(x.xp/100)+' XP':'')+'</p>').join('')+hint('Totais arquivados; podem representar parte do mês.') : ''}
    </details>`;
  }
  function jornada(d) {
    tela('Jornada e histórico familiar', `
      <div class="j-row" id="j-modos">${[['geral','Visão geral'],['casa','Família'],['trabalho','Profissional']].map(([k,l])=>button('modo',l,`data-modo="${k}" aria-pressed="${k==='geral'}"`)).join('')}</div>
      <section id="j-mes" hidden aria-label="Resumo da família"></section>
      <section id="j-semanas" aria-labelledby="j-semanas-titulo">
        <div class="j-periodos" role="group" aria-label="Tipo de resumo">${[['semana','Semana'],['mes','Mês'],['outro','Outro período']].map(([k,l])=>`<button type="button" data-periodo="${k}" aria-pressed="${k==='semana'}">${l}</button>`).join('')}</div>
        <div id="j-calendario"><h3 id="j-semanas-titulo">Minhas semanas</h3>
          <nav class="j-navegar" aria-label="Navegar no período">
            <button type="button" id="j-voltar" aria-label="Período anterior">‹</button><div><strong id="j-periodo-titulo"></strong><small id="j-periodo-datas"></small></div><button type="button" id="j-avancar" aria-label="Próximo período">›</button>
          </nav>
        </div>
        <div id="j-personalizado" hidden>
          <label>Período<select id="j-periodo">${[[1,'Hoje'],[0,'Ontem'],...[7,15,30,60,90].map(x=>[x,x+' dias']),[-1,'Personalizado']].map(([n,t])=>`<option value="${n}" ${n===7?'selected':''}>${t}</option>`).join('')}</select></label>
          <div class="j-row" id="j-intervalo" hidden>${[['de','De',dia(d.hoje,-6)],['ate','Até',d.hoje]].map(([k,l,x])=>`<label>${l}<input id="j-${k}" type="date" value="${x}" min="${dia(d.hoje,-89)}" max="${d.hoje}"></label>`).join('')}</div>
        </div>
      </section>
      <details id="j-minhas-tarefas" hidden><summary>Minhas tarefas em casa</summary><div id="j-tarefas-casa"></div></details>
      <div id="j-pessoal"><div id="j-resultados"></div>
      ${sugestao(d)?hint(sugestao(d)):''}
      ${d.agradecimentos.map(o=>hint(`${esc(o.nome)} agradeceu sua contribuição na semana de ${fmt(o.inicio)}. ♥`)).join('')}
      <div class="j-row">${button('preferencias','O que minha família pode ver')}</div></div>`);
    let tipo = 'semana', deslocamento = 0;
    const modoAtual = () => $('#j-modos [aria-pressed=true]').dataset.modo;
    function listaTarefas(a, el, id) {
      el.innerHTML = `<label>Buscar nas conclusões<input type="search" id="${id}-busca" placeholder="Título ou subtarefa"></label><div class="j-lista-compacta" id="${id}-lista"></div>`;
      const lista = () => {
        const filtradas = a.missoes.filter(m=>busca(m,$('#'+id+'-busca').value));
        const grupos = new Map();
        for (const m of filtradas) {
          const chave=m.dia;
          if (!grupos.has(chave)) grupos.set(chave,[]);
          grupos.get(chave).push(m);
        }
        $('#'+id+'-lista').innerHTML = [...grupos].map(([data,ms])=>`<div class="j-dia-grupo"><h4>${fmt(data)} <small>· ${ms.length}</small></h4>${ms.map(m=>`<details class="j-tarefa"><summary><span>${esc(m.titulo)}</span><small>${hora(m.fim)}</small></summary><p>${esc({responsavel:'Responsável',ajudante:'Ajudante',finalizou:'Finalizou'}[m.papel]||m.categoria||'Família')}${m.segundos!=null?' · '+duracao(m.segundos):''}</p>${(m.subtarefas||[]).map(t=>`<p>✓ ${esc(t.titulo)}${t.opcional?' · opcional':''}${t.fim?' · '+hora(t.fim):''}${t.segundos!=null?' · '+duracao(t.segundos):''}</p>`).join('')}</details>`).join('')}</div>`).join('') || hint('Nenhuma conclusão encontrada.');
      };
      $('#'+id+'-busca').oninput=lista;
      lista();
    }
    function desenhar() {
      const modo=modoAtual(), n=+$('#j-periodo').value;
      $('#j-calendario').hidden=tipo==='outro';
      $('#j-personalizado').hidden=tipo!=='outro';
      $('#j-intervalo').hidden=n!==-1;
      const p=tipo==='outro' ? {de:n===-1?$('#j-de').value:dia(d.hoje,n===0?-1:1-n),ate:n===-1?$('#j-ate').value:dia(d.hoje,n===0?-1:0)} : periodo(d.hoje,tipo,deslocamento);
      const el=$('#j-resultados');
      if (!p.de || !p.ate || p.de>p.ate || p.ate>d.hoje || p.de<dia(d.hoje,-89)) {
        el.innerHTML=hint('Escolha datas válidas nos últimos 90 dias.');
        return;
      }
      $('#j-semanas-titulo').textContent=tipo==='mes'?'Meus meses':'Minhas semanas';
      $('#j-periodo-titulo').textContent=tipo==='mes'?mesNome(p.inicio):deslocamento===0?'Esta semana':deslocamento===-1?'Semana anterior':'Semana de '+curto(p.inicio);
      $('#j-periodo-datas').textContent=fmt(p.de)+' a '+fmt(p.ate);
      $('#j-voltar').disabled=tipo==='outro'||periodo(d.hoje,tipo,deslocamento-1).fim<dia(d.hoje,-89);
      $('#j-avancar').disabled=deslocamento>=0;
      const a=recorte(d,modo,p.de,p.ate), temMissoes=d.campos?.includes('missoes');
      const c=contribuicoes(d,p,tipo);
      const ant=tipo==='outro'?null:periodo(d.hoje,tipo,deslocamento-1);
      const b=ant&&ant.de<=ant.ate?recorte(d,modo,ant.de,ant.ate):null;
      const item=(valor,label,cor='')=>`<div class="${cor}"><strong>${valor}</strong><small>${label}</small></div>`;
      const trabalho=temMissoes?a.trabalho.length:c?.missoes;
      const disponivel=modo!=='trabalho'||temMissoes;
      el.innerHTML=`
        <article class="j-cartao j-painel">
          <div class="j-resumo-cab"><h3>Resumo ${tipo==='semana'?'semanal':tipo==='mes'?'mensal':'do período'}</h3>${p.parcial?'<small>Parcial</small>':''}</div>
          <div class="j-kpis">
            ${modo!=='trabalho'?item(numero(a.casa.length),'Tarefas em casa','j-kpi-casa'):''}
            ${modo!=='casa'?item(numero(trabalho),'Missões no trabalho','j-kpi-trabalho'):''}
            ${modo!=='casa'&&tipo!=='outro'?item(c?.segundos==null?'—':duracao(c.segundos),'Horas trabalhadas'):''}
            ${modo!=='casa'?item(a.xp==null?'—':numero(a.xp/100),'XP profissional'):''}
          </div>
          ${a.segundos!=null?`<div class="j-linha-tempo"><span>Tempo em missões</span><b>${duracao(a.segundos)}</b></div>`:''}
          ${modo!=='casa'&&c?.parcial?hint('Horas e totais de ponto podem estar parciais.'):''}
          ${modo!=='casa'&&!d.atual?hint(d.estado==='ativo'?'Última sincronização disponível.':'Sem vínculo profissional ativo.'):''}
          ${modo!=='casa'&&!temMissoes&&trabalho!=null?hint('Total profissional informado pelo Empresa; detalhes não autorizados.'):''}
        </article>
        ${graficoAtividade(a,p,tipo,modo,temMissoes)}
        ${b&&disponivel?`<article class="j-cartao j-comparacao">${barras('Comparar conclusões registradas',[['Selecionado',a.missoes.length],[(tipo==='semana'?'Semana':'Mês')+' anterior',b.missoes.length]])}<small>${fmt(ant.de)} a ${fmt(ant.ate)} · ${p.parcial||ant.parcial?'Um ou ambos os períodos são parciais.':'Períodos de calendário.'}</small></article>`:''}
        <details id="j-historico" class="j-historico"><summary><span>Tarefas concluídas</span><small>${numero(a.missoes.length)}</small></summary><div id="j-historico-miolo"></div></details>
        ${detalhesAvancados(d,a,modo,p,b)}
      `;
      const historico=$('#j-historico');
      historico.ontoggle=()=>{if(historico.open && !$('#j-busca'))listaTarefas(a,$('#j-historico-miolo'),'j');};
    }
    const familia=$('#j-mes'), proprias=$('#j-minhas-tarefas');
    painelMes=JornadaFamilia.iniciar(familia,d.hoje,mes=>api('ver',{mes_familiar:mes}),(de,ate)=>{
      const a=recorte(d,'casa',de,ate);
      listaTarefas(a,$('#j-tarefas-casa'),'jc');
      proprias.querySelector('summary').textContent='Minhas tarefas em casa ('+a.missoes.length+')';
      proprias.open=false;
    });
    $('#j-modos').onclick=e=>{
      const btn=e.target.closest('[data-modo]');
      if(!btn||btn.getAttribute('aria-pressed')==='true')return;
      for(const b of $('#j-modos').children)b.setAttribute('aria-pressed',String(b===btn));
      const emFamilia=btn.dataset.modo==='casa';
      $('#j-semanas').hidden=$('#j-pessoal').hidden=emFamilia;
      familia.hidden=proprias.hidden=!emFamilia;
      if(emFamilia)painelMes.abrir();else {painelMes.ocultar();desenhar();}
      dialog.scrollTop=0;
    };
    $('#j-semanas .j-periodos').onclick=e=>{
      const b=e.target.closest('[data-periodo]');
      if(!b||b.dataset.periodo===tipo)return;
      tipo=b.dataset.periodo;deslocamento=0;
      for(const x of $('#j-semanas .j-periodos').children)x.setAttribute('aria-pressed',String(x===b));
      desenhar();
    };
    $('#j-voltar').onclick=()=>{deslocamento--;desenhar();};
    $('#j-avancar').onclick=()=>{deslocamento++;desenhar();};
    for(const x of ['#j-periodo','#j-de','#j-ate'])$(x).onchange=desenhar;
    desenhar();
  }
  function financas(d) {
    const acao = (x, k, t) => button('pagamento', t, `data-id="${x.item}" data-op="${k}"`);
    const nomes = { folha: 'Salário bruto', fixa: 'Previsão mensal', vale: 'Vale', consumo: 'Consumo' };
    return `${
      d.financeiro.length
        ? `<details><summary>Pagamentos e previsões</summary>
   ${hint('A previsão não altera a carteira. Ao confirmar, confira o bruto e cada desconto.')}
   ${d.financeiro
     .map(
       (x) => `<article class="j-cartao">
    <b>${nomes[x.tipo]} · ${money(x.centavos)}</b><p>${fmt(x.data)} · ${x.efetivo ? 'Efetivado' : 'Previsto'}</p>
    ${x.inicio ? hint(`${fmt(x.inicio)} a ${fmt(x.fim)} · Líquido de ${money(x.liquido)}`) : ''}
    ${x.origem ? hint('Origem em ' + fmt(x.origem)) : ''}
    ${
      x.revisao
        ? `<strong>Revisar pagamento</strong>${x.revisar ? hint('O bruto menos os descontos difere do líquido. Confira o fechamento no Empresa.') : ''}
    ${x.extrato_manual ? hint('Há um lançamento de valor igual no extrato.') + acao(x, 'conciliar', 'Associar ao extrato') : x.agenda_manual ? hint('Você já tem uma previsão de renda neste mês.') + acao(x, 'associar', 'Associar à previsão') + acao(x, 'substituir', 'Substituir a previsão manual') : ''}
    ${x.extrato_manual || x.agenda_manual ? acao(x, 'separado', 'Manter separados') : ''}`
        : x.tipo === 'folha' && !x.pago && !x.efetivo
          ? acao(x, 'confirmar', 'Confirmar recebimento')
          : ''
    }
   </article>`,
     )
     .join('')}</details>`
        : ''
    }
   ${
     d.historico.length
       ? `<details><summary>Revisar histórico efetivado</summary>
   ${d.historico.map((x) => `<p>${fmt(x.data)} · ${x.tipo === 'entrada' ? 'Entrada' : 'Saída'} de ${money(x.valor * 100)} ${acao(x, 'excluir', 'Excluir do extrato')}</p>`).join('')}</details>`
       : ''
   }`;
  }
  function vinculo(d, pronto) {
    const ativo = d.estado === 'ativo',
      espera = d.estado === 'pendente';
    const botao = button('sincronizar', 'Atualizar agora');
    tela(
      'Vincular Suíri Empresa',
      `<p class="j-chamada">${ativo ? 'Vinculado a ' + esc(d.empresa) : espera ? 'Aguardando autorização' : d.estado === 'expirado' ? 'Pedido expirado' : 'Perfil pessoal'}</p>
  ${
    ativo
      ? `<p>Última sincronização · ${datahora(d.ultima)}</p>${!d.atual ? hint('Sem confirmação recente. O trabalho está oculto para a família.') : ''}
  <p>${d.campos.map((x) => tipos[x]).join(' · ')}</p>${hint('Para ampliar as permissões, desvincule e confirme novamente no Empresa.')}`
      : ''
  }
  ${
    espera
      ? `<p>O pedido termina às ${hora(d.expira)}. Confira a conta e o CNPJ no Empresa. Depois, feche a aba e volte aqui.</p>
   ${hint('Se a empresa não liberou os dados ou já existe um vínculo em outra conta, siga a orientação mostrada no Empresa. Se cancelou por lá, cancele o pedido aqui também.')}
   ${pendente ? button('autorizar', 'Abrir Suíri Empresa', 'class="j-primary"') : hint('Se perdeu a aba de autorização, cancele e inicie outro pedido.')}`
      : ''
  }
  ${
    ativo || espera
      ? `<div class="j-row">${botao}${button('desvincular', espera ? 'Cancelar pedido' : 'Desvincular')}</div>`
      : pronto
        ? `<form id="j-vincular"><label>CNPJ da empresa<input type="text" name="cnpj" autocomplete="off" autocapitalize="characters" maxlength="22" required></label>
    ${hint('A conta profissional e as permissões serão conferidas na página do Empresa. Seu lar só verá o que você escolher compartilhar.')}
    <button type="submit" class="j-primary">Criar pedido</button></form>`
        : hint(
            'A autorização do Suíri Empresa ainda está indisponível. Você pode usar a parte doméstica da Jornada e compartilhar tarefas da casa.',
          )
  }
  ${financas(d)}<div class="j-row">${button('minha', 'Jornada e histórico familiar')}${button('preferencias', 'O que compartilhar')}</div>`,
    );
    if ($('#j-vincular'))
      $('#j-vincular').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.currentTarget,
          cnpj = f.elements.cnpj.value
            .trim()
            .toUpperCase()
            .replace(/[.\/\s-]/g, '');
        if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(cnpj)) return aviso(erros.cnpj);
        f.querySelector('button').disabled = true;
        try {
          const v = versao;
          const { pedido } = await api('iniciar', { cnpj });
          if (v !== versao || !/^[0-9a-f]{64}$/.test(pedido)) return;
          pendente = pedido;
          tentativa = 0;
          await abrir('vinculo');
          agendar();
        } catch (e) {
          aviso(e.message);
          f.querySelector('button').disabled = false;
        }
      };
  }
  function agendar() {
    clearTimeout(timer);
    if (estado?.estado !== 'pendente' || Date.parse(estado.expira) < Date.now() || tentativa >= 22) return;
    timer = setTimeout(() => atualizar(true), Math.min(45000, 2500 * 1.65 ** tentativa++));
  }
  async function abrir(qual, alvo) {
    sessao();
    if (qual === 'coletiva') return coletiva();
    if (!adulto()) return;
    const v = ++versao;
    pagina = qual;
    if (localStorage.getItem(fila()))
      return tela(
        'Desvinculação pendente',
        hint(
          'As importações neste aparelho estão suspensas. Ao reconectar, o servidor receberá a solicitação.',
        ) + button('sincronizar', 'Tentar novamente'),
      );
    if (!navigator.onLine && estado?.geracao)
      return tela(
        'Sem internet',
        hint(
          'Você pode pedir a desvinculação. Ela chegará ao servidor quando este aparelho voltar a ficar online.',
        ) + button('desvincular', 'Desvincular'),
      );
    tela('Jornada e histórico familiar', hint('Consultando seu perfil…'));
    const d = await api('ver');
    if (v !== versao) return;
    conteudo = d;
    estado = { estado: d.estado, geracao: d.geracao, expira: d.expira, ultima: d.ultima, atual: d.atual };
    if (qual === 'minha') jornada(d);
    if (qual === 'vinculo') {
      if (d.estado === 'pendente') agendar();
      const pronto = d.estado === 'livre' && (await api('portal')).pronto;
      if (v === versao) vinculo(d, pronto);
    }
    if (qual === 'preferencias') {
      const kids = d.admin ? await api('criancas') : [];
      if (v === versao) preferencias(d, kids, alvo);
    }
  }
  function nativo(acao) {
    if (navigator.userAgent.includes('SuiriJornada/1')) location.href = 'suiri-native://jornada-' + acao;
  }
  function limparAlertas() {
    nativo('limpar');
  }
  async function enviarFila() {
    const k = fila(),
      geracao = localStorage.getItem(k);
    if (!geracao) return;
    await api('desvincular', { geracao });
    if (localStorage.getItem(k) === geracao) localStorage.removeItem(k);
  }
  async function atualizar(forcar = false) {
    sessao();
    if (atualizando || !window.perfilAtual?.id || document.hidden || !navigator.onLine) return;
    atualizando = true;
    const ctx = contexto;
    try {
      if (adulto()) {
        await enviarFila();
        const ultimo = estado;
        estado = await api('estado');
        if (
          estado.geracao &&
          (forcar || estado.estado === 'pendente' || Date.now() - Date.parse(estado.ultima) > 30000)
        ) {
          estado = await api('sincronizar');
          if (estado.estado === 'pendente') agendar();
          else {
            pendente = '';
            if (!estado.geracao || estado.falha) limparAlertas();
          }
        }
        if ((estado.estado === 'ativo' || ultimo?.estado === 'ativo') && estado.ultima !== ultimo?.ultima) {
          if (window.SuiriJornadaFinanceiro) window.SuiriJornadaFinanceiro();
          else await window.Suiri?.dadosLocais?.invalidar('transacoes', 'agenda_financeira');
        }
        if (estado.estado === 'expirado' || (ultimo?.estado === 'pendente' && estado.estado === 'livre'))
          aviso('Pedido expirado. Inicie outro pelo perfil.');
        if (!estado.geracao || estado.falha)
          document.querySelectorAll('[data-j-folga]').forEach((el) => (el.hidden = true));
        if (estado.estado === 'ativo' && $('[data-j-folga]')) {
          const msg = sugestao(await api('ver'));
          const el = $('[data-j-folga]');
          el.textContent = msg;
          el.hidden = !msg;
        }
        if (dialog.open && pagina === 'vinculo' && (forcar || ultimo?.estado !== estado.estado))
          await abrir('vinculo');
        if (estado.avisos) nativo('avisos');
        else limparAlertas();
      }
      if ($('[data-j-destaque]') && adulto() && window.perfilAtual.permissoes?.familia !== false) {
        const { mostrar } = await api('destaque');
        $('[data-j-destaque]').hidden = !mostrar;
      }
      if (dialog.open && pagina === 'coletiva') await coletiva(inicio, true);
      if (!dialog.open && adulto() && ['#contribuicoes', '#jornada'].includes(location.hash)) {
        const onde = location.hash;
        history.replaceState(null, '', location.pathname + location.search);
        await abrir(onde === '#contribuicoes' ? 'coletiva' : 'minha');
      }
    } catch (e) {
      if (ctx !== ident()) return;
      document.querySelectorAll('[data-j-destaque],[data-j-folga]').forEach((el) => (el.hidden = true));
      if (pagina === 'coletiva' && dialog.open) falha(e);
      else aviso('Sem confirmação do servidor. Tente atualizar novamente.');
      if (estado?.estado === 'pendente') agendar();
    } finally {
      atualizando = false;
    }
  }
  async function acao(btn) {
    const a = btn.dataset.j;
    if (btn.id === 'j-config-empresa') Suiri.closeModal('modal-suiri-config');
    if (['minha', 'vinculo', 'coletiva', 'preferencias'].includes(a)) return abrir(a);
    if (a === 'fechar') return limpar();
    if (a === 'repetir') return abrir(pagina);
    if (a === 'anterior' || a === 'proxima' || a === 'recente')
      return coletiva(a === 'recente' ? undefined : dia(inicio, a === 'anterior' ? -7 : 7));
    if (a === 'agradecer') {
      const pessoa = conteudo.cartoes.find((x) => x.membro === btn.dataset.id);
      if (
        !pessoa ||
        !confirm('Enviar um agradecimento a ' + pessoa.nome + ' pelas contribuições desta semana?')
      )
        return;
      await api('agradecer', { inicio, destino: pessoa.membro, confirmar: true });
      btn.textContent = '♥ Agradeci';
      btn.disabled = true;
      aviso('Agradecimento enviado.');
    }
    if (a === 'autorizar' && /^[0-9a-f]{64}$/.test(pendente)) {
      const url =
        'https://fisaroamazon-arch.github.io/Suiri-empresa/vincular-familia.html#pedido=' + pendente;
      if (navigator.userAgent.includes('SuiriJornada/1')) location.href = url;
      else window.open(url, '_blank', 'noopener,noreferrer');
    }
    if (a === 'sincronizar') {
      tentativa = 0;
      aviso('Atualizando…');
      await atualizar(true);
    }
    if (
      a === 'desvincular' &&
      estado?.geracao &&
      confirm(
        'Encerrar o vínculo ou pedido? As previsões e os dados profissionais serão removidos. Lançamentos já efetivados ficam no extrato para revisão.',
      )
    ) {
      localStorage.setItem(fila(), estado.geracao);
      limparAlertas();
      limpar();
      estado = null;
      if (navigator.onLine)
        try {
          await enviarFila();
          window.SuiriJornadaFinanceiro?.();
          await atualizar();
        } catch {}
      if (localStorage.getItem(fila())) nativo('revogar');
      return abrir('vinculo');
    }
    if (a === 'pagamento') {
      const escolha = btn.dataset.op;
      const alerta = {
        substituir: 'Excluir a previsão manual deste mês e usar a profissional?',
        excluir: 'Excluir este lançamento do extrato? O saldo vai mudar e a sincronização não o recriará.',
        confirmar: 'Confirma que recebeu esta folha? O bruto e os descontos serão lançados na carteira.',
        separado: 'São pagamentos diferentes? Os dois serão mantidos.',
      };
      if (!confirm(alerta[escolha] || 'Associar este item ao registro já existente?')) return;
      await api(a, { item: btn.dataset.id, escolha, confirmar: true, gerado: conteudo.gerado });
      window.SuiriJornadaFinanceiro?.();
      return abrir('vinculo');
    }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-j]');
    if (!b || b.disabled) return;
    e.stopPropagation();
    acao(b).catch(falha);
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    limpar();
  });
  window.addEventListener('pagehide', limpar);
  document.addEventListener('suiri:session-ready', () => atualizar());
  window.addEventListener('online', () => atualizar(true));
  window.addEventListener('offline', () => {
    if (dialog.open) limpar();
    document.querySelectorAll('[data-j-destaque],[data-j-folga]').forEach((n) => (n.hidden = true));
  });
  window.addEventListener('storage', (e) => {
    if (e.key === 'suiri_perfil_ativo' || e.key === fila()) limpar();
  });
  window.cliente?.auth?.onAuthStateChange?.((event, session) => {
    if (
      event === 'SIGNED_OUT' ||
      (session?.user?.id && window.usuarioAtual && session.user.id !== window.usuarioAtual.id)
    ) {
      limparAlertas();
      contexto = '';
      sessao();
      contexto = '';
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (pagina === 'coletiva' || pagina === 'minha') {
        painelMes = null;
        conteudo = null;
        dialog.querySelector('.j-miolo')?.replaceChildren();
      }
      return;
    }
    if (dialog.open && pagina === 'minha') abrir('minha').catch(falha);
    atualizar(true);
  });
  setInterval(() => {
    sessao();
    if (document.hidden || !dialog.open) return;
    if (pagina === 'coletiva') coletiva(inicio, true).catch(falha);
    if (pagina === 'minha') painelMes?.atualizar();
    if (pagina === 'minha' || pagina === 'vinculo')
      api('estado')
        .then((e) => {
          if (!dialog.open || !['minha', 'vinculo'].includes(pagina)) return;
          if (
            estado?.geracao !== e.geracao ||
            estado?.ultima !== e.ultima ||
            (estado?.atual && (e.falha || Date.now() - Date.parse(e.ultima) > 25 * 60000))
          )
            abrir(pagina).catch(falha);
        })
        .catch(() => limpar());
  }, 15000);
  async function resumoIA(){
    if(!adulto())throw Error('Abra seu perfil adulto.');
    const d=await api('ver');
    const inicio=segunda(d.hoje);
    const resumo=(de,ate)=>{
      const r=recorte(d,'todos',de,ate);
      return fmt(de)+' a '+fmt(ate)+' · '+r.casa.length+' em casa · '+r.trabalho.length+' no trabalho · '+duracao(r.segundos);
    };
    return resumo(inicio,d.hoje)+'\n'+resumo(dia(inicio,-7),dia(d.hoje,-7))+'\nComparação parcial até o mesmo dia da semana, conforme os dados sincronizados.';
  }
  window.SuiriJornada = { resumoIA, sessao, abrir: (qual) => abrir(qual).catch(falha), atualizar, limpar };
})();
