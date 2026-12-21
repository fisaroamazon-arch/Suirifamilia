/* Planejamento de horários definidos pela pessoa, nunca prescrição. */
((root) => {
  'use strict';
  const DAY = 86400000, HOUR = 3600000;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const isoDay = n => new Date(n).toISOString().slice(0,10);
  const dayNum = s => Date.parse(s+'T00:00:00Z');
  const dateValid = s => datePattern.test(s || '') && Number.isFinite(dayNum(s)) && isoDay(dayNum(s)) === s;
  const addDays = (s,n) => isoDay(dayNum(s)+n*DAY);
  const fusoPadrao = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  const formatos = new Map();
  function parts(ms, zone) {
    if (!formatos.has(zone)) formatos.set(zone,new Intl.DateTimeFormat('en-CA',{
      timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
    }));
    return Object.fromEntries(formatos.get(zone).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
  }
  function local(ms, zone) {
    const p=parts(ms,zone);
    return {dia:p.year+'-'+p.month+'-'+p.day,hora:p.hour+':'+p.minute};
  }
  function instant(day,time,zone) {
    const alvo=Date.parse(day+'T'+time+':00Z');
    let n=alvo;
    for(let i=0;i<4;i++){
      const p=parts(n,zone), wall=Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'Z');
      if(wall===alvo)return n;
      n+=alvo-wall;
    }
    // Horário civil inexistente em mudança de fuso: não inventar uma dose.
    return NaN;
  }
  const num = (n,min,max) => Number.isInteger(n)&&n>=min&&n<=max;
  function validar(a) {
    if(!a || !dateValid(a.inicio) || (a.fim && (!dateValid(a.fim)||a.fim<a.inicio)))throw new Error('Confira as datas do tratamento.');
    if(!['fixos','intervalo','dias','semanal','mensal','ciclo','necessario'].includes(a.modo))throw new Error('Escolha uma frequência.');
    try{parts(Date.now(),a.fuso);}catch{throw new Error('Fuso horário inválido.');}
    if(a.modo!=='necessario' && (!Array.isArray(a.horarios)||!a.horarios.length||a.horarios.length>24||new Set(a.horarios).size!==a.horarios.length||a.horarios.some(t=>!timePattern.test(t))))throw new Error('Informe horários válidos, sem repetições.');
    if(a.modo==='intervalo'&&(!num(a.intervalo,1,168)||a.horarios.length!==1))throw new Error('Informe o primeiro horário e o intervalo de 1 a 168 horas.');
    if(a.modo==='dias'&&!num(a.dias,1,365))throw new Error('Informe o intervalo em dias (1 a 365).');
    if(a.modo==='semanal'&&(!Array.isArray(a.semanal)||!a.semanal.length||a.semanal.some(d=>!num(d,0,6))))throw new Error('Selecione os dias da semana.');
    if(a.modo==='mensal'&&!num(a.dia_mes,1,31))throw new Error('Informe um dia de 1 a 31.');
    if(a.modo==='ciclo'&&(!num(a.uso,1,365)||!num(a.pausa,0,365)))throw new Error('Informe os dias de uso e pausa conforme a prescrição.');
    return a;
  }
  function gerar(a, de, ate) {
    validar(a);
    if(!dateValid(de)||!dateValid(ate)||ate<de||dayNum(ate)-dayNum(de)>366*DAY)throw new Error('Intervalo de visualização inválido.');
    if(a.modo==='necessario')return [];
    const inicio=de>a.inicio?de:a.inicio, fim=a.fim&&a.fim<ate?a.fim:ate, saida=[];
    if(inicio>fim)return saida;
    const dentro=ms=>{if(!Number.isFinite(ms))return; const l=local(ms,a.fuso);if(l.dia>=inicio&&l.dia<=fim)saida.push({ms,dia:l.dia,hora:l.hora,iso:new Date(ms).toISOString()});};
    if(a.modo==='intervalo'){
      const anchor=instant(a.inicio,a.horarios[0],a.fuso), passo=a.intervalo*HOUR;
      if(!Number.isFinite(anchor))throw new Error('O horário inicial não existe neste fuso e data.');
      const lower=dayNum(inicio)-2*DAY, upper=dayNum(fim)+3*DAY;
      for(let t=anchor+Math.max(0,Math.ceil((lower-anchor)/passo))*passo;t<upper;t+=passo)dentro(t);
    }else{
      for(let d=inicio;d<=fim;d=addDays(d,1)){
        const delta=Math.round((dayNum(d)-dayNum(a.inicio))/DAY);
        if(a.modo==='dias'&&delta%a.dias!==0)continue;
        if(a.modo==='semanal'&&!a.semanal.includes(new Date(dayNum(d)).getUTCDay()))continue;
        if(a.modo==='mensal'&&Number(d.slice(-2))!==a.dia_mes)continue;
        if(a.modo==='ciclo'&&delta%(a.uso+a.pausa)>=a.uso)continue;
        for(const h of a.horarios)dentro(instant(d,h,a.fuso));
      }
    }
    return saida.sort((a,b)=>a.ms-b.ms);
  }
  function doses(t, de, ate) {
    const d=t.dados, revs=d.revisoes||[], fim=d.encerrado_em ? Date.parse(d.encerrado_em):Infinity;
    return revs.flatMap((r,i)=>{
      const a=Date.parse(r.desde), b=Math.min(fim,revs[i+1]?Date.parse(revs[i+1].desde):Infinity);
      return gerar(r.agenda,de,ate).filter(x=>x.ms>=a&&x.ms<b).map(x=>({...x,tratamento:t.id,chave:r.id+':'+x.iso,nome:r.nome,dose:r.dose,quantidade:r.quantidade,agenda:r.agenda}));
    });
  }
  function ultimos(registros) {
    const out=new Map();
    for(const r of registros){
      const k=r.tratamento_id+'|'+r.chave, old=out.get(k);
      if(!old||Date.parse(r.alterado_em)>Date.parse(old.alterado_em)||(r.alterado_em===old.alterado_em&&r.id>old.id))out.set(k,r);
    }
    return out;
  }
  function estado(d,log,now=Date.now()){
    const r=log.get(d.tratamento+'|'+d.chave);
    return r?.estado==='ingerida'||r?.estado==='nao_ingerida'?r.estado:d.ms<=now?'sem_registro':'programada';
  }
  const api={validar,gerar,doses,ultimos,estado,local,instant,addDays,dateValid,fusoPadrao};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.SuiriMedicamentosAgenda=api;
})(typeof window!=='undefined'?window:globalThis);
