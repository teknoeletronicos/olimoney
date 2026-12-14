/* ============================================================
   PREFERÊNCIAS DO USUÁRIO (valem em todos os aparelhos)
   Pequenas configurações que o usuário não quer refazer: margem de lucro do orçamento,
   taxas da maquininha e contas Pix.
   Ficam em três lugares, nesta ordem de leitura:
     1) cadastro da conta (auth user_metadata.prefs): vale no celular e no computador, sem precisar de SQL;
     2) coluna própria em profiles (quando existe);
     3) cópia neste aparelho (localStorage), para funcionar sem internet.
   ============================================================ */
"use strict";
const PREF_LS = 'olimoney_prefs_';
let prefTimer = null;

function prefLocal(){ try{ return JSON.parse(localStorage.getItem(PREF_LS + (currentUser?currentUser.id:'')) || '{}') || {}; }catch(e){ return {}; } }
function prefConta(){ const m = currentUser && currentUser.user_metadata; return (m && m.prefs && typeof m.prefs==='object') ? m.prefs : {}; }

/* lê a preferência: conta > este aparelho > padrão */
function prefLer(chave, padrao){
  const c = prefConta(); if(c[chave] !== undefined && c[chave] !== null) return c[chave];
  const l = prefLocal(); if(l[chave] !== undefined && l[chave] !== null) return l[chave];
  return padrao;
}

/* grava neste aparelho na hora e na conta logo em seguida (espera o usuário parar de digitar) */
function prefSalvar(chave, valor, imediato){
  if(!currentUser) return Promise.resolve(false);
  const l = prefLocal(); l[chave] = valor;
  try{ localStorage.setItem(PREF_LS + currentUser.id, JSON.stringify(l)); }catch(e){}
  const meta = currentUser.user_metadata = currentUser.user_metadata || {};
  meta.prefs = Object.assign({}, meta.prefs || {}, {[chave]: valor});
  clearTimeout(prefTimer);
  const enviar = async ()=>{
    try{ const {error} = await sb.auth.updateUser({data:{prefs: meta.prefs}}); return !error; }
    catch(e){ return false; }
  };
  if(imediato) return enviar();
  return new Promise(res=>{ prefTimer = setTimeout(async ()=> res(await enviar()), 900); });
}

/* traz do servidor o cadastro mais novo (outro aparelho pode ter mudado as preferências) */
async function prefAtualizarDaConta(){
  try{ const {data} = await sb.auth.getUser(); if(data && data.user && currentUser) currentUser.user_metadata = data.user.user_metadata || {}; }catch(e){}
}

/* margem de lucro do orçamento (Tabela de preços) */
function aplicarPreferencias(){
  const el = document.getElementById('marginProfit'); if(!el) return;
  const m = prefLer('margemLucro', null);
  if(m !== null && isFinite(Number(m))){ el.value = m; if(typeof renderBudgetCart==='function') renderBudgetCart(); }
}
document.getElementById('marginProfit').addEventListener('input', e=>{
  const v = e.target.value;
  if(v === '' || !isFinite(Number(v))) return;      // campo vazio continua valendo 30% no cálculo, sem apagar a preferência
  prefSalvar('margemLucro', Number(v));
});

/* ao voltar para o app (ex.: abriu de novo no celular), pega o que foi mudado em outro aparelho */
document.addEventListener('visibilitychange', async ()=>{
  if(document.hidden || !currentUser) return;
  await prefAtualizarDaConta();
  if(typeof resetMaqCache==='function') resetMaqCache();
  if(typeof resetPixCache==='function') resetPixCache();
  const el = document.getElementById('marginProfit');
  if(el && document.activeElement !== el){
    const m = prefLer('margemLucro', null);
    if(m !== null && isFinite(Number(m)) && String(el.value) !== String(m)){ el.value = m; if(typeof renderBudgetCart==='function') renderBudgetCart(); }
  }
  if(typeof updatePaymentBreakdown==='function') updatePaymentBreakdown();
});
