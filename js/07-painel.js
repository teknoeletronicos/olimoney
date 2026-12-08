/* ============================================================
   PAINEL (DASHBOARD)
   KPIs, gráfico de barras por Dia/Semana/Mês/Ano, alertas de estoque e atividade recente.
   ============================================================ */
"use strict";
const dashMonthInput = document.getElementById('dashMonth');
dashMonthInput.value = monthISO();
dashMonthInput.addEventListener('change', renderDashboard);

function renderDashboard(){
  renderAlerts();
  const month = dashMonthInput.value || monthISO();
  const [from,to] = monthRange(month);
  const t = computeTotals(from,to);

  document.getElementById('kpiRevenue').textContent = fmt(t.revenue);
  document.getElementById('kpiCost').textContent = fmt(t.cost);
  document.getElementById('kpiExpense').textContent = fmt(t.expense);
  const profitEl = document.getElementById('kpiProfit');
  profitEl.textContent = fmt(t.profit);
  profitEl.style.color = t.profit<0 ? 'var(--red)' : 'var(--ink)';
  const margin = t.revenue>0 ? (t.profit/t.revenue*100) : 0;
  document.getElementById('kpiMargin').textContent = `Margem: ${margin.toFixed(1)}%`;

  renderChart();
  renderLowStock();
  renderDashSales();
}

let chartGranularity = 'mes';
document.querySelectorAll('[data-chart-gran]').forEach(btn=>{
  btn.addEventListener('click', ()=>{ chartGranularity = btn.dataset.chartGran; renderChart(); });
});

function buildChartBuckets(gran){
  const today = new Date();
  const buckets = [];
  if(gran==='dia'){
    for(let i=13;i>=0;i--){
      const d = new Date(today); d.setDate(d.getDate()-i);
      const iso = localISODate(d);
      buckets.push({label:`${pad2(d.getDate())}/${pad2(d.getMonth()+1)}`, from:iso, to:iso});
    }
  } else if(gran==='semana'){
    for(let i=7;i>=0;i--){
      const end = new Date(today); end.setDate(end.getDate() - i*7);
      const start = new Date(end); start.setDate(start.getDate()-6);
      buckets.push({label:`${pad2(start.getDate())}/${pad2(start.getMonth()+1)}`, from:localISODate(start), to:localISODate(end)});
    }
  } else if(gran==='ano'){
    for(let i=4;i>=0;i--){
      const y = today.getFullYear()-i;
      buckets.push({label:String(y), from:`${y}-01-01`, to:`${y}-12-31`});
    }
  } else {
    const base = dashMonthInput.value ? parseISODateLocal(dashMonthInput.value+"-01") : today;
    const monthNames = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
    for(let i=5;i>=0;i--){
      const d = new Date(base.getFullYear(), base.getMonth()-i, 1);
      const [from,to] = monthRange(localISOMonth(d));
      buckets.push({label:monthNames[d.getMonth()], from, to});
    }
  }
  return buckets;
}

