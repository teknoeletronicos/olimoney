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

/* ---------- Gráfico: Faturamento x Custos+Gastos, com linha de lucro ---------- */
const CHART_UNIT = {dia:'dia', semana:'semana', mes:'mês', ano:'ano'};
const MONTH_FULL = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
let chartData = [];          // dados do gráfico atual (usado pelo balão de detalhes)
let chartLastKey = '';       // só anima quando muda período/mês

function bucketFullLabel(gran, b){
  if(gran==='dia') return fmtDate(b.from);
  if(gran==='semana') return `${fmtDate(b.from)} a ${fmtDate(b.to)}`;
  if(gran==='ano') return b.label;
  const [y,m] = b.from.split('-'); return `${MONTH_FULL[Number(m)-1]} de ${y}`;
}
/* valores curtos para o eixo: 850 · 1,5 mil · 12 mil */
function fmtShortBRL(n){
  const a = Math.abs(n), sign = n<0 ? '-' : '';
  if(a>=1000000) return `${sign}${(a/1000000).toFixed(1).replace('.',',')} mi`;
  if(a>=10000) return `${sign}${Math.round(a/1000)} mil`;
  if(a>=1000) return `${sign}${(a/1000).toFixed(1).replace('.',',')} mil`;
  return `${sign}${Math.round(a)}`;
}
/* escala "bonita": passo 1, 2, 2.5 ou 5 × 10^n */
function niceScale(min, max, ticks){
  if(max<=min) max = min + 1;
  const raw = (max-min)/ticks, pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1,2,2.5,5,10].map(m=>m*pow).find(st=>st>=raw) || 10*pow;
  const lo = Math.floor(min/step)*step, hi = Math.ceil(max/step)*step;
  const out = []; for(let v=lo; v<=hi+step/2; v+=step) out.push(Math.round(v*100)/100);
  return {lo:out[0], hi:out[out.length-1], ticks:out};
}

