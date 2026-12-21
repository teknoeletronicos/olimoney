/* ============================================================
   RELATÓRIOS
   Mostra o que dá mais dinheiro: defeitos, marcas e aparelhos mais consertados,
   produtos mais vendidos e a taxa de retorno em garantia.
   ============================================================ */
"use strict";
let reportPeriod = 'mes';
const REPORT_PERIODS = [
  {key:'mes', label:'Este mês', range:()=>monthRange(monthISO())},
  {key:'mespassado', label:'Mês passado', range:()=>{ const n=new Date(); const d=new Date(n.getFullYear(), n.getMonth()-1, 1); return monthRange(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`); }},
  {key:'3m', label:'Últimos 3 meses', range:()=>{ const n=new Date(); const d=new Date(n.getFullYear(), n.getMonth()-2, 1); return [localISODate(d), monthRange(monthISO())[1]]; }},
  {key:'ano', label:'Este ano', range:()=>{ const y=new Date().getFullYear(); return [`${y}-01-01`, `${y}-12-31`]; }}
];
document.getElementById('reportPeriods').addEventListener('click', e=>{
  const b = e.target.closest('[data-rperiod]'); if(!b) return;
  reportPeriod = b.dataset.rperiod; renderReports();
});

/* agrupa o defeito escrito em texto livre pelos defeitos comuns do formulário */
function defectGroup(text){
  const t = (text||'').toLowerCase();
  if(!t.trim()) return 'Sem defeito informado';
  const hit = COMMON_DEFECTS.find(d=>t.includes(d.toLowerCase()));
  if(hit) return hit;
  if(/tela|display|touch|trinc|quebr/.test(t)) return 'Tela quebrada';
  if(/carreg|conector|dock/.test(t)) return 'Não carrega';
  if(/bateria/.test(t)) return 'Bateria viciada';
  return 'Outros';
}

function barList(rows, color){
  const max = Math.max(1, ...rows.map(r=>r.value));
  if(!rows.length) return '<div class="empty" style="padding:18px"><div class="subtle">Sem dados no período.</div></div>';
  return rows.map(r=>`<div class="cat-row static rep-row"><span class="cat-name rep-name"><span>${esc(r.label)}</span><small>${esc(r.note||'')}</small></span><span class="cat-bar"><span style="width:${(r.value/max*100).toFixed(1)}%;background:${color||'var(--copper)'}"></span></span><span class="cat-val num">${r.valueText}</span></div>`).join('');
}

/* listas dos relatórios: mostra as 8 primeiras e guarda a lista completa para o botão "Ver todos" */
const repFull = {};
const REP_LIMIT = 8;
function setRepList(key, elId, rows, color){
  repFull[key] = {rows, color};
  document.getElementById(elId).innerHTML = barList(rows.slice(0, REP_LIMIT), color);
  const btn = document.querySelector(`[data-rep-all="${key}"]`);
  if(btn){ btn.style.display = rows.length > REP_LIMIT ? '' : 'none'; btn.textContent = `Ver todos (${rows.length})`; }
}
function openRepAll(key, titulo){
  const f = repFull[key]; if(!f) return;
  document.getElementById('modalTitle').textContent = titulo;
  document.getElementById('modalBody').innerHTML = `
    <input id="repAllSearch" type="search" placeholder="Buscar na lista..." autocomplete="off" style="width:100%;margin-bottom:12px;">
    <div class="subtle" id="repAllCount" style="margin-bottom:8px;"></div>
    <div id="repAllList" style="max-height:60vh;overflow:auto;"></div>`;
  const draw = ()=>{
    const q = document.getElementById('repAllSearch').value.trim().toLowerCase();
    const rows = q ? f.rows.filter(r=>String(r.label).toLowerCase().includes(q)) : f.rows;
    document.getElementById('repAllCount').textContent = `${rows.length} de ${f.rows.length}`;
    document.getElementById('repAllList').innerHTML = barList(rows, f.color);
  };
  document.getElementById('repAllSearch').addEventListener('input', draw);
  draw();
  openModal(()=>true);
  document.getElementById('modalSave').style.display = 'none';
  document.getElementById('modalCancel').textContent = 'Fechar';
}
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-rep-all]'); if(!b) return;
  openRepAll(b.dataset.repAll, b.dataset.repTitle || 'Lista completa');
});

function renderReports(){
  const p = REPORT_PERIODS.find(x=>x.key===reportPeriod) || REPORT_PERIODS[0];
  const [from,to] = p.range();
  document.getElementById('reportPeriods').innerHTML = REPORT_PERIODS.map(x=>`<button class="stage-chip ${x.key===reportPeriod?'on':''}" data-rperiod="${x.key}">${x.label}</button>`).join('');

  const t = computeTotals(from,to);
  /* fiado: cada venda conta pela parte que foi paga no período (w = 0 a 1) */
  const ow = o=>realFrac('os', o, o.dataPagamento, from, to);
  const orders = state.orders.filter(o=>o.pago && ow(o)>0);
  const orderProfit = orders.reduce((s,o)=>s+(orderRevenue(o)-orderCost(o))*ow(o),0);
  const orderRev = orders.reduce((s,o)=>s+orderRevenue(o)*ow(o),0);
  document.getElementById('repRevenue').textContent = fmt(t.revenue);
  document.getElementById('repProfit').textContent = fmt(t.profit);
  document.getElementById('repProfitNote').textContent = t.revenue>0 ? `Margem de ${(t.profit/t.revenue*100).toFixed(0)}% depois dos gastos` : 'Sem receitas no período';
  document.getElementById('repTicket').textContent = orders.length ? fmt(orderRev/orders.length) : '—';
  document.getElementById('repTicketNote').textContent = `${orders.length} serviço(s) pago(s)`;
  const delivered = orders;
  const back = delivered.filter(o=>o.retornouGarantia).length;
  document.getElementById('repReturn').textContent = delivered.length ? `${(back/delivered.length*100).toFixed(0)}%` : '—';
  document.getElementById('repReturnNote').textContent = `${back} de ${delivered.length} voltaram em garantia`;

  const group = (list, keyFn)=>{
    const m = {};
    list.forEach(o=>{ const k = keyFn(o); if(!k) return; const w = (list===orders) ? ow(o) : 1; (m[k] = m[k] || {n:0, rev:0, profit:0}); m[k].n++; m[k].rev += orderRevenue(o)*w; m[k].profit += (orderRevenue(o)-orderCost(o))*w; });
    return Object.entries(m).map(([label,v])=>({label, value:v.profit, valueText:fmt(v.profit), note:`${v.n} OS · ${fmt(v.rev)}`, n:v.n}));
  };
  setRepList('defects','repDefects', group(orders, o=>defectGroup(o.defeito)).sort((a,b)=>b.value-a.value));
  setRepList('brands','repBrands', group(orders, o=>o.marca||'Sem marca').sort((a,b)=>b.value-a.value), 'var(--teal)');
  setRepList('models','repModels',
    group(state.orders.filter(o=>inRange(o.dataAbertura, from, to)), o=>orderDeviceLabel(o)==='—'?'':orderDeviceLabel(o))
      .sort((a,b)=>b.n-a.n || String(a.label).localeCompare(String(b.label))).map(r=>({label:r.label, value:r.n, valueText:`${r.n}x`, note:''})), '#7A52D1');

  /* produtos vendidos */
  const prod = {};
  state.saleItems.forEach(i=>{
    const s = state.sales.find(x=>x.id===i.saleId);
    if(!s) return;
    const w = realFrac('venda', s, s.data, from, to); if(!(w>0)) return;
    const k = i.produtoNome; prod[k] = prod[k] || {qtd:0, rev:0, profit:0};
    prod[k].qtd += i.quantidade; prod[k].rev += i.quantidade*i.precoUnit*w; prod[k].profit += i.quantidade*(i.precoUnit-i.custoUnit)*w;
  });

  /* celulares vendidos entram junto com os produtos, por modelo */
  const dw = d=>realFrac('celular', d, d.dataVenda, from, to);
  const devSold = state.devices.filter(d=>d.status==='Vendido' && dw(d)>0);
  const devProfit = devSold.reduce((s,d)=>s+deviceProfit(d)*dw(d),0);
  const devRev = devSold.reduce((s,d)=>s+deviceRevenue(d)*dw(d),0);
  devSold.forEach(d=>{ const k = deviceLabel(d); prod[k] = prod[k] || {qtd:0, rev:0, profit:0}; prod[k].qtd += 1; prod[k].rev += deviceRevenue(d)*dw(d); prod[k].profit += deviceProfit(d)*dw(d); });
  setRepList('products','repProducts', Object.entries(prod).map(([label,v])=>({label, value:v.profit, valueText:fmt(v.profit), note:`${v.qtd} un. · ${fmt(v.rev)}`})).sort((a,b)=>b.value-a.value), 'var(--amber)');

  /* de onde vem o lucro */
  const salesProfit = t.profit + t.expense - orderProfit - devProfit;
  document.getElementById('repSplit').innerHTML = barList([
    {label:'Serviços (OS)', value:Math.max(orderProfit,0), valueText:fmt(orderProfit), note:`${fmt(orderRev)} faturados`},
    {label:'Venda de produtos', value:Math.max(salesProfit,0), valueText:fmt(salesProfit), note:'depois do custo e da taxa'},
    {label:'Revenda de celulares', value:Math.max(devProfit,0), valueText:fmt(devProfit), note:`${devSold.length} aparelho(s) · ${fmt(devRev)}`}
  ]);
}