function renderChart(){
  document.querySelectorAll('[data-chart-gran]').forEach(b=>b.classList.toggle('active', b.dataset.chartGran===chartGranularity));
  const titleMap = {dia:'Receita x Saídas — últimos 14 dias', semana:'Receita x Saídas — últimas 8 semanas', mes:'Receita x Saídas — últimos 6 meses', ano:'Receita x Saídas — últimos 5 anos'};
  document.getElementById('chartTitle').textContent = titleMap[chartGranularity];

  const wrap = document.getElementById('chartWrap');
  const buckets = buildChartBuckets(chartGranularity);
  const data = buckets.map(b=>{
    const t = computeTotals(b.from, b.to);
    return {label:b.label, revenue:t.revenue, out:t.cost+t.expense};
  });
  const max = Math.max(1, ...data.map(d=>Math.max(d.revenue,d.out)));
  const W=560,H=190,padB=26,groupW=W/data.length;
  const fontSize = data.length>10 ? 8 : 10;
  let bars='';
  data.forEach((d,i)=>{
    const x0 = i*groupW;
    const bw = groupW*0.28;
    const hRev = (d.revenue/max)*(H-padB-10);
    const hOut = (d.out/max)*(H-padB-10);
    const yBase = H-padB;
    bars += `<rect x="${x0+groupW*0.18}" y="${yBase-hRev}" width="${bw}" height="${hRev}" rx="2" fill="var(--teal)"></rect>`;
    bars += `<rect x="${x0+groupW*0.52}" y="${yBase-hOut}" width="${bw}" height="${hOut}" rx="2" fill="var(--red)"></rect>`;
    bars += `<text x="${x0+groupW/2}" y="${H-8}" text-anchor="middle" font-size="${fontSize}" fill="var(--muted)" font-family="Work Sans">${d.label}</text>`;
  });
  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;">
    <line x1="0" y1="${H-padB}" x2="${W}" y2="${H-padB}" stroke="var(--line)"></line>
    ${bars}
  </svg>`;
}

function renderLowStock(){
  const el = document.getElementById('lowStockList');
  const low = state.products.filter(p=>p.controlaEstoque && Number(p.estoque) <= Number(p.estoqueMinimo||0));
  if(low.length===0){
    el.innerHTML = `<div class="empty" style="padding:20px 4px;">
      <div class="empty-title">Estoque saudável</div>
      <div>Nenhum produto abaixo do mínimo.</div></div>`;
    return;
  }
  el.innerHTML = `<div class="row-list">` + low.map(p=>`
    <div class="row-item">
      <div class="row-main">
        <div class="row-title">${esc(p.nome)}</div>
        <div class="row-sub">Mínimo: ${p.estoqueMinimo||0} un.</div>
      </div>
      <span class="pill pill-red">${p.estoque} un.</span>
    </div>`).join('') + `</div>`;
}

let dashSalesMode = 'hoje';
const dashSalesDateInput = document.getElementById('dashSalesDate');
dashSalesDateInput.value = todayISO();
document.querySelectorAll('[data-sales-filter]').forEach(btn=>{
  btn.addEventListener('click', ()=>{ dashSalesMode = btn.dataset.salesFilter; renderDashSales(); });
});
dashSalesDateInput.addEventListener('change', ()=>{ dashSalesMode = 'custom'; renderDashSales(); });

function renderDashSales(){
  document.querySelectorAll('[data-sales-filter]').forEach(b=>b.classList.toggle('active', b.dataset.salesFilter===dashSalesMode));
  let targetDate;
  if(dashSalesMode==='hoje'){ targetDate = todayISO(); dashSalesDateInput.value = targetDate; }
  else if(dashSalesMode==='ontem'){
    const d = new Date(); d.setDate(d.getDate()-1); targetDate = localISODate(d);
    dashSalesDateInput.value = targetDate;
  } else {
    targetDate = dashSalesDateInput.value || todayISO();
  }
  const labelMap = {hoje:'Total vendido hoje', ontem:'Total vendido ontem'};
  document.getElementById('dashSalesLabel').textContent = labelMap[dashSalesMode] || `Total vendido em ${fmtDate(targetDate)}`;

  const entries = buildHistoryEntries().filter(e=> e.data===targetDate && e.valor>0);
  const total = entries.reduce((s,e)=>s+e.valor,0);
  document.getElementById('dashSalesTotal').textContent = fmt(total);
  const el = document.getElementById('dashSalesList');
  if(entries.length===0){
    el.innerHTML = `<div class="empty" style="padding:20px 4px;">
      <div class="empty-title">Nenhuma venda nessa data</div>
      <div>Escolha outra data para consultar o histórico.</div></div>`;
    return;
  }
  const dotColor = {servico:'var(--teal)', venda:'var(--copper)'};
  el.innerHTML = `<div class="row-list">` + entries.map(e=>`
    <div class="row-item">
      <div class="row-main">
        <div class="row-title"><span class="dot" style="background:${dotColor[e.tipo]||'var(--teal)'}"></span> ${esc(e.desc)}</div>
        <div class="row-sub">${e.tipoLabel}</div>
      </div>
      <div style="display:flex; align-items:center; gap:4px;">
        <span class="num" style="color:var(--teal); font-weight:600;">${fmt(e.valor)}</span>
        ${e.tipo==='venda' ? `<button class="icon-btn btn-danger" title="Excluir venda" data-del-sale="${e.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>` : ''}
      </div>
    </div>`).join('') + `</div>`;
}
document.getElementById('dashSalesList').addEventListener('click', e=>{
  const del = e.target.closest('[data-del-sale]');
  if(del) deleteSale(del.dataset.delSale);
});