function renderChart(){
  document.querySelectorAll('[data-chart-gran]').forEach(b=>b.classList.toggle('active', b.dataset.chartGran===chartGranularity));
  const titleMap = {dia:'Receita x Saídas — últimos 14 dias', semana:'Receita x Saídas — últimas 8 semanas', mes:'Receita x Saídas — últimos 6 meses', ano:'Receita x Saídas — últimos 5 anos'};
  document.getElementById('chartTitle').textContent = titleMap[chartGranularity];

  const wrap = document.getElementById('chartWrap');
  const buckets = buildChartBuckets(chartGranularity);
  chartData = buckets.map(b=>{
    const t = computeTotals(b.from, b.to);
    const out = t.cost + t.expense;
    return {label:b.label, full:bucketFullLabel(chartGranularity,b), revenue:t.revenue, out, profit:t.revenue-out};
  });
  const n = chartData.length;

  /* resumo do período */
  const totalProfit = chartData.reduce((s,d)=>s+d.profit,0);
  const totalRev = chartData.reduce((s,d)=>s+d.revenue,0);
  const withRev = chartData.filter(d=>d.revenue>0);
  const best = withRev.length ? withRev.reduce((m,d)=> d.profit>m.profit ? d : m) : null;
  const unit = CHART_UNIT[chartGranularity];
  const sum = document.getElementById('chartSummary');
  if(sum){
    sum.innerHTML = `
      <div class="cs-item"><div class="cs-lbl">Lucro no período</div><div class="cs-val num" style="color:${totalProfit<0?'var(--red)':'var(--teal)'}">${fmt(totalProfit)}</div></div>
      <div class="cs-item"><div class="cs-lbl">Média de faturamento por ${unit}</div><div class="cs-val num">${fmt(totalRev/n)}</div></div>
      <div class="cs-item"><div class="cs-lbl">Melhor ${unit}</div><div class="cs-val">${best ? esc(best.label) : '—'}</div>${best ? `<div class="cs-sub num">lucro ${fmt(best.profit)}</div>` : ''}</div>`;
  }

  /* geometria (desenha no tamanho real do contêiner, para o texto não ficar minúsculo no celular) */
  const W = Math.max(280, wrap.clientWidth || 560), H = W<420 ? 220 : 270;
  const padL = 40, padR = 8, padT = 12, padB = 26;
  const innerW = W-padL-padR, innerH = H-padT-padB;
  const minV = Math.min(0, ...chartData.map(d=>d.profit));
  const maxV = Math.max(1, ...chartData.map(d=>Math.max(d.revenue,d.out)));
  const sc = niceScale(minV, maxV, W<420 ? 3 : 4);
  const y = v => padT + (sc.hi - v)/(sc.hi - sc.lo) * innerH;
  const groupW = innerW/n, y0 = y(0);
  const bw = Math.min(26, groupW*0.3), gap = Math.max(2, groupW*0.04);
  const fs = W<420 ? 10 : 11;
  const empty = totalRev===0 && chartData.every(d=>d.out===0);

  const animKey = chartGranularity + '|' + (dashMonthInput.value||'');
  const animate = animKey!==chartLastKey; chartLastKey = animKey;

  let grid='', bars='', labels='', pts=[];
  sc.ticks.forEach(v=>{
    grid += `<line x1="${padL}" x2="${W-padR}" y1="${y(v)}" y2="${y(v)}" stroke="${v===0?'var(--ink-soft)':'var(--line)'}" ${v===0?'stroke-width="1"':'stroke-dasharray="3 4"'}></line>`;
    grid += `<text x="${padL-6}" y="${y(v)+3.5}" text-anchor="end" font-size="${fs-1}" fill="var(--muted)">${fmtShortBRL(v)}</text>`;
  });
  const step = groupW < 30 ? 2 : 1;   // pula rótulos quando as colunas ficam estreitas
  chartData.forEach((d,i)=>{
    const cx = padL + groupW*i + groupW/2;
    const xr = cx - gap/2 - bw, xo = cx + gap/2;
    const hR = Math.max(d.revenue>0?2:0, y0 - y(d.revenue)), hO = Math.max(d.out>0?2:0, y0 - y(d.out));
    bars += `<g class="ch-col" data-i="${i}">
      <rect class="ch-hit" x="${padL+groupW*i}" y="${padT}" width="${groupW}" height="${innerH}" fill="transparent"></rect>
      <rect class="ch-band" x="${padL+groupW*i+1}" y="${padT}" width="${groupW-2}" height="${innerH}" rx="6"></rect>
      <rect class="ch-bar${animate?' ch-grow':''}" x="${xr}" y="${y0-hR}" width="${bw}" height="${hR}" rx="3" fill="var(--teal)"></rect>
      <rect class="ch-bar${animate?' ch-grow':''}" x="${xo}" y="${y0-hO}" width="${bw}" height="${hO}" rx="3" fill="var(--red)"></rect></g>`;
    if((n-1-i)%step===0) labels += `<text x="${cx}" y="${H-8}" text-anchor="middle" font-size="${fs}" fill="${i===n-1?'var(--ink)':'var(--muted)'}" font-weight="${i===n-1?700:400}">${d.label}</text>`;
    pts.push([cx, y(d.profit)]);
  });
  const line = pts.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const dots = pts.map((p,i)=>`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i===n-1?4.5:3.2}" fill="#fff" stroke="var(--copper)" stroke-width="2"></circle>`).join('');

  wrap.innerHTML = `<div class="ch-box">
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Gráfico de faturamento, custos e gastos e lucro por ${unit}">
      ${grid}${bars}
      <path d="${line}" fill="none" stroke="var(--copper)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" class="ch-line"></path>
      ${dots}${labels}
    </svg>
    ${empty ? '<div class="ch-empty">Sem movimentação neste período</div>' : ''}
    <div class="ch-tip" id="chartTip" hidden></div>
  </div>`;

  /* balão de detalhes (mouse e toque) */
  const box = wrap.querySelector('.ch-box'), tip = wrap.querySelector('#chartTip');
  const showTip = i=>{
    const d = chartData[i]; if(!d) return;
    const margin = d.revenue>0 ? (d.profit/d.revenue*100) : null;
    tip.innerHTML = `<div class="tip-title">${esc(d.full)}</div>
      <div class="tip-row"><i style="background:var(--teal)"></i>Faturamento<b class="num">${fmt(d.revenue)}</b></div>
      <div class="tip-row"><i style="background:var(--red)"></i>Custos + gastos<b class="num">${fmt(d.out)}</b></div>
      <div class="tip-row tip-profit"><i style="background:var(--copper)"></i>Lucro<b class="num" style="color:${d.profit<0?'var(--red)':'var(--teal)'}">${fmt(d.profit)}</b></div>
      ${margin===null ? '' : `<div class="tip-sub">Margem ${margin.toFixed(0)}%</div>`}`;
    tip.hidden = false;
    const cx = padL + groupW*i + groupW/2, tw = tip.offsetWidth;
    tip.style.left = Math.max(4, Math.min(W - tw - 4, cx - tw/2)) + 'px';
    tip.style.top = '4px';
    box.querySelectorAll('.ch-col').forEach(c=>c.classList.toggle('is-hover', Number(c.dataset.i)===i));
  };
  const hideTip = ()=>{ tip.hidden = true; box.querySelectorAll('.ch-col').forEach(c=>c.classList.remove('is-hover')); };
  const idxFrom = ev=>{ const r = box.getBoundingClientRect(); return Math.floor((ev.clientX - r.left - padL)/groupW); };
  box.addEventListener('pointermove', ev=>{ const i = idxFrom(ev); (i>=0 && i<n) ? showTip(i) : hideTip(); });
  box.addEventListener('pointerdown', ev=>{ const i = idxFrom(ev); (i>=0 && i<n) ? showTip(i) : hideTip(); });
  box.addEventListener('pointerleave', ev=>{ if(ev.pointerType==='mouse') hideTip(); });
}
/* redesenha ao girar o celular / redimensionar a janela */
let chartResizeT;
window.addEventListener('resize', ()=>{
  clearTimeout(chartResizeT);
  chartResizeT = setTimeout(()=>{ const v = document.getElementById('view-dashboard'); if(v && v.classList.contains('active')) renderChart(); }, 150);
});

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
