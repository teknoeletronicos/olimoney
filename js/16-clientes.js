/* ============================================================
   CLIENTES
   Não há tabela de clientes: a lista é montada a partir das ordens de serviço
   (agrupadas pelo telefone ou, se não houver, pelo nome). Cada cliente tem uma ficha
   com histórico de OS, quanto já gastou e atalhos de WhatsApp e Nova OS.
   ============================================================ */
"use strict";
const clientSearchEl = document.getElementById('clientSearch');
const clientSortEl = document.getElementById('clientSort');
[clientSearchEl, clientSortEl].forEach(el=>el.addEventListener('input', renderClients));

function clientKey(o){
  const digits = String(o.telefone||'').replace(/\D/g,'');
  return digits.length>=10 ? 'tel:'+digits.slice(-10) : 'nome:'+String(o.cliente||'').trim().toLowerCase();
}

function buildClients(){
  const map = new Map();
  state.orders.forEach(o=>{
    if(!o.cliente) return;
    const k = clientKey(o);
    if(!map.has(k)) map.set(k, {key:k, nome:o.cliente, telefone:o.telefone||'', cpf:o.cpf||'', rua:o.rua||'', numero:o.numero||'', bairro:o.bairro||'', orders:[]});
    map.get(k).orders.push(o);
  });
  const today = todayISO();
  return Array.from(map.values()).map(c=>{
    c.orders.sort((a,b)=>(b.dataAbertura||'')<(a.dataAbertura||'')?-1:1);   // mais recente primeiro
    const last = c.orders[0];
    /* dados de contato: usa o que estiver preenchido na OS mais recente */
    c.nome = last.cliente; c.telefone = c.orders.map(o=>o.telefone).find(Boolean) || '';
    ['cpf','rua','numero','bairro'].forEach(f=>{ c[f] = c.orders.map(o=>o[f]).find(Boolean) || ''; });
    const valid = c.orders.filter(o=>o.status!=='Cancelada');
    const fv = o=>fiadoVinculo('os', o);
    c.total = valid.filter(o=>o.pago).reduce((s,o)=>{ const f = fv(o); return s + (f ? fiadoPago(f) : orderRevenue(o)); },0);
    c.aReceber = valid.filter(o=>!o.pago).reduce((s,o)=>s+orderRevenue(o),0) + valid.filter(o=>o.pago).reduce((s,o)=>{ const f = fv(o); return s + (f ? fiadoSaldo(f) : 0); },0);
    c.ultima = last.dataAbertura;
    c.retornos = c.orders.filter(o=>o.retornouGarantia).length;
    c.garantiaAtiva = c.orders.some(o=>o.pago && o.garantiaAte && o.garantiaAte>=today && !o.retornouGarantia);
    return c;
  });
}

function renderClients(){
  let list = buildClients();
  const q = (clientSearchEl.value||'').toLowerCase().trim();
  if(q) list = list.filter(c=>(c.nome+' '+c.telefone+' '+c.orders.map(o=>orderDeviceLabel(o)).join(' ')).toLowerCase().includes(q));
  const sort = clientSortEl.value;
  list.sort((a,b)=> sort==='gasto' ? b.total-a.total : sort==='nome' ? a.nome.localeCompare(b.nome) : sort==='os' ? b.orders.length-a.orders.length : ((b.ultima||'')<(a.ultima||'')?-1:1));

  const all = buildClients();
  document.getElementById('clientKpiTotal').textContent = all.length;
  document.getElementById('clientKpiReturning').textContent = all.filter(c=>c.orders.length>1).length;
  document.getElementById('clientKpiReceive').textContent = fmt(all.reduce((s,c)=>s+c.aReceber,0));
  const best = all.slice().sort((a,b)=>b.total-a.total)[0];
  document.getElementById('clientKpiBest').textContent = best && best.total>0 ? best.nome : '—';
  document.getElementById('clientKpiBestNote').textContent = best && best.total>0 ? `${fmt(best.total)} em ${best.orders.length} OS` : 'Sem pagamentos ainda';

  const el = document.getElementById('clientList');
  if(!list.length){
    el.innerHTML = `<div class="panel"><div class="empty"><div class="empty-title">${all.length?'Nenhum cliente encontrado':'Nenhum cliente ainda'}</div><div>${all.length?'Tente outro nome ou telefone.':'Os clientes aparecem aqui conforme você cria ordens de serviço.'}</div></div></div>`;
    return;
  }
  el.innerHTML = list.map(c=>`<article class="client-card" data-client="${esc(c.key)}">
    <div class="client-avatar">${esc(c.nome.trim().charAt(0).toUpperCase())}</div>
    <div class="client-main">
      <div class="os-client">${esc(c.nome)}</div>
      <div class="os-device">${esc(c.telefone||'Sem telefone')} · ${c.orders.length} ${c.orders.length===1?'OS':'OS'} · última em ${fmtDate(c.ultima)}</div>
    </div>
    <div class="client-tags">
      ${c.garantiaAtiva?'<span class="pill pill-teal">Garantia ativa</span>':''}
      ${c.retornos?`<span class="pill pill-red">${c.retornos} retorno(s)</span>`:''}
      ${c.aReceber>0?`<span class="pill pill-amber">Deve ${fmt(c.aReceber)}</span>`:''}
    </div>
    <div class="client-total"><div class="num">${fmt(c.total)}</div><div class="subtle">já pago</div></div>
  </article>`).join('');
}

