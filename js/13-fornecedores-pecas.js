/* ============================================================
   TABELA DE PREÇOS — FORNECEDORES E PEÇAS
   Passo a passo da tela:
     1) Escolha o fornecedor (abas no topo)  -> renderSuppliers()
     2) Veja/busque as peças dele            -> renderSupplierPartsFiltered()
     3) Clique em "Adicionar" para levar a peça ao orçamento (arquivo 13b)
   Também aqui: cadastro/edição/exclusão de fornecedores e peças.
   ============================================================ */
"use strict";
let currentOpenSupplierId = null;   // fornecedor selecionado nas abas

/* ---------- 1) Abas de fornecedores ---------- */
function renderSuppliers(){
  const suppliers = state.suppliers;
  const tabs = document.getElementById('suppliersList');
  const hasSuppliers = suppliers.length > 0;

  document.getElementById('suppliersEmpty').style.display = hasSuppliers ? 'none' : 'block';
  document.getElementById('supplierPartsBox').style.display = hasSuppliers ? 'block' : 'none';
  if(!hasSuppliers){ tabs.innerHTML = ''; currentOpenSupplierId = null; return; }

  /* se o fornecedor selecionado não existe mais (ou nada foi escolhido), usa o primeiro */
  if(!suppliers.some(s=>s.id===currentOpenSupplierId)) currentOpenSupplierId = suppliers[0].id;

  tabs.innerHTML = suppliers.map(s=>{
    const count = state.supplierParts.filter(p=>p.supplierId===s.id).length;
    return `<button type="button" class="sup-tab ${s.id===currentOpenSupplierId?'active':''}" data-supplier-id="${s.id}">
      ${esc(s.nome)} <span class="sup-count">${count}</span></button>`;
  }).join('');

  renderSupplierHeader();
  renderSupplierPartsFiltered();
}

document.getElementById('suppliersList').addEventListener('click', e=>{
  const tab = e.target.closest('[data-supplier-id]');
  if(!tab) return;
  currentOpenSupplierId = tab.dataset.supplierId;
  document.getElementById('supplierPartsSearch').value = '';
  document.getElementById('supplierPartsCategoryFilter').value = '';
  document.getElementById('supplierPartsAvail').value = '';
  renderSuppliers();
});

/* cabeçalho do fornecedor selecionado: nome, contato e ações */
function renderSupplierHeader(){
  const s = state.suppliers.find(x=>x.id===currentOpenSupplierId);
  const el = document.getElementById('supplierHeader');
  if(!s){ el.innerHTML = ''; return; }
  const mine = state.supplierParts.filter(p=>p.supplierId===s.id);
  const total = mine.length, off = mine.filter(p=>!p.disponivel).length;
  el.innerHTML = `
    <div>
      <div class="sup-name">${esc(s.nome)}</div>
      <div class="subtle">${esc(s.contato || 'Sem contato cadastrado')} · ${total} ${total===1?'peça':'peças'}${off ? ` · ${off} não disponíveis` : ''}</div>
    </div>
    <div class="sup-actions">
      <button class="btn btn-sm" type="button" data-wa-supplier="${s.id}" style="color:#1FA855;"><svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.12-2.9-6.99A9.82 9.82 0 0 0 12.04 2zm5.8 14.16c-.24.68-1.4 1.3-1.93 1.38-.5.08-1.12.11-1.8-.11-.42-.13-.95-.31-1.64-.6-2.88-1.24-4.76-4.15-4.9-4.34-.14-.19-1.17-1.56-1.17-2.98 0-1.41.74-2.11 1-2.4.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.42-.07.65.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.13.63-.05.17-.18.72-.83.91-1.11.19-.29.38-.24.63-.14.26.1 1.66.78 1.94.92.29.15.48.22.55.34.07.13.07.72-.17 1.4z"/></svg> WhatsApp</button>
      <button class="btn btn-sm" type="button" data-edit-supplier="${s.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> Editar</button>
      <button class="btn btn-sm btn-danger" type="button" data-delete-supplier="${s.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg> Excluir</button>
    </div>`;
}
document.getElementById('supplierHeader').addEventListener('click', e=>{
  const edit = e.target.closest('[data-edit-supplier]');
  const del = e.target.closest('[data-delete-supplier]');
  const wa = e.target.closest('[data-wa-supplier]');
  if(edit) editSupplier(edit.dataset.editSupplier);
  if(del) deleteSupplier(del.dataset.deleteSupplier);
  if(wa){
    const s = state.suppliers.find(x=>x.id===wa.dataset.waSupplier);
    const phone = s && formatPhoneForWhatsapp(s.whatsapp);
    if(!phone){ showToast('Cadastre o WhatsApp deste fornecedor (botão Editar)'); return; }
    window.open(`https://wa.me/${phone}`, '_blank');
  }
});

