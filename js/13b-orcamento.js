/* ============================================================
   TABELA DE PREÇOS — ORÇAMENTO
   Monta o orçamento com as peças escolhidas:
     preço de venda = custo da peça x (1 + margem%)
   Depois calcula a forma de pagamento (Pix, dinheiro, cartão com taxa
   da maquininha) e permite enviar ao cliente (WhatsApp) ou criar a OS.
   ============================================================ */
"use strict";

let budgetCart = [];        // peças do orçamento: {id, nome, supplierNome, custo}
let currentBudgetBase = 0;  // valor líquido que você quer receber (custo + margem)
let currentBudgetCost = 0;  // custo total das peças

/* margem digitada (aceita 0; se estiver vazia usa 30%) */
function getBudgetMargin(){
  const v = parseFloat(document.getElementById('marginProfit').value);
  return isNaN(v) ? 30 : Math.max(0, v);
}

// Taxas da maquininha: vêm de Minha conta (js/23-maquininha.js, maquinaTaxas())

function populateInstallmentsSelect(){
  const sel = document.getElementById('cardInstallments');
  sel.innerHTML = '';
  const opt1 = document.createElement('option');
  opt1.value = '1';
  opt1.textContent = 'À vista (1x)';
  sel.appendChild(opt1);
  for(let n=2; n<=21; n++){
    const opt = document.createElement('option');
    opt.value = String(n);
    opt.textContent = n + 'x';
    sel.appendChild(opt);
  }
}
populateInstallmentsSelect();


function getCurrentFee(){
  const method = document.getElementById('paymentMethod').value;
  if(method !== 'cartao') return 0;
  const cardType = document.getElementById('cardType').value;
  const taxas = maquinaTaxas();
  if(cardType === 'debito') return taxas.debito;
  const n = parseInt(document.getElementById('cardInstallments').value, 10) || 1;
  return taxas.credito[n] ?? taxas.credito[1];
}

/* Lê a forma de pagamento escolhida e calcula tudo de uma vez
   (usado na tela, no WhatsApp e ao criar a OS — mesma conta nos três). */
function computeBudgetPayment(){
  const method = document.getElementById('paymentMethod').value;
  const cardType = document.getElementById('cardType').value;
  const parcelado = (method === 'cartao' && cardType === 'credito');
  const n = parcelado ? (parseInt(document.getElementById('cardInstallments').value, 10) || 1) : 1;
  const fee = getCurrentFee();
  const feeOnClient = document.getElementById('feeResponsibility').value === 'cliente';

  let clientTotal, feeAmount, profit;
  if(fee <= 0){                       // Dinheiro / Pix: sem taxa
    clientTotal = currentBudgetBase; feeAmount = 0; profit = currentBudgetBase - currentBudgetCost;
  } else if(feeOnClient){             // taxa repassada: cliente paga mais, você recebe o valor cheio
    clientTotal = currentBudgetBase / (1 - fee); feeAmount = clientTotal - currentBudgetBase; profit = currentBudgetBase - currentBudgetCost;
  } else {                            // você assume a taxa: lucro diminui
    clientTotal = currentBudgetBase; feeAmount = currentBudgetBase * fee; profit = (currentBudgetBase - feeAmount) - currentBudgetCost;
  }
  const labels = {dinheiro:'Dinheiro', pix:'Pix', cartao: cardType==='credito' ? 'Cartão de crédito' : 'Cartão de débito'};
  let text = labels[method] || method;
  if(parcelado && n>1) text += ` em ${n}x de ${fmt(clientTotal/n)}`;
  return {method, cardType, parcelado, n, fee, feeOnClient, clientTotal, feeAmount, profit, installment: clientTotal/n, text};
}

function updatePaymentBreakdown(){
  if(currentBudgetBase <= 0) return;
  const pay = computeBudgetPayment();
  document.getElementById('cardOptionsBox').style.display = pay.method==='cartao' ? 'block' : 'none';
  const note = document.getElementById('maqNote'); note.innerHTML = maqAviso(true); note.classList.toggle('on', maquinaTaxas().padrao);
  document.getElementById('installmentsBox').style.display = pay.parcelado ? '' : 'none';

  document.getElementById('resultInstallmentValue').textContent = (pay.n>1 ? pay.n+'x de ' : '') + fmt(pay.installment);
  document.getElementById('resultFee').textContent = pay.fee>0
    ? `${fmt(pay.feeAmount)} (${(pay.fee*100).toFixed(2).replace('.', ',')}%) — ${pay.feeOnClient ? 'paga pelo cliente' : 'por sua conta'}`
    : 'Sem taxa';
  document.getElementById('resultClientTotal').textContent = fmt(pay.clientTotal);
  document.getElementById('resultProfit').textContent = fmt(pay.profit);
  document.getElementById('resultProfit').style.color = pay.profit<0 ? 'var(--red)' : 'var(--teal)';
  document.getElementById('installmentRow').style.display = pay.n>1 ? '' : 'none';
}

