/* ============================================================
   RASCUNHO AUTOMÁTICO — volta exatamente onde o usuário estava
   Se a página atualizar (puxar para atualizar, aba descartada pelo celular, queda de
   conexão, nova versão do app), o sistema:
     1) volta para a mesma tela;
     2) reabre o formulário que estava aberto (OS, venda, produto, cliente...);
     3) devolve tudo o que já tinha sido digitado/escolhido.
   O rascunho fica só neste aparelho (localStorage, separado por usuário), vale por 12 horas
   e é apagado ao salvar, cancelar ou sair da conta. Deve ser carregado depois de todas as telas.
   ============================================================ */
"use strict";
const RASC_PREFIX = 'olimoney_rascunho_';
const RASC_VALIDADE_MS = 12*60*60*1000;
const RASC_ABRIDORES = ['openOrderModal','openQuoteModal','openProductModal','openExpenseModal','openClientModal',
  'openCartModal','openSellModal','openDeviceModal','openCostModal','openPeliculaForm'];
const RASC_SENSIVEL = /pass|senha|code|codigo|token|mfa|otp|cvv|card/i;   // nunca guardar

let rascRestaurando = false, rascTimer = null;
let rascView = 'dashboard';
let rascCtx = null;          // {fn, args, seq} do formulário aberto
let rascExtra = null;        // {get, set} de quem tem estado fora dos campos (ex.: carrinho da venda)
let rascDepth = 0, rascSeq = 0, rascOuter = 0;

/* usado pelos formulários que guardam estado em variáveis (ex.: carrinho do PDV) */
function registrarRascunhoExtra(get, set){ rascExtra = {get, set}; }

function rascKey(){ return currentUser ? RASC_PREFIX + currentUser.id : null; }
function rascLer(){
  const k = rascKey(); if(!k) return null;
  try{
    const d = JSON.parse(localStorage.getItem(k)||'null');
    if(!d || Date.now() - (d.t||0) > RASC_VALIDADE_MS){ localStorage.removeItem(k); return null; }
    return d;
  }catch(e){ return null; }
}
function rascGravar(d){ const k = rascKey(); if(!k) return; try{ d.t = Date.now(); localStorage.setItem(k, JSON.stringify(d)); }catch(e){} }
function limparRascunhoUI(){ try{ Object.keys(localStorage).filter(k=>k.startsWith(RASC_PREFIX)).forEach(k=>localStorage.removeItem(k)); }catch(e){} }

/* ---------- ler a tela ---------- */
function rascChave(el){
  let k = null;
  if(el.id) k = '#'+el.id; else if(el.name) k = 'n:'+el.name;
  else if(el.dataset && el.dataset.pf) k = 'pf:'+el.dataset.pf; else if(el.dataset && el.dataset.maq) k = 'maq:'+el.dataset.maq;
  return k && !RASC_SENSIVEL.test(k) ? k : null;
}
function rascCampos(root){
  const out = {};
  if(!root) return out;
  root.querySelectorAll('input,select,textarea').forEach(el=>{
    const t = (el.type||'').toLowerCase();
    if(['file','password','button','submit','hidden','reset'].includes(t)) return;
    const k = rascChave(el); if(!k) return;
    out[k] = (t==='checkbox'||t==='radio') ? !!el.checked : el.value;
  });
  return out;
}
function rascChips(root){
  const out = {};
  if(!root) return out;
  root.querySelectorAll('.chip-row[id]').forEach(row=>{ out[row.id] = [...row.querySelectorAll('.chip')].map(c=>c.classList.contains('chip-on')); });
  return out;
}
function rascSerArgs(args){
  const cols = [state.orders, state.products, state.expenses, state.devices, state.suppliers, state.supplierParts];
  return args.map(a=>{
    if(a===undefined || a===null || typeof a!=='object') return a;
    if(a instanceof Event || a instanceof Node) return undefined;
    if(a.id && cols.some(c=>c.some(x=>x.id===a.id))) return {__ref:a.id};
    return JSON.parse(JSON.stringify(a));
  });
}
function rascResolver(args){
  const cols = [state.orders, state.products, state.expenses, state.devices, state.suppliers, state.supplierParts];
  return args.map(a=>{
    if(a && typeof a==='object' && a.__ref){
      for(const c of cols){ const f = c.find(x=>x.id===a.__ref); if(f) return f; }
      throw new Error('registro não existe mais');
    }
    return a;
  });
}

/* ---------- gravar ---------- */
function rascSalvarAgora(){
  if(rascRestaurando || !currentUser) return;
  try{
    const d = {view: rascView, scroll: window.scrollY||0, modal:null, viewData:null};
    const viewEl = document.getElementById('view-'+rascView);
    d.viewData = {campos: rascCampos(viewEl), chips: rascChips(viewEl), extra: rascViewExtraGet(rascView)};
    const modalOpen = document.getElementById('modalBackdrop').classList.contains('open');
    if(modalOpen && rascCtx){
      const m = document.querySelector('#modalBackdrop .modal');
      d.modal = {fn: rascCtx.fn, args: rascCtx.args, campos: rascCampos(m), chips: rascChips(m),
        extra: rascExtra ? rascExtra.get() : null, scroll: (document.getElementById('modalBody')||{}).scrollTop||0};
    }
    rascGravar(d);
  }catch(e){ /* rascunho é conveniência: nunca atrapalha o uso */ }
}
function rascAgendar(){
  if(rascRestaurando) return;
  clearTimeout(rascTimer); rascTimer = setTimeout(rascSalvarAgora, 350);
}

