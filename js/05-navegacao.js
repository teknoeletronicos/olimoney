/* ============================================================
   NAVEGAÇÃO
   Troca de abas (views), menu lateral e auto-ocultar no mobile.
   ============================================================ */
"use strict";
const views = ['dashboard','orders','clients','devices','stock','peliculas','fiado','cash','expenses','history','reports','prices','account'];
const titles = {
  dashboard:["Painel","Visão geral do seu negócio"],
  orders:["Ordens de Serviço","Acompanhe os reparos em andamento"],
  devices:["Celulares para revenda","Aparelhos que você compra, recondiciona e vende"],
  clients:["Clientes","Quem já passou pela sua loja, com histórico e valores"],
  fiado:["Fiado","Quem está devendo e quando vai pagar"],
  cash:["Caixa do dia","Fechamento e conferência da gaveta"],
  reports:["Relatórios","O que mais dá lucro na sua loja"],
  stock:["Estoque","Produtos, peças e preços"],
  peliculas:["Películas","Descubra qual película serve em cada celular"],
  expenses:["Gastos","Despesas operacionais do negócio"],
  history:["Histórico","Todas as movimentações financeiras"],
  prices:["Orçamento por Fornecedor","Consulte preços de peças e calcule orçamentos"],
  account:["Minha conta","Seu perfil, os dados do negócio e a segurança do acesso"]
};

function setView(v){
  if(v==='devices' && !requirePro('A revenda de celulares')) return;
  if(v==='reports' && !requirePro('Os relatórios de lucro')) return;
  views.forEach(id=>{
    document.getElementById('view-'+id).classList.toggle('active', id===v);
  });
  document.querySelectorAll('.navlink[data-view], .more-item[data-view]').forEach(a=>{
    a.classList.toggle('active', a.dataset.view===v);
  });
  const moreViews = ['fiado','peliculas','devices','cash','expenses','history','reports','prices','account'];
  const nm = document.getElementById('navMore'); if(nm) nm.classList.toggle('active', moreViews.includes(v));
  closeMoreSheet();
  if(typeof closeAlerts==='function') closeAlerts();
  document.getElementById('pageTitle').textContent = titles[v][0];
  document.getElementById('pageSub').textContent = titles[v][1];
  if(v==='dashboard') renderDashboard();
  if(v==='orders') renderOrders();
  if(v==='stock') renderStock();
  if(v==='peliculas') renderPeliculas();
  if(v==='expenses') renderExpenses();
  if(v==='history') renderHistory();
  if(v==='clients') renderClients();
  if(v==='devices') renderDevices();
  if(v==='cash') renderCash();
  if(v==='fiado') renderFiado();
  if(v==='reports') renderReports();
  if(v==='prices'){ renderSuppliers(); }
  if(v==='account') renderAccount();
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

/* celular: botão "Mais" abre a folha com as outras telas */
function closeMoreSheet(){
  const s = document.getElementById('moreSheet'), b = document.getElementById('navMore');
  if(s) s.hidden = true; if(b) b.setAttribute('aria-expanded','false');
}
function toggleMoreSheet(){
  const s = document.getElementById('moreSheet'), b = document.getElementById('navMore');
  s.hidden = !s.hidden; b.setAttribute('aria-expanded', String(!s.hidden));
}
document.getElementById('navMore').addEventListener('click', toggleMoreSheet);
document.getElementById('navMore').addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggleMoreSheet(); } });
document.getElementById('moreBackdrop').addEventListener('click', closeMoreSheet);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeMoreSheet(); });
