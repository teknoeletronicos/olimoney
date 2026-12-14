/* ============================================================
   PAGAMENTO (Mercado Pago)
   Escolha do plano, ida ao pagamento, retorno, cancelamento e bloqueio dos recursos do plano Profissional.
   O servidor (função "pagamentos" do Supabase) cria a cobrança e libera o plano quando o Mercado Pago avisa.
   Os preços ficam em PLANOS_PRECOS (01-config-estado-utils.js), só para mostrar na tela.
   ============================================================ */
"use strict";
const planPick = { plano: 'profissional', ciclo: 'mensal', modo: 'assinatura', mpEmail: '' };
try{ const q = new URLSearchParams(location.search).get('plano'); if(PLANOS_PRECOS[q]) planPick.plano = q; }catch(e){}

const PLAN_FEATURES = {
  essencial:    'Ordens de serviço, estoque, caixa, clientes e painel financeiro',
  profissional: 'Tudo do Essencial + celulares para revenda, leitor de código de barras, orçamento no WhatsApp e relatórios'
};
function priceLine(plano, ciclo){
  const p = PLANOS_PRECOS[plano];
  return ciclo === 'anual'
    ? `${fmt(Math.ceil(p.anual/12*100 - 1e-6)/100)}<small>/mês</small><em>${fmt(p.anual)} por ano</em>`
    : `${fmt(p.mensal)}<small>/mês</small>`;
}
function planPickerHtml(){
  const sel = planPick;
  const eco = fmt(PLANOS_PRECOS.profissional.mensal*12 - PLANOS_PRECOS.profissional.anual);
  return `<div class="pp">
    <div class="pp-cycle" role="group" aria-label="Forma de cobrança">
      <button type="button" data-pp-ciclo="mensal" aria-pressed="${sel.ciclo==='mensal'}">Mensal</button>
      <button type="button" data-pp-ciclo="anual" aria-pressed="${sel.ciclo==='anual'}">Anual <small>2 meses grátis</small></button>
    </div>
    <div class="pp-plans" role="radiogroup" aria-label="Plano">
      ${Object.keys(PLANOS_PRECOS).map(k=>`<button type="button" role="radio" aria-checked="${sel.plano===k}" class="pp-plan${sel.plano===k?' on':''}" data-pp-plano="${k}">
        <span class="pp-name">${PLANOS_PRECOS[k].nome}${k==='profissional'?' <i>Mais escolhido</i>':''}</span>
        <span class="pp-price">${priceLine(k, sel.ciclo)}</span>
        <span class="pp-desc">${PLAN_FEATURES[k]}</span></button>`).join('')}
    </div>
    <div class="pp-modes" role="radiogroup" aria-label="Forma de pagamento">
      <label class="pp-mode${sel.modo==='assinatura'?' on':''}"><input type="radio" name="ppModo" value="assinatura" ${sel.modo==='assinatura'?'checked':''}><span><b>Cartão de crédito</b><small>Renova sozinho${sel.ciclo==='anual'?' todo ano':' todo mês'}. Cancele quando quiser.</small></span></label>
      <label class="pp-mode${sel.modo==='avulso'?' on':''}"><input type="radio" name="ppModo" value="avulso" ${sel.modo==='avulso'?'checked':''}><span><b>Pix, boleto ou cartão</b><small>Paga só ${sel.ciclo==='anual'?'1 ano':'1 mês'}, sem renovação automática. Você renova quando quiser.</small></span></label>
    </div>
    ${sel.modo==='assinatura'?`<div class="pp-mpmail"><label for="ppMpEmail"><b>E-mail da sua conta do Mercado Pago</b></label><input id="ppMpEmail" type="email" inputmode="email" autocomplete="email" placeholder="${esc((currentUser&&currentUser.email)||'seu@email.com')}" value="${esc(sel.mpEmail||'')}"><small>Para pagar no cartão, use o e-mail com que você entra no Mercado Pago. Se for o mesmo do OliMoney, deixe em branco.</small></div>`:''}
    <div class="pp-note">Pagamento seguro pelo Mercado Pago. ${sel.ciclo==='anual'?`No anual você economiza ${eco} no Profissional.`:''}</div>
  </div>`;
}
/* desenha o seletor dentro de um elemento e liga os cliques */
function mountPlanPicker(el){
  if(!el) return;
  const draw = ()=>{ el.innerHTML = planPickerHtml(); };
  draw();
  if(el.dataset.bound) return; el.dataset.bound = '1';
  el.addEventListener('click', e=>{
    const c = e.target.closest('[data-pp-ciclo]'), p = e.target.closest('[data-pp-plano]');
    if(c){ planPick.ciclo = c.dataset.ppCiclo; draw(); }
    else if(p){ planPick.plano = p.dataset.ppPlano; draw(); }
  });
  el.addEventListener('input', e=>{ if(e.target.id==='ppMpEmail') planPick.mpEmail = e.target.value.trim(); });
  el.addEventListener('change', e=>{ if(e.target.name==='ppModo'){ planPick.modo = e.target.value; draw(); } });
}

