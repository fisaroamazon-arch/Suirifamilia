(() => {
 const el=id=>document.getElementById(id), val=id=>el(id).value.trim();
 const native=navigator.userAgent.includes('SuiriConta/1');
 const url=new URL(location.href), token=url.searchParams.get('convite');
 if(token && /^[a-f0-9-]{36}$/i.test(token)){
   sessionStorage.setItem('convite',token);
   url.searchParams.delete('convite');history.replaceState(null,'',url);
 }
 const warn=e=>window.mostrarToast(e.message||'Confira os dados e tente novamente.','erro');
 const adulto=()=>window.perfilAtual?.id===window.usuarioAtual?.id && window.perfilAtual && !perfilAtual.eh_kids && perfilAtual.papel!=='dependente';
 el('bio').hidden=!navigator.userAgent.includes('SuiriBio/1');
 el('convite-info').hidden=!sessionStorage.getItem('convite');
 if(typeof fetch==='function' && (native||!navigator.userAgent.includes('SuiriFamiliaAndroid/'))){
  fetch(SuiriConfig.supabaseUrl+'/auth/v1/settings',{headers:{apikey:SuiriConfig.supabasePublishableKey}})
   .then(r=>r.json()).then(s=>{if(s.external?.google)document.querySelectorAll('[data-google]').forEach(n=>n.hidden=false)}).catch(()=>{});
 }
    async function android() {
        const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
        const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
        const hash = hex(new Uint8Array(digest));
        let timer;
        try {
            const token = await new Promise((resolve, reject) => {
                timer = setTimeout(() => reject(Error()), 120000);
                window.suiriGoogleResultado = (key, value) => { if (key === hash) resolve(value); };
                location.assign('suiri-native://google?nonce='+hash);
            });
            if (token === '') return; // Conta não escolhida.
            if (typeof token !== 'string') throw Error();
            const {data, error} = await cliente.auth.signInWithIdToken({provider: 'google', token, nonce});
            if (error || !data?.session) throw Error('Falha ao autenticar com Google.');
            location.reload();
        } finally {
            clearTimeout(timer);
            delete window.suiriGoogleResultado;
        }
    }

 const key='suiri-personal-google',verifier=key+'-code-verifier';
 const pending=()=>sessionStorage.getItem(verifier) && (new URL(location.href).searchParams.has('code')||new URL(location.href).searchParams.has('error'));
 function oauth(session){
   // A sessão principal permanece no cliente padrão. Só o verificador fica na aba.
   let temporary=session?JSON.stringify(session):null;
   return window.supabase.createClient(SuiriConfig.supabaseUrl,SuiriConfig.supabasePublishableKey,{
    auth:{storageKey:key,flowType:'pkce',detectSessionInUrl:false,autoRefreshToken:false,
     storage:{
      getItem:k=>k===verifier?sessionStorage.getItem(k):k===key?temporary:null,
      setItem:(k,v)=>{if(k===verifier)sessionStorage.setItem(k,v);else if(k===key)temporary=v},
      removeItem:k=>{if(k===verifier)sessionStorage.removeItem(k);else if(k===key)temporary=null}
     }}
   }).auth;
 }
 let busy=false;
 window.SuiriConta={
  retornoPendente:pending,
  async retorno(){
    if(!pending())return;
    const target=new URL(location.href),code=target.searchParams.get('code');
    history.replaceState(null,'',target.pathname);
    try{
     if(!code)throw Error('Acesso Google cancelado.');
     const {data,error}=await oauth().exchangeCodeForSession(code);
     if(error||!data?.session)throw Error('Não foi possível confirmar sua conta Google.');
     const {access_token,refresh_token}=data.session;
     const result=await cliente.auth.setSession({access_token,refresh_token});
     if(result.error)throw result.error;
    }finally{sessionStorage.removeItem(verifier)}
  },
  async google(link=false){
   if(busy)return;
   busy=true;
   try{
    if(link&&!adulto())throw Error('Acesse seu perfil adulto.');
    if(!link&&navigator.userAgent.includes('SuiriGoogle/1'))return await android();
    const options={redirectTo:native?'br.com.suirifamilia.app://login-callback':new URL('index.html',location.href).href,skipBrowserRedirect:true,queryParams:{prompt:'select_account'}};
    const session=link?(await cliente.auth.getSession()).data.session:null;
    if(link&&(!session||session.user.id!==window.perfilAtual.id))throw Error('Confira sua sessão.');
    const {data,error}=await oauth(session)[link?'linkIdentity':'signInWithOAuth']({provider:'google',options});
    if(error)throw error;
    const target=new URL(data.url);
    if(target.protocol!=='https:'||![new URL(SuiriConfig.supabaseUrl).origin,'https://accounts.google.com'].includes(target.origin)||!sessionStorage.getItem(verifier))throw Error('Não foi possível iniciar o acesso Google.');
    location.assign(target.href);
   }catch(e){warn(e.message?e:Error('Não foi possível entrar com Google. Use seu e-mail ou tente novamente.'))}
   finally{busy=false}
  },
  async convidar(){
   try{
    if(!adulto()||perfilAtual.papel!=='adm'||el('cad-familiar-modo-kids').checked||val('cad-familiar-papel')!=='adulto')throw Error('Apenas administradores podem convidar adultos.');
    const {data,error}=await cliente.rpc('suiri_convidar_adulto',{p_email:val('cad-familiar-email'),p_nome:val('cad-familiar-nome')});
    if(error)throw error;
    const link=new URL('index.html',location.href);link.searchParams.set('convite',data);
    if(navigator.share)await navigator.share({title:'Convite Suíri',url:link.href});
    else prompt('Copie o link individual. Expira em 48 horas.',link.href);
   }catch(e){if(e.name!=='AbortError')warn(e)}
  },
  async preparar(user){
   window.suiriIdioma?.(user);
   const id=sessionStorage.getItem('convite');
   if(!id)return;
   sessionStorage.removeItem('convite');
   if(!user.app_metadata?.providers?.includes('google')||!confirm('Aceitar o convite com '+user.email+'? Para trocar de conta, cancele e reabra o link após sair.'))return;
   const {error}=await cliente.rpc('suiri_aceitar_adulto',{p_token:id});
   if(error)throw error;
  },
  completar(user){
   el('tela-login').classList.remove('oculto');window.alternarAbaLoginCadastro('cadastro');
   el('cad-email-adm').value=user.email;el('cad-email-adm').disabled=true;
   el('cad-senha-adm').hidden=true;el('cad-nome-adm').value=user.user_metadata?.full_name||'';
   const form=el('bloco-form-cadastro');
   form.querySelector('.btn-sucesso').onclick=async()=>{
    try{
     const cpf=val('cad-cpf-adm');if(!window.validarCPF(cpf))throw Error('Confira o CPF.');
     const {error}=await cliente.rpc('suiri_criar_familia_v7',{p_payload:{nome:val('cad-nome-adm'),nome_familia:val('cad-nome-familia'),cpf:window.limparCPF(cpf),nacionalidade:val('cad-nacionalidade-adm'),genero:val('cad-genero-adm')}});
     if(error)throw error;location.reload();
    }catch(e){warn(e)}
   };
   if(!el('cancel-google')){
    const b=document.createElement('button');b.id='cancel-google';b.textContent='Sair desta conta';b.onclick=async()=>{await cliente.auth.signOut({scope:'local'});location.reload()};form.append(b);
   }
  }
 };
})();
