/* ============================================================
   TABELA DE PREÇOS, FORNECEDORES E ORÇAMENTO
   Fornecedores, peças com preço de custo, busca/filtro, WhatsApp, orçamento com taxas de cartão e criação de OS a partir do orçamento.
   ============================================================ */
"use strict";
let currentOpenSupplierId = null;

function renderSuppliers(){
  const suppliers = state.suppliers;
  const list = document.getElementById('suppliersList');
  const empty = document.getElementById('suppliersEmpty');

  if(suppliers.length === 0){
    list.innerHTML = '';
    empty.style.display = 'block';
    return;
  }

  empty.style.display = 'none';
  list.innerHTML = suppliers.map(s=>`
    <div style="padding:12px; background:var(--surface-2); border-radius:8px; display:flex; justify-content:space-between; align-items:center; cursor:pointer; transition:background .12s;" class="supplier-item" data-supplier-id="${s.id}" data-supplier-name="${esc(s.nome)}">
      <div style="flex:1;">
        <div style="font-weight:600;">${esc(s.nome)}</div>
        <div style="font-size:12px; color:var(--muted);">${esc(s.contato || '—')}</div>
      </div>
      <div class="t-actions">
        <button class="icon-btn" title="Editar" data-edit-supplier="${s.id}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="icon-btn btn-danger" title="Deletar" data-delete-supplier="${s.id}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
    </div>
  `).join('');
}

document.getElementById('suppliersList').addEventListener('click', e=>{
  const edit = e.target.closest('[data-edit-supplier]');
  const del = e.target.closest('[data-delete-supplier]');
  const item = e.target.closest('.supplier-item');
  if(edit){ editSupplier(edit.dataset.editSupplier); return; }
  if(del){ deleteSupplier(del.dataset.deleteSupplier); return; }
  if(item){ showSupplierParts(item.dataset.supplierId, item.dataset.supplierName); }
});
document.getElementById('suppliersList').addEventListener('mouseover', e=>{
  const item = e.target.closest('.supplier-item');
  if(item) item.style.background = 'var(--surface)';
});
document.getElementById('suppliersList').addEventListener('mouseout', e=>{
  const item = e.target.closest('.supplier-item');
  if(item) item.style.background = 'var(--surface-2)';
});

function showSupplierParts(supplierId, supplierName){
  currentOpenSupplierId = supplierId;
  document.getElementById('selectedSupplierName').textContent = supplierName;
  document.getElementById('supplierPartsBox').style.display = 'block';
  renderSupplierPartsFiltered();
}

