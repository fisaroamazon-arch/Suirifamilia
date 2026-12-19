// Datas de calendário são literais locais. Só instantes passam pelo fuso de São Paulo.
(() => {
  const dia = (s, n = 0) => new Date(Date.parse(s + 'T12:00Z') + 86400000 * n).toISOString().slice(0, 10);
  const segunda = (s) => dia(s, -((new Date(s + 'T12:00Z').getUTCDay() + 6) % 7));
  const texto = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const duracao = (s) =>
    s == null ? 'Sem ponto fechado' : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  const hora = (s) =>
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(s));
  const busca = (m, s) =>
    [m.titulo, ...(m.subtarefas || []).map((t) => t.titulo)].some((t) => texto(t).includes(texto(s)));
  const contar = (lista, fn) =>
    lista.reduce((a, x) => {
      const k = fn(x);
      a[k] = (a[k] || 0) + 1;
      return a;
    }, Object.create(null));
  function recorte(dados, modo, de, ate) {
    const entre = (x) => x.dia >= de && x.dia <= ate;
    const linhas = dados.dados.filter(entre);
    const profissional = modo !== 'casa',
      domestica = modo !== 'trabalho';
    const casa = domestica ? dados.casa.filter(entre) : [];
    const trabalho = profissional
      ? linhas.filter((x) => x.tipo === 'missao').map((x) => ({ ...x.valor, dia: x.dia }))
      : [];
    const dias = profissional
      ? linhas.filter((x) => x.tipo === 'dia').map((x) => ({ ...x.valor, dia: x.dia }))
      : [];
    const somar = (k) => (dias.some((d) => d[k] != null) ? dias.reduce((a, d) => a + (d[k] || 0), 0) : null);
    const missoes = [...casa, ...trabalho].sort((x, y) => Date.parse(y.fim) - Date.parse(x.fim));
    const atividade = contar(missoes, (x) => x.dia);
    const folgas = new Set(
      linhas.filter((x) => x.tipo === 'folga' || x.tipo === 'descanso').map((x) => x.dia),
    );
    let serie = 0,
      maior = 0;
    for (let d = de; d <= ate; d = dia(d, 1)) {
      if (atividade[d] || dias.some((x) => x.dia === d && x.segundos > 0)) serie++;
      else if (!profissional || !folgas.has(d)) serie = 0;
      maior = Math.max(serie, maior);
    }
    const horas = contar(missoes, (x) => hora(x.fim).slice(0, 2) + ' h');
    const categorias = contar(
      missoes,
      (x) =>
        x.categoria ||
        { responsavel: 'Responsável', ajudante: 'Ajudante', finalizou: 'Finalizou' }[x.papel] ||
        'Casa',
    );
    const partes = trabalho.reduce((s, x) => s + x.subtarefas.length, 0);
    return {
      casa,
      trabalho,
      missoes,
      atividade,
      horas,
      categorias,
      partes,
      maior,
      segundos: somar('segundos'),
      xp: somar('xp_centesimos'),
    };
  }
  function comparar(a, b) {
    const grupos = (lista) => {
      const map = new Map();
      for (const x of lista)
        if (x.segundos != null) {
          const k = JSON.stringify([texto(x.titulo), x.papel]);
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(x.segundos);
        }
      return map;
    };
    const anterior = grupos(b.trabalho),
      result = [];
    const media = (v) => Math.round(v.reduce((s, x) => s + x, 0) / v.length);
    for (const [k, v] of grupos(a.trabalho)) {
      const outro = anterior.get(k);
      if (v.length >= 3 && outro?.length >= 3)
        result.push({ titulo: JSON.parse(k)[0], agora: media(v), antes: media(outro) });
    }
    return result;
  }
  function sugestao(d) {
    const tipos = d.preferencia?.lazer ?? ['livre', 'casa', 'familia', 'descanso'];
    const frases = {
      livre: ['Que tal uma caminhada tranquila?', 'Que tal ver o pôr do sol ao ar livre?'],
      casa: [
        'Que tal ouvir um álbum inteiro em casa?',
        'Que tal preparar uma receita com o que você já tem?',
      ],
      familia: ['Que tal uma tarde de jogos em família?', 'Que tal um piquenique em família?'],
      descanso: ['Reserve um tempo só para descansar.', 'Que tal ler algumas páginas sem pressa?'],
    };
    const lista = [0, 1].flatMap((i) => tipos.map((t) => frases[t]?.[i])).filter(Boolean);
    if (d.atual && d.dados.some((x) => x.tipo === 'folga' && x.dia === d.hoje))
      return (
        'Hoje é sua folga! ' +
        (lista[Math.floor(Date.parse(d.hoje + 'T12:00Z') / 86400000) % lista.length] ||
          'Aproveite seu dia do seu jeito.')
      );
    return '';
  }
  const inicioMes = (s, n = 0) => {
    const d = new Date(s.slice(0, 7) + '-01T12:00Z');
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 10);
  };
  function periodo(hoje, tipo, deslocamento = 0) {
    const limite = dia(hoje, -89);
    const inicio = tipo === 'mes' ? inicioMes(hoje, deslocamento) : dia(segunda(hoje), deslocamento * 7);
    const fim = tipo === 'mes' ? dia(inicioMes(inicio, 1), -1) : dia(inicio, 6);
    return { inicio, fim, de: inicio < limite ? limite : inicio, ate: fim > hoje ? hoje : fim,
      parcial: inicio < limite || fim >= hoje };
  }
  // Horas de ponto só podem ser somadas em semanas completas ou nas partes
  // de cada mês confirmadas pelo servidor. Não ratear pelo número de dias.
  function contribuicoes(d, p, tipo) {
    if (!d.campos?.includes('contribuicoes') || tipo === 'outro') return null;
    const semanas = d.dados.filter(x => x.tipo === 'semana' && x.dia <= p.ate && dia(x.dia, 6) >= p.de);
    const valores = semanas.map(x => {
      if (tipo === 'semana') return x.valor;
      if (x.dia.slice(0, 7) === dia(x.dia, 6).slice(0, 7)) return x.valor;
      return x.valor.por_mes?.[p.inicio.slice(0, 7)] || null;
    });
    const esperadas = Math.floor((Date.parse(segunda(p.ate)) - Date.parse(segunda(p.de))) / 604800000) + 1;
    const somar = k => valores.some(x => x?.[k] != null) ? valores.reduce((v, x) => v + (x?.[k] || 0), 0) : null;
    return {
      segundos: somar('segundos_trabalhados'),
      missoes: somar('missoes_concluidas'),
      parcial: p.parcial || !d.atual || semanas.length < esperadas || valores.some(x => !x || x.segundos_trabalhados == null || x.missoes_concluidas == null) || semanas.some(x => x.valor.parcial),
    };
  }
  function atividadePorPeriodo(a, p, tipo) {
    const grupos = [];
    for (let de = p.de; de <= p.ate;) {
      const fim = tipo === 'semana' ? de : dia(segunda(de), 6);
      const ate = fim > p.ate ? p.ate : fim;
      grupos.push({de, ate,
        casa: a.casa.filter(x => x.dia >= de && x.dia <= ate).length,
        trabalho: a.trabalho.filter(x => x.dia >= de && x.dia <= ate).length});
      de = dia(ate, 1);
    }
    return grupos;
  }
  window.JornadaMetricas = { dia, segunda, duracao, hora, busca, recorte, comparar, sugestao, inicioMes, periodo, contribuicoes, atividadePorPeriodo };
})();

