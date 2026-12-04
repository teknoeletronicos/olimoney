/* ============================================================
   HISTÓRICO
   Vendas e serviços por período, resumo e exclusão de venda (restaura estoque).
   ============================================================ */
"use strict";
const histFrom = document.getElementById('histFrom');
const histTo = document.getElementById('histTo');
const histType = document.getElementById('histType');
(function initHistDefaults(){
  const [from,to] = monthRange(monthISO());
  histFrom.value = from; histTo.value = to;
})();
[histFrom,histTo,histType].forEach(el=>el.addEventListener('change', renderHistory));
document.getElementById('btnExportCsv').addEventListener('click', exportCsv);

function buildHistoryEntries(){
  const entries = [];
  state.orders.forEach(o=>{
    if(o.pago){
      entries.push({id:o.id, data:o.dataPagamento, tipo:'servico', tipoLabel:'Serviço', desc:`${o.cliente} — ${o.aparelho}`, valor:orderRevenue(o)});
    }
  });
  state.sales.forEach(s=>{
    const items = state.saleItems.filter(si=>si.saleId===s.id);
    const desc = items.length ? items.map(it=>{
      const detalhes = [it.marca, it.modelo, it.cor].filter(Boolean).join(' · ');
      return `${it.quantidade}x ${it.produtoNome}${detalhes ? ` (${detalhes})` : ''}`;
    }).join(', ') : 'Venda sem itens registrados';
    entries.push({id:s.id, data:s.data, tipo:'venda', tipoLabel:`Venda · ${s.formaPagamento}`, desc, valor:s.total});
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
    state.sales = state.sales.filter(s=>s.id!==saleId);
    state.saleItems = state.saleItems.filter(si=>si.saleId!==saleId);
    renderDashboard(); renderStock(); renderHistory();
    showToast('Venda excluída e estoque restaurado');
  }catch(e){ showToast('Erro ao excluir venda: ' + e.message); }
}

function renderHistory(){
  const from = histFrom.value, to = histTo.value, type = histType.value;
  let entries = buildHistoryEntries().filter(e=>inRange(e.data, from||'0000-00-00', to||'9999-99-99'));
  if(type) entries = entries.filter(e=>e.tipo===type);

  const revenue = entries.filter(e=>e.valor>0).reduce((s,e)=>s+e.valor,0);
  const expense = entries.filter(e=>e.valor<0).reduce((s,e)=>s+(-e.valor),0);
  document.getElementById('histRevenue').textContent = fmt(revenue);
  document.getElementById('histExpense').textContent = fmt(expense);
  const netEl = document.getElementById('histNet');
  netEl.textContent = fmt(revenue-expense);
  netEl.style.color = (revenue-expense)<0 ? 'var(--red)' : 'var(--teal)';

  const body = document.getElementById('historyTableBody');
  document.getElementById('historyEmpty').style.display = entries.length===0 ? '' : 'none';
  const dotColor = {servico:'var(--teal)', venda:'var(--copper)', gasto:'var(--red)'};
  body.innerHTML = entries.map(e=>`
    <tr>
      <td class="num">${fmtDate(e.data)}</td>
      <td><span class="type-badge"><i class="dot" style="background:${dotColor[e.tipo]}"></i>${e.tipoLabel}</span></td>
      <td>${esc(e.desc)}</td>
      <td class="right num" style="color:${e.valor<0?'var(--red)':'var(--teal)'};">${e.valor<0?'- ':''}${fmt(Math.abs(e.valor))}</td>
      <td class="t-actions">${e.tipo==='venda' ? `<button class="icon-btn btn-danger" title="Excluir venda" data-del-sale-hist="${e.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>` : ''}</td>
    </tr>`).join('');
}
document.getElementById('historyTableBody').addEventListener('click', e=>{
  const del = e.target.closest('[data-del-sale-hist]');
  if(del) deleteSale(del.dataset.delSaleHist);
});

function exportCsv(){
  const entries = buildHistoryEntries();
  let csv = 'Data,Tipo,Descricao,Valor\n';
  entries.forEach(e=>{
    csv += `${e.data},${e.tipoLabel},"${(e.desc||'').replace(/"/g,'""')}",${e.valor.toFixed(2)}\n`;
  });
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'olimoney-historico.csv';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('CSV exportado');
}
