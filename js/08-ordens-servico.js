/* ============================================================
   ORDENS DE SERVIÇO — LISTA E AÇÕES RÁPIDAS
   - etapas (chips com contagem), busca, marca e período
   - cartões com avanço de status em 1 toque, receber pagamento e WhatsApp
   O formulário está em 08b-formulario-os.js e a impressão em 08c-impressao-os.js.
   ============================================================ */
"use strict";

const ACTIVE_STATUSES = ['Aberta','Em Andamento','Aguardando Peça','Finalizada'];
const STAGES = [
  {key:'ativas',   label:'Em aberto',       test:o=>ACTIVE_STATUSES.includes(o.status)},
  {key:'Aberta',   label:'Novas',           test:o=>o.status==='Aberta'},
  {key:'Em Andamento', label:'Em andamento',test:o=>o.status==='Em Andamento'},
  {key:'Aguardando Peça', label:'Aguardando peça', test:o=>o.status==='Aguardando Peça'},
  {key:'Finalizada', label:'Prontas p/ retirar', test:o=>o.status==='Finalizada'},
  {key:'Entregue', label:'Entregues',       test:o=>o.status==='Entregue'},
  {key:'Cancelada', label:'Canceladas',     test:o=>o.status==='Cancelada'},
  {key:'todas',    label:'Todas',           test:()=>true}
];
/* próximo passo sugerido para cada situação */
const NEXT_STEP = {
  'Aberta':{to:'Em Andamento', label:'Iniciar reparo'},
  'Em Andamento':{to:'Finalizada', label:'Marcar pronta'},
  'Aguardando Peça':{to:'Em Andamento', label:'Peça chegou'},
  'Finalizada':{to:'Entregue', label:'Entregar'}
};
let ordersStage = 'ativas';

function statusPill(status){
  const map = {
    'Aberta':'pill-amber', 'Em Andamento':'pill-copper', 'Aguardando Peça':'pill-red',
    'Finalizada':'pill-teal', 'Entregue':'pill-teal', 'Cancelada':'pill-muted'
  };
  return `<span class="pill ${map[status]||'pill-muted'}">${esc(status)}</span>`;
}

const ICONS = {
  print:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15l2 2 4-4"/>',
  warranty:'<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  back:'<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>',
  cam:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  del:'<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/>',
  wa:'<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.2-5.2A8.5 8.5 0 1 1 21 11.5z"/>'
};
function icoBtn(icon, title, attr, id, extra){
  return `<button class="icon-btn ${extra||''}" title="${esc(title)}" ${attr}="${id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg></button>`;
}

/* ---------- filtros ---------- */
const orderSearchEl = document.getElementById('orderSearch');
const orderBrandEl = document.getElementById('orderBrandFilter');
const orderPeriodEl = document.getElementById('orderPeriodFilter');
const orderUnpaidEl = document.getElementById('orderUnpaidOnly');
[orderSearchEl, orderBrandEl, orderPeriodEl, orderUnpaidEl].forEach(el=>el.addEventListener('input', renderOrders));
document.getElementById('btnNewOrder').addEventListener('click', ()=>openOrderModal());

function orderMatchesPeriod(o, period){
  if(!period) return true;
  const t = todayISO();
  if(period==='hoje') return o.dataAbertura===t;
  if(period==='7d'){ const d = new Date(); d.setDate(d.getDate()-6); return (o.dataAbertura||'') >= localISODate(d); }
  if(period==='mes'){ const [f,to] = monthRange(monthISO()); return inRange(o.dataAbertura, f, to); }
  return true;
}
function daysSince(iso){
  if(!iso) return 0;
  return Math.max(0, Math.round((parseISODateLocal(todayISO()) - parseISODateLocal(iso)) / 86400000));
}

