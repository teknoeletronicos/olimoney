/* ============================================================
   INICIALIZAÇÃO
   Ponto de entrada: verifica sessão e escuta eventos do Supabase Auth. Deve ser o ÚLTIMO script carregado.
   ============================================================ */
"use strict";
const cameFromEmailLink = /type=(signup|email|magiclink|invite|email_change)/.test(location.hash);   // abriu pelo link de confirmação do e-mail
async function init(){
  try{
    try{ const lim = +localStorage.getItem('olimoney_autologout_min')||0; setAutoLogoutMinutes(lim); }catch(e){}
    const {data:{session}} = await sb.auth.getSession();
    if(session && recoveryPending){ showAuthScreen(); setAuthMode('reset'); }       // veio do link "redefinir senha"
    else if(session && inactiveTooLong()){ await sb.auth.signOut(); showAuthScreen(); showAuthMsg('Você foi desconectado por inatividade. Entre novamente.','ok'); }
    else if(session){ await onAuthed(session.user); }
    else { showAuthScreen(); }
  }catch(e){ showAuthScreen(); showToast('Erro ao verificar sessão: ' + e.message); }

  sb.auth.onAuthStateChange((event, session)=>{
    if(event==='PASSWORD_RECOVERY'){ recoveryPending = true; showAuthScreen(); setAuthMode('reset'); return; }
    if(event==='SIGNED_OUT'){
      currentUser = null;
      state = emptyState();   // limpa TODOS os dados ao sair (inclui fornecedores/peças)
      license = { trialStart: null, licensed: false, email: '', plano: null, ciclo: null, planoAte: null, assinaturaStatus: null };
      document.getElementById('authEmail').value='';
      document.getElementById('authPassword').value='';
      profile = {};
      BUSINESS_DISPLAY_NAME = BUSINESS_NAME = BUSINESS_ADDRESS = BUSINESS_PHONE = BUSINESS_HOURS = BUSINESS_LOGO = '';
      if(authMode!=='login') authMode = 'login';
      showAuthScreen();
    } else if(event==='SIGNED_IN' && !currentUser && session && !recoveryPending && cameFromEmailLink){
      /* cobre o retorno do link de confirmação de e-mail */
      onAuthed(session.user).then(()=> showToast('E-mail confirmado! Bem-vindo(a) 🎉'));
    }
  });
}
init();
