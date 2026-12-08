/* ============================================================
   CÁLCULOS DERIVADOS
   Funções que somam faturamento, custo, lucro e gastos por período — usadas pelo Painel e pelo Histórico.
   ============================================================ */
"use strict";
function orderRevenue(o){ return Number(o.valorServico||0); }
function orderCost(o){ return Number(o.custoPecas||0); }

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
    if(o.pago && inRange(o.dataPagamento, from, to)){
      revenue += orderRevenue(o);
      cost += orderCost(o);
    }
  });
  state.sales.forEach(s=>{
    if(inRange(s.data, from, to)){
      revenue += Number(s.total);
      cost += Number(s.taxaMaquina);
    }
  });
  state.saleItems.forEach(si=>{
    const sale = state.sales.find(s=>s.id===si.saleId);
    if(sale && inRange(sale.data, from, to)){
      cost += Number(si.quantidade)*Number(si.custoUnit);
    }
  });
  /* celulares vendidos: receita = valor da venda; custo = compra + reparos + taxa da maquininha */
  state.devices.forEach(d=>{
    if(d.status==='Vendido' && inRange(d.dataVenda, from, to)){
      revenue += deviceRevenue(d);
      cost += deviceTotalCost(d) + Number(d.taxaMaquina||0);
    }
  });
  state.expenses.forEach(g=>{
    if(inRange(g.data, from, to)) expense += Number(g.valor||0);
  });
  return {revenue, cost, expense, profit: revenue-cost-expense};
}
