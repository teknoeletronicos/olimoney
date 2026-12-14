/* ============================================================
   AUTENTICAÇÃO
   Login, cadastro em 4 etapas, esqueci a senha, redefinição, verificação em duas etapas (2FA),
   bloqueio por tentativas erradas e sair por inatividade (Supabase Auth).
   A tela "Minha conta" (perfil, senha, 2FA) fica em 04b-conta.js.
   ============================================================ */
"use strict";
const AUTH_PANES = {
  login:   ['login'],
  recover: ['recover'],
  signup1: ['signup1'], signup2: ['signup2'], signup3: ['signup3'], signup4: ['signup4'],
  reset:   ['reset'],
  mfa:     ['mfa']
};
const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
let authMode = new URLSearchParams(location.search).get('signup')==='1' ? 'signup1' : 'login';
let recoveryPending = /type=recovery/.test(location.hash);   // chegou pelo link "redefinir senha" do e-mail
let signupData = { segs: [] };

/* ---------- utilidades de senha (também usadas na tela Minha conta) ---------- */
const COMMON_PASSWORDS = ['12345678','123456789','1234567890','senha123','senha1234','password1','qwerty123','abc12345','11111111','olimoney1','olimoney123','brasil123','mudar123'];
function passwordIssues(p){
  const out = [];
  if(p.length < 8) out.push('pelo menos 8 caracteres');
  if(!/[A-Za-zÀ-ÿ]/.test(p)) out.push('uma letra');
  if(!/\d/.test(p)) out.push('um número');
  return out;
}
const isCommonPassword = p => COMMON_PASSWORDS.includes(String(p).toLowerCase());
/* frase pronta para mostrar ao usuário ('' = senha aceita) */
function passwordProblem(p){
  const i = passwordIssues(p);
  if(i.length) return 'A senha precisa ter ' + (i.length>1 ? i.slice(0,-1).join(', ') + ' e ' + i[i.length-1] : i[0]) + '.';
  if(isCommonPassword(p)) return 'Essa senha é muito comum e fácil de adivinhar. Escolha outra.';
  return '';
}
function passwordScore(p){           // 0 a 4
  if(!p) return 0;
  let s = 0;
  if(p.length >= 8) s++;
  if(p.length >= 12) s++;
  if(/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if(/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  if(passwordIssues(p).length || isCommonPassword(p)) s = Math.min(s, 1);
  return Math.min(4, s);
}
function bindPasswordMeter(inputId){
  const input = document.getElementById(inputId), meter = document.getElementById(inputId+'Meter');
  if(!input || !meter) return;
  const bar = meter.querySelector('.pw-bar'), label = meter.querySelector('.pw-label');
  const names = ['Muito fraca','Fraca','Razoável','Boa','Forte'];
  const update = ()=>{
    const v = input.value, sc = passwordScore(v), issues = passwordIssues(v);
    meter.hidden = !v;
    bar.dataset.score = String(sc);
    bar.firstElementChild.style.width = (sc===0 ? 8 : sc*25) + '%';
    const common = !issues.length && isCommonPassword(v);
    label.textContent = issues.length ? 'Falta: ' + issues.join(', ') : common ? 'Senha muito comum. Escolha outra.' : 'Senha ' + names[sc].toLowerCase();
    label.classList.toggle('bad', issues.length>0 || common);
  };
  input.addEventListener('input', update); update();
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-pw-toggle]'); if(!b) return;
  const inp = b.parentElement.querySelector('input'); if(!inp) return;
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  b.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
  b.classList.toggle('on', show);
});