/* ---------- carrinho do orçamento ---------- */
function renderBudgetCart(){
  const margin = getBudgetMargin();
  const hasItems = budgetCart.length > 0;
  document.getElementById('budgetEmpty').style.display = hasItems ? 'none' : '';
  document.getElementById('resultBox').style.display = hasItems ? 'block' : 'none';
  document.getElementById('btnClearBudget').style.display = hasItems ? '' : 'none';
  document.getElementById('budgetBadge').textContent = budgetCart.length;

  if(hasItems){
    document.getElementById('budgetCartList').innerHTML = budgetCart.map(it=>{
      const preco = it.custo * (1 + margin/100);
      return `<div class="budget-line">
        <div class="budget-line-info">
          <div class="budget-line-name">${esc(it.nome)}</div>
          <div class="subtle">${esc(it.supplierNome)} · custo ${fmt(it.custo)}</div>
        </div>
        <span class="num budget-line-price">${fmt(preco)}</span>
        <button class="icon-btn btn-danger" type="button" data-remove-budget-item="${it.id}" title="Tirar do orçamento">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>`;
    }).join('');

    currentBudgetCost = budgetCart.reduce((s,it)=> s + it.custo, 0);
    currentBudgetBase = budgetCart.reduce((s,it)=> s + it.custo * (1 + margin/100), 0);
    document.getElementById('resultCost').textContent = fmt(currentBudgetCost);
    document.getElementById('resultMargin').textContent = margin + '%';
    document.getElementById('resultPrice').textContent = fmt(currentBudgetBase);
    updatePaymentBreakdown();
  } else { currentBudgetBase = 0; currentBudgetCost = 0; }

  renderSupplierPartsFiltered();   // atualiza os botões "Adicionar / ✓ No orçamento" e os preços de venda
}

function addPartToBudgetCart(part){
  if(budgetCart.some(it=>it.id===part.id)) return;
  const wasEmpty = budgetCart.length === 0;
  const supplier = state.suppliers.find(s=>s.id===part.supplierId);
  budgetCart.push({id:part.id, nome:part.nome, supplierNome: supplier ? supplier.nome : '—', custo:part.preco});
  if(wasEmpty){                       // começando um orçamento novo: volta ao padrão (Pix/dinheiro)
    document.getElementById('paymentMethod').value = 'dinheiro';
    document.getElementById('cardType').value = 'debito';
    document.getElementById('cardInstallments').value = '1';
    document.getElementById('feeResponsibility').value = 'cliente';
  }
  renderBudgetCart();
}

/* clicar na peça adiciona; clicar de novo tira */
function toggleBudgetPart(partId){
  const part = state.supplierParts.find(p=>p.id===partId);
  if(!part) return;
  if(!part.disponivel){ showToast('Peça não disponível no fornecedor — envie uma mensagem para perguntar'); return; }
  if(budgetCart.some(it=>it.id===partId)){ budgetCart = budgetCart.filter(it=>it.id!==partId); renderBudgetCart(); }
  else addPartToBudgetCart(part);
}

document.getElementById('budgetCartList').addEventListener('click', e=>{
  const btn = e.target.closest('[data-remove-budget-item]');
  if(!btn) return;
  budgetCart = budgetCart.filter(it=>it.id!==btn.dataset.removeBudgetItem);
  renderBudgetCart();
});
document.getElementById('btnClearBudget').addEventListener('click', ()=>{ budgetCart = []; renderBudgetCart(); });
document.getElementById('marginProfit').addEventListener('input', renderBudgetCart);
['paymentMethod','cardType','cardInstallments','feeResponsibility'].forEach(id=>
  document.getElementById(id).addEventListener('change', updatePaymentBreakdown));

/* ---------- enviar orçamento ao cliente (PDF pelo WhatsApp, baixar PDF ou só texto) ---------- */
function budgetPdfData(){
  const pay = computeBudgetPayment();
  const margin = getBudgetMargin();
  const resumo = [];
  if(pay.fee > 0 && pay.feeOnClient) resumo.push({label:'À vista (Pix ou dinheiro)', valor: fmt(currentBudgetBase)});
  resumo.push({label: pay.text, valor: fmt(pay.clientTotal), destaque:true});
  return {cliente:'', telefone:'', aparelho:'', prazo:'', validadeDias:3, obs:'',
    itens: budgetCart.map(it=>({desc:it.nome, valor:it.custo*(1+margin/100)})),
    resumo,
    aviso:'Valores sujeitos a confirmação de disponibilidade das peças. O serviço só começa após a aprovação do cliente.'};
}
document.getElementById('btnWhatsBudget').addEventListener('click', ()=>{ if(budgetCart.length) enviarOrcamentoPdf(budgetPdfData(), 'whats'); });
document.getElementById('btnPdfBudget').addEventListener('click', ()=>{ if(budgetCart.length) enviarOrcamentoPdf(budgetPdfData(), 'baixar'); });
document.getElementById('btnTextBudget').addEventListener('click', ()=>{
  if(budgetCart.length===0) return;
  const pay = computeBudgetPayment();
  const margin = getBudgetMargin();
  const linhas = budgetCart.map(it=>`• ${it.nome} — ${fmt(it.custo*(1+margin/100))}`).join('\n');
  const msg = `Olá! Segue o seu orçamento na ${BUSINESS_NAME}:\n\n${linhas}\n\n*Total: ${fmt(pay.clientTotal)}*\nForma de pagamento: ${pay.text}\n\nQualquer dúvida é só chamar!`;
  window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank');
});

/* ---------- cliente aprovou: cria a Ordem de Serviço ---------- */
document.getElementById('btnApproveBudget').addEventListener('click', ()=>{
  if(budgetCart.length===0) return;
  const pay = computeBudgetPayment();
  const pecasTxt = budgetCart.map(it=>`${it.nome} (${it.supplierNome})`).join(', ');
  const prefill = {
    defeito: pecasTxt,
    valorServico: Math.round(pay.clientTotal*100)/100,
    custoPecas: Math.round(currentBudgetCost*100)/100,
    observacoes: `Orçamento aprovado — Peças: ${pecasTxt}. Forma de pagamento: ${pay.text}. Total: ${fmt(pay.clientTotal)}.`
  };
  setView('orders');
  openOrderModal(prefill, true);
  showToast('Orçamento importado — confira os dados e salve a ordem');
});
