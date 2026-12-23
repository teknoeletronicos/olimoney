/* ============================================================
   VENDAS (PDV — ponto de venda)
   Tela de venda rápida: busca/leitor de código de barras à esquerda,
   carrinho e pagamento à direita. Fluxo pensado para poucos cliques:

     1) Digitar ou bipar o produto  -> Enter adiciona (ou clique no cartão)
     2) Escolher a forma de pagamento (Dinheiro / Pix / Cartão / Outro)
     3) Finalizar venda

   Ao finalizar: grava em `sales` + `sale_items` e baixa o estoque.
   ============================================================ */
"use strict";
document.getElementById('btnNewSale').addEventListener('click', ()=>openCartModal());


function openCartModal(preselectProductId){
  if(state.products.length===0){ showToast('Cadastre um produto antes de registrar vendas'); return; }

  const cart = [];            // itens da venda atual
  let payment = 'Dinheiro';   // forma de pagamento escolhida
  let card = null;            // caixa do cartão (taxa da maquininha)
  let pix = null;             // caixa do QR Code (só aparece em Pix)
  let fiado = null;           // campos do fiado (entrada, data de pagamento)
  let split = null;           // pagamento dividido (dinheiro + Pix + cartão...)

  /* ---------- layout do PDV ---------- */
  document.querySelector('#modalBackdrop .modal').classList.add('modal-wide');
  document.getElementById('modalTitle').textContent = 'Nova venda';
  document.getElementById('modalBody').innerHTML = `
    <div class="pdv">
      <div class="pdv-left">
        <div class="pdv-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
          <input id="pdvSearch" type="text" autocomplete="off" placeholder="Buscar produto ou bipar código de barras (Enter adiciona)">
          <button type="button" class="scan-btn" data-scan="pdvSearch" title="Ler código pela câmera" aria-label="Ler código pela câmera"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M20 7V5a1 1 0 0 0-1-1h-2M4 17v2a1 1 0 0 0 1 1h2M20 17v2a1 1 0 0 1-1 1h-2M7 8v8M10 8v8M13 8v8M17 8v8"/></svg></button>
        </div>
        <div class="pdv-grid" id="pdvGrid"></div>
      </div>

      <div class="pdv-right">
        <div class="pdv-cart-head">Carrinho <span id="pdvCount" class="pill pill-muted">0</span></div>
        <div class="pdv-cart" id="pdvCart"></div>

        <div class="pdv-pay">
          <div class="seg" id="pdvPayment">
            <button type="button" data-pay="Dinheiro" class="active">Dinheiro</button>
            <button type="button" data-pay="Pix">Pix</button>
            <button type="button" data-pay="Cartão">Cartão</button>
            <button type="button" data-pay="Dividido">Dividir</button>
            <button type="button" data-pay="Fiado">Fiado</button>
            <button type="button" data-pay="Outro">Outro</button>
          </div>
          <div id="pdvSplitHost" style="display:none;"></div>
          <div id="pdvFiadoHost" style="display:none;"></div>
          <div id="pdvPixHost" style="display:none;"></div>
          <div id="pdvCardHost" style="display:none;"></div>
          <div class="pdv-fields">
            <div class="field"><label for="pdvDesconto">Desconto (R$)</label><input id="pdvDesconto" type="number" min="0" step="0.01" value="0"></div>
            <div class="field" id="pdvRecebidoWrap"><label for="pdvRecebido">Valor recebido (R$)</label><input id="pdvRecebido" type="number" min="0" step="0.01" placeholder="Opcional"></div>
            <div class="field"><label for="pdvData">Data da venda</label><input id="pdvData" type="date" value="${todayISO()}"></div>
          </div>
        </div>

        <div class="pdv-total" id="pdvTotal"></div>
      </div>
    </div>`;

  /* ---------- catálogo (lado esquerdo) ---------- */
  const searchEl = document.getElementById('pdvSearch');

  function matchesOf(query){
    const q = query.trim().toLowerCase();
    let list = state.products.slice();
    if(q) list = list.filter(p=> (p.nome||'').toLowerCase().includes(q) || (p.marca||'').toLowerCase().includes(q)
      || (p.modelo||'').toLowerCase().includes(q) || (p.cor||'').toLowerCase().includes(q)
      || (p.categoria||'').toLowerCase().includes(q) || (p.codigoBarras||'').toLowerCase().includes(q));
    /* produtos com estoque primeiro, depois alfabético */
    list.sort((a,b)=> (availableOf(b)>0) - (availableOf(a)>0) || a.nome.localeCompare(b.nome));
    return list;
  }

  /* quantas unidades ainda podem ser vendidas (Infinity = produto sem controle de quantidade) */
  function availableOf(p){ return p.controlaEstoque ? Number(p.estoque) - qtyInCart(p.id) : Infinity; }
  function qtyInCart(id){ const it = cart.find(i=>i.produtoId===id); return it ? it.quantidade : 0; }

  function renderGrid(){
    const list = matchesOf(searchEl.value).slice(0,24);
    const grid = document.getElementById('pdvGrid');
    if(list.length===0){ grid.innerHTML = `<div class="empty" style="grid-column:1/-1;"><div class="empty-title">Nenhum produto encontrado</div><div>Tente outro nome ou código.</div></div>`; return; }
    grid.innerHTML = list.map(p=>{
      const left = availableOf(p);
      const detalhes = [p.marca, p.modelo, p.cor].filter(Boolean).join(' · ');
      return `<button type="button" class="pdv-card ${left<=0?'is-out':''}" data-add="${p.id}" ${left<=0?'disabled':''}>
        <div class="pdv-card-name">${esc(p.nome)}</div>
        <div class="subtle">${esc(detalhes || p.categoria || ' ')}</div>
        <div class="pdv-card-foot"><b class="num">${fmt(p.precoVenda)}</b><span class="${left<=0?'stock-low':'subtle'}">${left<=0?'Sem estoque':(p.controlaEstoque ? left+' un.' : '')}</span></div>
      </button>`;
    }).join('');
  }

  /* adiciona 1 unidade (respeitando o estoque) */
  function addToCart(p){
    if(availableOf(p) < 1){ showToast('Sem estoque suficiente de ' + p.nome); return; }
    const existing = cart.find(it=>it.produtoId===p.id);
    if(existing) existing.quantidade += 1;
    else cart.push({produtoId:p.id, produtoNome:p.nome, marca:p.marca, modelo:p.modelo, cor:p.cor,
      quantidade:1, precoUnit:p.precoVenda, custoUnit:p.precoCusto,
      controla:p.controlaEstoque, estoqueMax:p.controlaEstoque ? Number(p.estoque) : Infinity});
    renderCart(); renderGrid();
  }

  searchEl.addEventListener('input', renderGrid);
  searchEl.addEventListener('keydown', e=>{
    if(e.key!=='Enter') return;
    e.preventDefault();
    const q = searchEl.value.trim();
    if(!q) return;
    /* leitor de código de barras: código exato tem prioridade */
    const exact = state.products.find(p=>p.codigoBarras && p.codigoBarras.toLowerCase()===q.toLowerCase());
    const target = exact || matchesOf(q).find(p=>availableOf(p)>0);
    if(!target){ showToast('Nenhum produto disponível para "' + q + '"'); return; }
    addToCart(target);
    searchEl.value = ''; renderGrid();
  });
  document.getElementById('pdvGrid').addEventListener('click', e=>{
    const btn = e.target.closest('[data-add]');
    if(btn) addToCart(state.products.find(p=>p.id===btn.dataset.add));
  });

  /* ---------- carrinho (lado direito) ---------- */
  function baseValue(){
    const subtotal = cart.reduce((s,it)=>s+it.quantidade*it.precoUnit,0);
    return Math.max(0, subtotal - Math.min(subtotal, Number(document.getElementById('pdvDesconto').value||0)));
  }
  function totals(){
    const subtotal = cart.reduce((s,it)=>s+it.quantidade*it.precoUnit,0);
    const desconto = Math.min(subtotal, Number(document.getElementById('pdvDesconto').value||0));
    const base = Math.max(0, subtotal-desconto);
    let total = base, taxaPct = 0, taxaMaquina = 0, repassada = false;
    if(payment==='Cartão' && card){          // cartão: a taxa pode ficar com você ou ser repassada ao cliente
      const c = card.calc(); total = c.clientTotal; taxaPct = c.fee*100; taxaMaquina = c.feeAmount; repassada = c.quemPaga==='cliente';
    }
    if(payment==='Dividido' && split){ taxaMaquina = split.taxa(); }
    return {subtotal, desconto, base, total, taxaPct, taxaMaquina, repassada};
  }

  function renderCart(){
    document.getElementById('pdvCount').textContent = cart.reduce((s,it)=>s+it.quantidade,0);
    const el = document.getElementById('pdvCart');
    if(cart.length===0){
      el.innerHTML = `<div class="empty" style="padding:22px 8px;"><div class="empty-title">Carrinho vazio</div><div>Clique em um produto ou bipe o código para começar.</div></div>`;
    } else {
      el.innerHTML = cart.map((it,idx)=>`
        <div class="pdv-line">
          <div class="pdv-line-info">
            <div class="pdv-line-name">${esc(it.produtoNome)}</div>
            <div class="pdv-line-price">
              <input type="number" min="0" step="0.01" value="${it.precoUnit}" data-price="${idx}" title="Preço unitário (pode editar)">
              <span class="subtle">cada</span>
            </div>
          </div>
          <div class="stepper">
            <button type="button" data-dec="${idx}" aria-label="Diminuir">−</button>
            <span class="num">${it.quantidade}</span>
            <button type="button" data-inc="${idx}" aria-label="Aumentar">+</button>
          </div>
          <div class="pdv-line-sub num">${fmt(it.quantidade*it.precoUnit)}</div>
          <button type="button" class="icon-btn btn-danger" data-rm="${idx}" title="Remover"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
        </div>`).join('');
    }
    updateTotals();
  }

  function updateTotals(){
    const t = totals();
    const recebido = Number(document.getElementById('pdvRecebido').value||0);
    let troco = '';
    if(payment==='Dinheiro' && recebido>0){
      const diff = recebido - t.total;
      troco = diff>=0 ? `<div class="pdv-row"><span>Troco</span><b class="num pdv-ok">${fmt(diff)}</b></div>`
                      : `<div class="pdv-row"><span>Falta receber</span><b class="num stock-low">${fmt(-diff)}</b></div>`;
    }
    document.getElementById('pdvTotal').innerHTML = `
      <div class="pdv-row"><span>Subtotal</span><b class="num">${fmt(t.subtotal)}</b></div>
      ${t.desconto>0 ? `<div class="pdv-row"><span>Desconto</span><b class="num">− ${fmt(t.desconto)}</b></div>` : ''}
      ${payment==='Cartão' ? `<div class="pdv-row"><span>Taxa da máquina (${(t.taxaPct||0).toFixed(2).replace('.',',')}%) — ${t.repassada ? 'paga pelo cliente (já somada ao total)' : 'descontada do seu lucro'}</span><b class="num">${fmt(t.taxaMaquina)}</b></div>` : ''}
      ${troco}
      <div class="pdv-grand"><span>Total</span><b class="num">${fmt(t.total)}</b></div>`;
    document.getElementById('modalSave').textContent = cart.length ? `Finalizar venda · ${fmt(t.total)}` : 'Finalizar venda';
    if(pix && payment==='Pix') pix.refresh();
    if(card && payment==='Cartão') card.refresh();
    if(fiado && payment==='Fiado') fiado.refresh();
    if(split && payment==='Dividido') split.refresh();
  }

  document.getElementById('pdvCart').addEventListener('click', e=>{
    const inc = e.target.closest('[data-inc]'), dec = e.target.closest('[data-dec]'), rm = e.target.closest('[data-rm]');
    if(inc){ const it = cart[inc.dataset.inc];
      if(it.quantidade+1 > it.estoqueMax){ showToast('Estoque máximo: '+it.estoqueMax); return; }
      it.quantidade++; }
    if(dec){ const it = cart[dec.dataset.dec]; it.quantidade--; if(it.quantidade<=0) cart.splice(Number(dec.dataset.dec),1); }
    if(rm){ cart.splice(Number(rm.dataset.rm),1); }
    if(inc||dec||rm){ renderCart(); renderGrid(); }
  });
  document.getElementById('pdvCart').addEventListener('input', e=>{
    if(e.target.dataset.price!=null){ cart[e.target.dataset.price].precoUnit = Number(e.target.value||0); updateTotals();
      /* atualiza só o subtotal da linha, sem recriar o input (não perde o foco) */
      const line = e.target.closest('.pdv-line'); const it = cart[e.target.dataset.price];
      line.querySelector('.pdv-line-sub').textContent = fmt(it.quantidade*it.precoUnit); }
  });

  /* ---------- pagamento ---------- */
  function setPayment(p){
    payment = p;
    document.querySelectorAll('#pdvPayment [data-pay]').forEach(b=>b.classList.toggle('active', b.dataset.pay===p));
    const cardHost = document.getElementById('pdvCardHost');
    cardHost.style.display = p==='Cartão' ? '' : 'none';
    if(p==='Cartão' && !card) card = cardBox(cardHost, ()=>baseValue(), ()=>updateTotals());
    document.getElementById('pdvRecebidoWrap').style.display = p==='Dinheiro' ? '' : 'none';
    const spHost = document.getElementById('pdvSplitHost');
    spHost.style.display = p==='Dividido' ? '' : 'none';
    if(p==='Dividido' && !split) split = splitBox(spHost, {getTotal:()=>totals().total, fee:true, onChange:()=>updateTotals()});
    const fiHost = document.getElementById('pdvFiadoHost');
    fiHost.style.display = p==='Fiado' ? '' : 'none';
    if(p==='Fiado' && !fiado) fiado = fiadoBox(fiHost, {getTotal:()=>totals().total, askClient:true});
    const pixHost = document.getElementById('pdvPixHost');
    pixHost.style.display = p==='Pix' ? '' : 'none';
    if(p==='Pix' && !pix) pix = pixBox(pixHost, ()=>totals().total);
    if(p==='Pix') setTimeout(()=>pixHost.scrollIntoView({behavior:'smooth', block:'center'}), 80);   // no celular: mostra o QR sem precisar rolar
    updateTotals();
  }
  document.getElementById('pdvPayment').addEventListener('click', e=>{
    const b = e.target.closest('[data-pay]'); if(b) setPayment(b.dataset.pay);
  });
  ['pdvDesconto','pdvRecebido'].forEach(id=>document.getElementById(id).addEventListener('input', updateTotals));

  /* ---------- início ---------- */
  renderGrid(); renderCart();
  if(preselectProductId){ const p = state.products.find(x=>x.id===preselectProductId); if(p) addToCart(p); }
  setTimeout(()=>searchEl.focus(), 50);

  /* ---------- finalizar venda ---------- */
  /* rascunho: se a página atualizar, devolve o carrinho e a forma de pagamento */
  if(typeof registrarRascunhoExtra==='function') registrarRascunhoExtra(
    ()=>({cart:cart.map(i=>({id:i.produtoId, q:i.quantidade, p:i.precoUnit})), payment}),
    x=>{
      cart.length = 0;
      (x.cart||[]).forEach(i=>{
        const p = state.products.find(pp=>pp.id===i.id); if(!p) return;
        const max = p.controlaEstoque ? Number(p.estoque) : Infinity;
        cart.push({produtoId:p.id, produtoNome:p.nome, marca:p.marca, modelo:p.modelo, cor:p.cor,
          quantidade:Math.max(1, Math.min(i.q, max)), precoUnit:i.p, custoUnit:p.precoCusto, controla:p.controlaEstoque, estoqueMax:max});
      });
      renderCart(); renderGrid();
      if(x.payment) setPayment(x.payment);
    });
  openModal(async ()=>{
    if(cart.length===0){ showToast('Adicione ao menos um produto'); return false; }
    const t = totals();
    const data = document.getElementById('pdvData').value || todayISO();
    let fi = null;
    if(payment==='Fiado'){ fi = fiado.read(); if(fi.erro){ showToast(fi.erro); return false; } }
    let formaFinal = payment;
    if(payment==='Dividido'){ const sp = split.read(); if(sp.erro){ showToast(sp.erro); return false; } formaFinal = sp.forma; }
    const saleObj = {formaPagamento:formaFinal, desconto:t.desconto, taxaMaquina:t.taxaMaquina, subtotal:t.subtotal, total:t.total, data};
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
      for(const it of cart){                       // baixa no estoque (só produtos com controle)
        if(!it.controla) continue;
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
    if(fi){
      const desc = cart.map(i=>`${i.quantidade}x ${i.produtoNome}`).join(', ');
      await fiadoCriarSeguro({origem:'venda', origemId:saleObj.id, cliente:fi.nome, telefone:fi.tel, descricao:desc, total:t.total, entrada:fi.entrada, formaEntrada:fi.formaEntrada, vencimento:fi.vencimento, data});
    }
    renderStock(); renderDashboard(); if(typeof renderAlerts==='function') renderAlerts();
    showToast('Venda registrada · ' + fmt(t.total));
    return true;
  });
}
