const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
(async()=>{
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.org/Suirifamilia/index.html'});
 const {document,sessionStorage,localStorage}=dom.window;
 let target,authUrl,session;
 const ctx={document,sessionStorage,localStorage,history:dom.window.history,navigator:{userAgent:'test'},crypto,URL,URLSearchParams,TextEncoder,TextDecoder,atob,btoa,Headers,Request,Response,AbortController,console,setTimeout,clearTimeout,setInterval,clearInterval,
 location:{href:document.URL,assign:v=>target=new URL(v)},SuiriConfig:{supabaseUrl:'https://mock.supabase.co',supabasePublishableKey:'test'},
 cliente:{auth:{setSession:async s=>{session=s;return {}},getSession:async()=>({data:{session:{access_token:'test',refresh_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'1'}}}})}},
 mostrarToast:m=>{throw Error(m)},
 fetch:async(input,opts)=>{
 const url=new URL(input);
 if(url.pathname.endsWith('/settings'))return Response.json({external:{google:true}});
 if(url.pathname.endsWith('/authorize')){authUrl=url;return Response.json({url:'https://accounts.google.com/test'})}
 assert.equal(url.pathname,'/auth/v1/token');
 const body=JSON.parse(opts.body);
 assert.equal(body.auth_code,'test-code');assert.ok(body.code_verifier);
 return Response.json({access_token:'fake',refresh_token:'test',expires_in:3600,user:{id:'1'}});
 }};
 ctx.window=ctx;ctx.self=ctx;vm.createContext(ctx);
 for(const path of ['vendor/supabase-2.49.8.js','src/core/conta.js'])vm.runInContext(fs.readFileSync(path,'utf8'),ctx,{filename:path});
 await ctx.SuiriConta.google();
 assert.equal(target.searchParams.get('code_challenge_method'),'s256');
 assert.equal(target.searchParams.get('provider'),'google');
 ctx.location.href=document.URL+'?code=test-code';
 assert.ok(ctx.SuiriConta.retornoPendente());
 await ctx.SuiriConta.retorno();assert.equal(session.access_token,'fake');
 ctx.usuarioAtual=ctx.perfilAtual={id:'1',papel:'adm'};
 await ctx.SuiriConta.google(true);
 assert.equal(authUrl.searchParams.get('code_challenge_method'),'s256');
 assert.equal(target.origin,'https://accounts.google.com');
 assert.equal(localStorage.length,0);
 dom.window.close();console.log('SDK Google PKCE, retorno e vínculo simulados OK');
})().catch(e=>{console.error(e.stack.slice(-900));process.exit(1)});
