(()=>{
 'use strict';
 const raiz=document.documentElement, chave='cores-ciclo';
 const estacoes={menstrual:'Inverno',folicular:'Primavera',ovulatoria:'Verão',lutea:'Outono'};
 let dia,perfil,fase;
 function atualizar(valor){
  const p=window.perfilAtual, S=window.Suiri;
  const valido=p?.id && p.id===window.usuarioAtual?.id && !window.modoKidsAtivo &&
   !p.eh_kids && !['dependente','kids'].includes(p.papel) && String(p.genero||p.sexo).toLowerCase()==='feminino';
  perfil=valido?p.id:null;
  fase=String(valor||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  dia=S?.today();
  const painel=document.getElementById('cores-ciclo');
  const ativo=valido && S.storage.getItem(chave)==='1';
  if(ativo && Object.hasOwn(estacoes,fase))raiz.dataset.estacao=fase;
  else delete raiz.dataset.estacao;
  if(!painel)return;
  painel.hidden=!valido;
  const controle=document.getElementById('seguir-ciclo');
  controle.checked=!!ativo;
  controle.onchange=()=>{
   if(!perfil||perfil!==window.perfilAtual?.id||perfil!==window.usuarioAtual?.id)return atualizar(null);
   S.storage.setItem(chave,controle.checked?'1':'0');
   atualizar(fase);
  };
  document.getElementById('legenda-cor').textContent=!ativo?'':raiz.dataset.estacao?
   estacoes[fase]+' · '+({menstrual:'Menstrual',folicular:'Folicular',ovulatoria:'Ovulatória',lutea:'Lútea'})[fase]:
   'Tema manual até atualizar as datas do ciclo.';
 }
 window.coresDoCiclo=atualizar;
 function conferir(){
  if(document.hidden||!perfil)return;
  if(perfil!==window.perfilAtual?.id||perfil!==window.usuarioAtual?.id||window.modoKidsAtivo)return atualizar(null);
  if(!document.getElementById('cores-ciclo'))return;
  if(dia!==window.Suiri.today())window.processarEExibirPrevisao?.();
 }
 document.addEventListener('visibilitychange',conferir);
 window.addEventListener('pageshow',conferir);
 window.addEventListener('storage',e=>{if(perfil&&e.key===window.Suiri.storage.key(chave))atualizar(fase)});
 setInterval(conferir,60000);
})();