function renderSupplierPartsFiltered(){
  if(!currentOpenSupplierId) return;
  const supplierId = currentOpenSupplierId;
  const query = (document.getElementById('supplierPartsSearch').value||'').trim().toLowerCase();
  const sortBy = document.getElementById('supplierPartsSort').value;
  const categoryFilter = document.getElementById('supplierPartsCategoryFilter').value;

  const allSupplierParts = state.supplierParts.filter(p => p.supplierId === supplierId);

  // popular o filtro de categorias com as categorias existentes desse fornecedor
  const catSelect = document.getElementById('supplierPartsCategoryFilter');
  const cats = Array.from(new Set(allSupplierParts.map(p=>p.categoria).filter(Boolean))).sort();
  const prevCatValue = catSelect.value;
  catSelect.innerHTML = '<option value="">Todas categorias</option>' + cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  catSelect.value = cats.includes(prevCatValue) ? prevCatValue : '';

  let supplierParts = allSupplierParts;
  if(query) supplierParts = supplierParts.filter(p => p.nome.toLowerCase().includes(query));
  if(catSelect.value) supplierParts = supplierParts.filter(p => p.categoria === catSelect.value);

  supplierParts = supplierParts.slice().sort((a,b)=>{
    if(sortBy==='nome_asc') return a.nome.localeCompare(b.nome);
    if(sortBy==='nome_desc') return b.nome.localeCompare(a.nome);
    if(sortBy==='preco_asc') return a.preco - b.preco;
    if(sortBy==='preco_desc') return b.preco - a.preco;
    return 0;
  });

  if(supplierParts.length === 0){
    document.getElementById('supplierPartsEmpty').style.display = 'block';
    document.getElementById('supplierPartsEmpty').querySelector('.empty-title').textContent =
      (query || catSelect.value) ? 'Nenhuma peça encontrada para esse filtro' : 'Nenhuma peça cadastrada';
    document.getElementById('supplierPartsBody').innerHTML = '';
  } else {
    document.getElementById('supplierPartsEmpty').style.display = 'none';
    document.getElementById('supplierPartsBody').innerHTML = supplierParts.map(p=>`
      <tr data-generate-part="${p.id}" style="cursor:pointer;" title="Clique para adicionar ao orçamento">
        <td><b>${esc(p.nome)}</b>${p.categoria ? `<div class="subtle">${esc(p.categoria)}</div>` : ''}</td>
        <td class="right num">${fmt(p.preco)}</td>
        <td class="center t-actions">
          <button class="icon-btn" title="Perguntar disponibilidade no WhatsApp" data-whatsapp-part="${p.id}" style="color:#25D366;">
            <svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.12-2.9-6.99A9.82 9.82 0 0 0 12.04 2zm5.8 14.16c-.24.68-1.4 1.3-1.93 1.38-.5.08-1.12.11-1.8-.11-.42-.13-.95-.31-1.64-.6-2.88-1.24-4.76-4.15-4.9-4.34-.14-.19-1.17-1.56-1.17-2.98 0-1.41.74-2.11 1-2.4.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.42-.07.65.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.13.63-.05.17-.18.72-.83.91-1.11.19-.29.38-.24.63-.14.26.1 1.66.78 1.94.92.29.15.48.22.55.34.07.13.07.72-.17 1.4z"/></svg>
          </button>
          <button class="icon-btn" title="Editar" data-edit-part="${p.id}" data-supplier-id="${supplierId}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="icon-btn btn-danger" title="Deletar" data-delete-part="${p.id}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
          </button>
        </td>
      </tr>
    `).join('');
  }
}

function refreshOpenSupplierParts(){
  if(!currentOpenSupplierId) return;
  const sup = state.suppliers.find(s=>s.id===currentOpenSupplierId);
  if(sup) showSupplierParts(sup.id, sup.nome);
}

function formatPhoneForWhatsapp(phone){
  let digits = (phone||'').replace(/\D/g,'');
  if(!digits) return null;
  if(digits.length<=11) digits = '55' + digits; // assume Brasil se não tiver código do país
  return digits;
}

