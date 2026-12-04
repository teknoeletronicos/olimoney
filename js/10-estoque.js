/* ============================================================
   ESTOQUE E VENDAS
   Cadastro de produtos, carrinho de venda, desconto, forma de pagamento e taxa da máquina.
   ============================================================ */
"use strict";
document.getElementById('stockSearch').addEventListener('input', renderStock);
document.getElementById('btnNewProduct').addEventListener('click', ()=>openProductModal());
document.getElementById('btnNewSale').addEventListener('click', ()=>openCartModal());

function renderStock(){
  const q = (document.getElementById('stockSearch').value||'').toLowerCase();
  let list = state.products.slice().sort((a,b)=>a.nome.localeCompare(b.nome));
  if(q) list = list.filter(p=> (p.nome||'').toLowerCase().includes(q)
    || (p.marca||'').toLowerCase().includes(q)
    || (p.modelo||'').toLowerCase().includes(q)
    || (p.codigoBarras||'').toLowerCase().includes(q));
  const body = document.getElementById('stockTableBody');
  document.getElementById('stockEmpty').style.display = list.length===0 ? '' : 'none';
  body.innerHTML = list.map(p=>{
    const margin = p.precoVenda>0 ? ((p.precoVenda-p.precoCusto)/p.precoVenda*100) : 0;
    const low = Number(p.estoque) <= Number(p.estoqueMinimo||0);
    const subParts = [p.marca, p.modelo].filter(Boolean).join(' · ');
    return `<tr>
      <td>
        <b>${p.cor ? `<span class="color-dot" style="background:${esc(p.cor)}"></span>` : ''}${esc(p.nome)}</b>
        ${p.observacoes ? `<svg title="${esc(p.observacoes)}" viewBox="0 0 24 24" fill="none" stroke="var(--copper-dark)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px;vertical-align:middle;margin-left:5px;cursor:help;"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>` : ''}
        ${subParts ? `<div class="subtle">${esc(subParts)}</div>` : ''}
        ${p.codigoBarras ? `<div class="subtle mono">${esc(p.codigoBarras)}</div>` : ''}
      </td>
      <td>${esc(p.categoria||'—')}</td>
      <td class="right num">${fmt(p.precoCusto)}</td>
      <td class="right num">${fmt(p.precoVenda)}</td>
      <td class="right num">${margin.toFixed(0)}%</td>
      <td class="right num ${low?'stock-low':''}">${p.estoque} un.</td>
      <td class="t-actions">
        <button class="icon-btn" title="Editar" data-edit-prod="${p.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
        <button class="icon-btn btn-danger" title="Excluir" data-del-prod="${p.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
      </td>
    </tr>`;
  }).join('');
}
document.getElementById('stockTableBody').addEventListener('click', async e=>{
  const ed = e.target.closest('[data-edit-prod]');
  const del = e.target.closest('[data-del-prod]');
  if(ed) openProductModal(state.products.find(p=>p.id===ed.dataset.editProd));
  if(del){
    if(confirm('Excluir este produto?')){
      const id = del.dataset.delProd;
      try{
        const {error} = await sb.from('products').delete().eq('id', id);
        if(error) throw error;
        state.products = state.products.filter(p=>p.id!==id);
        renderStock(); renderDashboard(); showToast('Produto excluído');
      }catch(err){ showToast('Erro ao excluir: ' + err.message); }
    }
  }
});

function categoryOptionsHtml(){
  const defaults = ['Peças','Acessórios','Celulares','Notebooks','Manutenção','Outros'];
  const fromProducts = state.products.map(p=>p.categoria).filter(Boolean);
  const all = Array.from(new Set([...defaults, ...fromProducts]));
  return all.map(c=>`<option value="${esc(c)}"></option>`).join('');
}