/* ---------- máscaras e validações ---------- */
function maskPhone(v){
  const d = String(v).replace(/\D/g,'').slice(0,11);
  if(d.length<=2) return d ? '('+d : '';
  if(d.length<=6) return `(${d.slice(0,2)}) ${d.slice(2)}`;
  if(d.length<=10) return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
  return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
}
function maskDoc(v){
  const d = String(v).replace(/\D/g,'').slice(0,14);
  if(d.length<=11) return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');
  return d.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1/$2').replace(/(\d{4})(\d)/,'$1-$2');
}
function validDoc(v){
  const d = String(v).replace(/\D/g,'');
  if(!d) return true;                                  // campo opcional
  if(/^(\d)\1+$/.test(d)) return false;
  const calc = (base, weights)=>{ let s=0; for(let i=0;i<weights.length;i++) s += +base[i]*weights[i]; const r=s%11; return r<2?0:11-r; };
  if(d.length===11) return calc(d,[10,9,8,7,6,5,4,3,2])===+d[9] && calc(d,[11,10,9,8,7,6,5,4,3,2])===+d[10];
  if(d.length===14) return calc(d,[5,4,3,2,9,8,7,6,5,4,3,2])===+d[12] && calc(d,[6,5,4,3,2,9,8,7,6,5,4,3,2])===+d[13];
  return false;
}
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const validPhone = p => { const d = String(p).replace(/\D/g,''); return d.length===10 || d.length===11; };

/* ---------- bloqueio por tentativas erradas (neste aparelho) ---------- */
const LOCK_KEY = 'olimoney_auth_lock';
function lockState(){ try{ return JSON.parse(localStorage.getItem(LOCK_KEY)) || {n:0, until:0}; }catch(e){ return {n:0, until:0}; } }
function saveLock(s){ try{ localStorage.setItem(LOCK_KEY, JSON.stringify(s)); }catch(e){} }
function registerAuthFail(){
  const s = lockState(); s.n++;
  if(s.n >= 5) s.until = Date.now() + Math.min(900, 30 * 2 ** (s.n-5)) * 1000;   // 30s, 1min, 2min... até 15min
  saveLock(s);
}
function clearAuthFails(){ saveLock({n:0, until:0}); }
function lockSecondsLeft(){ return Math.max(0, Math.ceil((lockState().until - Date.now())/1000)); }
let lockTimer = null;
function tickLock(){
  const left = lockSecondsLeft(), btn = document.getElementById('authSubmitBtn');
  if(left > 0 && (authMode==='login' || authMode==='mfa')){
    btn.disabled = true;
    showAuthMsg(`Muitas tentativas incorretas. Tente de novo em ${left>=60?Math.ceil(left/60)+' min':left+'s'}.`, 'err');
    clearTimeout(lockTimer); lockTimer = setTimeout(tickLock, 1000);
  } else { btn.disabled = false; clearTimeout(lockTimer); if(left===0 && document.getElementById('authError').dataset.lock){ hideAuthMsg(); } }
}

