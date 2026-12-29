const {JSDOM}=require('jsdom'),assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
 const {window:w}=new JSDOM('<button id="rotina-nativa" hidden></button>',{runScripts:'outside-only',url:'https://test.invalid/'});
 Object.defineProperty(w.navigator,'userAgent',{value:'SuiriFamiliaAndroid/1 SuiriRotinaNativa/1 SuiriPlay/1'});
 w.usuarioAtual={id:'a'};w.perfilAtual={id:'a'};w.familiaAtualId='f';
 w.Suiri={today:()=> '2026-12-29',podeAbrirTela:()=>true};w.itensMercadoAtual=[{id:'produto',nome_item:'Arroz',no_carrinho:false}];
 w.carregarItensMercado=async()=>{};
 w.atualizarItemMercado=async(id,campo,valor)=>{assert.equal(id,'produto');assert.equal(campo,'no_carrinho');w.itensMercadoAtual[0].no_carrinho=valor};
 w.cliente={};
 w.eval(fs.readFileSync('src/ui/rotina-nativa.js','utf8'));
 const bridge=w.SuiriRotinaNativa;
 await bridge.solicitar(1,'mercado',null);
 assert.equal(bridge.resultado(1).itens[0].titulo,'Arroz');
 await bridge.solicitar(2,'mercado','produto');
 assert.equal(bridge.resultado(2).itens[0].titulo,'✓ Arroz');
 await bridge.solicitar(3,'mercado','invalid');
 assert.match(bridge.resultado(3).erro,/indisponível/);
 w.perfilAtual={id:'kids',eh_kids:true};assert.equal(bridge.resultado(2),null);
 await bridge.solicitar(4,'mercado',null);assert(bridge.resultado(4).erro);
 w.close();
 const p=new JSDOM(fs.readFileSync('index.html','utf8'),{runScripts:'outside-only',url:'https://test.invalid/'});
 Object.defineProperty(p.window.navigator,'userAgent',{value:'SuiriFamiliaAndroid/1 SuiriPlay/1'});
 p.window.SuiriAndroid=()=>{};p.window.Suiri={};
 let calls=0;p.window.fetch=async()=>{calls++;throw Error('não deve consultar APK')};
 p.window.eval(fs.readFileSync('src/ui/download-android.js','utf8'));
 await new Promise(r=>setImmediate(r));assert.equal(calls,0);
 for(const el of p.window.document.querySelectorAll('[data-suiri-download-android]')){assert(el.hidden);assert(!el.querySelector('[data-apk-link]').hasAttribute('href'));}
 p.window.close();console.log('Rotina Android: ações, perfil isolado e atualização exclusiva Play OK');
})().catch(e=>{console.error(e);process.exit(1)});
