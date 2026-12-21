/* ============================================================
   CÁLCULOS DERIVADOS
   Funções que somam faturamento, custo, lucro e gastos por período — usadas pelo Painel e pelo Histórico.
   ============================================================ */
"use strict";
function orderRevenue(o){ return Number(o.valorServico||0); }
function orderCost(o){ return Number(o.custoPecas||0); }
function saleCost(s){
  return Number(s.taxaMaquina||0) + state.saleItems.filter(i=>i.saleId===s.id).reduce((a,i)=>a+Number(i.quantidade)*Number(i.custoUnit||0),0);
}

/* ----- fiado: faturamento e lucro contam só o que foi recebido -----
   Venda sem fiado: conta inteira no dia da venda/pagamento.
   Venda fiada: conta, em cada dia, só a parte que o cliente pagou naquele dia (a entrada e cada pagamento);
   o custo entra na mesma proporção. */
function fiadoVinculo(origem, id){
  return (state.receivables||[]).find(f=>f.origem===origem && f.origemId===id) || null;
}
function fiadoFracPeriodo(f, from, to){
  if(!(f.total>0)) return 0;
  let s = 0; f.pagamentos.forEach(p=>{ if(inRange(p.data, from, to)) s += Number(p.valor||0); });
  return Math.min(1, s/f.total);
}
/* parte (0 a 1) da venda que conta como realizada no período */
function realFrac(origem, ent, dateISO, from, to){
  const f = fiadoVinculo(origem, ent.id);
  if(f) return fiadoFracPeriodo(f, from, to);
  return inRange(dateISO, from, to) ? 1 : 0;
}
function fiadoParcelasDe(origem, ent, custoTotal){
  const f = fiadoVinculo(origem, ent.id); if(!f) return null;
  return f.pagamentos.map(p=>({data:p.data, valor:Number(p.valor||0), custo:f.total>0 ? custoTotal*Number(p.valor||0)/f.total : 0, forma:p.forma, tipo:p.tipo}));
}

function monthRange(monthStr){
  // monthStr = 'YYYY-MM'
  const [y,m] = monthStr.split('-').map(Number);
  const from = `${monthStr}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const to = `${monthStr}-${String(lastDay).padStart(2,'0')}`;
  return [from,to];
}
function inRange(dateStr, from, to){
  if(!dateStr) return false;
  return dateStr>=from && dateStr<=to;
}

function computeTotals(from, to){
  let revenue=0, cost=0, expense=0;
  state.orders.forEach(o=>{
    if(!o.pago) return;
    const fr = realFrac('os', o, o.dataPagamento, from, to);
    revenue += orderRevenue(o)*fr;
    cost += orderCost(o)*fr;
  });
  state.sales.forEach(s=>{
    const fr = realFrac('venda', s, s.data, from, to);
    revenue += Number(s.total)*fr;
    cost += saleCost(s)*fr;
  });
  /* celulares vendidos: receita = valor da venda; custo = compra + reparos + taxa da maquininha */
  state.devices.forEach(d=>{
    if(d.status!=='Vendido') return;
    const fr = realFrac('celular', d, d.dataVenda, from, to);
    revenue += deviceRevenue(d)*fr;
    cost += (deviceTotalCost(d) + Number(d.taxaMaquina||0))*fr;
  });
  state.expenses.forEach(g=>{
    if(inRange(g.data, from, to)) expense += Number(g.valor||0);
  });
  return {revenue, cost, expense, profit: revenue-cost-expense};
}