function openProductModal(product){
  const editing = !!product;
  product = product || {id:null, nome:'', categoria:'', marca:'', modelo:'', cor:'', codigoBarras:'', precoCusto:0, precoVenda:0, estoque:0, estoqueMinimo:0, observacoes:''};
  document.getElementById('modalTitle').textContent = editing ? 'Editar Produto' : 'Novo Produto';
  document.getElementById('modalBody').innerHTML = `
    <div class="form-grid">
      <div class="field full"><label>Nome do produto</label><input id="f_nome" value="${esc(product.nome)}" placeholder="Ex: Tela iPhone 12"></div>
      <div class="field full">
        <label>Categoria</label>
        <input id="f_categoria" list="categoriaOptions" value="${esc(product.categoria||'')}" placeholder="Escolha ou digite uma nova categoria">
        <datalist id="categoriaOptions">${categoryOptionsHtml()}</datalist>
      </div>
      <div class="field"><label>Marca</label><input id="f_marca" value="${esc(product.marca||'')}" placeholder="Ex: Apple"></div>
      <div class="field"><label>Modelo</label><input id="f_modelo" value="${esc(product.modelo||'')}" placeholder="Ex: A2172"></div>
      <div class="field"><label>Cor</label><input id="f_cor" type="text" value="${esc(product.cor||'')}" placeholder="Ex: Preto ou #222"></div>
      <div class="field"><label>Código de barras (opcional)</label><input id="f_barcode" value="${esc(product.codigoBarras||'')}" placeholder="Escaneie ou digite"></div>
      <div class="field"><label>Preço de custo (R$)</label><input id="f_pcusto" type="number" step="0.01" min="0" value="${product.precoCusto}"></div>
      <div class="field"><label>Preço de venda (R$)</label><input id="f_pvenda" type="number" step="0.01" min="0" value="${product.precoVenda}"></div>
      <div class="field"><label>Estoque atual</label><input id="f_estoque" type="number" step="1" min="0" value="${product.estoque}"></div>
      <div class="field"><label>Estoque mínimo</label><input id="f_estmin" type="number" step="1" min="0" value="${product.estoqueMinimo}"></div>
      <div class="field full">
        <label>Comentários / condições de venda</label>
        <textarea id="f_obs" rows="3" placeholder="Ex: Aceito cartão de crédito em até 6x sem juros. No Pix/dinheiro, R$ 950. Recursos: 128GB, tela AMOLED...">${esc(product.observacoes||'')}</textarea>
      </div>
    </div>`;
  openModal(async ()=>{
    const nome = document.getElementById('f_nome').value.trim();
    if(!nome){ showToast('Informe o nome do produto'); return false; }
    product.nome = nome;
    product.categoria = document.getElementById('f_categoria').value.trim() || 'Outros';
    product.marca = document.getElementById('f_marca').value.trim();
    product.modelo = document.getElementById('f_modelo').value.trim();
    product.cor = document.getElementById('f_cor').value.trim();
    product.codigoBarras = document.getElementById('f_barcode').value.trim();
    product.precoCusto = Number(document.getElementById('f_pcusto').value||0);
    product.precoVenda = Number(document.getElementById('f_pvenda').value||0);
    product.estoque = Number(document.getElementById('f_estoque').value||0);
    product.estoqueMinimo = Number(document.getElementById('f_estmin').value||0);
    product.observacoes = document.getElementById('f_obs').value.trim();
    try{
      if(!editing){
        const payload = Object.assign(productToDb(product), {user_id: currentUser.id});
        const {data, error} = await sb.from('products').insert(payload).select().single();
        if(error) throw error;
        product.id = data.id;
        state.products.push(product);
      } else {
        const {error} = await sb.from('products').update(productToDb(product)).eq('id', product.id);
        if(error) throw error;
      }
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderStock(); renderDashboard();
    showToast(editing ? 'Produto atualizado' : 'Produto cadastrado');
    return true;
  });
}

function openCartModal(){
  if(state.products.length===0){ showToast('Cadastre um produto antes de registrar vendas'); return; }
  let cart = [];

  document.getElementById('modalTitle').textContent = 'Nova Venda';
  document.getElementById('modalBody').innerHTML = `
    <div class="field full" style="margin-bottom:10px; position:relative;">
      <label>Produto</label>
      <input id="cartProdSearch" type="text" placeholder="Digite o nome, marca ou modelo..." autocomplete="off">
      <div id="cartProdResults" class="autocomplete-results" style="display:none;"></div>
    </div>
    <div style="display:flex; gap:8px; margin-bottom:16px;">
      <input id="cartQtdInput" type="number" min="1" step="1" value="1" style="width:80px;">
      <button class="btn btn-primary" id="cartAddBtn" type="button" style="flex:1; justify-content:center;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        Adicionar ao carrinho
      </button>
    </div>
    <div id="cartItemsWrap"></div>
    <div class="form-grid" style="margin-top:16px;">
      <div class="field"><label>Forma de pagamento</label>
        <select id="cartPagamento">
          <option>Dinheiro</option><option>Pix</option><option>Cartão</option><option>Outro</option>
        </select>
      </div>
      <div class="field"><label>Data da venda</label><input id="cartData" type="date" value="${todayISO()}"></div>
      <div class="field"><label>Desconto (R$)</label><input id="cartDesconto" type="number" min="0" step="0.01" value="0"></div>
      <div class="field" id="cartTaxaWrap" style="display:none;"><label>Taxa da máquina (%)</label><input id="cartTaxaPct" type="number" min="0" step="0.01" value="0"></div>
    </div>
    <div class="hs-card" style="margin-top:14px;">
      <div class="hs-label">Resumo</div>
      <div id="cartResumo" style="font-size:13px; line-height:1.8; margin-top:6px;"></div>
    </div>`;

  let selectedProduct = null;
  const searchInput = document.getElementById('cartProdSearch');
  const resultsEl = document.getElementById('cartProdResults');
  function renderProdResults(query){
    const q = query.trim().toLowerCase();
    const matches = state.products.filter(p=>{
      if(!q) return true;
      return p.nome.toLowerCase().includes(q) || (p.marca||'').toLowerCase().includes(q) || (p.modelo||'').toLowerCase().includes(q) || (p.cor||'').toLowerCase().includes(q);
    }).slice(0,8);
    if(matches.length===0){ resultsEl.innerHTML = `<div class="autocomplete-empty">Nenhum produto encontrado</div>`; resultsEl.style.display='block'; return; }
    resultsEl.innerHTML = matches.map(p=>{
      const detalhes = [p.marca, p.modelo, p.cor].filter(Boolean).join(' · ');
      return `<div class="autocomplete-item" data-pick="${p.id}"><b>${esc(p.nome)}</b>${detalhes?` <span class="subtle">— ${esc(detalhes)}</span>`:''}<div class="subtle">Estoque: ${p.estoque} · ${fmt(p.precoVenda)}</div></div>`;
    }).join('');
    resultsEl.style.display='block';
  }
  searchInput.addEventListener('focus', ()=> renderProdResults(searchInput.value));
  searchInput.addEventListener('input', ()=>{ selectedProduct = null; renderProdResults(searchInput.value); });
  resultsEl.addEventListener('click', e=>{
    const item = e.target.closest('[data-pick]');
    if(!item) return;
    selectedProduct = state.products.find(p=>p.id===item.dataset.pick);
    searchInput.value = selectedProduct.nome;
    resultsEl.style.display='none';
  });
  document.addEventListener('click', function outsideClick(e){
    if(!document.body.contains(searchInput)){ document.removeEventListener('click', outsideClick); return; }
    if(e.target!==searchInput && !e.target.closest('#cartProdResults')) resultsEl.style.display='none';
  });

  function renderCartItems(){
    const wrap = document.getElementById('cartItemsWrap');
    if(cart.length===0){
      wrap.innerHTML = `<div class="empty" style="padding:16px 4px;"><div class="empty-title">Carrinho vazio</div><div>Escolha um produto acima e adicione.</div></div>`;
    } else {
      wrap.innerHTML = `<div class="table-scroll"><table>
        <thead><tr><th>Produto</th><th class="right">Qtd</th><th class="right">Preço</th><th class="right">Subtotal</th><th></th></tr></thead>
        <tbody>${cart.map((it,idx)=>{
          const detalhes = [it.marca, it.modelo, it.cor].filter(Boolean).join(' · ');
          return `<tr>
            <td><b>${esc(it.produtoNome)}</b>${detalhes?`<div class="subtle">${esc(detalhes)}</div>`:''}</td>
            <td class="right"><input type="number" min="1" max="${it.estoqueMax}" value="${it.quantidade}" data-cart-qtd="${idx}" style="width:58px; text-align:right;"></td>
            <td class="right"><input type="number" min="0" step="0.01" value="${it.precoUnit}" data-cart-preco="${idx}" style="width:80px; text-align:right;"></td>
            <td class="right num">${fmt(it.quantidade*it.precoUnit)}</td>
            <td class="t-actions"><button class="icon-btn btn-danger" type="button" data-cart-remove="${idx}" title="Remover"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;
    }
    updateResumo();
  }

  function updateResumo(){
    const subtotal = cart.reduce((s,it)=>s+it.quantidade*it.precoUnit,0);
    const desconto = Number(document.getElementById('cartDesconto').value||0);
    const pagamento = document.getElementById('cartPagamento').value;
    const taxaPct = Number(document.getElementById('cartTaxaPct').value||0);
    const taxaMaquina = pagamento==='Cartão' ? (subtotal-desconto)*(taxaPct/100) : 0;
    const total = Math.max(0, subtotal - desconto);
    document.getElementById('cartResumo').innerHTML = `
      Subtotal: <b class="num">${fmt(subtotal)}</b><br>
      Desconto: <b class="num">- ${fmt(desconto)}</b><br>
      ${pagamento==='Cartão' ? `Taxa da máquina (${taxaPct||0}%): <b class="num">${fmt(taxaMaquina)}</b><br>` : ''}
      Total cobrado do cliente: <b class="num" style="font-size:16px;">${fmt(total)}</b>`;
  }

  document.getElementById('cartAddBtn').addEventListener('click', ()=>{
    const p = selectedProduct;
    if(!p){ showToast('Selecione um produto da lista'); return; }
    const qtd = Number(document.getElementById('cartQtdInput').value||1);
    if(qtd<=0){ showToast('Quantidade inválida'); return; }
    const jaNoCarrinho = cart.filter(it=>it.produtoId===p.id).reduce((s,it)=>s+it.quantidade,0);
    if(jaNoCarrinho+qtd > p.estoque){ showToast('Quantidade maior que o estoque disponível'); return; }
    const existing = cart.find(it=>it.produtoId===p.id);
    if(existing){ existing.quantidade += qtd; }
    else{
      cart.push({produtoId:p.id, produtoNome:p.nome, marca:p.marca, modelo:p.modelo, cor:p.cor,
        quantidade:qtd, precoUnit:p.precoVenda, custoUnit:p.precoCusto, estoqueMax:p.estoque});
    }
    searchInput.value = '';
    selectedProduct = null;
    document.getElementById('cartQtdInput').value = 1;
    renderCartItems();
  });
  document.getElementById('cartItemsWrap').addEventListener('input', e=>{
    const qtdIdx = e.target.dataset.cartQtd;
    const precoIdx = e.target.dataset.cartPreco;
    if(qtdIdx!=null){
      let v = Number(e.target.value||1);
      const it = cart[qtdIdx];
      if(v>it.estoqueMax){ v=it.estoqueMax; showToast('Estoque máximo: '+it.estoqueMax); }
      if(v<1) v=1;
      it.quantidade = v;
      renderCartItems();
    }
    if(precoIdx!=null){
      cart[precoIdx].precoUnit = Number(e.target.value||0);
      updateResumo();
    }
  });
  document.getElementById('cartItemsWrap').addEventListener('click', e=>{
    const rm = e.target.closest('[data-cart-remove]');
    if(rm){ cart.splice(Number(rm.dataset.cartRemove),1); renderCartItems(); }
  });
  document.getElementById('cartPagamento').addEventListener('change', function(){
    document.getElementById('cartTaxaWrap').style.display = this.value==='Cartão' ? '' : 'none';
    updateResumo();
  });
  document.getElementById('cartDesconto').addEventListener('input', updateResumo);
  document.getElementById('cartTaxaPct').addEventListener('input', updateResumo);
  renderCartItems();

  openModal(async ()=>{
    if(cart.length===0){ showToast('Adicione ao menos um produto ao carrinho'); return false; }
    const pagamento = document.getElementById('cartPagamento').value;
    const data = document.getElementById('cartData').value || todayISO();
    const desconto = Number(document.getElementById('cartDesconto').value||0);
    const subtotal = cart.reduce((s,it)=>s+it.quantidade*it.precoUnit,0);
    const taxaPct = Number(document.getElementById('cartTaxaPct').value||0);
    const taxaMaquina = pagamento==='Cartão' ? Math.round((subtotal-desconto)*(taxaPct/100)*100)/100 : 0;
    const total = Math.max(0, subtotal-desconto);
    const saleObj = {formaPagamento:pagamento, desconto, taxaMaquina, subtotal, total, data};
    try{
      const salePayload = Object.assign(saleToDb(saleObj), {user_id: currentUser.id});
      const {data:saleRow, error:e1} = await sb.from('sales').insert(salePayload).select().single();
      if(e1) throw e1;
      const itemsPayload = cart.map(it=>Object.assign(
        saleItemToDb({saleId:saleRow.id, produtoId:it.produtoId, produtoNome:it.produtoNome, marca:it.marca, modelo:it.modelo, cor:it.cor, quantidade:it.quantidade, precoUnit:it.precoUnit, custoUnit:it.custoUnit}),
        {user_id: currentUser.id}
      ));
      const {data:itemRows, error:e2} = await sb.from('sale_items').insert(itemsPayload).select();
      if(e2) throw e2;
      for(const it of cart){
        const p = state.products.find(p=>p.id===it.produtoId);
        const novoEstoque = Number(p.estoque) - it.quantidade;
        const {error:e3} = await sb.from('products').update({estoque:novoEstoque}).eq('id', p.id);
        if(e3) throw e3;
        p.estoque = novoEstoque;
      }
      saleObj.id = saleRow.id;
      state.sales.push(saleObj);
      itemRows.forEach(r=> state.saleItems.push(saleItemFromDb(r)));
    }catch(e){ showToast('Erro ao registrar venda: ' + e.message); return false; }
    renderStock(); renderDashboard();
    showToast('Venda registrada');
    return true;
  });
}
