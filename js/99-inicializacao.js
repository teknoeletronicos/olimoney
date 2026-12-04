/* ============================================================
   INICIALIZAÇÃO
   Ponto de entrada: verifica sessão e escuta eventos do Supabase Auth. Deve ser o ÚLTIMO script carregado.
   ============================================================ */
"use strict";
async function init(){
  try{
    const {data:{session}} = await sb.auth.getSession();
    if(session){ await onAuthed(session.user); }
    else { showAuthScreen(); }
  }catch(e){ showAuthScreen(); showToast('Erro ao verificar sessão: ' + e.message); }

  sb.auth.onAuthStateChange((event, session)=>{
    if(event==='SIGNED_OUT'){
      currentUser = null;
      state = emptyState();   // limpa TODOS os dados ao sair (inclui fornecedores/peças)
      license = { trialStart: null, licensed: false, email: '' };
      document.getElementById('authEmail').value='';
      document.getElementById('authPassword').value='';
      showAuthScreen();
    } else if(event==='SIGNED_IN' && !currentUser && session){
      /* cobre o retorno do link de confirmação de e-mail */
      onAuthed(session.user).then(()=> showToast('E-mail confirmado! Bem-vindo(a) 🎉'));
    }
  });
}
init();