/* ---------- KPIs ---------- */
function renderOrdersKpis(){
  const active = state.orders.filter(o=>['Aberta','Em Andamento','Aguardando Peça'].includes(o.status)).length;
  const ready = state.orders.filter(o=>o.status==='Finalizada').length;
  const toReceive = state.orders.filter(o=>!o.pago && o.status!=='Cancelada').reduce((s,o)=>s+orderRevenue(o),0)
    + (state.receivables||[]).filter(f=>f.origem==='os').reduce((s,f)=>s+fiadoSaldo(f),0);
  const [from,to] = monthRange(monthISO());
  let revenue=0, cost=0;
  state.orders.forEach(o=>{ if(!o.pago) return; const fr = realFrac('os', o, o.dataPagamento, from, to); revenue+=orderRevenue(o)*fr; cost+=orderCost(o)*fr; });
  document.getElementById('ordersKpiActive').textContent = active;
  document.getElementById('ordersKpiReady').textContent = ready;
  document.getElementById('ordersKpiReceive').textContent = fmt(toReceive);
  document.getElementById('ordersKpiProfit').textContent = fmt(revenue-cost);
  document.getElementById('ordersKpiRevenue').textContent = `Faturou ${fmt(revenue)} no mês`;
}

function renderOrderStages(){
  document.getElementById('orderStages').innerHTML = STAGES.map(s=>{
    const n = state.orders.filter(s.test).length;
    return `<button class="stage-chip ${ordersStage===s.key?'on':''}" data-stage="${s.key}">${esc(s.label)} <span class="stage-n">${n}</span></button>`;
  }).join('');
}

