(()=>{
 const labels=[
 ["(Acesso pela conta do adulto)", "(Access through the adult’s account)", "(Acceso desde la cuenta del adulto)", "(Accès via le compte adulte)"],
 ["Trocar usuário", "Switch user", "Cambiar usuario", "Changer de profil"],
 ["Espaço Mulher", "Women's space", "Espacio femenino", "Espace féminin"],
 ["Espaço Masculino", "Men's space", "Espacio masculino", "Espace masculin"],
 ["Configurações pessoais", "Personal settings", "Ajustes personales", "Paramètres personnels"],
 ["Alterar foto", "Change photo", "Cambiar foto", "Changer la photo"],
 ["Lembretes", "Reminders", "Recordatorios", "Rappels"],
 ["Ativar Alertas", "Enable alerts", "Activar avisos", "Activer les alertes"],
 ["Desafixar todos", "Unpin all", "Desfijar todo", "Tout détacher"],
 ["Nenhum painel fixado", "No pinned panels", "Sin paneles fijados", "Aucun panneau épinglé"],
 ["Todas", "All", "Todas", "Toutes"],
 ["Minhas", "Mine", "Mías", "Les miennes"],
 ["+ Tarefa", "+ Task", "+ Tarea", "+ Tâche"],
 ["Criança", "Child", "Niño", "Enfant"],
 ["Ver Todos", "See all", "Ver todo", "Tout voir"],
 ["No Mercado", "In store", "En la tienda", "En magasin"],
 ["Lista do Mês", "Monthly list", "Lista del mes", "Liste du mois"],
 ["+ Adicionar produto", "+ Add item", "+ Añadir producto", "+ Ajouter un produit"],
 ["Confirmar Compra", "Confirm purchase", "Confirmar compra", "Confirmer les achats"],
 ["Saldo atual", "Current balance", "Saldo actual", "Solde actuel"],
 ["Correção", "Adjustment", "Ajuste", "Correction"],
 ["Registrar valor", "Record amount", "Registrar importe", "Saisir un montant"],
 ["Transferir", "Transfer", "Transferir", "Transférer"],
 ["Cupom fiscal", "Receipt", "Recibo", "Ticket de caisse"],
 ["Distribuição por categoria", "Breakdown by category", "Distribución por categoría", "Répartition par catégorie"],
 ["Exportar PDF", "Export PDF", "Exportar PDF", "Exporter en PDF"],
 ["Filtrar Extrato", "Filter statement", "Filtrar movimientos", "Filtrer le relevé"],
 ["Previsão e economia", "Forecast and savings", "Previsión y ahorro", "Prévisions et épargne"],
 ["Economia mensal", "Monthly savings", "Ahorro mensual", "Épargne mensuelle"],
 ["Ajustar", "Adjust", "Ajustar", "Ajuster"],
 ["Mês Atual", "Current month", "Mes actual", "Mois en cours"],
 ["Todos", "All", "Todos", "Tous"],
 ["Contas", "Bills", "Facturas", "Factures"],
 ["Eventos", "Events", "Eventos", "Événements"],
 ["+ Novo Compromisso", "+ New appointment", "+ Nueva cita", "+ Nouveau rendez-vous"],
 ["Mural de Avisos da Família", "Family noticeboard", "Tablón familiar", "Tableau familial"],
 ["Modo", "Mode", "Modo", "Mode"],
 ["Claro", "Light", "Claro", "Clair"],
 ["Escuro", "Dark", "Oscuro", "Sombre"],
 ["Automático (sistema)", "System default", "Automático (sistema)", "Réglage du système"],
 ["Animações do tema", "Theme animations", "Animaciones del tema", "Animations du thème"],
 ["Cadastrar Familiar", "Add family member", "Añadir familiar", "Ajouter un proche"],
 ["Nome Completo", "Full name", "Nombre completo", "Nom complet"],
 ["Salvar", "Save", "Guardar", "Enregistrer"],
 ["Cancelar", "Cancel", "Cancelar", "Annuler"],
 ["Editar", "Edit", "Editar", "Modifier"],
 ["Voltar", "Back", "Volver", "Retour"],
 ["Fechar", "Close", "Cerrar", "Fermer"],
 ["Hoje", "Today", "Hoy", "Aujourd’hui"],
 ["Tratamentos", "Treatments", "Tratamientos", "Traitements"],
 ["Histórico", "History", "Historial", "Historique"],
 ["Diário", "Journal", "Diario", "Journal"],
 ["Meus medicamentos", "My medicines", "Mis medicamentos", "Mes médicaments"],
 ["Tomei", "I took it", "La tomé", "Prise"],
 ["Não tomei", "I didn't take it", "No la tomé", "Non prise"],
 ["Dose ingerida", "Dose taken", "Dosis tomada", "Dose prise"],
 ["Não ingerida", "Not taken", "No tomada", "Non prise"],
 ["Programada", "Scheduled", "Programada", "Prévue"],
 ["Sem confirmação", "Unconfirmed", "Sin confirmar", "Non confirmée"],
 ["Dose prescrita", "Prescribed dose", "Dosis prescrita", "Dose prescrite"],
 ["Doses confirmadas hoje", "Doses confirmed today", "Dosis confirmadas hoy", "Doses confirmées aujourd’hui"],
 ["Nenhuma dose programada para hoje.", "No doses scheduled today.", "No hay dosis para hoy.", "Aucune dose prévue aujourd’hui."],
 ["+ Adicionar medicamento", "+ Add medicine", "+ Añadir medicamento", "+ Ajouter un médicament"],
 ["Registrar dose avulsa", "Log a one-time dose", "Registrar dosis puntual", "Enregistrer une prise ponctuelle"],
 ["Registrar dose", "Log dose", "Registrar dosis", "Enregistrer une prise"],
 ["Nome do medicamento", "Medicine name", "Nombre del medicamento", "Nom du médicament"],
 ["Unidades por dose", "Units per dose", "Unidades por dosis", "Unités par prise"],
 ["Estoque atual (opcional)", "Current stock (optional)", "Existencias (opcional)", "Stock actuel (facultatif)"],
 ["Avisar quando restarem", "Notify when remaining", "Avisar cuando queden", "Alerter au seuil de"],
 ["Estoque estimado", "Estimated stock", "Existencias estimadas", "Stock estimé"],
 ["unidade(s)", "unit(s)", "unidad(es)", "unité(s)"],
 ["+ Outro horário", "+ Another time", "+ Otro horario", "+ Autre horaire"],
 ["Encerrar tratamento", "End treatment", "Finalizar tratamiento", "Terminer le traitement"],
 ["Mostrar mais", "Show more", "Ver más", "Afficher plus"],
 ["Gerar relatório PDF", "Create PDF report", "Generar informe PDF", "Créer un rapport PDF"],
 ["Início da programação", "Schedule start", "Inicio del programa", "Début du programme"],
 ["Dias de uso", "Days of use", "Días de uso", "Jours de prise"],
 ["Dias de pausa", "Days off", "Días de pausa", "Jours de pause"],
 ["Intervalo em dias", "Interval in days", "Intervalo en días", "Intervalle en jours"],
 ["Intervalo em horas", "Interval in hours", "Intervalo en horas", "Intervalle en heures"],
 ["Renovar receita em", "Prescription renewal", "Renovar receta el", "Renouveler le"],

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
 const words=new Map(labels.map(row=>[row[0],row]));
 let selected=0;
 window.suiriTexto=key=>words.get(key)?.[selected]??key;
 const originals=[];
 for(const node of document.querySelectorAll('button,span,h2,h3,h4,input,label,small,option')){
   const attr=node.tagName==='INPUT'?'placeholder':'textContent';
   if(attr==='textContent'&&node.childElementCount)continue;
   const row=words.get(node[attr]?.trim());
   if(row)originals.push({node,attr,row});
 }
 function idioma(user){
   const pref=localStorage.getItem('suiri_lang')||'auto';
   const lang=String(pref==='auto'?user?.user_metadata?.locale||'pt-BR':pref).toLowerCase().split(/[-_]/)[0];
   const i=Math.max(0,['pt','en','es','fr'].indexOf(lang));
   selected=i;
   document.documentElement.lang=['pt-BR','en','es','fr'][i];
   for(const {node,attr,row} of originals)if(row.includes(node[attr].trim()))node[attr]=row[i];
   document.querySelectorAll('[data-idioma]').forEach(n=>{n.value=pref;n.onchange=()=>{localStorage.setItem('suiri_lang',n.value);idioma(window.usuarioAtual)}});
 }
 window.suiriIdioma=idioma;
 idioma();
})();
