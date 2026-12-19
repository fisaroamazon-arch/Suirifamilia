(() => {
  'use strict';
  const { dia, segunda, duracao, hora, busca, recorte, comparar, sugestao } = window.JornadaMetricas;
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
  function graficos(d, a, modo, de, ate) {
    const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 86400000) + 1;
    const anterior = dia(de, -dias);
    const b = anterior >= dia(d.hoje, -89) ? recorte(d, modo, anterior, dia(de, -1)) : null;
    const calendario = [],
      semanas = new Map();
    for (let x = de; x <= ate; x = dia(x, 1)) {
      const n = a.atividade[x] || 0;
      calendario.push(
        `<span class="j-dia" data-n="${Math.min(3, n)}" title="${fmt(x)} · ${n}"><span class="j-sr">${fmt(x)}, ${n} conclusões</span><span aria-hidden="true">${+x.slice(8)}</span></span>`,
      );
      const chave = fmt(segunda(x)).slice(0, 5);
      semanas.set(chave, (semanas.get(chave) || 0) + n);
    }
    const colab = a.trabalho.filter((x) => x.papel === 'ajudante').length;
    const marco = [
      [a.missoes.length >= 100, '100 missões'],
      [a.partes >= 1000, '1.000 subtarefas'],
      [a.segundos >= 360000, '100 horas em missões'],
      [a.maior >= 30, '30 dias de constância'],
      [colab > 0, 'Colaboração'],
    ]
      .filter((x) => x[0])
      .map((x) => x[1]);
    const meses = new Map();
    const mes = (k) => {
      if (!meses.has(k)) meses.set(k, { n: 0, xp: null, tempo: null });
      return meses.get(k);
    };
    if (modo !== 'casa')
      for (const m of d.meses) {
        const t = mes(m.mes.slice(0, 7));
        t.n = m.tarefas;
        t.tempo = m.segundos;
        t.xp = m.xp;
      }
    const noventa = recorte(d, modo, dia(d.hoje, -89), d.hoje);
    for (const m of noventa.missoes) mes(m.dia.slice(0, 7)).n++;
    if (modo !== 'casa')
      for (const x of d.dados.filter((x) => x.tipo === 'dia')) {
        const t = mes(x.dia.slice(0, 7));
        if (x.valor.segundos != null) t.tempo += x.valor.segundos;
        if (x.valor.xp_centesimos != null) t.xp += x.valor.xp_centesimos;
      }
    return `<details><summary>Evolução e constância</summary>
  ${hint(`${plural(a.missoes.length, 'conclusão', 'conclusões')} em ${plural(Object.keys(a.atividade).length, 'dia', 'dias')}. Maior sequência registrada de ${plural(a.maior, 'dia', 'dias')}.`)}
  ${
    b
      ? barras('Comparação de períodos', [
          ['Selecionado', a.missoes.length],
          ['Anterior', b.missoes.length],
        ]) +
        comparar(a, b)
          .map((x) => hint(`${esc(x.titulo)} · média de ${duracao(x.agora)}. Antes, ${duracao(x.antes)}.`))
          .join('')
      : hint('O período anterior completo está fora dos 90 dias.')
  }
  ${
    modo === 'geral' && d.campos?.includes('missoes')
      ? barras('Conclusões', [
          ['Casa', a.casa.length],
          ['Trabalho', a.trabalho.length],
        ])
      : ''
  }
  ${barras('Por semana de início', [...semanas])}
  ${barras('Categorias e participação', Object.entries(a.categorias))}
  ${barras('Horário das conclusões', Object.entries(a.horas).sort())}
  <h4>Intensidade diária</h4><small>Segunda a domingo · A cor se intensifica de 1 a 3 ou mais conclusões.</small>
  <div class="j-cal" style="--inicio:${((new Date(de + 'T12:00Z').getUTCDay() + 6) % 7) + 1}">${calendario.join('')}</div>
  <h4>Conquistas no período</h4>${hint(marco.join(' · ') || 'Suas conquistas aparecem aqui.')}
  </details><details><summary>Retrospectiva mensal</summary>
  ${
    [...meses]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(
        ([k, x]) =>
          `<p><b>${k.split('-').reverse().join('/')}</b> · ${plural(x.n, 'conclusão', 'conclusões')} ${x.tempo != null ? ' · ' + duracao(x.tempo) : ''} ${x.xp != null ? ' · ' + x.xp / 100 + ' XP' : ''}</p>`,
      )
      .join('') || hint('Sem registros neste período.')
  }
  <small>Meses nos limites do histórico podem estar incompletos.</small></details>`;
  }
  function jornada(d) {
    const s = segunda(d.hoje),
      anterior = dia(s, -7);
    const resumo = (sem, t) =>
      `<article class="j-cartao"><div class="j-semana-data"><h4>${t}</h4><small>${fmt(sem)} a ${fmt(dia(sem, 6))}</small></div>${indicadores(semanaPessoal(d, sem), true)}</article>`;
    tela(
      'Jornada e histórico familiar',
      `${sugestao(d) ? hint(sugestao(d)) : ''}
   <div class="j-row" id="j-modos">${[
     ['geral', 'Visão geral'],
     ['casa', 'Família'],
     ['trabalho', 'Profissional'],
   ]
     .map(([k, l]) => button('modo', l, `data-modo="${k}" aria-pressed="${k === 'geral'}"`))
     .join('')}</div>
   <section id="j-mes" hidden aria-label="Resumo mensal da família"></section>
   <div id="j-filtros">
   <section id="j-semanas" aria-labelledby="j-semanas-titulo">
     <h3 id="j-semanas-titulo">Minhas semanas</h3>
     ${resumo(s, 'Esta semana · Parcial')}${resumo(anterior, 'Semana anterior')}
   </section>
   <label>Período<select id="j-periodo">${[[1, 'Hoje'], [0, 'Ontem'], ...[7, 15, 30, 60, 90].map((x) => [x, x + ' dias']), [-1, 'Personalizado']].map(([n, t]) => `<option value="${n}" ${n === 7 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
   <div class="j-row" id="j-intervalo" hidden>${[
     ['de', 'De', dia(d.hoje, -6)],
     ['ate', 'Até', d.hoje],
   ]
     .map(
       ([k, l, x]) =>
         `<label>${l}<input id="j-${k}" type="date" value="${x}" min="${dia(d.hoje, -89)}" max="${d.hoje}"></label>`,
     )
     .join('')}</div>
   </div>
   <details id="j-minhas-tarefas" hidden><summary>Minhas tarefas em casa</summary></details>
   <div id="j-pessoal">
   <div id="j-resultados"></div>
   ${d.agradecimentos.map((o) => hint(`${esc(o.nome)} agradeceu sua contribuição na semana de ${fmt(o.inicio)}. ♥`)).join('')}
   <div class="j-row">${button('preferencias', 'O que minha família pode ver')}</div></div>`,
    );
    function desenhar(periodo) {
      const modo = $('#j-modos [aria-pressed=true]').dataset.modo;
      const n = +$('#j-periodo').value;
      $('#j-intervalo').hidden = n !== -1;
      const de = periodo?.de ?? (n === -1 ? $('#j-de').value : dia(d.hoje, n === 0 ? -1 : 1 - n)),
        ate = periodo?.ate ?? (n === -1 ? $('#j-ate').value : dia(d.hoje, n === 0 ? -1 : 0));
      const el = $('#j-resultados');
      if (!de || !ate || de > ate || ate > d.hoje || de < dia(d.hoje, -89)) {
        el.innerHTML = hint('Escolha datas válidas nos últimos 90 dias.');
        return;
      }
      const a = recorte(d, modo, de, ate);
      const xp = d.campos?.includes('xp')
        ? d.dados.reduce((v, x) => v + (x.tipo === 'dia' ? x.valor.xp_centesimos || 0 : 0), 0) +
          d.meses.reduce((v, x) => v + (x.xp || 0), 0)
        : null;
      el.innerHTML = `<article class="j-cartao">
   <small>${fmt(de)} a ${fmt(ate)} · São Paulo</small>
   ${modo !== 'trabalho' ? `<h3>${plural(a.casa.length, 'tarefa em casa', 'tarefas em casa')}</h3>` : ''}
   ${modo !== 'casa' && d.campos?.includes('missoes') ? `<h3>${plural(a.trabalho.length, 'missão no trabalho', 'missões no trabalho')}</h3><p>${plural(a.partes, 'subtarefa', 'subtarefas')}</p>` : ''}
   ${a.segundos != null ? hint(duracao(a.segundos) + ' em missões') : ''}
   ${a.xp != null ? hint((a.xp / 100).toLocaleString('pt-BR') + ' XP profissionais no período') : ''}
   ${modo !== 'casa' && !d.atual ? hint(d.estado === 'ativo' ? 'Atualização pendente. Último retrato confirmado.' : 'O perfil ainda não tem um vínculo ativo.') : ''}
   </article>
   <details><summary>Minha evolução em XP</summary><p>Casa · ${d.xp_casa || 0} XP</p>
   ${xp == null ? hint('XP profissional indisponível.') : `<p>Trabalho · ${xp / 100} XP</p><strong>Total pessoal · ${(d.xp_casa || 0) + xp / 100} XP</strong>${hint('O total usa o histórico disponível. Só o XP da casa entra no ranking familiar.')}`}</details>
   ${graficos(d, a, modo, de, ate)}
   <label>Buscar nas conclusões<input type="search" id="j-busca" placeholder="Título ou subtarefa"></label>
   <div id="j-lista"></div>`;
      const lista = () => {
        const filtradas = a.missoes.filter((m) => busca(m, $('#j-busca').value));
        $('#j-lista').innerHTML =
          filtradas
            .map(
              (
                m,
              ) => `<details><summary>${esc(m.titulo)}<small>${fmt(m.dia)} · ${hora(m.fim)}</small></summary>
      ${esc({ responsavel: 'Responsável', ajudante: 'Ajudante', finalizou: 'Finalizou' }[m.papel] || m.categoria || 'Família')}
      ${m.segundos != null ? ' · ' + duracao(m.segundos) : ''}
      ${(m.subtarefas || []).map((t) => `<p>✓ ${esc(t.titulo)}${t.opcional ? ' · opcional' : ''}${t.fim ? ' · ' + hora(t.fim) : ''}${t.segundos != null ? ' · ' + duracao(t.segundos) : ''}</p>`).join('')}</details>`,
            )
            .join('') || hint('Nenhuma conclusão encontrada.');
      };
      $('#j-busca').oninput = lista;
      lista();
    }
    const familia = $('#j-mes'), proprias = $('#j-minhas-tarefas'), resultados = $('#j-resultados');
    painelMes = JornadaFamilia.iniciar(familia, d.hoje, mes => api('ver', { mes_familiar: mes }), (de, ate) => {
      desenhar({de, ate});
      proprias.open = false;
    });
    $('#j-modos').onclick = (e) => {
      const btn = e.target.closest('[data-modo]');
      if (!btn || btn.getAttribute('aria-pressed') === 'true') return;
      for (const b of $('#j-modos').children) b.setAttribute('aria-pressed', String(b === btn));
      const emFamilia = btn.dataset.modo === 'casa';
      $('#j-filtros').hidden = $('#j-pessoal').hidden = emFamilia;
      familia.hidden = proprias.hidden = !emFamilia;
      if (emFamilia) {
        proprias.append(resultados);
        painelMes.abrir();
      } else {
        painelMes.ocultar();
        $('#j-pessoal').prepend(resultados);
        desenhar();
      }
      dialog.scrollTop = 0;
    };
    for (const x of ['#j-periodo', '#j-de', '#j-ate']) $(x).onchange = () => desenhar();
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
  window.SuiriJornada = { sessao, abrir: (qual) => abrir(qual).catch(falha), atualizar, limpar };
})();
