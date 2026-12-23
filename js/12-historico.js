/* ============================================================
   HISTÓRICO
   Vendas e serviços por período, resumo e exclusão de venda (restaura estoque).
   ============================================================ */
"use strict";
const histFrom = document.getElementById('histFrom');
const histTo = document.getElementById('histTo');
const histSearch = document.getElementById('histSearch');
let histTypeFilter = '';
let histPeriodKey = 'mes';

/* atalhos de período: devolvem [de, até] em data local */
const HIST_PERIODS = [
  {key:'hoje', label:'Hoje', range:()=>[todayISO(), todayISO()]},
  {key:'7d', label:'Últimos 7 dias', range:()=>{ const d=new Date(); d.setDate(d.getDate()-6); return [localISODate(d), todayISO()]; }},
  {key:'mes', label:'Este mês', range:()=>monthRange(monthISO())},
  {key:'mespassado', label:'Mês passado', range:()=>{ const n=new Date(); const d=new Date(n.getFullYear(), n.getMonth()-1, 1); return monthRange(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`); }},
  {key:'ano', label:'Este ano', range:()=>{ const y=new Date().getFullYear(); return [`${y}-01-01`, `${y}-12-31`]; }}
];
const HIST_TYPES = [
  {key:'', label:'Tudo'}, {key:'servico', label:'Serviços'}, {key:'venda', label:'Vendas'}, {key:'aparelho', label:'Celulares'}, {key:'gasto', label:'Gastos'}
];
function applyHistPeriod(key){
  const p = HIST_PERIODS.find(x=>x.key===key); if(!p) return;
  const [f,t] = p.range(); histFrom.value = f; histTo.value = t; histPeriodKey = key;
}
applyHistPeriod('mes');
[histFrom,histTo].forEach(el=>el.addEventListener('change', ()=>{ histPeriodKey=''; renderHistory(); }));
histSearch.addEventListener('input', renderHistory);
document.getElementById('btnExportCsv').addEventListener('click', exportCsv);
document.getElementById('histPeriods').addEventListener('click', e=>{
  const b = e.target.closest('[data-period]'); if(!b) return;
  applyHistPeriod(b.dataset.period); renderHistory();
});
document.getElementById('histTypes').addEventListener('click', e=>{
  const b = e.target.closest('[data-htype]'); if(!b) return;
  histTypeFilter = b.dataset.htype; renderHistory();
});

function buildHistoryEntries(){
  const entries = [];
  /* venda fiada: um lançamento por pagamento recebido (ou um lançamento zerado, enquanto nada foi pago) */
  const fiadoEntradas = (base, origem, ent, custoTotal)=>{
    const parc = fiadoParcelasDe(origem, ent, custoTotal);
    if(!parc) return false;
    const f = fiadoVinculo(origem, ent.id);
    if(!parc.length) entries.push(Object.assign({}, base, {data:f.data, tipoLabel:base.tipoLabel.split(' · ')[0]+' · Fiado (nada recebido)', valor:0, custo:0}));
    parc.forEach(p=>entries.push(Object.assign({}, base, {data:p.data, tipoLabel:base.tipoLabel.split(' · ')[0]+' · Fiado ('+(p.tipo==='entrada'?'entrada':'pagamento')+')', forma:p.forma, valor:p.valor, custo:p.custo})));
    return true;
  };
  state.orders.forEach(o=>{
    if(o.pago){
      const base = {id:o.id, data:o.dataPagamento, tipo:'servico', tipoLabel:'Serviço', desc:`${o.cliente} — ${[o.marca,o.aparelho].filter(Boolean).join(' ')}`, valor:orderRevenue(o), custo:orderCost(o)};
      if(!fiadoEntradas(base, 'os', o, orderCost(o))) entries.push(base);
    }
  });
  state.sales.forEach(s=>{
    const items = state.saleItems.filter(si=>si.saleId===s.id);
    const desc = items.length ? items.map(it=>{
      const detalhes = [it.marca, it.modelo, it.cor].filter(Boolean).join(' · ');
      return `${it.quantidade}x ${it.produtoNome}${detalhes ? ` (${detalhes})` : ''}`;
    }).join(', ') : 'Venda sem itens registrados';
    const base = {id:s.id, data:s.data, tipo:'venda', tipoLabel:`Venda · ${formaTexto(s.formaPagamento)}`, forma:s.formaPagamento, desc, valor:s.total, custo:saleCost(s)};
    if(!fiadoEntradas(base, 'venda', s, saleCost(s))) entries.push(base);
  });
  state.devices.forEach(d=>{
    if(d.status==='Vendido'){
      const cdev = deviceTotalCost(d)+Number(d.taxaMaquina||0);
      const base = {id:d.id, data:d.dataVenda, tipo:'aparelho', tipoLabel:`Celular · ${formaTexto(d.formaPagamento)||'—'}`, forma:d.formaPagamento||'Outro', desc:`${deviceLabel(d)}${d.cor?' '+d.cor:''}${d.compradorNome?' — '+d.compradorNome:''}`, valor:deviceRevenue(d), custo:cdev};
      if(!fiadoEntradas(base, 'celular', d, cdev)) entries.push(base);
    }
  });
  state.expenses.forEach(g=>{
    entries.push({id:g.id, data:g.data, tipo:'gasto', tipoLabel:'Gasto', desc:g.descricao, valor:-Number(g.valor)});
  });
  return entries.sort((a,b)=> (a.data||'') < (b.data||'') ? 1 : -1);
}

async function deleteSale(saleId){
  const sale = state.sales.find(s=>s.id===saleId);
  if(!sale) return;
  if(!confirm('Excluir esta venda? O estoque dos produtos vendidos será restaurado.')) return;
  try{
    const items = state.saleItems.filter(si=>si.saleId===saleId);
    for(const it of items){
      const p = state.products.find(p=>p.id===it.produtoId);
      if(p && p.controlaEstoque){      // produto sem controle de quantidade não mexe no estoque
        const novoEstoque = Number(p.estoque) + Number(it.quantidade);
        const {error:e1} = await sb.from('products').update({estoque:novoEstoque}).eq('id', p.id);
        if(e1) throw e1;
        p.estoque = novoEstoque;
      }
    }
    const {error:e2} = await sb.from('sales').delete().eq('id', saleId);
    if(e2) throw e2;
    const fiv = fiadoVinculo('venda', saleId);
    if(fiv){ await sb.from('receivables').delete().eq('id', fiv.id); state.receivables = state.receivables.filter(f=>f.id!==fiv.id); }
    state.sales = state.sales.filter(s=>s.id!==saleId);
    state.saleItems = state.saleItems.filter(si=>si.saleId!==saleId);
    renderDashboard(); renderStock(); renderHistory();
    showToast('Venda excluída e estoque restaurado');
  }catch(e){ showToast('Erro ao excluir venda: ' + e.message); }
}

function currentHistoryEntries(){
  const from = histFrom.value || '0000-00-00', to = histTo.value || '9999-99-99';
  const q = (histSearch.value||'').toLowerCase().trim();
  let entries = buildHistoryEntries().filter(e=>inRange(e.data, from, to));
  if(q) entries = entries.filter(e=>(e.desc+' '+e.tipoLabel).toLowerCase().includes(q));
  return entries;
}

function renderHistory(){
  const from = histFrom.value || '0000-00-00', to = histTo.value || '9999-99-99';
  const base = currentHistoryEntries();

  document.getElementById('histPeriods').innerHTML = HIST_PERIODS.map(p=>`<button class="stage-chip ${histPeriodKey===p.key?'on':''}" data-period="${p.key}">${p.label}</button>`).join('');
  document.getElementById('histTypes').innerHTML = HIST_TYPES.map(t=>{
    const n = t.key ? base.filter(e=>e.tipo===t.key).length : base.length;
    return `<button class="stage-chip ${histTypeFilter===t.key?'on':''}" data-htype="${t.key}">${t.label} <span class="stage-n">${n}</span></button>`;
  }).join('');

  const entries = histTypeFilter ? base.filter(e=>e.tipo===histTypeFilter) : base;

  /* resumo do período (lucro real: receita - custos - gastos) */
  let t = computeTotals(from, to);
  if(histTypeFilter){   /* filtro por tipo: os cartões mostram só o lucro daquela opção */
    const rev = entries.filter(e=>e.tipo!=='gasto').reduce((a,e)=>a+e.valor,0);
    const cst = entries.filter(e=>e.tipo!=='gasto').reduce((a,e)=>a+(e.custo||0),0);
    const exp = entries.filter(e=>e.tipo==='gasto').reduce((a,e)=>a-e.valor,0);
    t = {revenue:rev, cost:cst, expense:exp, profit:rev-cst-exp};
  }
  const tipoNome = (HIST_TYPES.find(x=>x.key===histTypeFilter)||{}).label || '';
  const servRev = base.filter(e=>e.tipo==='servico').reduce((s,e)=>s+e.valor,0);
  const vendaRev = base.filter(e=>e.tipo==='venda').reduce((s,e)=>s+e.valor,0);
  const celRev = base.filter(e=>e.tipo==='aparelho').reduce((s,e)=>s+e.valor,0);
  document.getElementById('histRevenue').textContent = fmt(t.revenue);
  document.getElementById('histRevenueNote').textContent = `Serviços ${fmt(servRev)} · Vendas ${fmt(vendaRev)} · Celulares ${fmt(celRev)}`;
  document.getElementById('histCost').textContent = fmt(t.cost);
  document.getElementById('histExpense').textContent = fmt(t.expense);
  const netEl = document.getElementById('histNet');
  netEl.textContent = fmt(t.profit);
  netEl.style.color = t.profit<0 ? 'var(--red)' : 'var(--teal)';
  const nota = histTypeFilter ? ` · só ${tipoNome}` : '';
  document.getElementById('histNetNote').textContent = histTypeFilter && t.revenue<=0 ? `Só ${tipoNome}` : t.revenue>0 ? `Margem de ${(t.profit/t.revenue*100).toFixed(0)}% sobre a receita${nota}` : 'Sem receitas no período';

  /* vendas por forma de pagamento */
  const vendas = base.filter(e=>e.tipo==='venda' || e.tipo==='aparelho');
  const payEl = document.getElementById('histPay');
  if(vendas.length){
    const byPay = {}; vendas.forEach(e=>{ formaPartes(e.forma, e.valor).forEach(pt=>{ byPay[pt.forma] = (byPay[pt.forma]||0) + pt.valor; }); });
    const totalV = (vendaRev + celRev) || 1;
    payEl.style.display = '';
    payEl.innerHTML = `<div class="gx-cats-head"><b>Vendas por forma de pagamento</b><span class="subtle">${vendas.length} venda(s) · ticket médio ${fmt((vendaRev+celRev)/vendas.length)}</span></div>` +
      Object.entries(byPay).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="cat-row static"><span class="cat-name">${esc(k)}</span><span class="cat-bar"><span style="width:${(v/totalV*100).toFixed(1)}%;background:var(--copper)"></span></span><span class="cat-val num">${fmt(v)}</span><span class="cat-pct">${(v/totalV*100).toFixed(0)}%</span></div>`).join('');
  } else payEl.style.display = 'none';

  /* lista agrupada por dia, com saldo do dia */
  const body = document.getElementById('historyTableBody');
  document.getElementById('historyEmpty').style.display = entries.length===0 ? '' : 'none';
  const dotColor = {servico:'var(--teal)', venda:'var(--copper)', aparelho:'var(--amber)', gasto:'var(--red)'};
  const trash = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>';
  const pencil = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
  let html = '', lastDay = null;
  const dayTotals = {};
  entries.forEach(e=>{ dayTotals[e.data] = (dayTotals[e.data]||0) + e.valor; });
  entries.forEach(e=>{
    if(e.data!==lastDay){
      lastDay = e.data;
      const wd = e.data ? parseISODateLocal(e.data).toLocaleDateString('pt-BR',{weekday:'long'}) : '';
      html += `<tr class="day-row"><td colspan="3"><b>${fmtDate(e.data)}</b> <span class="subtle">${esc(wd)}</span></td><td class="right num" style="color:${dayTotals[e.data]<0?'var(--red)':'var(--ink)'};">Saldo do dia: ${dayTotals[e.data]<0?'- ':''}${fmt(Math.abs(dayTotals[e.data]))}</td><td></td></tr>`;
    }
    let action = '';
    if(e.tipo==='venda') action = `<button class="icon-btn btn-danger" title="Excluir venda" data-del-sale-hist="${e.id}">${trash}</button>`;
    else if(e.tipo==='aparelho') action = `<button class="icon-btn" title="Ver na aba Celulares" data-open-dev-hist="${e.id}">${pencil}</button>`;
    else if(e.tipo==='servico') action = `<button class="icon-btn" title="Abrir a OS" data-open-os-hist="${e.id}">${pencil}</button>`;
    else action = `<button class="icon-btn" title="Editar gasto" data-open-exp-hist="${e.id}">${pencil}</button>`;
    html += `<tr>
      <td class="num">${fmtDate(e.data)}</td>
      <td><span class="type-badge"><i class="dot" style="background:${dotColor[e.tipo]}"></i>${esc(e.tipoLabel)}</span></td>
      <td>${esc(e.desc)}</td>
      <td class="right num" style="color:${e.valor<0?'var(--red)':'var(--teal)'};">${e.valor<0?'- ':''}${fmt(Math.abs(e.valor))}</td>
      <td class="t-actions">${action}</td>
    </tr>`;
  });
  body.innerHTML = html;
}
document.getElementById('historyTableBody').addEventListener('click', e=>{
  const del = e.target.closest('[data-del-sale-hist]');
  if(del) return deleteSale(del.dataset.delSaleHist);
  const os = e.target.closest('[data-open-os-hist]');
  if(os){ const o = state.orders.find(x=>x.id===os.dataset.openOsHist); if(o) openOrderModal(o); return; }
  const dv = e.target.closest('[data-open-dev-hist]');
  if(dv){ devicesStage='Vendido'; setView('devices'); return; }
  const ex = e.target.closest('[data-open-exp-hist]');
  if(ex){ const g = state.expenses.find(x=>x.id===ex.dataset.openExpHist); if(g) openExpenseModal(g); }
});

/* exporta o que está na tela (período, tipo e busca). Separador ";" e vírgula decimal: abre direto no Excel em português. */
function exportCsv(){
  const base = currentHistoryEntries();
  const entries = histTypeFilter ? base.filter(e=>e.tipo===histTypeFilter) : base;
  const num = v => Number(v).toFixed(2).replace('.', ',');
  let csv = 'Data;Tipo;Descricao;Valor\r\n';
  entries.forEach(e=>{
    csv += `${fmtDate(e.data)};${e.tipoLabel};"${(e.desc||'').replace(/"/g,'""')}";${num(e.valor)}\r\n`;
  });
  const blob = new Blob(['\ufeff'+csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `olimoney-historico-${histFrom.value||'inicio'}-a-${histTo.value||'hoje'}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`${entries.length} lançamentos exportados`);
}