document.getElementById('clientList').addEventListener('click', e=>{
  const card = e.target.closest('[data-client]'); if(!card) return;
  const c = buildClients().find(x=>x.key===card.dataset.client);
  if(c) openClientModal(c);
});

function clientWhatsLink(c){
  let d = String(c.telefone||'').replace(/\D/g,'');
  if(d.length<10) return '';
  if(d.length<=11) d = '55'+d;
  return `https://wa.me/${d}?text=${encodeURIComponent(`Olá, ${c.nome}! Aqui é da ${BUSINESS_DISPLAY_NAME}.`)}`;
}

function openClientModal(c){
  document.getElementById('modalTitle').textContent = c.nome;
  const wa = clientWhatsLink(c);
  const addr = [c.rua, c.numero?`nº ${c.numero}`:'', c.bairro].filter(Boolean).join(', ');
  document.getElementById('modalBody').innerHTML = `
    <div class="client-head">
      <div class="client-facts">
        <div><span class="subtle">Telefone</span><br><b>${esc(c.telefone||'—')}</b></div>
        <div><span class="subtle">CPF</span><br><b>${esc(c.cpf||'—')}</b></div>
        <div><span class="subtle">Endereço</span><br><b>${esc(addr||'—')}</b></div>
      </div>
      <div class="client-actions">
        ${wa?`<a class="btn btn-sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>`:''}
        <button class="btn btn-sm btn-primary" id="clientNewOs">Nova OS para este cliente</button>
      </div>
    </div>
    <div class="kpi-row" style="grid-template-columns:repeat(3,1fr);margin:14px 0;">
      <div class="kpi"><div class="kpi-label">Já pagou</div><div class="kpi-value num" style="font-size:20px">${fmt(c.total)}</div></div>
      <div class="kpi"><div class="kpi-label">Deve</div><div class="kpi-value num" style="font-size:20px">${fmt(c.aReceber)}</div></div>
      <div class="kpi"><div class="kpi-label">Ordens de serviço</div><div class="kpi-value num" style="font-size:20px">${c.orders.length}</div></div>
    </div>
    <div class="os-block-title">Histórico</div>
    ${c.orders.map(o=>`<div class="client-os" data-open-os="${o.id}">
      <div><b>#${orderShortId(o)}</b> · ${esc(orderDeviceLabel(o))}<div class="subtle">${esc(o.defeito||'')}</div></div>
      <div class="client-os-r">${statusPill(o.status)}<div class="num">${fmt(o.valorServico)}</div><div class="subtle">${fmtDate(o.dataAbertura)}${o.pago?' · pago':' · a receber'}</div></div>
    </div>`).join('')}`;
  document.getElementById('modalBody').addEventListener('click', clientModalClick);
  document.getElementById('modalSave').style.display = 'none';
  openModal(async ()=>true);
  document.getElementById('modalCancel').textContent = 'Fechar';
  document.getElementById('clientNewOs').addEventListener('click', ()=>{
    restoreClientModalChrome();
    openOrderModal({cliente:c.nome, telefone:c.telefone, cpf:c.cpf, rua:c.rua, numero:c.numero, bairro:c.bairro}, true);
  });
}
function clientModalClick(e){
  const row = e.target.closest('[data-open-os]'); if(!row) return;
  const o = state.orders.find(x=>x.id===row.dataset.openOs); if(!o) return;
  restoreClientModalChrome(); openOrderModal(o);
}
/* a ficha esconde o botão Salvar; devolve o modal ao normal antes de abrir outra coisa */
function restoreClientModalChrome(){
  document.getElementById('modalBody').removeEventListener('click', clientModalClick);
  document.getElementById('modalSave').style.display = '';
  document.getElementById('modalCancel').textContent = 'Cancelar';
}
document.getElementById('modalClose').addEventListener('click', restoreClientModalChrome);
document.getElementById('modalCancel').addEventListener('click', restoreClientModalChrome);
document.getElementById('modalBackdrop').addEventListener('click', e=>{ if(e.target.id==='modalBackdrop') restoreClientModalChrome(); });
