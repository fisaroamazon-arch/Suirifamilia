// Contrato Android em memória. As contas, os retornos e o transporte são fictícios.
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
 const permissions = require('../src/features/assistant/registros.js');
 assert.throws(()=>permissions.requireArea({permissoes:{calendario:false}},'agenda'));
 assert.throws(()=>permissions.requireArea({permissoes:{agenda:false}},'agenda'));
 const { window: w } = new JSDOM(`<body>
   <button id="rotina-nativa"></button>
   <nav id="barra-navegacao-principal">
    <button data-tela="inicio" class="ativo"><span>Painel</span></button>
    <button data-tela="mercado"><span>Mercado</span></button>
    <button data-tela="calendario"><span>Agenda</span></button>
   </nav><p id="suiri-ai-status"></p>
 </body>`, { runScripts:'outside-only', pretendToBeVisual:true, url:'https://test.invalid/' });
 try {
  Object.defineProperty(w.navigator, 'userAgent', { value:'SuiriRotinaNativa/1 SuiriCompose/1' });
  const msg = [], visits = [], writes = [], scopes = [];
  w.SuiriCompose = { postMessage: x => msg.push(JSON.parse(x)) };
  w.usuarioAtual = {id:'pessoaA'};
  w.perfilAtual = {id:'pessoaA',familia_id:'larX',papel:'adulto',permissoes:{}};
  w.familiaAtualId = 'larX';
  w.navegarParaTela = x => visits.push(x);
  w.Suiri = { today: ()=>'2027-01-02', podeAbrirTela: x => ['inicio','mercado','calendario','missoes'].includes(x) };
  w.DadosSuiriIA = {
    key: () => w.modoKidsAtivo || !w.perfilAtual || w.perfilAtual.familia_id !== w.familiaAtualId ? '' : JSON.stringify(w.perfilAtual),
    create: () => ({auth: async area => {scopes.push(area);}})
  };
  w.cliente = { from: name => {
    const list = name === 'compromissos_familia' ? [
     {id:'a',titulo:'Visível',escopo:'casa'},
     {id:'b',titulo:'Restrito',eh_privado:true,criado_por:'outro',escopo:'pessoal'},
     {id:'c',titulo:'Minha agenda',eh_privado:true,criado_por:'pessoaA'}
    ] : [];
    return {select(){return this},eq(){return this},data:list};
  }};
  w.itensMercadoAtual = [{id:'arroz',nome_item:'Arroz',no_carrinho:false}];
  w.carregarItensMercado = async () => true;
  w.atualizarItemMercado = async (id,campo,valor) => {writes.push([id,campo,valor]);w.itensMercadoAtual[0].no_carrinho=valor;};
  w.eval(fs.readFileSync('src/ui/rotina-nativa.js','utf8'));
  await new Promise(r=>setImmediate(r));
  const api=w.SuiriRotinaNativa, nav=w.document.querySelector('nav');
  api.sincronizar();
  const first=msg.at(-1), s=first.sessao;
  assert.ok(s);
  assert.deepEqual(first.secoes,['missoes','mercado','agenda']);
  assert.doesNotMatch(JSON.stringify(first),/pessoaA|larX/);
  assert(!nav.hasAttribute('inert'));
  w.SuiriCompose.onmessage({data: JSON.stringify({sessao:s,ativa:true})});
  assert(nav.hasAttribute('inert'));
  assert(w.document.getElementById('suiri-diagnostico-local'));
  api.ir(s,'calendario');api.ir(s,'javascript:alert(1)');
  assert.deepEqual(visits,['calendario']);
  await api.pedir(s,1,'agenda',null,false);
  assert.deepEqual(msg.at(-1).resultado.itens.map(r=>r.id),['a','c']);
  assert.deepEqual(scopes,['agenda','agenda']);
  await api.pedir(s,2,'mercado','arroz',false);
  assert.deepEqual(writes,[['arroz','no_carrinho',true]]);
  await api.pedir(s,3,'mercado','arroz',false);
  assert(msg.at(-1).resultado.erro);
  assert.equal(writes.length,1);
  w.carregarItensMercado = async () => false;
  await api.pedir(s,4,'mercado',null,false);
  assert(msg.at(-1).resultado.erro);
  let release;
  w.carregarItensMercado = () => new Promise(resolve=>{release=resolve;});
  const late = api.pedir(s,5,'mercado','arroz',true);
  await new Promise(r=>setImmediate(r));
  w.perfilAtual.permissoes.mercado=false;
  api.sincronizar();release(true);await late;
  assert.equal(writes.length,1);
  assert(!msg.some(x=>x.n===5));
  assert(!msg.at(-1).secoes.includes('mercado'));
  assert(!msg.at(-1).abas.some(t=>t.id==='mercado'));
  api.ir(s,'calendario');
  assert.equal(visits.length,1);
  w.modoKidsAtivo=true;api.sincronizar();
  assert.equal(msg.at(-1).sessao,'');
  assert.deepEqual(msg.at(-1).abas,[]);
  assert(!nav.hasAttribute('inert'));
  assert(w.document.getElementById('rotina-nativa').hidden);
  const legacy = new JSDOM('<body><button id="rotina-nativa"></button></body>',{
    runScripts:'outside-only',pretendToBeVisual:true,url:'https://test.invalid/',
    virtualConsole:new (require('jsdom').VirtualConsole)()
  }).window;
  try{
   Object.defineProperty(legacy.navigator,'userAgent',{value:'SuiriRotinaNativa/1 SuiriRotinaCompat/1'});
   legacy.Suiri=w.Suiri;
   legacy.usuarioAtual={id:'b'};
   legacy.perfilAtual={id:'b'};
   legacy.familiaAtualId='larB';
   legacy.cliente={};
   legacy.DadosSuiriIA={key:()=> 'b',create:()=>({auth:async()=>{}})};
   legacy.carregarItensMercado=async()=>true;
   legacy.itensMercadoAtual=[{id:'cafe',nome_item:'Café'}];
   legacy.eval(fs.readFileSync('src/ui/rotina-nativa.js','utf8'));
   const old=legacy.SuiriRotinaNativa;
   old.sincronizar();
   const info=old.retirar()[0];
   assert.equal(info.abas.length,0);
   await old.pedir(info.sessao,7,'mercado',null,false);
   assert.equal(old.retirar().find(x=>x.type==='routine').resultado.itens[0].id,'cafe');
   assert.equal(old.retirar().length,0);
  } finally { legacy.close(); }
  console.log('Compose • navegação, Agenda, privacidade, ações, revogação e Kids OK');
 } finally { w.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
