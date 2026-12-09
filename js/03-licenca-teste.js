/* ============================================================
   LICENÇA / TESTE GRÁTIS
   Teste de 7 dias, código de licença manual, paywall, banner e painel admin (?admin=1).
   ============================================================ */
"use strict";
let profile = {};   // linha do usuário em public.profiles
async function loadProfile(){
  try{
    let {data} = await sb.from('profiles').select('*').eq('id', currentUser.id).maybeSingle();
    if(!data){
      const m = currentUser.user_metadata || {};
      const ins = await sb.from('profiles').insert({
        id: currentUser.id, trial_start: todayISO(),
        nome: m.nome || null, telefone: m.telefone || null, empresa: m.empresa || null,
        segmento: m.segmento || null, cidade: m.cidade || null, uf: m.uf || null,
        documento: m.documento || null, origem: m.origem || null,
        telefone_loja: m.telefone || null, termos_aceitos_em: m.termos ? new Date().toISOString() : null
      }).select().single();
      if(ins.error) throw ins.error;
      data = ins.data;
    }
    profile = data;
    license.trialStart = data.trial_start;
    license.licensed = !!data.licensed;
    license.email = data.license_email || '';
    applyProfileToApp();
  }catch(e){ showToast('Erro ao carregar perfil: ' + e.message); }
}

/* aplica os dados do perfil: nome na lateral, dados do negócio nos documentos, tempo de inatividade */
function applyProfileToApp(){
  const p = profile || {};
  document.getElementById('sideUserEmail').textContent = p.empresa || p.nome || (currentUser && currentUser.email) || '';
  BUSINESS_DISPLAY_NAME = p.empresa || p.nome || 'Assistência Técnica';
  BUSINESS_NAME = BUSINESS_DISPLAY_NAME.toUpperCase();
  BUSINESS_ADDRESS = [p.endereco, [p.cidade, p.uf].filter(Boolean).join('/')].filter(Boolean).join(' - ');
  BUSINESS_PHONE = p.telefone_loja || p.telefone || '';
  BUSINESS_HOURS = p.horario || '';
  if(typeof setAutoLogoutMinutes === 'function') setAutoLogoutMinutes(p.auto_logout_min || 0);
}

function daysLeft(){
  if(!license.trialStart) return 0;
  const start = new Date(license.trialStart);
  const now = new Date(todayISO());
  const used = Math.floor((now-start)/86400000);
  return Math.max(0, TRIAL_DAYS - used);
}

function computeLicenseCode(email){
  const base = (email||'').trim().toLowerCase() + '|' + LICENSE_SECRET;
  let hash = 5381;
  for(let i=0;i<base.length;i++){ hash = ((hash*33) ^ base.charCodeAt(i)) >>> 0; }
  const h = hash.toString(36).toUpperCase().padStart(6,'0').slice(0,6);
  return `OLI-${h.slice(0,3)}-${h.slice(3,6)}`;
}

function applyLicenseGate(){
  const banner = document.getElementById('trialBanner');
  const overlay = document.getElementById('paywallOverlay');
  const statusEl = document.getElementById('sideLicenseStatus');
  if(license.licensed){
    banner.style.display='none'; overlay.classList.remove('open');
    statusEl.textContent = 'Plano completo ativo';
    return;
  }
  const dl = daysLeft();
  if(dl>0){
    banner.style.display='flex';
    document.getElementById('trialBannerText').innerHTML = `Teste grátis: <b>${dl===1?'1 dia restante':dl+' dias restantes'}</b>`;
    overlay.classList.remove('open');
    statusEl.textContent = `Teste grátis — ${dl} dia(s) restante(s)`;
  } else {
    banner.style.display='none';
    overlay.classList.add('open');
    statusEl.textContent = 'Teste grátis encerrado';
  }
}

function openPaymentLink(){
  if(!PAYMENT_LINK_URL){ showToast('Link de pagamento ainda não configurado.'); return; }
  window.open(PAYMENT_LINK_URL, '_blank');
}
document.getElementById('trialBannerSubscribe').addEventListener('click', openPaymentLink);
document.getElementById('paywallSubscribeBtn').addEventListener('click', openPaymentLink);

async function activateLicense(email, code){
  const expected = computeLicenseCode(email);
  if(!email || !code || code.trim().toUpperCase() !== expected){
    showToast('Código inválido para este e-mail'); return false;
  }
  try{
    const {error} = await sb.from('profiles').update({licensed:true, license_email:email}).eq('id', currentUser.id);
    if(error) throw error;
    license.licensed = true; license.email = email;
    applyLicenseGate();
    showToast('Plano completo ativado! Obrigado 🎉');
    return true;
  }catch(e){ showToast('Erro ao ativar: ' + e.message); return false; }
}
document.getElementById('paywallActivateBtn').addEventListener('click', ()=>{
  activateLicense(document.getElementById('paywallEmail').value.trim(), document.getElementById('paywallCode').value.trim());
});
document.getElementById('trialBannerActivate').addEventListener('click', ()=>{
  document.getElementById('paywallOverlay').classList.add('open');
});

/* painel administrativo de geração de código: acesse com ?admin=1 na URL */
if(new URLSearchParams(location.search).get('admin')==='1'){
  document.getElementById('adminPanel').style.display='block';
  document.getElementById('adminGenBtn').addEventListener('click', ()=>{
    const email = document.getElementById('adminEmail').value.trim();
    if(!email){ return; }
    const out = document.getElementById('adminCodeOut');
    out.style.display='block';
    out.textContent = computeLicenseCode(email);
  });
}
