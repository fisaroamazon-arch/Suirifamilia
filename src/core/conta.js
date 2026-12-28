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
 const labels=[
 ['Perfil','Profile','Perfil','Profil'],['Agenda','Calendar','Agenda','Agenda'],['Como protegemos seus dados','How we protect your data','Cómo protegemos tus datos','Protection de vos données'],
 ['Gerar convite Google para adulto','Create adult Google invitation','Invitar a un adulto con Google','Inviter un adulte avec Google'],
 ['Prefiro não informar','Prefer not to say','Prefiero no decirlo','Je préfère ne pas répondre'],['Masculino','Male','Masculino','Masculin'],['Feminino','Female','Femenino','Féminin'],
 ['Idioma','Language','Idioma','Langue'],['Entrar','Sign in','Entrar','Connexion'],['Entrar →','Sign in →','Entrar →','Connexion →'],
 ['Criar conta','Create account','Crear cuenta','Créer un compte'],['Continuar com Google','Continue with Google','Continuar con Google','Continuer avec Google'],
 ['Vincular conta Google','Link Google account','Vincular cuenta de Google','Associer un compte Google'],
 ['Configurar biometria','Biometric settings','Configurar biometría','Réglages biométriques'],
 ['Seu e-mail cadastrado','Your email','Tu correo','Votre e-mail'],['Sua senha de acesso','Password','Contraseña','Mot de passe'],
 ['Nome do seu espaço','Space name','Nombre de tu espacio','Nom de votre espace'],['Seu Nome Completo','Full name','Nombre completo','Nom complet'],
 ['Seu E-mail principal','Email','Correo electrónico','E-mail'],['Esqueci a minha senha','Forgot password','Olvidé mi contraseña','Mot de passe oublié'],
 ['Confirmar Cadastro','Confirm registration','Confirmar registro','Confirmer'],
 ['Configurações','Settings','Ajustes','Paramètres'],['Aparência','Appearance','Apariencia','Apparence'],
 ['Início','Home','Inicio','Accueil'],['Família','Family','Familia','Famille'],['Mercado','Shopping','Compras','Courses'],
 ['Finanças','Finances','Finanzas','Finances'],['Calendário','Calendar','Calendario','Calendrier'],['Missões','Tasks','Tareas','Tâches'],
 ['Medicamentos','Medicines','Medicamentos','Médicaments'],['Meu perfil','My profile','Mi perfil','Mon profil'],
 ['Seu CPF (apenas números)','Brazilian CPF (digits only)','CPF brasileño (solo números)','CPF brésilien (chiffres)'],
 ['Crie uma senha (mín. 8 caracteres)','Password (8+ characters)','Contraseña (mín. 8 caracteres)','Mot de passe (8 caractères min.)']
 ];
 const originals=[];
 for(const node of document.querySelectorAll('button,span,h3,h4,input,label,small,option')){
   const attr=node.tagName==='INPUT'?'placeholder':'textContent';
   if(attr==='textContent'&&node.childElementCount)continue;
   const row=labels.find(r=>r[0]===node[attr]?.trim());
   if(row)originals.push({node,attr,row});
 }
 function idioma(user){
   const pref=localStorage.getItem('suiri_lang')||'auto';
   const lang=(pref==='auto'?user?.user_metadata?.locale||navigator.language:pref).split(/[-_]/)[0];
   const i=Math.max(0,['pt','en','es','fr'].indexOf(lang));
   document.documentElement.lang=['pt-BR','en','es','fr'][i];
   for(const {node,attr,row} of originals)if(row.includes(node[attr].trim()))node[attr]=row[i];
   document.querySelectorAll('[data-idioma]').forEach(n=>{n.value=pref;n.onchange=()=>{localStorage.setItem('suiri_lang',n.value);idioma(window.usuarioAtual)}});
 }
 idioma();
 el('bio').hidden=!navigator.userAgent.includes('SuiriBio/1');
 el('convite-info').hidden=!sessionStorage.getItem('convite');
 if(typeof fetch==='function' && (native||!navigator.userAgent.includes('SuiriFamiliaAndroid/'))){
  fetch(SuiriConfig.supabaseUrl+'/auth/v1/settings',{headers:{apikey:SuiriConfig.supabasePublishableKey}})
   .then(r=>r.json()).then(s=>{if(s.external?.google)document.querySelectorAll('[data-google]').forEach(n=>n.hidden=false)}).catch(()=>{});
 }
 window.SuiriConta={
  async google(link=false){
   try{
    if(link&&!adulto())throw Error('Acesse seu perfil adulto.');
    const options={redirectTo:native?'br.com.suirifamilia.app://login-callback':new URL('index.html',location.href).href,skipBrowserRedirect:true,queryParams:{prompt:'select_account'}};
    const {data,error}=await cliente.auth[link?'linkIdentity':'signInWithOAuth']({provider:'google',options});
    if(error)throw error;
    if(new URL(data.url).protocol!=='https:')throw Error('Endereço inválido.');
    location.assign(data.url);
   }catch(e){warn(e)}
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
   idioma(user);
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
