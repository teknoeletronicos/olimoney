/* ============================================================
   NAVEGAÇÃO
   Troca de abas (views), menu lateral e auto-ocultar no mobile.
   ============================================================ */
"use strict";
const views = ['dashboard','orders','stock','expenses','history','prices'];
const titles = {
  dashboard:["Painel","Visão geral do seu negócio"],
  orders:["Ordens de Serviço","Acompanhe os reparos em andamento"],
  stock:["Estoque","Produtos, peças e preços"],
  expenses:["Gastos","Despesas operacionais do negócio"],
  history:["Histórico","Todas as movimentações financeiras"],
  prices:["Orçamento por Fornecedor","Consulte preços de peças e calcule orçamentos"]
};

function setView(v){
  views.forEach(id=>{
    document.getElementById('view-'+id).classList.toggle('active', id===v);
  });
  document.querySelectorAll('.navlink[data-view]').forEach(a=>{
    a.classList.toggle('active', a.dataset.view===v);
  });
  document.getElementById('pageTitle').textContent = titles[v][0];
  document.getElementById('pageSub').textContent = titles[v][1];
  if(v==='dashboard') renderDashboard();
  if(v==='orders') renderOrders();
  if(v==='stock') renderStock();
  if(v==='expenses') renderExpenses();
  if(v==='history') renderHistory();
  if(v==='prices'){ renderSuppliers(); }
  window.scrollTo(0,0);
}
document.getElementById('navlist').addEventListener('click', e=>{
  const a = e.target.closest('[data-view]'); if(!a) return;
  e.preventDefault(); setView(a.dataset.view);
});
document.addEventListener('click', e=>{
  const a = e.target.closest('a[data-view]');
  if(a && !a.closest('#navlist')){ e.preventDefault(); setView(a.dataset.view); }
});