/* usado pelas funções de cadastro para atualizar a tela depois de salvar */
function refreshOpenSupplierParts(){ renderSupplierHeader(); renderSupplierPartsFiltered(); }
function showSupplierParts(){ renderSuppliers(); }

/* ---------- 2) Lista de peças do fornecedor ---------- */
function renderSupplierPartsFiltered(){
  if(!currentOpenSupplierId) return;
  const supplierId = currentOpenSupplierId;
  const query = (document.getElementById('supplierPartsSearch').value||'').trim().toLowerCase();
  const sortBy = document.getElementById('supplierPartsSort').value;
  const margin = getBudgetMargin();      // definido em 13b-orcamento.js
  const availF = document.getElementById('supplierPartsAvail').value;

  const all = state.supplierParts.filter(p => p.supplierId === supplierId);

  /* categorias disponíveis nesse fornecedor (mantém a escolha atual) */
  const catSelect = document.getElementById('supplierPartsCategoryFilter');
  const cats = Array.from(new Set(all.map(p=>p.categoria).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
  const prevCat = catSelect.value;
  catSelect.innerHTML = '<option value="">Todas as categorias</option>' + cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  catSelect.value = cats.includes(prevCat) ? prevCat : '';

  let parts = all;
  if(query) parts = parts.filter(p => p.nome.toLowerCase().includes(query) || (p.categoria||'').toLowerCase().includes(query));
  if(catSelect.value) parts = parts.filter(p => p.categoria === catSelect.value);
  if(availF==='sim') parts = parts.filter(p => p.disponivel);
  if(availF==='nao') parts = parts.filter(p => !p.disponivel);
  parts = parts.slice().sort((a,b)=>{
    if(sortBy==='nome_desc') return b.nome.localeCompare(a.nome);
    if(sortBy==='preco_asc') return a.preco - b.preco;
    if(sortBy==='preco_desc') return b.preco - a.preco;
    return a.nome.localeCompare(b.nome);
  });

  const empty = document.getElementById('supplierPartsEmpty');
  document.getElementById('supplierPartsCount').textContent = parts.length===all.length ? `${all.length} ${all.length===1?'peça':'peças'}` : `${parts.length} de ${all.length} peças`;
  if(parts.length === 0){
    empty.style.display = 'block';
    empty.querySelector('.empty-title').textContent = all.length ? 'Nenhuma peça encontrada' : 'Este fornecedor ainda não tem peças';
    empty.querySelector('.empty-sub').textContent = all.length ? 'Tente outra palavra ou limpe o filtro de categoria.' : 'Clique em "Adicionar peça" para cadastrar a primeira.';
    document.getElementById('supplierPartsBody').innerHTML = '';
    return;
  }
  empty.style.display = 'none';

  document.getElementById('supplierPartsBody').innerHTML = parts.map(p=>{
    const inCart = budgetCart.some(it=>it.id===p.id);      // budgetCart: 13b-orcamento.js
    const venda = p.preco * (1 + margin/100);
    const off = !p.disponivel;                 // fornecedor sem a peça
    const priceCell = (v)=> off && p.preco<=0 ? '—' : fmt(v);
    const stock = (!off && p.qtdFornecedor!=null) ? `<span class="pill ${p.qtdFornecedor<=1?'pill-amber':'pill-muted'}">${p.qtdFornecedor<=1?'Última unidade':p.qtdFornecedor+' disp.'}</span>` : '';
    const main = off
      ? `<button type="button" class="btn btn-sm" data-whatsapp-part="${p.id}" style="color:#1FA855;" title="Perguntar ao fornecedor se já chegou">Perguntar ao fornecedor</button>`
      : `<button type="button" class="btn btn-sm ${inCart?'':'btn-primary'}" data-generate-part="${p.id}">${inCart ? '✓ No orçamento' : 'Adicionar'}</button>`;
    return `<tr class="part-row ${inCart?'in-cart':''} ${off?'part-off':''}" ${off?'':`data-generate-part="${p.id}"`}>
      <td><b>${esc(p.nome)}</b> ${off ? '<span class="pill pill-red">Não disponível</span>' : stock}${p.categoria ? `<div class="subtle">${esc(p.categoria)}</div>` : ''}</td>
      <td class="right num part-cost">${priceCell(p.preco)}</td>
      <td class="right num part-sale">${priceCell(venda)}</td>
      <td class="part-actions">
        ${main}
        <button class="icon-btn" title="Perguntar disponibilidade no WhatsApp" data-whatsapp-part="${p.id}" style="color:#25D366;"><svg viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.12-2.9-6.99A9.82 9.82 0 0 0 12.04 2zm5.8 14.16c-.24.68-1.4 1.3-1.93 1.38-.5.08-1.12.11-1.8-.11-.42-.13-.95-.31-1.64-.6-2.88-1.24-4.76-4.15-4.9-4.34-.14-.19-1.17-1.56-1.17-2.98 0-1.41.74-2.11 1-2.4.26-.29.57-.36.76-.36.19 0 .38 0 .55.01.18.01.42-.07.65.5.24.58.82 2 .89 2.15.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.13.63-.05.17-.18.72-.83.91-1.11.19-.29.38-.24.63-.14.26.1 1.66.78 1.94.92.29.15.48.22.55.34.07.13.07.72-.17 1.4z"/></svg></button>
        <button class="icon-btn" title="Editar peça" data-edit-part="${p.id}" data-supplier-id="${supplierId}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
        <button class="icon-btn btn-danger" title="Excluir peça" data-delete-part="${p.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
      </td>
    </tr>`;
  }).join('');
}

['input'].forEach(ev=>document.getElementById('supplierPartsSearch').addEventListener(ev, renderSupplierPartsFiltered));
document.getElementById('supplierPartsSort').addEventListener('change', renderSupplierPartsFiltered);
document.getElementById('supplierPartsAvail').addEventListener('change', renderSupplierPartsFiltered);
document.getElementById('supplierPartsCategoryFilter').addEventListener('change', renderSupplierPartsFiltered);
document.getElementById('btnAddSupplier').addEventListener('click', addSupplier);
document.getElementById('btnAddPart').addEventListener('click', addPart);

/* cliques na tabela: editar / excluir / WhatsApp / adicionar (ou tirar) do orçamento */
document.getElementById('supplierPartsTable').addEventListener('click', e=>{
  const edit = e.target.closest('[data-edit-part]');
  const del = e.target.closest('[data-delete-part]');
  const wa = e.target.closest('[data-whatsapp-part]');
  if(edit){ editPart(edit.dataset.editPart, edit.dataset.supplierId); return; }
  if(del){ deletePart(del.dataset.deletePart); return; }
  if(wa){ sendWhatsappForPart(wa.dataset.whatsappPart); return; }
  const row = e.target.closest('[data-generate-part]');
  if(row) toggleBudgetPart(row.dataset.generatePart);
});

/* ---------- WhatsApp com o fornecedor ---------- */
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
  /* mensagem curta e natural; usa o nome do contato (primeiro nome) quando existe */
  const quem = (supplier.contato||'').trim().split(/\s+/)[0] || supplier.nome;
  const msg = `Oi, ${quem}! Tudo bem? Aqui é da ${BUSINESS_DISPLAY_NAME || 'nossa loja'}.\n\nVocê tem a peça ${part.nome} disponível? Se tiver, me passa o valor e o prazo de entrega, por favor.`;
  /* no computador vai direto para o WhatsApp Web (sem a página "Abrir app / Continuar"); no celular usa o link normal */
  const celular = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const url = celular
    ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
    : `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}


/* ---------- Cadastro, edição e exclusão ---------- */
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
    <label class="checkbox-row" style="cursor:pointer; margin-top:6px;">
      <input type="checkbox" id="editPartAvailable" ${part.disponivel ? 'checked' : ''}>
      <span><b>Disponível no fornecedor</b><br><span class="subtle">Desmarque se o fornecedor está sem esta peça no momento.</span></span>
    </label>
  `;

  openModal(async ()=>{
    const nome = document.getElementById('editPartName').value.trim();
    const categoria = document.getElementById('editPartCategory').value.trim();
    const newSupplierId = document.getElementById('editPartSupplier').value;
    const preco = parseFloat(document.getElementById('editPartPrice').value);
    const disponivel = document.getElementById('editPartAvailable').checked;

    if(!nome || !newSupplierId || isNaN(preco) || preco<0){
      showToast('Preencha todos os campos corretamente');
      return false;
    }
    try{
      const {error} = await sb.from('supplier_parts').update(partToDb(Object.assign({nome, categoria, supplierId:newSupplierId, preco},
        disponivel !== part.disponivel ? {disponivel} : {}))).eq('id', partId);   // só envia 'disponivel' se mudou
      if(error) throw error;
      part.nome = nome;
      part.categoria = categoria;
      part.supplierId = newSupplierId;
      part.preco = preco;
      part.disponivel = disponivel;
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


/* guia "como usar": o usuário pode esconder (lembra só neste navegador) */
(function(){
  const box = document.getElementById('howtoBox');
  try{ if(localStorage.getItem('olimoney_hide_howto')==='1') box.style.display='none'; }catch(e){}
  document.getElementById('howtoClose').addEventListener('click', ()=>{
    box.style.display='none';
    try{ localStorage.setItem('olimoney_hide_howto','1'); }catch(e){}
  });
})();