/* estado que não está em campos, por tela */
function rascViewExtraGet(v){
  if(v==='prices' && typeof budgetCart!=='undefined') return {budgetCart: budgetCart.slice()};
  return null;
}
function rascViewExtraSet(v, x){
  if(v==='prices' && x && Array.isArray(x.budgetCart) && typeof budgetCart!=='undefined'){
    budgetCart = x.budgetCart; if(typeof renderBudgetCart==='function') renderBudgetCart();
  }
}

/* ---------- devolver ---------- */
function rascDisparar(el){
  el.dispatchEvent(new Event('input', {bubbles:true}));
  el.dispatchEvent(new Event('change', {bubbles:true}));
}
function rascAplicarChips(root, chips){
  Object.keys(chips||{}).forEach(id=>{
    const row = root.querySelector('[id="'+id+'"]'); if(!row) return;
    const els = [...row.querySelectorAll('.chip')];
    (chips[id]||[]).forEach((on,i)=>{ if(els[i] && els[i].classList.contains('chip-on') !== on) els[i].click(); });
  });
}
function rascAplicarCampos(root, campos){
  Object.keys(campos||{}).forEach(k=>{
    let el = null;
    if(k[0]==='#') el = root.querySelector('[id="'+k.slice(1)+'"]');
    else if(k.startsWith('n:')) el = root.querySelector('[name="'+k.slice(2)+'"]');
    else if(k.startsWith('pf:')) el = root.querySelector('[data-pf="'+k.slice(3)+'"]');
    else if(k.startsWith('maq:')) el = root.querySelector('[data-maq="'+k.slice(4)+'"]');
    if(!el) return;
    const t = (el.type||'').toLowerCase(), v = campos[k];
    if(t==='checkbox'||t==='radio'){ if(el.checked !== !!v){ el.checked = !!v; rascDisparar(el); } return; }
    if(el.tagName==='SELECT' && ![...el.options].some(o=>o.value===String(v))) return;
    if(el.value !== String(v)){ el.value = v; rascDisparar(el); }
  });
}

function restaurarSessaoUI(){
  const d = rascLer(); if(!d) return false;
  rascRestaurando = true;
  let voltou = false;
  try{
    if(d.view && d.view !== 'dashboard' && typeof views!=='undefined' && views.includes(d.view)){
      setView(d.view); voltou = true;
    }
    rascView = (typeof views!=='undefined' && views.includes(d.view)) ? d.view : 'dashboard';
    if(d.viewData){
      const el = document.getElementById('view-'+rascView);
      rascViewExtraSet(rascView, d.viewData.extra);
      rascAplicarChips(el, d.viewData.chips); rascAplicarCampos(el, d.viewData.campos);
      if(Object.keys(d.viewData.campos||{}).length) voltou = true;
    }
    if(d.modal && RASC_ABRIDORES.includes(d.modal.fn) && typeof window[d.modal.fn]==='function'){
      let args; try{ args = rascResolver(d.modal.args||[]); }catch(e){ args = null; }
      if(args){
        window[d.modal.fn].apply(null, args);
        if(document.getElementById('modalBackdrop').classList.contains('open')){
          const m = document.querySelector('#modalBackdrop .modal');
          if(rascExtra && d.modal.extra) rascExtra.set(d.modal.extra);
          rascAplicarChips(m, d.modal.chips); rascAplicarCampos(m, d.modal.campos);
          const body = document.getElementById('modalBody'); if(body) body.scrollTop = d.modal.scroll||0;
          voltou = true;
        }
      }
    }
    if(d.scroll) setTimeout(()=>window.scrollTo(0, d.scroll), 120);
  }catch(e){ console.warn('rascunho: não foi possível restaurar tudo', e); }
  finally{ rascRestaurando = false; }
  if(voltou && typeof showToast==='function') showToast('Voltamos para onde você estava.');
  rascAgendar();
  return voltou;
}

/* ---------- ligações ---------- */
(function ligar(){
  /* lembra a tela atual */
  const setViewOriginal = window.setView;
  window.setView = function(v){
    const r = setViewOriginal.apply(this, arguments);
    if(!rascRestaurando){ rascView = v; rascAgendar(); }
    return r;
  };
  /* lembra qual formulário foi aberto (e com quais argumentos) */
  RASC_ABRIDORES.forEach(nome=>{
    const original = window[nome]; if(typeof original!=='function') return;
    window[nome] = function(){
      if(rascDepth===0){ rascOuter = ++rascSeq; rascExtra = null; }
      rascDepth++;
      let r;
      try{ r = original.apply(this, arguments); }
      finally{ rascDepth--; }
      if(!rascRestaurando && document.getElementById('modalBackdrop').classList.contains('open') && (!rascCtx || rascCtx.seq !== rascOuter)){
        try{ rascCtx = {fn:nome, args:rascSerArgs([...arguments]), seq:rascOuter}; }catch(e){ rascCtx = null; }
        rascAgendar();
      }
      return r;
    };
  });
  /* fechou o formulário (salvou ou cancelou): apaga a parte do formulário */
  new MutationObserver(()=>{
    if(!document.getElementById('modalBackdrop').classList.contains('open')){
      if(rascCtx || rascExtra){ rascCtx = null; rascExtra = null; if(!rascRestaurando) rascSalvarAgora(); }
    }
  }).observe(document.getElementById('modalBackdrop'), {attributes:true, attributeFilter:['class']});
  /* a cada digitação/escolha */
  ['input','change','click'].forEach(ev=> document.addEventListener(ev, e=>{
    if(!currentUser || rascRestaurando) return;
    if(e.target.closest && (e.target.closest('#modalBackdrop') || e.target.closest('.view'))) rascAgendar();
  }, true));
  /* última chance: página indo embora ou indo para segundo plano */
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden){ clearTimeout(rascTimer); rascSalvarAgora(); } });
  window.addEventListener('pagehide', ()=>{ clearTimeout(rascTimer); rascSalvarAgora(); });
})();
