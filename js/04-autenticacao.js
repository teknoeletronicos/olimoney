/* ============================================================
   AUTENTICAÇÃO
   Login, cadastro, esqueci-minha-senha, redefinição de senha e logout (Supabase Auth).
   ============================================================ */
"use strict";
let authMode = new URLSearchParams(location.search).get('signup')==='1' ? 'signup' : 'login';
function showAuthScreen(){ document.getElementById('authScreen').style.display='flex'; document.getElementById('app').style.display='none'; updateAuthUI(); }
function showApp(){ document.getElementById('authScreen').style.display='none'; document.getElementById('app').style.display='flex'; }

function updateAuthUI(){
  const emailWrap = document.getElementById('authEmailWrap');
  const passWrap = document.getElementById('authPasswordWrap');
  const forgotWrap = document.getElementById('authForgotWrap');
  const newPassWrap = document.getElementById('authNewPasswordWrap');
  const newPassConfirmWrap = document.getElementById('authNewPasswordConfirmWrap');
  const submitBtn = document.getElementById('authSubmitBtn');
  const switchText = document.getElementById('authSwitchText');
  const switchLink = document.getElementById('authSwitchLink');

  document.getElementById('authSignupFields').style.display = authMode==='signup' ? 'block' : 'none';
  emailWrap.style.display = (authMode==='reset') ? 'none' : '';
  passWrap.style.display = (authMode==='login' || authMode==='signup') ? '' : 'none';
  forgotWrap.style.display = authMode==='login' ? 'block' : 'none';
  newPassWrap.style.display = authMode==='reset' ? '' : 'none';
  newPassConfirmWrap.style.display = authMode==='reset' ? '' : 'none';

  if(authMode==='login'){
    submitBtn.textContent = 'Entrar'; switchText.textContent = 'Ainda não tem conta?'; switchLink.textContent = 'Criar conta'; switchLink.style.display='';
  } else if(authMode==='signup'){
    submitBtn.textContent = 'Criar conta'; switchText.textContent = 'Já tem conta?'; switchLink.textContent = 'Entrar'; switchLink.style.display='';
  } else if(authMode==='recover'){
    submitBtn.textContent = 'Enviar link de redefinição'; switchText.textContent = ''; switchLink.textContent = 'Voltar para login'; switchLink.style.display='';
  } else if(authMode==='reset'){
    submitBtn.textContent = 'Salvar nova senha'; switchText.textContent = ''; switchLink.style.display='none';
  }
  document.getElementById('authError').style.display='none';
}
document.getElementById('authSwitchLink').addEventListener('click', e=>{
  e.preventDefault();
  authMode = (authMode==='recover') ? 'login' : (authMode==='login' ? 'signup' : 'login');
  updateAuthUI();
});
document.getElementById('authForgotLink').addEventListener('click', ()=>{
  authMode = 'recover'; updateAuthUI();
});

