/* ============================================================
   AVISOS DO PAINEL
   Lista o que precisa de atenção hoje: aparelhos prontos, OS paradas,
   garantias vencendo, dinheiro a receber, estoque baixo e backup atrasado.
   ============================================================ */
"use strict";
function buildAlerts(){
  const today = todayISO();
  const alerts = [];
  const add = (level, text, extra)=>alerts.push(Object.assign({level, text}, extra||{}));

  state.orders.filter(o=>o.status==='Finalizada').forEach(o=>{
    const age = daysSince(o.dataAbertura);
    add(age>=3?'warn':'info', `${o.cliente} — ${orderDeviceLabel(o)} está pronto para retirar${age>=3?` (entrou há ${age} dias)`:''}`, {order:o, whats:true});
  });
  state.orders.filter(o=>['Aberta','Em Andamento'].includes(o.status) && daysSince(o.dataAbertura)>=7).forEach(o=>{
    add('warn', `OS de ${o.cliente} (${orderDeviceLabel(o)}) está há ${daysSince(o.dataAbertura)} dias na bancada`, {order:o});
  });
  state.orders.filter(o=>o.status==='Aguardando Peça' && daysSince(o.dataAbertura)>=5).forEach(o=>{
    add('warn', `${o.cliente} espera a peça do ${orderDeviceLabel(o)} há ${daysSince(o.dataAbertura)} dias`, {order:o, whats:true});
  });
  const limit = new Date(); limit.setDate(limit.getDate()+7); const limitISO = localISODate(limit);
  state.orders.filter(o=>o.pago && !o.retornouGarantia && o.garantiaAte && o.garantiaAte>=today && o.garantiaAte<=limitISO).forEach(o=>{
    add('info', `Garantia de ${o.cliente} (${orderDeviceLabel(o)}) vence em ${fmtDate(o.garantiaAte)}`, {order:o});
  });
  state.devices.filter(d=>d.status==='À venda' && deviceDaysInStock(d)>=30).forEach(d=>{
    add('warn', `${deviceLabel(d)} está à venda há ${deviceDaysInStock(d)} dias: considere baixar o preço`, {goDevices:true});
  });
  state.devices.filter(d=>d.status==='Em preparação' && deviceDaysInStock(d)>=7).forEach(d=>{
    add('info', `${deviceLabel(d)} está em preparação há ${deviceDaysInStock(d)} dias`, {goDevices:true});
  });
  state.devices.filter(d=>d.status==='Reservado' && deviceDaysInStock(d)>=7).forEach(d=>{
    add('info', `${deviceLabel(d)} está reservado: conclua a venda ou libere`, {goDevices:true});
  });
  const delivered = state.orders.filter(o=>o.status==='Entregue' && !o.pago);
  if(delivered.length){
    add('bad', `${delivered.length} aparelho(s) entregue(s) sem pagamento registrado: ${fmt(delivered.reduce((s,o)=>s+orderRevenue(o),0))} a receber`, {goOrders:true});
  }
  const fiAtr = (state.receivables||[]).filter(f=>typeof fiadoAtrasado==='function' && fiadoAtrasado(f));
  if(fiAtr.length) add('bad', `${fiAtr.length} fiado(s) em atraso: ${fmt(fiAtr.reduce((s,f)=>s+fiadoSaldo(f),0))} a receber (${fiAtr.slice(0,3).map(f=>f.cliente).join(', ')}${fiAtr.length>3?'...':''})`, {goFiado:true});
  const fiHoje = (state.receivables||[]).filter(f=>typeof fiadoQuitado==='function' && !fiadoQuitado(f) && f.vencimento===today);
  if(fiHoje.length) add('warn', `${fiHoje.length} fiado(s) vencem hoje: ${fiHoje.map(f=>f.cliente).slice(0,3).join(', ')}`, {goFiado:true});
  const low = state.products.filter(p=>p.controlaEstoque && Number(p.estoque)<=Number(p.estoqueMinimo));
  if(low.length) add('warn', `${low.length} produto(s) com estoque baixo: ${low.slice(0,3).map(p=>p.nome).join(', ')}${low.length>3?'...':''}`, {goStock:true});

  let last = null; try{ last = localStorage.getItem('olimoney_last_backup'); }catch(e){}
  const backupAge = last ? daysSince(last) : null;
  if(state.orders.length+state.sales.length+state.devices.length>0 && (backupAge===null || backupAge>=7)){
    add('info', backupAge===null ? 'Você ainda não fez backup dos seus dados' : `Último backup foi há ${backupAge} dias`, {backup:true});
  }
  const rank = {bad:0, warn:1, info:2};
  return alerts.sort((a,b)=>rank[a.level]-rank[b.level]);
}