async function startCheckout(){
  const {data, error} = await sb.functions.invoke(FUNCAO_PAGAMENTO, {body: {acao:'checkout', plano:planPick.plano, ciclo:planPick.ciclo, modo:planPick.modo, mp_email: planPick.modo==='assinatura' ? planPick.mpEmail : ''}});
  if(error || !data || !data.url){
    let msg = 'Não foi possível abrir o pagamento agora. Tente de novo em instantes.';
    try{ if(error && error.context && error.context.json){ const j = await error.context.json(); if(j && j.erro) msg = j.erro; } }catch(e){}
    throw new Error(msg);
  }
  location.href = data.url;
}

/* seletor dentro de um modal (banner, Minha conta, recurso bloqueado) */
function openPlansModal(){
  document.getElementById('modalTitle').textContent = 'Escolha seu plano';
  document.getElementById('modalBody').innerHTML = '<div id="plansModalPicker"></div><div class="auth-error" id="payErr" role="alert" style="display:none;"></div>';
  document.getElementById('modalSave').textContent = 'Continuar para o pagamento';
  mountPlanPicker(document.getElementById('plansModalPicker'));
  openModal(async ()=>{
    try{ await startCheckout(); return false; }      // a página sai para o Mercado Pago
    catch(e){ const el = document.getElementById('payErr'); el.textContent = e.message; el.style.display = 'block'; return false; }
  });
}
function openPaymentLink(){ openPlansModal(); }
document.getElementById('trialBannerSubscribe').addEventListener('click', openPaymentLink);
document.getElementById('paywallSubscribeBtn').addEventListener('click', async ()=>{
  const btn = document.getElementById('paywallSubscribeBtn'), err = document.getElementById('paywallErr');
  err.style.display = 'none'; btn.disabled = true; btn.textContent = 'Abrindo o pagamento...';
  try{ await startCheckout(); }
  catch(e){ err.textContent = e.message; err.style.display = 'block'; btn.disabled = false; btn.textContent = 'Continuar para o pagamento'; }
});
document.getElementById('paywallLogout').addEventListener('click', ()=>{ if(typeof limparRascunhoUI==='function') limparRascunhoUI(); sb.auth.signOut(); });

/* resumo do plano para a tela Minha conta */
function planSummary(){
  const dl = daysLeft(), st = license.assinaturaStatus;
  if(licenseActive()){
    const renova = st === 'authorized' ? 'Renova automaticamente no cartão.' : st === 'cancelled' ? 'Assinatura cancelada: não renova.' : (license.planoAte ? 'Pagamento avulso: renove quando quiser.' : '');
    return { pill:'<span class="pill pill-teal">Plano ' + esc(planName() || 'completo') + ' ativo</span>', title:'Plano ' + (planName() || 'completo') + (license.ciclo ? ' ' + (license.ciclo==='anual'?'anual':'mensal') : ''),
             text: (license.planoAte ? 'Acesso liberado até ' + fmtDate(license.planoAte) + '. ' : 'Licença ativa. ') + renova, active:true };
  }
  if(licenseExpired()) return { pill:'<span class="pill pill-red">Plano vencido</span>', title:'Plano vencido', text:'Venceu em ' + fmtDate(license.planoAte) + '. Renove para voltar a usar.', active:false };
  return dl>0 ? { pill:`<span class="pill pill-amber">Teste grátis: ${dl===1?'1 dia restante':dl+' dias restantes'}</span>`, title:'Período de teste', text:`Restam ${dl} dia(s) de teste grátis, com tudo liberado.`, active:false }
              : { pill:'<span class="pill pill-red">Teste grátis encerrado</span>', title:'Período de teste', text:'Seu teste grátis terminou.', active:false };
}

function cancelSubscriptionFlow(){
  document.getElementById('modalTitle').textContent = 'Cancelar assinatura';
  document.getElementById('modalBody').innerHTML = `<p style="margin:0 0 10px;">A cobrança no cartão para de renovar. Você continua usando o OliMoney até <b>${license.planoAte?fmtDate(license.planoAte):'o fim do período pago'}</b>.</p><div class="auth-error" id="payErr" role="alert" style="display:none;"></div>`;
  document.getElementById('modalSave').textContent = 'Cancelar assinatura';
  openModal(async ()=>{
    const {data, error} = await sb.functions.invoke(FUNCAO_PAGAMENTO, {body:{acao:'cancelar'}});
    if(error || (data && data.erro)){ const el = document.getElementById('payErr'); el.textContent = await fnErrorMessage(error, data, 'Não foi possível cancelar agora. Tente de novo.'); el.style.display='block'; return false; }
    await loadProfile(); applyLicenseGate(); if(document.getElementById('view-account').classList.contains('active')) renderAccount();
    showToast('Assinatura cancelada. O acesso continua até o fim do período pago.');
  });
}

/* mensagem de erro da função (o servidor devolve {erro: "..."} também nos erros 4xx) */
async function fnErrorMessage(error, data, fallback){
  if(data && data.erro) return data.erro;
  try{ if(error && error.context && error.context.json){ const j = await error.context.json(); if(j && j.erro) return j.erro; } }catch(e){}
  return fallback;
}

