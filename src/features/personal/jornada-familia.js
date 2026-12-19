/* Resumo familiar. O servidor calcula os recortes permitidos, sem títulos de outras pessoas. */
(() => {
  'use strict';
  const { dia, segunda, periodo } = window.JornadaMetricas;
  const esc = s => window.esc(String(s));
  const calendario = new Intl.DateTimeFormat('pt-BR', {month:'long', year:'numeric', timeZone:'UTC'});
  const tituloMes = mes => {
    const nome = calendario.format(new Date(mes + 'T12:00:00Z'));
    return nome[0].toUpperCase() + nome.slice(1);
  };
  const diaCurto = d => d.slice(8);
  const inicioMes = (d, n=0) => {
    const data = new Date(d.slice(0,7) + '-01T12:00:00Z');
    data.setUTCMonth(data.getUTCMonth()+n);
    return data.toISOString().slice(0,10);
  };
  const tarefas = n => n == null ? '—' : n === 1 ? '1 tarefa' : n + ' tarefas';
  function horas(s) {
    if (s == null) return '—';
    if (s > 0 && s < 60) return '&lt;1 min';
    const h = Math.floor(s/3600), m = Math.floor(s%3600/60);
    return h && m ? h+'h'+String(m).padStart(2,'0') : m ? m+' min' : h+'h';
  }
  const somar = (lista,k) => {
    const valores = lista.map(x=>x[k]).filter(n=>Number.isSafeInteger(n) && n>=0);
    return valores.length ? valores.reduce((a,b)=>a+b,0) : null;
  };
  function total(lista) {
    const casa=somar(lista,'casa'), empresa=somar(lista,'empresa');
    return {casa,empresa,segundos:somar(lista,'segundos'),n:casa==null && empresa==null?null:(casa||0)+(empresa||0)};
  }
  function resumir(pessoas) {
    const lista = pessoas.map(p => ({...p, ...total(p.semanas)}));
    lista.sort((a,b)=>(b.n??-1)-(a.n??-1) || (b.segundos??-1)-(a.segundos??-1) ||
      a.nome.localeCompare(b.nome,'pt-BR',{sensitivity:'base'}));
    return {lista, geral:total(lista)};
  }
  const desenhos = {
    casa:'<path d="M3 11 12 3l9 8v9H3zM9 20v-7h6v7"/>',
    empresa:'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V4h8v3M3 12q9 4 18 0M12 12v3"/>',
    horas:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    seta:'<path d="m6 9 6 6 6-6"/>',
  };
  const icone = nome => `<svg class="jm-i-${nome}" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${desenhos[nome]}</svg>`;
  function faixa(x, max) {
    const trecho = k => `<i class="jm-${k}" style="width:${100*(x[k]||0)/Math.max(1,max)}%"></i>`;
    return `<span class="jm-faixa" aria-hidden="true">${trecho('casa')}${trecho('empresa')}</span>`;
  }
  function semanas(p) {
    const max=Math.max(1,...p.semanas.map(s=>total([s]).n||0));
    return `<table aria-label="Períodos de ${esc(p.nome)}"><thead><tr><th scope="col">Dias</th><th scope="col">Casa</th><th scope="col">Empresa</th><th scope="col">Horas</th></tr></thead>
      <tbody>${p.semanas.map(s=>`<tr><th scope="row">${s.de.slice(8)}/${s.de.slice(5,7)}${s.ate===s.de?'':'–'+s.ate.slice(8)+'/'+s.ate.slice(5,7)}${faixa(s,max)}</th><td>${s.casa??'—'}</td><td>${s.empresa??'—'}</td><td>${horas(s.segundos)}</td></tr>`).join('')}</tbody></table>
      ${p.semanas.some(s=>s.parcial)?'<small>Período parcial. Só entram horas de ponto fechado e tarefas confirmadas.</small>':''}`;
  }
  function pessoa(p,max,eu) {
    const item=(k,t,n)=>`<span>${icone(k)}<span class="jm-leitor">${t} </span>${n??'—'}</span>`;
    const oculto=p.n==null && p.segundos==null;
    return `<details class="jm-pessoa" data-membro="${esc(p.membro)}">
      <summary>
        <span class="jm-nome">${esc(p.nome)}${p.membro===eu?' <small>(você)</small>':''}</span>
        <span class="jm-conta">${oculto?'Sem dados':tarefas(p.n)}</span>${icone('seta')}
        ${faixa(p,max)}
        <span class="jm-valores">${item('casa','Tarefas em casa',p.casa)}${item('empresa','Tarefas na empresa',p.empresa)}${item('horas','Tempo na empresa',horas(p.segundos))}</span>
      </summary>${oculto?'<small>Nenhum total disponível neste período.</small>':semanas(p)}
    </details>`;
  }
  function grafico(pessoas, eu, tipo = 'mes') {
    const {lista,geral:g}=resumir(pessoas);
    const max=Math.max(1,...lista.map(p=>p.n||0));
    const bloco=(k,t,n)=>`<div>${icone(k)}<strong>${n??'—'}</strong><span>${t}</span></div>`;
    const falta=lista.some(p=>p.casa==null || p.empresa==null || p.segundos==null || p.semanas.some(s=>s.casa==null||s.empresa==null||s.segundos==null));
    return `<div class="jm-totais" role="group" aria-label="Totais do período">
      ${bloco('casa','Em casa',g.casa)}${bloco('empresa','Na empresa',g.empresa)}${bloco('horas','Horas de trabalho',horas(g.segundos))}
    </div>
    <div class="jm-titulo"><h3>Por pessoa</h3><small>Toque para ver os detalhes</small></div>
    ${lista.map(p=>pessoa(p,max,eu)).join('') || '<p>Sem registros neste período.</p>'}
    ${falta?'<small class="jm-nota">O traço indica dados indisponíveis ou privados. Os totais somam apenas o que você pode ver.</small>':''}`;
  }
  // Usa exclusivamente os recortes autorizados de cada mês. Uma semana que
  // atravessa meses consulta os dois, sem duplicar ou estimar contribuições.
  function juntarSemana(respostas, de, ate) {
    const mapa = new Map();
    for (const r of respostas) {
      for (const p of r.pessoas) {
        if (!mapa.has(p.membro)) mapa.set(p.membro,{nome:p.nome,membro:p.membro,semanas:[]});
        const alvo=mapa.get(p.membro);
        for(const s of p.semanas) if(s.de>=de && s.ate<=ate) alvo.semanas.push(s);
      }
    }
    return [...mapa.values()].map(p=>({...p,semanas:p.semanas.sort((a,b)=>a.de.localeCompare(b.de))}));
  }
  function iniciar(el,hoje,consultar,selecionar) {
    const limite=dia(hoje,-89);
    let tipo='mes', deslocamento=0, seq=0, assinatura='', ocupado=false;
    el.innerHTML=`<div class="j-periodos" role="group" aria-label="Tipo de resumo familiar"><button type="button" data-fam-periodo="semana" aria-pressed="false">Semana</button><button type="button" data-fam-periodo="mes" aria-pressed="true">Mês</button></div>
      <nav aria-label="Período da família"><button type="button" aria-label="Período anterior" data-passo="-1">‹</button><div class="jm-periodo"><strong></strong><small></small></div><button type="button" aria-label="Próximo período" data-passo="1">›</button></nav>
      <div class="jm-grafico"></div>
      <div class="j-row"><button type="button" data-j="preferencias">O que compartilhar</button></div>`;
    const area=el.querySelector('.jm-grafico'), controles=el.querySelectorAll('[data-passo]');
    async function carregar(rever=false) {
      if(el.hidden||!el.isConnected||document.hidden||(rever&&ocupado))return;
      const v=++seq, p=periodo(hoje,tipo,deslocamento), {de,ate}=p;
      ocupado=true;
      const datas=d=>d.split('-').reverse().join('/');
      const meses=[...new Set([inicioMes(de),inicioMes(ate)])];
      if(!rever) {
        assinatura='';
        el.querySelector('nav strong').textContent=tipo==='mes'?tituloMes(p.inicio):deslocamento===0?'Esta semana':deslocamento===-1?'Semana anterior':'Semana de '+datas(p.inicio);
        el.querySelector('nav small').textContent=datas(de)+' a '+datas(ate)+(p.parcial?' · Parcial':'');
        controles[0].disabled=periodo(hoje,tipo,deslocamento-1).fim<limite;
        controles[1].disabled=deslocamento>=0;
        area.innerHTML='<p role="status" class="j-info">Consultando o período…</p>';
        selecionar(de,ate);
      }
      try {
        const respostas=await Promise.all(meses.map(consultar));
        if(v!==seq||!el.isConnected||el.hidden||document.hidden)return;
        if(respostas.some((r,i)=>r.mes!==meses[i]||!Array.isArray(r.pessoas)))throw Error();
        const pessoas=tipo==='mes'?respostas[0].pessoas:juntarSemana(respostas,de,ate);
        const nova=JSON.stringify(pessoas);
        if(nova===assinatura)return;
        const abertos=new Set([...area.querySelectorAll('details[open]')].map(p=>p.dataset.membro));
        area.innerHTML=grafico(pessoas,window.perfilAtual.id,tipo);
        for(const p of area.querySelectorAll('details'))p.open=abertos.has(p.dataset.membro);
        assinatura=nova;
      } catch {
        if(v!==seq||!el.isConnected||el.hidden||document.hidden)return;
        assinatura='';
        area.innerHTML='<p role="status" class="j-info">Não foi possível consultar a família agora.</p><button type="button" data-repetir-mes>Consultar novamente</button>';
      } finally {if(v===seq)ocupado=false;}
    }
    el.onclick=e=>{
      const b=e.target.closest('[data-passo]'), t=e.target.closest('[data-fam-periodo]');
      if(b&&!b.disabled){deslocamento+=+b.dataset.passo;carregar();}
      else if(t&&t.dataset.famPeriodo!==tipo) {
        tipo=t.dataset.famPeriodo;deslocamento=0;
        el.querySelectorAll('[data-fam-periodo]').forEach(x=>x.setAttribute('aria-pressed',String(x===t)));
        carregar();
      } else if(e.target.closest('[data-repetir-mes]'))carregar();
    };
    return {abrir:()=>carregar(),atualizar:()=>carregar(true),ocultar(){seq++;ocupado=false;area.replaceChildren();assinatura='';}};
  }
  window.JornadaFamilia={iniciar, resumir, inicioMes, juntarSemana};
})();

