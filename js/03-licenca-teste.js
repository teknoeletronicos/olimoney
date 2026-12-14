/* ============================================================
   LICENÇA / TESTE GRÁTIS
   Teste de 7 dias, plano pago (liberado pelo servidor após o pagamento no Mercado Pago), paywall e banner.
   A tela de escolha de plano e o pagamento ficam em 03b-pagamento.js.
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
      if(ins.error){                       // a linha pode ter sido criada ao mesmo tempo (ou pelo banco): lê de novo
        const again = await sb.from('profiles').select('*').eq('id', currentUser.id).maybeSingle();
        if(!again.data) throw ins.error;
        data = again.data;
      }else data = ins.data;
    }
    data = await fillProfileFromSignup(data);
    profile = data;
    if(typeof prefAtualizarDaConta==='function') await prefAtualizarDaConta();   // preferências mais novas (outro aparelho pode ter mudado)
    if(typeof resetPixCache==="function") resetPixCache();
    if(typeof resetMaqCache==="function") resetMaqCache();
    if(typeof resetPeliculaCache==="function") resetPeliculaCache();
    license.trialStart = data.trial_start;
    license.licensed = !!data.licensed;
    license.email = data.license_email || '';
    license.plano = data.plano || null; license.ciclo = data.ciclo || null;
    license.planoAte = data.plano_ate || null; license.assinaturaStatus = data.assinatura_status || null;
    applyProfileToApp();
  }catch(e){ showToast('Erro ao carregar perfil: ' + e.message); }
}

/* Perfil criado antes dos dados do cadastro chegarem (ex.: linha criada pelo banco, ou conta antiga): completa só os campos vazios com o que a pessoa preencheu ao se cadastrar. */
async function fillProfileFromSignup(row){
  const m = (currentUser && currentUser.user_metadata) || {};
  const patch = {};
  ['nome','telefone','empresa','segmento','cidade','uf','documento','origem'].forEach(k=>{ if(!row[k] && m[k]) patch[k] = m[k]; });
  if(!row.telefone_loja && (row.telefone || m.telefone)) patch.telefone_loja = row.telefone || m.telefone;
  if(!row.termos_aceitos_em && m.termos) patch.termos_aceitos_em = new Date().toISOString();
  if(!Object.keys(patch).length) return row;
  const up = await sb.from('profiles').update(patch).eq('id', currentUser.id).select().maybeSingle();
  return (up && up.data) ? up.data : Object.assign({}, row, patch);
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
  BUSINESS_LOGO = p.logo || '';
  const sImg = document.getElementById('sideUserImg'), sIco = document.getElementById('sideUserIco');
  if(sImg){ sImg.hidden = !p.logo; if(p.logo) sImg.src = p.logo; }
  if(sIco) sIco.style.display = p.logo ? 'none' : '';
  if(typeof setAutoLogoutMinutes === 'function') setAutoLogoutMinutes(p.auto_logout_min || 0);
}

function daysLeft(){
  if(!license.trialStart) return 0;
  const start = new Date(license.trialStart);
  const now = new Date(todayISO());
  const used = Math.max(0, Math.floor((now-start)/86400000));   // início no futuro (data gravada em UTC) conta como hoje
  return Math.min(TRIAL_DAYS, Math.max(0, TRIAL_DAYS - used));
}

/* plano pago vigente? (sem data = licença antiga, sem prazo) */
function licenseActive(){ return !!license.licensed && (!license.planoAte || license.planoAte >= todayISO()); }
function licenseExpired(){ return !!license.licensed && !licenseActive(); }
function planName(){ return license.plano && PLANOS_PRECOS[license.plano] ? PLANOS_PRECOS[license.plano].nome : ''; }
/* recursos do Profissional: liberados no teste, em licenças antigas e no plano Profissional; só o Essencial pago fica sem */
function hasProFeatures(){ return !(licenseActive() && license.plano === 'essencial'); }

function applyLicenseGate(){
  const banner = document.getElementById('trialBanner');
  const overlay = document.getElementById('paywallOverlay');
  const statusEl = document.getElementById('sideLicenseStatus');
  if(licenseActive()){
    banner.style.display='none'; overlay.classList.remove('open');
    statusEl.textContent = (planName() ? 'Plano ' + planName() : 'Plano completo') + ' ativo' + (license.planoAte ? ' até ' + fmtDate(license.planoAte) : '');
    return;
  }
  const dl = licenseExpired() ? 0 : daysLeft();
  if(dl>0){
    banner.style.display='flex';
    document.getElementById('trialBannerText').innerHTML = `Teste grátis: <b>${dl===1?'1 dia restante':dl+' dias restantes'}</b>`;
    overlay.classList.remove('open');
    statusEl.textContent = `Teste grátis — ${dl} dia(s) restante(s)`;
  } else {
    banner.style.display='none';
    const expired = licenseExpired();
    document.getElementById('paywallTitle').textContent = expired ? 'Seu plano venceu' : 'Seu teste grátis acabou';
    document.getElementById('paywallText').textContent = expired ? 'Renove para continuar usando. Seus dados continuam salvos.' : 'Escolha um plano para continuar. Seus dados continuam salvos.';
    if(!overlay.classList.contains('open')) mountPlanPicker(document.getElementById('paywallPicker'));
    overlay.classList.add('open');
    statusEl.textContent = expired ? 'Plano vencido' : 'Teste grátis encerrado';
  }
}