function renderBrandFilter(){
  const cur = orderBrandEl.value;
  const brands = Array.from(new Set(state.orders.map(o=>o.marca).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
  orderBrandEl.innerHTML = `<option value="">Todas as marcas</option>` + brands.map(b=>`<option>${esc(b)}</option>`).join('');
  if(brands.includes(cur)) orderBrandEl.value = cur;
}

/* ---------- lista ---------- */
function orderCardHtml(o){
  const todayS = todayISO();
  const next = NEXT_STEP[o.status];
  const isOpen = ACTIVE_STATUSES.includes(o.status) && o.status!=='Finalizada';
  const age = daysSince(o.dataAbertura);
  let ageBadge = '';
  if(isOpen) ageBadge = `<span class="age ${age>=7?'age-late':''}">${age===0?'entrou hoje':age+(age===1?' dia':' dias')+' na bancada'}</span>`;
  else if(o.status==='Finalizada') ageBadge = `<span class="age ${age>=7?'age-late':''}">aguardando retirada</span>`;

  let warrantyBadge = '';
  if(o.retornouGarantia) warrantyBadge = `<span class="pill pill-red">Retornou em garantia</span>`;
  else if(o.garantiaAte) warrantyBadge = o.garantiaAte>=todayS ? `<span class="pill pill-teal">Garantia até ${fmtDate(o.garantiaAte)}</span>` : `<span class="pill pill-muted">Garantia expirada</span>`;

  const wa = whatsappLink(o);
  return `<article class="os-card st-${o.status.replace(/\s+/g,'-').normalize('NFD').replace(/[̀-ͯ]/g,'')}">
    <div class="os-card-head">
      <div class="os-id">#${orderShortId(o)}</div>
      <div class="os-main">
        <div class="os-client">${esc(o.cliente)}</div>
        <div class="os-device">${esc(orderDeviceLabel(o))}${o.defeito?` · <span class="os-defect">${esc(o.defeito)}</span>`:''}</div>
      </div>
      <div class="os-money">
        <div class="os-price num">${fmt(o.valorServico)}</div>
        ${o.pago ? `<span class="pill pill-teal">Pago ${fmtDate(o.dataPagamento)}</span>` : `<span class="pill pill-amber">A receber</span>`}
      </div>
    </div>
    <div class="os-card-mid">
      <select class="os-status-select" data-status-order="${o.id}" aria-label="Situação da OS">
        ${ORDER_STATUSES.map(s=>`<option ${o.status===s?'selected':''}>${s}</option>`).join('')}
      </select>
      <span class="os-meta">Entrada ${fmtDate(o.dataAbertura)}</span>
      ${ageBadge}${warrantyBadge}
    </div>
    <div class="os-card-actions">
      ${next ? `<button class="btn btn-sm btn-primary" data-next-order="${o.id}">${next.label}</button>` : ''}
      ${!o.pago && o.status!=='Cancelada' ? `<button class="btn btn-sm btn-pay" data-pay-order="${o.id}">Receber ${fmt(o.valorServico)}</button>` : ''}
      ${wa ? `<a class="btn btn-sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      ${whatsappLink(o,true) ? `<a class="btn btn-sm" href="${whatsappLink(o,true)}" target="_blank" rel="noopener" title="${esc(o.telefone2)}">WhatsApp 2</a>` : ''}
      <span class="os-icons">
        ${icoBtn('print','Imprimir recibo de entrada','data-print-intake',o.id)}
        ${icoBtn('warranty','Imprimir termo de garantia','data-print-order',o.id)}
        ${icoBtn('back',o.retornouGarantia?'Desfazer retorno em garantia':'Marcar retorno em garantia','data-toggle-warranty',o.id)}
        ${icoBtn('cam','Fotos e vídeos','data-media-order',o.id)}
        ${icoBtn('edit','Editar','data-edit-order',o.id)}
        ${icoBtn('del','Excluir','data-del-order',o.id,'btn-danger')}
      </span>
    </div>
  </article>`;
}

function renderOrders(){
  renderOrdersKpis(); renderOrderStages(); renderBrandFilter();
  const q = (orderSearchEl.value||'').toLowerCase().trim();
  const stage = STAGES.find(s=>s.key===ordersStage) || STAGES[0];
  const brand = orderBrandEl.value, period = orderPeriodEl.value, unpaid = orderUnpaidEl.checked;

  let list = state.orders.filter(stage.test);
  if(q) list = list.filter(o=>[o.cliente,o.aparelho,o.marca,o.telefone,o.telefone2,o.defeito,orderShortId(o)].join(' ').toLowerCase().includes(q));
  if(brand) list = list.filter(o=>o.marca===brand);
  if(period) list = list.filter(o=>orderMatchesPeriod(o, period));
  if(unpaid) list = list.filter(o=>!o.pago && o.status!=='Cancelada');
  /* abertas: mais antigas primeiro (mais urgentes); demais: mais recentes primeiro */
  const oldestFirst = ['ativas','Aberta','Em Andamento','Aguardando Peça','Finalizada'].includes(ordersStage);
  list.sort((a,b)=>{ const r = (a.dataAbertura||'')<(b.dataAbertura||'') ? -1 : (a.dataAbertura||'')>(b.dataAbertura||'') ? 1 : 0; return oldestFirst ? r : -r; });

  const el = document.getElementById('ordersList');
  if(list.length===0){
    el.innerHTML = `<div class="panel"><div class="empty">
      <div class="empty-title">${state.orders.length ? 'Nenhuma OS com esses filtros' : 'Nenhuma ordem de serviço ainda'}</div>
      <div>${state.orders.length ? 'Troque a etapa ou limpe a busca.' : 'Toque em "Nova OS" para registrar o primeiro aparelho.'}</div>
    </div></div>`;
    return;
  }
  el.innerHTML = list.map(orderCardHtml).join('');
}

/* ---------- WhatsApp ---------- */
function whatsappLink(o, segundo){
  let digits = String((segundo ? o.telefone2 : o.telefone)||'').replace(/\D/g,'');
  if(digits.length<10) return '';
  if(digits.length<=11) digits = '55' + digits;
  const dev = orderDeviceLabel(o);
  let msg;
  if(o.status==='Finalizada') msg = `Olá, ${o.cliente}! Seu ${dev} já está pronto para retirada na ${BUSINESS_DISPLAY_NAME}.${o.pago?'':` Valor: ${fmt(o.valorServico)}.`} ${BUSINESS_HOURS?`Horário: ${BUSINESS_HOURS}.`:''}`;
  else if(o.status==='Aguardando Peça') msg = `Olá, ${o.cliente}! Seu ${dev} está aguardando a chegada da peça. Assim que chegar avisamos você.`;
  else msg = `Olá, ${o.cliente}! Aqui é da ${BUSINESS_DISPLAY_NAME} sobre o seu ${dev}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

/* ---------- atualizações rápidas ---------- */
/* grava só os campos enviados; `fields` usa os nomes do banco (snake_case) */
async function patchOrder(order, dbFields, localFields){
  let {error} = await sb.from('orders').update(dbFields).eq('id', order.id);
  /* banco sem a coluna nova (SQL de migração ainda não rodado): grava sem ela */
  if(error && /forma_pagamento/i.test(error.message||'') && 'forma_pagamento' in dbFields){
    const copy = Object.assign({}, dbFields); delete copy.forma_pagamento;
    ({error} = await sb.from('orders').update(copy).eq('id', order.id));
    if(!error) showToast('Salvo sem a forma de pagamento: rode o SQL de migração no Supabase');
  }
  if(error) throw error;
  Object.assign(order, localFields);
}

async function changeOrderStatus(order, status){
  if(!order || order.status===status) return;
  try{
    await patchOrder(order, {status}, {status});
    renderOrders(); renderDashboard();
    showToast(`OS #${orderShortId(order)}: ${status}`);
    if(status==='Finalizada' && order.telefone && whatsappLink(order)){
      if(confirm('OS pronta! Avisar o cliente pelo WhatsApp agora?')) window.open(whatsappLink(order), '_blank', 'noopener');
    }
    if(status==='Finalizada' && order.telefone2 && whatsappLink(order, true)){
      if(confirm(`Avisar também o segundo contato (${order.telefone2}) pelo WhatsApp?`)) window.open(whatsappLink(order, true), '_blank', 'noopener');
    }
  }catch(e){ showToast('Erro: ' + e.message); renderOrders(); }
}

/* receber: pergunta a forma de pagamento (para o fechamento do caixa) e registra */
function receiveOrderPayment(order){
  if(!order || order.pago) return;
  let forma = 'Pix';
  document.getElementById('modalTitle').textContent = 'Receber pagamento';
  document.getElementById('modalBody').innerHTML = `
    <div style="font-size:15px;margin-bottom:12px;"><b>${esc(order.cliente)}</b> · ${esc(orderDeviceLabel(order))}</div>
    <div class="pay-big num">${fmt(order.valorServico)}</div>
    <div class="field"><label>Como o cliente pagou?</label>
      <div class="chip-row" id="receiveChips" style="margin-top:0;">${PAY_METHODS_FIADO.map(p=>`<button type="button" class="chip ${p===forma?'chip-on':''}" data-forma="${p}">${p}</button>`).join('')}</div>
    </div>
    <div id="recFiadoHost" style="display:none;"></div>
    <div id="recSplitHost" style="display:none;"></div>`;
  let recFiado = null, recSplit = null;
  document.getElementById('receiveChips').addEventListener('click', e=>{
    const b = e.target.closest('[data-forma]'); if(!b) return;
    forma = b.dataset.forma;
    document.querySelectorAll('#receiveChips .chip').forEach(c=>c.classList.toggle('chip-on', c===b));
    const sh = document.getElementById('recSplitHost'); sh.style.display = forma==='Dividido' ? '' : 'none';
    if(forma==='Dividido' && !recSplit) recSplit = splitBox(sh, {getTotal:()=>Number(order.valorServico||0), fee:false});
    const fh = document.getElementById('recFiadoHost'); fh.style.display = forma==='Fiado' ? '' : 'none';
    if(forma==='Fiado' && !recFiado) recFiado = fiadoBox(fh, {getTotal:()=>Number(order.valorServico||0), askClient:false});
  });
  openModal(async ()=>{
    const today = todayISO();
    let fi = null;
    if(forma==='Fiado'){ fi = recFiado.read({nome:order.cliente, tel:order.telefone}); if(fi.erro){ showToast(fi.erro); return false; } }
    let formaFinal = forma;
    if(forma==='Dividido'){ const sp = recSplit.read(); if(sp.erro){ showToast(sp.erro); return false; } formaFinal = sp.forma; }
    const db = {pago:true, data_pagamento:today, forma_pagamento:formaFinal};
    const loc = {pago:true, dataPagamento:today, formaPagamento:formaFinal};
    if(!order.garantiaAte && Number(order.garantiaDias)>0){
      loc.garantiaAte = warrantyEndDate(today, order.garantiaDias); db.garantia_ate = loc.garantiaAte;
    }
    try{
      await patchOrder(order, db, loc);
      if(fi) await fiadoCriarSeguro({origem:'os', origemId:order.id, cliente:fi.nome, telefone:fi.tel, descricao:`${orderDeviceLabel(order)}${order.defeito?' — '+order.defeito:''}`, total:fi.total, entrada:fi.entrada, formaEntrada:fi.formaEntrada, vencimento:fi.vencimento, data:today});
      renderOrders(); renderDashboard(); if(typeof renderAlerts==='function') renderAlerts(); showToast(fi ? 'Fiado registrado' : 'Pagamento registrado');
      return true;
    }catch(e){ showToast('Erro: ' + e.message); return false; }
  });
  document.getElementById('modalSave').textContent = 'Confirmar recebimento';
}

async function toggleWarrantyReturn(order){
  if(!order) return;
  if(order.retornouGarantia){
    if(!confirm('Desfazer o registro de retorno em garantia?')) return;
    try{
      await patchOrder(order, {retornou_garantia:false, data_retorno_garantia:null}, {retornouGarantia:false, dataRetornoGarantia:''});
      renderOrders(); showToast('Retorno em garantia removido');
    }catch(e){ showToast('Erro: ' + e.message); }
  } else {
    if(!confirm(`Marcar que "${order.cliente}" retornou o aparelho em garantia hoje?`)) return;
    const newStatus = (order.status==='Entregue' || order.status==='Finalizada') ? 'Em Andamento' : order.status;
    try{
      await patchOrder(order, {retornou_garantia:true, data_retorno_garantia:todayISO(), status:newStatus}, {retornouGarantia:true, dataRetornoGarantia:todayISO(), status:newStatus});
      renderOrders(); renderDashboard(); showToast('Retorno em garantia registrado');
    }catch(e){ showToast('Erro: ' + e.message); }
  }
}

/* ---------- cliques da lista ---------- */
document.getElementById('orderStages').addEventListener('click', e=>{
  const b = e.target.closest('[data-stage]'); if(!b) return;
  ordersStage = b.dataset.stage; renderOrders();
});

document.getElementById('ordersList').addEventListener('change', e=>{
  const sel = e.target.closest('[data-status-order]'); if(!sel) return;
  changeOrderStatus(state.orders.find(o=>o.id===sel.dataset.statusOrder), sel.value);
});

document.getElementById('ordersList').addEventListener('click', async e=>{
  const find = attr => { const el = e.target.closest(`[${attr}]`); return el ? state.orders.find(o=>o.id===el.getAttribute(attr)) : null; };
  const ed = find('data-edit-order'); if(ed) return openOrderModal(ed);
  const nx = find('data-next-order'); if(nx) return changeOrderStatus(nx, NEXT_STEP[nx.status].to);
  const pay = find('data-pay-order'); if(pay) return receiveOrderPayment(pay);
  const prt = find('data-print-order'); if(prt) return printWarranty(prt);
  const prti = find('data-print-intake'); if(prti) return printIntakeReceipt(prti);
  const wrt = find('data-toggle-warranty'); if(wrt) return toggleWarrantyReturn(wrt);
  const med = find('data-media-order'); if(med) return openMediaModal(med);
  const del = find('data-del-order');
  if(del && confirm(`Excluir a OS de "${del.cliente}"? Isso não pode ser desfeito.`)){
    try{
      const {error} = await sb.from('orders').delete().eq('id', del.id);
      if(error) throw error;
      state.orders = state.orders.filter(o=>o.id!==del.id);
      renderOrders(); renderDashboard(); showToast('Ordem excluída');
    }catch(err){ showToast('Erro ao excluir: ' + err.message); }
  }
});