function sendWhatsappForPart(partId){
  const part = state.supplierParts.find(p=>p.id===partId);
  if(!part) return;
  const supplier = state.suppliers.find(s=>s.id===part.supplierId);
  if(!supplier){ showToast('Fornecedor não encontrado'); return; }
  const phone = formatPhoneForWhatsapp(supplier.whatsapp);
  if(!phone){ showToast('Cadastre o WhatsApp deste fornecedor primeiro (editar fornecedor)'); return; }
  const msg = `Olá, ${supplier.nome}! Aqui é da ${BUSINESS_NAME}. Vocês têm disponível a peça "${part.nome}"? Se sim, qual o preço e prazo de entrega?`;
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

function addSupplier(){
  const modalBody = document.getElementById('modalBody');
  const modalTitle = document.getElementById('modalTitle');
  modalTitle.textContent = 'Novo Fornecedor';

  modalBody.innerHTML = `
    <div class="field">
      <label>Nome da empresa</label>
      <input type="text" id="newSupplierName" placeholder="Ex: TechParts Brasil">
    </div>
    <div class="field">
      <label>WhatsApp (com DDD)</label>
      <input type="tel" id="newSupplierWhatsapp" placeholder="Ex: (11) 99999-9999">
    </div>
    <div class="field">
      <label>Contato (email/cidade, opcional)</label>
      <input type="text" id="newSupplierContact" placeholder="Ex: vendas@techparts.com.br">
    </div>
  `;

  setTimeout(()=> document.getElementById('newSupplierName').focus(), 100);

  openModal(async ()=>{
    const nome = document.getElementById('newSupplierName').value.trim();
    const whatsapp = document.getElementById('newSupplierWhatsapp').value.trim();
    const contato = document.getElementById('newSupplierContact').value.trim();
    if(!nome){
      showToast('Preencha o nome do fornecedor');
      return false;
    }
    try{
      const payload = Object.assign(supplierToDb({nome, contato, whatsapp}), {user_id: currentUser.id});
      const {data, error} = await sb.from('suppliers').insert(payload).select().single();
      if(error) throw error;
      state.suppliers.push(supplierFromDb(data));
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderSuppliers();
    showToast('Fornecedor adicionado');
  });
}

function editSupplier(id){
  const supplier = state.suppliers.find(s=>s.id===id);
  if(!supplier) return;

  const modalBody = document.getElementById('modalBody');
  const modalTitle = document.getElementById('modalTitle');
  modalTitle.textContent = 'Editar Fornecedor';

  modalBody.innerHTML = `
    <div class="field">
      <label>Nome da empresa</label>
      <input type="text" id="editSupplierName" value="${esc(supplier.nome)}">
    </div>
    <div class="field">
      <label>WhatsApp (com DDD)</label>
      <input type="tel" id="editSupplierWhatsapp" value="${esc(supplier.whatsapp||'')}" placeholder="Ex: (11) 99999-9999">
    </div>
    <div class="field">
      <label>Contato (email/cidade, opcional)</label>
      <input type="text" id="editSupplierContact" value="${esc(supplier.contato||'')}">
    </div>
  `;

  openModal(async ()=>{
    const nome = document.getElementById('editSupplierName').value.trim();
    const whatsapp = document.getElementById('editSupplierWhatsapp').value.trim();
    const contato = document.getElementById('editSupplierContact').value.trim();
    if(!nome){
      showToast('Preencha o nome do fornecedor');
      return false;
    }
    try{
      const {error} = await sb.from('suppliers').update(supplierToDb({nome, contato, whatsapp})).eq('id', id);
      if(error) throw error;
      supplier.nome = nome;
      supplier.contato = contato;
      supplier.whatsapp = whatsapp;
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderSuppliers();
    refreshOpenSupplierParts();
    showToast('Fornecedor atualizado');
  });
}

async function deleteSupplier(id){
  if(!confirm('Tem certeza? Isso também removerá as peças cadastradas para este fornecedor.')) return;
  try{
    const {error} = await sb.from('suppliers').delete().eq('id', id);
    if(error) throw error;
    state.suppliers = state.suppliers.filter(s=>s.id!==id);
    state.supplierParts = state.supplierParts.filter(p=>p.supplierId!==id);
    if(currentOpenSupplierId===id){
      currentOpenSupplierId = null;
      document.getElementById('supplierPartsBox').style.display = 'none';
    }
    renderSuppliers();
    showToast('Fornecedor removido');
  }catch(e){ showToast('Erro ao excluir: ' + e.message); }
}

function addPart(){
  const suppliers = state.suppliers;
  if(suppliers.length === 0){
    showToast('Cadastre um fornecedor primeiro');
    return;
  }

  const modalBody = document.getElementById('modalBody');
  const modalTitle = document.getElementById('modalTitle');
  modalTitle.textContent = 'Adicionar Peça';

  modalBody.innerHTML = `
    <div class="field">
      <label>Nome da peça</label>
      <input type="text" id="newPartName" placeholder="Ex: Tela iPhone 11">
    </div>
    <div class="field">
      <label>Categoria</label>
      <input type="text" id="newPartCategory" list="partCategoryOptions" placeholder="Ex: Tela, Subplaca, Bateria...">
      <datalist id="partCategoryOptions">${partCategoryOptionsHtml()}</datalist>
    </div>
    <div class="field">
      <label>Fornecedor</label>
      <select id="newPartSupplier">
        ${suppliers.map(s=>`<option value="${s.id}" ${s.id===currentOpenSupplierId?'selected':''}>${esc(s.nome)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label>Preço da peça (R$)</label>
      <input type="number" id="newPartPrice" step="0.01" min="0" placeholder="0.00">
    </div>
  `;

  setTimeout(()=> document.getElementById('newPartName').focus(), 100);

  openModal(async ()=>{
    const nome = document.getElementById('newPartName').value.trim();
    const categoria = document.getElementById('newPartCategory').value.trim();
    const supplierId = document.getElementById('newPartSupplier').value;
    const preco = parseFloat(document.getElementById('newPartPrice').value);

    if(!nome || !supplierId || isNaN(preco) || preco<0){
      showToast('Preencha todos os campos corretamente');
      return false;
    }
    try{
      const payload = Object.assign(partToDb({nome, categoria, supplierId, preco}), {user_id: currentUser.id});
      const {data, error} = await sb.from('supplier_parts').insert(payload).select().single();
      if(error) throw error;
      state.supplierParts.push(partFromDb(data));
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderSuppliers();
    refreshOpenSupplierParts();
    showToast('Peça adicionada');
  });
}

function editPart(partId, supplierId){
  const part = state.supplierParts.find(p => p.id === partId);
  const suppliers = state.suppliers;
  if(!part) return;

  const modalBody = document.getElementById('modalBody');
  const modalTitle = document.getElementById('modalTitle');
  modalTitle.textContent = 'Editar Peça';

  modalBody.innerHTML = `
    <div class="field">
      <label>Nome da peça</label>
      <input type="text" id="editPartName" value="${esc(part.nome)}">
    </div>
    <div class="field">
      <label>Categoria</label>
      <input type="text" id="editPartCategory" list="partCategoryOptions" value="${esc(part.categoria||'')}" placeholder="Ex: Tela, Subplaca, Bateria...">
      <datalist id="partCategoryOptions">${partCategoryOptionsHtml()}</datalist>
    </div>
    <div class="field">
      <label>Fornecedor</label>
      <select id="editPartSupplier">
        ${suppliers.map(s=>`<option value="${s.id}" ${s.id === supplierId ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}
      </select>
    </div>
    <div class="field">
      <label>Preço da peça (R$)</label>
      <input type="number" id="editPartPrice" step="0.01" min="0" value="${part.preco.toFixed(2)}">
    </div>
  `;

  openModal(async ()=>{
    const nome = document.getElementById('editPartName').value.trim();
    const categoria = document.getElementById('editPartCategory').value.trim();
    const newSupplierId = document.getElementById('editPartSupplier').value;
    const preco = parseFloat(document.getElementById('editPartPrice').value);

    if(!nome || !newSupplierId || isNaN(preco) || preco<0){
      showToast('Preencha todos os campos corretamente');
      return false;
    }
    try{
      const {error} = await sb.from('supplier_parts').update(partToDb({nome, categoria, supplierId:newSupplierId, preco})).eq('id', partId);
      if(error) throw error;
      part.nome = nome;
      part.categoria = categoria;
      part.supplierId = newSupplierId;
      part.preco = preco;
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderSuppliers();
    refreshOpenSupplierParts();
    showToast('Peça atualizada');
  });
}

async function deletePart(partId){
  if(!confirm('Tem certeza que deseja deletar esta peça?')) return;
  try{
    const {error} = await sb.from('supplier_parts').delete().eq('id', partId);
    if(error) throw error;
    state.supplierParts = state.supplierParts.filter(p => p.id !== partId);
    refreshOpenSupplierParts();
    showToast('Peça removida');
  }catch(e){ showToast('Erro ao excluir: ' + e.message); }
}

let lastGeneratedPartId = null;
let currentBudgetBase = 0; // orçamento (custo + margem), o valor líquido que você quer receber
let currentBudgetCost = 0; // custo da peça

// Taxas da maquininha (baseadas no plano cadastrado pelo usuário)
const CARD_FEES = {
  debito: 0.0198,
  credito: {
    1: 0.0486,
    2: 0.1086, 3: 0.1224, 4: 0.1359, 5: 0.1492, 6: 0.1622,
    7: 0.1750, 8: 0.1876, 9: 0.1999, 10: 0.2119, 11: 0.2139,
    12: 0.2139, 13: 0.2203, 14: 0.2267, 15: 0.2331, 16: 0.2395,
    17: 0.2459, 18: 0.2523, 19: 0.2587, 20: 0.2651, 21: 0.2715
  }
};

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
  if(cardType === 'debito') return CARD_FEES.debito;
  const n = parseInt(document.getElementById('cardInstallments').value, 10) || 1;
  return CARD_FEES.credito[n] ?? CARD_FEES.credito[1];
}

function updatePaymentBreakdown(){
  if(currentBudgetBase <= 0) return;
  const method = document.getElementById('paymentMethod').value;
  document.getElementById('cardOptionsBox').style.display = (method === 'cartao') ? 'block' : 'none';

  const cardType = document.getElementById('cardType').value;
  const isParceladoCredito = (method === 'cartao' && cardType === 'credito');
  document.getElementById('installmentsBox').style.display = isParceladoCredito ? 'block' : 'none';

  const n = isParceladoCredito ? (parseInt(document.getElementById('cardInstallments').value, 10) || 1) : 1;
  const fee = getCurrentFee();
  const feeOnClient = document.getElementById('feeResponsibility').value === 'cliente';

  let clientTotal, feeAmount, profit;
  if(fee <= 0){
    // Dinheiro / Pix: sem taxa
    clientTotal = currentBudgetBase;
    feeAmount = 0;
    profit = currentBudgetBase - currentBudgetCost;
  } else if(feeOnClient){
    // Taxa repassada: o cliente paga mais, para que você receba o valor cheio do orçamento
    clientTotal = currentBudgetBase / (1 - fee);
    feeAmount = clientTotal - currentBudgetBase;
    profit = currentBudgetBase - currentBudgetCost;
  } else {
    // Você assume a taxa: cliente paga o valor normal do orçamento, seu lucro diminui
    clientTotal = currentBudgetBase;
    feeAmount = currentBudgetBase * fee;
    profit = (currentBudgetBase - feeAmount) - currentBudgetCost;
  }
  const installmentValue = clientTotal / n;

  document.getElementById('resultInstallmentValue').textContent =
    (n > 1 ? n + 'x de ' : '') + fmt(installmentValue);
  document.getElementById('resultFee').textContent =
    fee > 0 ? (fmt(feeAmount) + ' (' + (fee*100).toFixed(2).replace('.', ',') + '%)' + (feeOnClient ? ' — no cliente' : ' — por sua conta')) : 'Sem taxa';
  document.getElementById('resultClientTotal').textContent = fmt(clientTotal);
  document.getElementById('resultProfit').textContent = fmt(profit);
}

let budgetCart = []; // {id, nome, supplierNome, custo}

function renderBudgetCart(){
  const empty = document.getElementById('budgetEmpty');
  const box = document.getElementById('resultBox');
  const clearBtn = document.getElementById('btnClearBudget');

  if(budgetCart.length === 0){
    empty.style.display = '';
    box.style.display = 'none';
    clearBtn.style.display = 'none';
    lastGeneratedPartId = null;
    return;
  }
  empty.style.display = 'none';
  box.style.display = 'block';
  clearBtn.style.display = '';

  const margin = parseFloat(document.getElementById('marginProfit').value) || 30;

  document.getElementById('budgetCartList').innerHTML = budgetCart.map(it=>{
    const preco = it.custo * (1 + margin/100);
    return `<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid var(--line);">
      <div>
        <div style="font-weight:600;">${esc(it.nome)}</div>
        <div class="subtle">${esc(it.supplierNome)} · custo ${fmt(it.custo)}</div>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        <span class="num" style="font-weight:600;">${fmt(preco)}</span>
        <button class="icon-btn btn-danger" type="button" data-remove-budget-item="${it.id}" title="Remover">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>
    </div>`;
  }).join('');

  const totalCusto = budgetCart.reduce((s,it)=> s + it.custo, 0);
  const totalComMargem = budgetCart.reduce((s,it)=> s + it.custo * (1 + margin/100), 0);

  document.getElementById('resultCost').textContent = fmt(totalCusto);
  document.getElementById('resultMargin').textContent = margin + '%';
  document.getElementById('resultPrice').textContent = fmt(totalComMargem);

  currentBudgetCost = totalCusto;
  currentBudgetBase = totalComMargem;
  updatePaymentBreakdown();
}

function addPartToBudgetCart(part){
  if(budgetCart.find(it=>it.id===part.id)){
    showToast('Essa peça já está no orçamento');
    return;
  }
  const wasEmpty = budgetCart.length === 0;
  const supplier = state.suppliers.find(s=>s.id===part.supplierId);
  budgetCart.push({id:part.id, nome:part.nome, supplierNome: supplier ? supplier.nome : '—', custo:part.preco});
  lastGeneratedPartId = part.id;

  // Reseta forma de pagamento só quando o orçamento estava vazio (começando um novo)
  if(wasEmpty){
    document.getElementById('paymentMethod').value = 'dinheiro';
    document.getElementById('cardType').value = 'debito';
    document.getElementById('cardInstallments').value = '1';
    document.getElementById('feeResponsibility').value = 'cliente';
  }
  renderBudgetCart();
  showToast(`"${part.nome}" adicionada ao orçamento`);
}

document.getElementById('budgetCartList').addEventListener('click', e=>{
  const btn = e.target.closest('[data-remove-budget-item]');
  if(!btn) return;
  budgetCart = budgetCart.filter(it=>it.id!==btn.dataset.removeBudgetItem);
  renderBudgetCart();
});

document.getElementById('btnClearBudget').addEventListener('click', ()=>{
  budgetCart = [];
  renderBudgetCart();
});

document.getElementById('btnApproveBudget').addEventListener('click', ()=>{
  if(budgetCart.length===0) return;

  const method = document.getElementById('paymentMethod').value;
  const cardType = document.getElementById('cardType').value;
  const isParceladoCredito = (method === 'cartao' && cardType === 'credito');
  const n = isParceladoCredito ? (parseInt(document.getElementById('cardInstallments').value, 10) || 1) : 1;
  const fee = getCurrentFee();
  const feeOnClient = document.getElementById('feeResponsibility').value === 'cliente';

  let clientTotal;
  if(fee <= 0) clientTotal = currentBudgetBase;
  else if(feeOnClient) clientTotal = currentBudgetBase / (1 - fee);
  else clientTotal = currentBudgetBase;

  const pagamentoLabelMap = {dinheiro:'Dinheiro', pix:'Pix', cartao: cardType==='credito' ? 'Cartão de Crédito' : 'Cartão de Débito'};
  let pagamentoTxt = pagamentoLabelMap[method] || method;
  if(isParceladoCredito) pagamentoTxt += ` em ${n}x de ${fmt(clientTotal/n)}`;

  const pecasTxt = budgetCart.map(it=>`${it.nome} (${it.supplierNome})`).join(', ');
  const observacoes = `Orçamento aprovado — Peças: ${pecasTxt}. Forma de pagamento: ${pagamentoTxt}. Total: ${fmt(clientTotal)}.`;

  const prefill = {
    defeito: pecasTxt,
    valorServico: Math.round(clientTotal*100)/100,
    custoPecas: Math.round(currentBudgetCost*100)/100,
    observacoes
  };

  setView('orders');
  openOrderModal(prefill, true);
  showToast('Orçamento importado — confira os dados e salve a ordem');
});

document.getElementById('paymentMethod').addEventListener('change', updatePaymentBreakdown);
document.getElementById('cardType').addEventListener('change', updatePaymentBreakdown);
document.getElementById('cardInstallments').addEventListener('change', updatePaymentBreakdown);
document.getElementById('feeResponsibility').addEventListener('change', updatePaymentBreakdown);

document.getElementById('btnAddSupplier').addEventListener('click', addSupplier);
document.getElementById('btnAddPart').addEventListener('click', addPart);
document.getElementById('btnCloseSupplierParts').addEventListener('click', ()=>{
  document.getElementById('supplierPartsBox').style.display = 'none';
  currentOpenSupplierId = null;
});
document.getElementById('supplierPartsSearch').addEventListener('input', renderSupplierPartsFiltered);
document.getElementById('supplierPartsSort').addEventListener('change', renderSupplierPartsFiltered);
document.getElementById('supplierPartsCategoryFilter').addEventListener('change', renderSupplierPartsFiltered);

document.getElementById('marginProfit').addEventListener('change', renderBudgetCart);

// Listener delegado (único) para editar/deletar/whatsapp/clicar-e-adicionar-ao-orçamento das peças da tabela do fornecedor aberto
document.getElementById('supplierPartsTable').addEventListener('click', e=>{
  const edit = e.target.closest('[data-edit-part]');
  const del = e.target.closest('[data-delete-part]');
  const wa = e.target.closest('[data-whatsapp-part]');
  if(edit){ editPart(edit.dataset.editPart, edit.dataset.supplierId); return; }
  if(del){ deletePart(del.dataset.deletePart); return; }
  if(wa){ sendWhatsappForPart(wa.dataset.whatsappPart); return; }
  const row = e.target.closest('[data-generate-part]');
  if(row){
    const part = state.supplierParts.find(p=>p.id===row.dataset.generatePart);
    if(part) addPartToBudgetCart(part);
  }
});