/* ---------- mensagens ---------- */
function showAuthMsg(msg, kind){
  const el = document.getElementById('authError');
  el.textContent = msg; el.className = 'auth-error' + (kind==='ok' ? ' ok' : '');
  el.dataset.lock = msg.startsWith('Muitas tentativas incorretas') ? '1' : '';
  el.style.display = 'block';
}
function hideAuthMsg(){ const el = document.getElementById('authError'); el.style.display='none'; el.dataset.lock=''; }
function translateAuthError(msg){
  msg = String(msg||'');
  if(/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if(/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail antes de entrar. Procure a mensagem na caixa de entrada ou no spam.';
  if(/already registered|already exists/i.test(msg)) return 'Não foi possível criar a conta com este e-mail. Tente entrar ou redefinir a senha.';
  if(/Password should be|at least/i.test(msg)) return 'A senha é fraca demais. Use 8 ou mais caracteres, com letra e número.';
  if(/same password|different from the old/i.test(msg)) return 'A nova senha precisa ser diferente da atual.';
  if(/Unable to validate email|invalid format/i.test(msg)) return 'E-mail inválido.';
  if(/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Aguarde um pouco antes de tentar de novo.';
  if(/Invalid TOTP|invalid.*code|Invalid MFA/i.test(msg)) return 'Código incorreto ou vencido. Confira o app autenticador e tente de novo.';
  if(/Failed to fetch|NetworkError|network/i.test(msg)) return 'Sem conexão com a internet. Verifique e tente de novo.';
  return msg;
}

/* ---------- telas ---------- */
function showAuthScreen(){ document.getElementById('authScreen').style.display='flex'; document.getElementById('app').style.display='none'; updateAuthUI(); }
function showApp(){ document.getElementById('authScreen').style.display='none'; document.getElementById('app').style.display='flex'; }

const SUBMIT_LABEL = { login:'Entrar', recover:'Enviar link', signup1:'Continuar', signup2:'Continuar', signup3:'Continuar', signup4:'Criar conta', reset:'Salvar nova senha', mfa:'Verificar' };
const AUTH_TEXT = {
  login:   ['Entrar', 'Acesse sua conta para continuar.'],
  recover: ['Redefinir senha', 'Informe seu e-mail e enviaremos um link para criar uma nova senha.'],
  signup1: ['Criar sua conta', 'Comece o teste grátis de 7 dias. Leva menos de 2 minutos.'],
  signup2: ['Sobre você', 'Para personalizar o sistema e os documentos do seu negócio.'],
  signup3: ['Seu negócio', 'Esses dados saem nas ordens de serviço e orçamentos. Você pode mudar depois.'],
  signup4: ['Quase lá', 'Confira e finalize o cadastro.'],
  reset:   ['Criar nova senha', 'Escolha uma senha forte que você não usa em outro site.'],
  mfa:     ['Verificação em duas etapas', 'Digite o código de 6 dígitos do seu app autenticador.']
};
function updateAuthUI(){
  const [title, sub] = AUTH_TEXT[authMode];
  document.getElementById('authTitle').textContent = title;
  document.getElementById('authSub').textContent = sub;
  document.querySelectorAll('.auth-pane').forEach(p=>{ p.hidden = !p.dataset.pane.split(' ').includes(authMode); });
  const isSignup = authMode.startsWith('signup'), step = isSignup ? +authMode.slice(-1) : 0;
  const steps = document.getElementById('authSteps'); steps.hidden = !isSignup;
  steps.querySelectorAll('li').forEach(li=>{ const n=+li.dataset.step; li.classList.toggle('done', n<step); li.classList.toggle('cur', n===step); if(n===step) li.setAttribute('aria-current','step'); else li.removeAttribute('aria-current'); });
  const submit = document.getElementById('authSubmitBtn'), back = document.getElementById('authBackBtn');
  submit.textContent = SUBMIT_LABEL[authMode];
  back.hidden = !(isSignup && step>1);
  const sw = document.getElementById('authSwitchText'), swl = document.getElementById('authSwitchLink'), sww = swl.parentElement;
  sww.style.display = '';
  if(authMode==='login'){ sw.textContent='Ainda não tem conta?'; swl.textContent='Criar conta'; }
  else if(isSignup){ sw.textContent='Já tem conta?'; swl.textContent='Entrar'; }
  else if(authMode==='recover'){ sw.textContent=''; swl.textContent='Voltar para o login'; }
  else if(authMode==='mfa'){ sw.textContent=''; swl.textContent='Sair e entrar com outra conta'; }
  else sww.style.display = 'none';
  document.getElementById('authHint').style.display = (authMode==='login' || authMode==='signup1') ? '' : 'none';
  if(authMode==='signup4') renderSignupSummary();
  hideAuthMsg(); tickLock();
  const first = document.querySelector(`.auth-pane[data-pane~="${authMode}"] input:not([type=checkbox]), .auth-pane[data-pane~="${authMode}"] select`);
  if(first && document.getElementById('authScreen').style.display!=='none' && window.innerWidth>700) setTimeout(()=>first.focus(), 30);
}
function setAuthMode(m){ authMode = m; updateAuthUI(); }

document.getElementById('authSwitchLink').addEventListener('click', async e=>{
  e.preventDefault();
  if(authMode==='mfa'){ await sb.auth.signOut(); setAuthMode('login'); return; }
  setAuthMode(authMode==='login' ? 'signup1' : 'login');
});
document.getElementById('authForgotLink').addEventListener('click', ()=> setAuthMode('recover'));
document.getElementById('authBackBtn').addEventListener('click', ()=>{ if(authMode.startsWith('signup') && authMode!=='signup1') setAuthMode('signup'+(+authMode.slice(-1)-1)); });

/* campos do cadastro */
UFS.forEach(u=>{ const o=document.createElement('option'); o.value=o.textContent=u; document.getElementById('authUF').appendChild(o); });
document.getElementById('authTelefone').addEventListener('input', e=>{ e.target.value = maskPhone(e.target.value); });
document.getElementById('authDocumento').addEventListener('input', e=>{ e.target.value = maskDoc(e.target.value); });
document.getElementById('authSegs').addEventListener('click', e=>{ const c=e.target.closest('[data-seg]'); if(c) c.classList.toggle('chip-on'); });
document.getElementById('authCode').addEventListener('input', e=>{ e.target.value = e.target.value.replace(/\D/g,'').slice(0,6); });
bindPasswordMeter('authPasswordNew'); bindPasswordMeter('authNewPassword');

function renderSignupSummary(){
  const v = id => document.getElementById(id).value.trim();
  const segs = [...document.querySelectorAll('#authSegs .chip-on')].map(c=>c.dataset.seg).join(', ');
  const rows = [['E-mail', v('authEmail')], ['Nome', v('authNome')], ['Negócio', v('authEmpresa')], ['Local', [v('authCidade'), v('authUF')].filter(Boolean).join('/')], ['Atuação', segs]].filter(r=>r[1]);
  document.getElementById('authSummary').innerHTML = rows.map(r=>`<div><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('') + '<div class="auth-trial">Teste grátis por 7 dias. Sem cartão de crédito.</div>';
}

/* valida uma etapa; devolve mensagem de erro ou '' */
function validateSignupStep(n){
  const v = id => document.getElementById(id).value.trim();
  if(n===1){
    if(!validEmail(v('authEmail'))) return 'Informe um e-mail válido.';
    const p = document.getElementById('authPasswordNew').value, prob = passwordProblem(p);
    if(prob) return prob;
    if(p !== document.getElementById('authPassword2').value) return 'As senhas não coincidem.';
  }
  if(n===2){
    if(v('authNome').split(/\s+/).filter(Boolean).length < 2) return 'Informe seu nome e sobrenome.';
    if(!validPhone(v('authTelefone'))) return 'Informe um WhatsApp com DDD, por exemplo (91) 98888-7777.';
  }
  if(n===3){
    if(v('authEmpresa').length < 2) return 'Informe o nome da sua loja ou assistência.';
    if(!document.querySelector('#authSegs .chip-on')) return 'Marque pelo menos uma opção do que você faz.';
    if(v('authCidade').length < 2 || !document.getElementById('authUF').value) return 'Informe a cidade e o estado.';
    if(!validDoc(v('authDocumento'))) return 'CPF ou CNPJ inválido. Confira os números ou deixe em branco.';
  }
  if(n===4 && !document.getElementById('authTermos').checked) return 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.';
  return '';
}

/* ---------- envio do formulário (Enter também funciona) ---------- */
document.getElementById('authForm').addEventListener('submit', async e=>{
  e.preventDefault();
  hideAuthMsg();
  const btn = document.getElementById('authSubmitBtn');
  const v = id => document.getElementById(id).value.trim();
  const busy = on => { btn.disabled = on || ((authMode==='login'||authMode==='mfa') && lockSecondsLeft()>0); btn.textContent = on ? 'Aguarde...' : SUBMIT_LABEL[authMode]; };

  /* cadastro: etapas 1 a 3 só avançam */
  if(authMode.startsWith('signup') && authMode!=='signup4'){
    const n = +authMode.slice(-1), err = validateSignupStep(n);
    if(err){ showAuthMsg(err,'err'); return; }
    setAuthMode('signup'+(n+1)); return;
  }

  if(authMode==='reset'){
    const p = document.getElementById('authNewPassword').value, c = document.getElementById('authNewPasswordConfirm').value, prob = passwordProblem(p);
    if(prob){ showAuthMsg(prob,'err'); return; }
    if(p!==c){ showAuthMsg('As senhas não coincidem.','err'); return; }
    busy(true);
    try{
      const {data, error} = await sb.auth.updateUser({password:p});
      if(error) throw error;
      document.getElementById('authNewPassword').value=''; document.getElementById('authNewPasswordConfirm').value='';
      recoveryPending = false; history.replaceState(null,'',location.pathname+location.search);
      showToast('Senha atualizada com sucesso!');
      await onAuthed(data.user);
    }catch(er){ showAuthMsg(translateAuthError(er.message),'err'); }
    busy(false); return;
  }

  if(authMode==='recover'){
    const email = v('authEmail');
    if(!validEmail(email)){ showAuthMsg('Informe um e-mail válido.','err'); return; }
    busy(true);
    try{
      const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo: location.origin + location.pathname});
      if(error && /rate limit|too many/i.test(error.message)) throw error;
      /* mesma resposta exista ou não a conta: não revela quem é cliente */
      showAuthMsg('Se este e-mail tiver conta, enviamos um link para criar uma nova senha. Confira também o spam.','ok');
    }catch(er){ showAuthMsg(translateAuthError(er.message),'err'); }
    busy(false); return;
  }

  if(authMode==='mfa'){
    if(lockSecondsLeft()>0){ tickLock(); return; }
    const code = v('authCode');
    if(!/^\d{6}$/.test(code)){ showAuthMsg('Digite os 6 números do código.','err'); return; }
    busy(true);
    try{
      const f = await sb.auth.mfa.listFactors();
      if(f.error) throw f.error;
      const factor = (f.data.totp||[]).find(x=>x.status==='verified');
      if(!factor) throw new Error('Nenhum autenticador encontrado.');
      const r = await sb.auth.mfa.challengeAndVerify({factorId:factor.id, code});
      if(r.error) throw r.error;
      clearAuthFails(); document.getElementById('authCode').value='';
      const u = await sb.auth.getUser(); await onAuthed(u.data.user);
    }catch(er){ registerAuthFail(); showAuthMsg(translateAuthError(er.message),'err'); tickLock(); }
    busy(false); return;
  }

  if(authMode==='login'){
    if(lockSecondsLeft()>0){ tickLock(); return; }
    const email = v('authEmail'), password = document.getElementById('authPassword').value;
    if(!email || !password){ showAuthMsg('Preencha e-mail e senha.','err'); return; }
    busy(true);
    try{
      const r = await sb.auth.signInWithPassword({email, password});
      if(r.error) throw r.error;
      clearAuthFails();
      if(r.data.session) await onAuthed(r.data.session.user);
    }catch(er){
      if(/Invalid login credentials/i.test(er.message||'')) registerAuthFail();
      showAuthMsg(translateAuthError(er.message),'err'); tickLock();
    }
    busy(false); return;
  }

  /* signup4: cria a conta */
  for(let n=1;n<=4;n++){ const err = validateSignupStep(n); if(err){ setAuthMode('signup'+n); showAuthMsg(err,'err'); return; } }
  busy(true);
  try{
    const segs = [...document.querySelectorAll('#authSegs .chip-on')].map(c=>c.dataset.seg).join(', ');
    const meta = { nome:v('authNome'), empresa:v('authEmpresa'), telefone:v('authTelefone'), segmento:segs, cidade:v('authCidade'), uf:v('authUF'),
                   documento:v('authDocumento'), origem:v('authOrigem'), termos:true };
    const r = await sb.auth.signUp({email:v('authEmail'), password:document.getElementById('authPasswordNew').value,
                                    options:{data:meta, emailRedirectTo: location.origin + location.pathname}});
    if(r.error) throw r.error;
    /* e-mail que já tem conta: o Supabase finge sucesso (para não revelar quem é cliente) e NÃO manda e-mail. Avisamos claramente. */
    if(r.data && r.data.user && Array.isArray(r.data.user.identities) && r.data.user.identities.length === 0){
      const em = v('authEmail');
      document.getElementById('authPasswordNew').value=''; document.getElementById('authPassword2').value='';
      setAuthMode('login'); document.getElementById('authEmail').value = em;
      showAuthMsg('Este e-mail já tem uma conta no OliMoney. Entre com a sua senha. Se esqueceu, use "Esqueci a senha".','err');
      busy(false); return;
    }
    document.getElementById('authPasswordNew').value=''; document.getElementById('authPassword2').value='';
    if(r.data.session){ await onAuthed(r.data.session.user); }
    else {
      setAuthMode('login');
      showAuthMsg('Pronto! Enviamos um e-mail de confirmação. Clique no link para ativar a conta e depois entre aqui. Se não chegar, olhe o spam.','ok');
    }
  }catch(er){ showAuthMsg(translateAuthError(er.message),'err'); }
  busy(false);
});

/* ---------- sessão ---------- */
async function doLogout(){ if(typeof limparRascunhoUI==='function') limparRascunhoUI(); await sb.auth.signOut(); }
document.getElementById('logoutBtn').addEventListener('click', doLogout);
document.getElementById('logoutBtnMobile').addEventListener('click', doLogout);

async function mfaRequired(){
  try{
    if(!sb.auth.mfa) return false;
    const {data} = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    return !!data && data.nextLevel==='aal2' && data.currentLevel!=='aal2';
  }catch(e){ return false; }
}
async function onAuthed(user){
  currentUser = user;
  if(await mfaRequired()){ document.getElementById('authCode').value=''; showAuthScreen(); setAuthMode('mfa'); return; }
  document.getElementById('sideUserEmail').textContent = user.email;
  showApp();
  await loadProfile();
  if(typeof aplicarPreferencias==='function') aplicarPreferencias();
  await fetchAllData();
  applyLicenseGate();
  startInactivityWatch();
  setView('dashboard');
  if(typeof restaurarSessaoUI === 'function') restaurarSessaoUI();   // volta para a tela/formulário onde o usuário estava
  if(typeof nudgeProfileCompletion === 'function') nudgeProfileCompletion();
  if(typeof handlePaymentReturn === 'function') handlePaymentReturn();
}

/* ---------- sair por inatividade (configurado em Minha conta) ---------- */
const ACT_KEY = 'olimoney_last_activity', LIM_KEY = 'olimoney_autologout_min';
let autoLogoutMin = 0, activityTimer = null, lastActWrite = 0;
function setAutoLogoutMinutes(min){ autoLogoutMin = +min || 0; try{ localStorage.setItem(LIM_KEY, String(autoLogoutMin)); }catch(e){} }
function markActivity(force){
  const now = Date.now(); if(!force && now - lastActWrite < 5000) return;
  lastActWrite = now; try{ localStorage.setItem(ACT_KEY, String(now)); }catch(e){}
}
function inactiveTooLong(){
  if(!autoLogoutMin) return false;
  let last = 0; try{ last = +localStorage.getItem(ACT_KEY) || 0; }catch(e){}
  return last && Date.now() - last > autoLogoutMin*60000;
}
async function checkInactivity(){
  if(currentUser && inactiveTooLong()){ await sb.auth.signOut(); showAuthMsg('Você foi desconectado por inatividade. Entre novamente.','ok'); }
}
function startInactivityWatch(){
  markActivity(true);
  if(activityTimer) return;
  ['pointerdown','keydown','scroll','touchstart'].forEach(ev=> window.addEventListener(ev, ()=>markActivity(false), {passive:true}));
  activityTimer = setInterval(checkInactivity, 30000);
  document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) checkInactivity(); });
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