function renderAlerts(){
  const panel = document.getElementById('alertsPanel');
  if(!panel) return;
  const alerts = buildAlerts();
  updateBell(alerts);
  if(!alerts.length){
    panel.innerHTML = `<div class="alerts-head"><b>Tudo em dia</b><span class="subtle">Nenhum aviso por enquanto.</span></div>`;
    panel.className = 'panel alerts-panel alerts-ok' + (alertsOpen?' open':'');
    return;
  }
  panel.className = 'panel alerts-panel' + (alertsOpen?' open':'');
  const shown = alerts.slice(0, 20);
  panel.innerHTML = `<div class="alerts-head"><b>Precisa de atenção</b><span class="subtle">${alerts.length} aviso(s)</span></div>` +
    shown.map((a,i)=>{
      const wa = a.whats && a.order ? whatsappLink(a.order) : '';
      return `<div class="alert-row al-${a.level}">
        <i class="dot"></i><span class="alert-text">${esc(a.text)}</span>
        <span class="alert-actions">
          ${wa?`<a class="btn btn-sm" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>`:''}
          ${a.order?`<button class="btn btn-sm" data-alert-os="${a.order.id}">Abrir OS</button>`:''}
          ${a.goOrders?`<button class="btn btn-sm" data-alert-go="orders">Ver ordens</button>`:''}
          ${a.goFiado?`<button class="btn btn-sm" data-alert-go="fiado">Ver fiado</button>`:''}
          ${a.goStock?`<button class="btn btn-sm" data-alert-go="stock">Ver estoque</button>`:''}
          ${a.goDevices?`<button class="btn btn-sm" data-alert-go="devices">Ver celulares</button>`:''}
          ${a.backup?`<button class="btn btn-sm" data-alert-backup="1">Fazer backup</button>`:''}
        </span></div>`;
    }).join('') + (alerts.length>shown.length?`<div class="subtle" style="padding:8px 4px;">+ ${alerts.length-shown.length} aviso(s) menos urgentes</div>`:'');
}
/* sino de avisos: contador no canto e lista que abre sobre a tela */
let alertsOpen = false;
function updateBell(alerts){
  const n = alerts.length, worst = n ? alerts[0].level : '';
  ['bellBadge','bellBadgeMobile'].forEach(id=>{
    const b = document.getElementById(id); if(!b) return;
    b.hidden = !n; b.textContent = n>99 ? '99+' : String(n); b.className = 'bell-badge' + (worst ? ' bell-'+worst : '');
  });
  ['bellBtn','bellBtnMobile'].forEach(id=>{ const b = document.getElementById(id); if(b) b.setAttribute('aria-label', n ? 'Avisos ('+n+')' : 'Avisos'); });
}
function setAlertsOpen(open){
  alertsOpen = open;
  document.getElementById('alertsPanel').classList.toggle('open', open);
  document.getElementById('alertsBackdrop').classList.toggle('open', open);
  ['bellBtn','bellBtnMobile'].forEach(id=>{ const b = document.getElementById(id); if(b) b.setAttribute('aria-expanded', String(open)); });
}
function closeAlerts(){ setAlertsOpen(false); }
['bellBtn','bellBtnMobile'].forEach(id=>document.getElementById(id).addEventListener('click', e=>{ e.stopPropagation(); setAlertsOpen(!alertsOpen); }));
document.getElementById('alertsBackdrop').addEventListener('click', closeAlerts);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeAlerts(); });

document.getElementById('alertsPanel').addEventListener('click', e=>{
  if(e.target.closest('[data-alert-os],[data-alert-go],[data-alert-backup],a.btn')) setTimeout(closeAlerts, 0);
  const os = e.target.closest('[data-alert-os]');
  if(os){ const o = state.orders.find(x=>x.id===os.dataset.alertOs); if(o) openOrderModal(o); return; }
  const go = e.target.closest('[data-alert-go]'); if(go) return setView(go.dataset.alertGo);
  if(e.target.closest('[data-alert-backup]')) openBackupModal();
});