function translateAuthError(msg){
  if(/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if(/already registered|already exists/i.test(msg)) return 'Este e-mail já está cadastrado. Tente entrar.';
  if(/Password should be|at least 6/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if(/Unable to validate email/i.test(msg)) return 'E-mail inválido.';
  if(/rate limit/i.test(msg)) return 'Muitas tentativas. Aguarde um pouco antes de tentar de novo.';
  return msg;
}

document.getElementById('authSubmitBtn').addEventListener('click', async ()=>{
  const errEl = document.getElementById('authError');
  errEl.style.display='none';
  const btn = document.getElementById('authSubmitBtn');
  const oldTxt = btn.textContent;

  if(authMode==='reset'){
    const newPass = document.getElementById('authNewPassword').value;
    const confirmPass = document.getElementById('authNewPasswordConfirm').value;
    if(!newPass || newPass.length<6){ errEl.style.color='var(--red)'; errEl.textContent='A senha precisa ter pelo menos 6 caracteres.'; errEl.style.display='block'; return; }
    if(newPass!==confirmPass){ errEl.style.color='var(--red)'; errEl.textContent='As senhas não coincidem.'; errEl.style.display='block'; return; }
    btn.disabled = true; btn.textContent = 'Aguarde...';
    try{
      const {data, error} = await sb.auth.updateUser({password:newPass});
      if(error) throw error;
      document.getElementById('authNewPassword').value = '';
      document.getElementById('authNewPasswordConfirm').value = '';
      authMode = 'login';
      showToast('Senha atualizada com sucesso!');
      await onAuthed(data.user);
    }catch(e){ errEl.style.color='var(--red)'; errEl.textContent = translateAuthError(e.message); errEl.style.display='block'; }
    btn.disabled = false; btn.textContent = oldTxt;
    return;
  }

  if(authMode==='recover'){
    const email = document.getElementById('authEmail').value.trim();
    if(!email){ errEl.style.color='var(--red)'; errEl.textContent='Informe seu e-mail'; errEl.style.display='block'; return; }
    btn.disabled = true; btn.textContent = 'Aguarde...';
    try{
      const redirectTo = window.location.origin + window.location.pathname;
      const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo});
      if(error) throw error;
      errEl.style.color='var(--teal)';
      errEl.textContent = 'Link de redefinição enviado! Verifique seu e-mail.';
      errEl.style.display='block';
    }catch(e){ errEl.style.color='var(--red)'; errEl.textContent = translateAuthError(e.message); errEl.style.display='block'; }
    btn.disabled = false; btn.textContent = oldTxt;
    return;
  }

  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if(!email || !password){ errEl.style.color='var(--red)'; errEl.textContent='Preencha e-mail e senha'; errEl.style.display='block'; return; }
  if(authMode==='signup' && !document.getElementById('authNome').value.trim()){
    errEl.style.color='var(--red)'; errEl.textContent='Informe seu nome completo'; errEl.style.display='block'; return;
  }
  btn.disabled = true; btn.textContent = 'Aguarde...';
  try{
    let result;
    if(authMode==='login'){
      result = await sb.auth.signInWithPassword({email, password});
    } else {
      const nome = document.getElementById('authNome').value.trim();
      const empresa = document.getElementById('authEmpresa').value.trim();
      const telefone = document.getElementById('authTelefone').value.trim();
      result = await sb.auth.signUp({email, password, options:{data:{nome, empresa, telefone}}});
    }
    if(result.error) throw result.error;
    if(authMode==='signup' && !result.data.session){
      errEl.style.color='var(--teal)';
      errEl.textContent = 'Conta criada! Verifique seu e-mail para confirmar antes de entrar.';
      errEl.style.display='block';
    } else if(result.data.session){
      await onAuthed(result.data.session.user);
    }
  }catch(e){
    errEl.style.color='var(--red)'; errEl.textContent = translateAuthError(e.message); errEl.style.display='block';
  }
  btn.disabled = false; btn.textContent = oldTxt;
});

async function doLogout(){
  await sb.auth.signOut();
}
document.getElementById('logoutBtn').addEventListener('click', doLogout);
document.getElementById('logoutBtnMobile').addEventListener('click', doLogout);

async function onAuthed(user){
  currentUser = user;
  document.getElementById('sideUserEmail').textContent = user.email;
  showApp();
  await loadProfile();
  await fetchAllData();
  applyLicenseGate();
  setView('dashboard');
}

/* esconder a barra de navegação mobile ao rolar para baixo */
let lastScrollY = window.scrollY;
let scrollTicking = false;
window.addEventListener('scroll', ()=>{
  if(scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(()=>{
    if(window.innerWidth<=860){
      const sidebar = document.querySelector('.sidebar');
      const cur = window.scrollY;
      if(cur > lastScrollY && cur > 70) sidebar.classList.add('sidebar-hidden');
      else sidebar.classList.remove('sidebar-hidden');
      lastScrollY = cur;
    }
    scrollTicking = false;
  });
}, {passive:true});
