/* ============================================================
   LANDING PAGE — comportamento (index.html)
   Alterna os preços entre Mensal e Anual. Para mudar os preços, edite PLANOS abaixo.
   ============================================================ */
"use strict";
const PLANOS = {
  essencial:    { mensal: 29.90, anual: 299.00 },   // anual = 10 meses (2 meses grátis)
  profissional: { mensal: 39.99, anual: 399.90 }
};
const brl = n => n.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const centsUp = n => Math.ceil(n*100 - 1e-6)/100;   // arredonda para cima, em centavos

function setBilling(mode){
  document.querySelectorAll('[data-billing]').forEach(b=>b.setAttribute('aria-pressed', b.dataset.billing===mode ? 'true' : 'false'));
  document.querySelectorAll('[data-plan]').forEach(card=>{
    const p = PLANOS[card.dataset.plan]; if(!p) return;
    const price = card.querySelector('[data-price]'), per = card.querySelector('[data-per]'), bill = card.querySelector('[data-bill]');
    if(mode==='anual'){
      price.textContent = brl(centsUp(p.anual/12)); per.textContent = '/mês';
      bill.textContent = `Cobrado ${brl(p.anual)} por ano. Você economiza ${brl(p.mensal*12 - p.anual)}.`;
    } else {
      price.textContent = brl(p.mensal); per.textContent = '/mês';
      bill.textContent = 'Cobrado todo mês. Sem fidelidade.';
    }
  });
}
document.querySelectorAll('[data-billing]').forEach(b=>b.addEventListener('click', ()=>setBilling(b.dataset.billing)));
setBilling('mensal');
document.getElementById('year').textContent = new Date().getFullYear();
