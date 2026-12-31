(()=>{
 'use strict';
 const S=window.Suiri, root=document.documentElement, chave='tom-do-dia';
 const controle=document.getElementById('tom-ativo'), painel=document.getElementById('tom-dia');
 let data,perfil;
 function atualizar(){
   data=S.today();
   const p=window.perfilAtual;
   const valido=S.radarPermitido() && ['masculino','m','homem'].includes(String(p.genero||p.sexo).toLowerCase());
   perfil=valido?p.id:null;
   painel.hidden=!perfil;
   controle.checked=!!perfil && S.storage.getItem(chave)==='1';
   const hoje=controle.checked && window.dadosEstadoDiario?.historico?.find(r=>r.data===data);
   const tom=!hoje?'':hoje.fisico<=4||hoje.estresse<=3?'pausa':hoje.fisico>=8?'energia':hoje.estresse>=7?'calma':'reflexao';
   if(tom)root.dataset.tom=tom;else delete root.dataset.tom;
   const legenda={pausa:'Descanso · âmbar',energia:'Energia · verde',calma:'Tranquilidade · azul',reflexao:'Reflexão · violeta'};
   document.getElementById('tom-descricao').textContent=legenda[tom]||(controle.checked?'Registre seu dia em Corpo & Mente.':'Usar as cores do seu registro de hoje.');
 }
 controle.onchange=()=>{
   if(!S.radarPermitido()||perfil!==window.perfilAtual?.id)return atualizar();
   S.storage.setItem(chave,controle.checked?'1':'0');atualizar();
 };
 window.atualizarTomMasculino=atualizar;
 document.addEventListener('suiri:session-ready',atualizar);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)atualizar()});
 window.addEventListener('pageshow',atualizar);
 window.suiriSessaoPronta?.then(ok=>{if(ok)atualizar()});
 setInterval(()=>{if(data!==S.today()||perfil!==window.perfilAtual?.id)atualizar()},60000);
})();