/* ---------- reembolso em até 7 dias (direito de arrependimento) ---------- */
const DIAS_ARREPENDIMENTO = 7;
async function loadRefundOffer(){
  /* pagamento mais recente que ainda pode ser devolvido (ou null) */
  try{
    const {data} = await sb.from('pagamentos').select('*').order('criado_em', {ascending:false}).limit(1);
    const p = data && data[0]; if(!p || p.estornado_em) return null;
    const dias = (Date.now() - new Date(p.criado_em).getTime())/86400000;
    if(dias > DIAS_ARREPENDIMENTO) return null;
    return {valor:Number(p.valor||0), restam:Math.max(1, Math.ceil(DIAS_ARREPENDIMENTO - dias))};
  }catch(e){ return null; }
}
async function renderRefundSlot(){
  const slot = document.getElementById('accRefundSlot'); if(!slot) return;
  const o = await loadRefundOffer();
  if(!o || !document.getElementById('accRefundSlot')) return;
  slot.innerHTML = `<div class="acc-row"><div><b>Pedir reembolso</b><div class="subtle">Você tem ${o.restam===1?'1 dia':o.restam+' dias'} para desistir da compra e receber ${fmt(o.valor)} de volta, no mesmo meio de pagamento. O acesso é encerrado.</div></div><button class="btn btn-sm" data-acc="refund">Pedir reembolso</button></div>`;
  slot.dataset.valor = o.valor;
}
function refundFlow(){
  const slot = document.getElementById('accRefundSlot'), valor = slot ? Number(slot.dataset.valor||0) : 0;
  document.getElementById('modalTitle').textContent = 'Pedir reembolso';
  document.getElementById('modalBody').innerHTML = `<p style="margin:0 0 10px;">Você vai receber <b>${fmt(valor)}</b> de volta, no mesmo meio de pagamento usado na compra.</p>
    <ul class="subtle" style="margin:0 0 10px;padding-left:18px;line-height:1.6;"><li>O acesso ao plano é <b>encerrado agora</b>.</li><li>Se for assinatura, as próximas cobranças também são canceladas.</li><li>No cartão, o valor pode levar até duas faturas para aparecer. No Pix, costuma voltar em poucos dias.</li><li>Seus dados continuam salvos. Você pode assinar de novo quando quiser.</li></ul>
    <div class="auth-error" id="payErr" role="alert" style="display:none;"></div>`;
  document.getElementById('modalSave').textContent = 'Confirmar reembolso';
  openModal(async ()=>{
    const {data, error} = await sb.functions.invoke(FUNCAO_PAGAMENTO, {body:{acao:'reembolsar'}});
    if(error || !data || !data.ok){ const el = document.getElementById('payErr'); el.textContent = await fnErrorMessage(error, data, 'Não foi possível pedir o reembolso agora. Tente de novo em instantes.'); el.style.display='block'; return false; }
    await loadProfile(); applyLicenseGate(); if(document.getElementById('view-account').classList.contains('active')) renderAccount();
    showToast('Reembolso solicitado. O valor volta no mesmo meio de pagamento.');
    return true;
  });
}

/* recursos exclusivos do Profissional */
function requirePro(label){
  if(hasProFeatures()) return true;
  document.getElementById('modalTitle').textContent = 'Recurso do plano Profissional';
  document.getElementById('modalBody').innerHTML = `<p style="margin:0 0 8px;"><b>${esc(label)}</b> faz parte do plano Profissional (${fmt(PLANOS_PRECOS.profissional.mensal)}/mês).</p><p class="subtle" style="margin:0;">Você está no plano ${esc(planName())}. Dá para mudar a qualquer momento.</p>`;
  document.getElementById('modalSave').textContent = 'Ver planos';
  openModal(async ()=>{ planPick.plano = 'profissional'; closeModal(); setTimeout(openPlansModal, 50); return false; });
  return false;
}

/* volta do Mercado Pago: ?assinatura=ok | pendente | erro (o servidor libera o plano ao receber o aviso, pode levar alguns segundos) */
async function handlePaymentReturn(){
  const q = new URLSearchParams(location.search).get('assinatura');
  if(!q) return;
  history.replaceState(null, '', location.pathname);
  if(q === 'erro'){ showToast('O pagamento não foi concluído. Você pode tentar de novo quando quiser.'); return; }
  if(q === 'pendente'){ showToast('Pagamento pendente. Quando o Pix ou boleto for confirmado, o acesso é liberado sozinho.'); return; }
  const before = [license.planoAte, license.assinaturaStatus].join('|');
  showToast('Confirmando o seu pagamento...');
  for(let i=0; i<15; i++){
    await new Promise(r=>setTimeout(r, 4000));
    await loadProfile(); applyLicenseGate();
    if(licenseActive() && [license.planoAte, license.assinaturaStatus].join('|') !== before){ showToast('Pagamento confirmado! Obrigado, seu plano está ativo.'); if(document.getElementById('view-account').classList.contains('active')) renderAccount(); return; }
  }
  showToast('Ainda não recebemos a confirmação. Pode levar alguns minutos: o acesso é liberado sozinho.');
}
