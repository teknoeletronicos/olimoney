/* ============================================================
   ESTOQUE
   Lista de produtos (com resumo e filtros) e cadastro/edição de produto.
   A tela de venda (PDV) fica em 10b-vendas.js.
   ============================================================ */
"use strict";
document.getElementById('stockSearch').addEventListener('input', renderStock);
document.getElementById('btnNewProduct').addEventListener('click', ()=>openProductModal());

document.getElementById('stockCategory').addEventListener('change', renderStock);
document.getElementById('stockStatus').addEventListener('change', renderStock);

/* Modo de visualização: 'list' (tabela) ou 'cards' — lembrado neste aparelho */
let stockViewMode = 'list';
try{ stockViewMode = localStorage.getItem('olimoney_estoque_modo')==='cards' ? 'cards' : 'list'; }catch(e){}
document.querySelectorAll('[data-stock-view]').forEach(b=>b.addEventListener('click', ()=>{
  stockViewMode = b.dataset.stockView;
  try{ localStorage.setItem('olimoney_estoque_modo', stockViewMode); }catch(e){}
  renderStock();
}));

/* Situação de um produto: 'free' (sem controle), 'zero' (acabou), 'low' (no/abaixo do mínimo) ou 'ok' */
function stockStatusOf(p){
  if(!p.controlaEstoque) return 'free';   // sem controle de quantidade (película, capinha...)
  const q = Number(p.estoque), min = Number(p.estoqueMinimo||0);
  if(q <= 0) return 'zero';
  if(q <= min) return 'low';
  return 'ok';
}

function renderStockKpis(){
  const all = state.products;
  const prods = all.filter(p=>p.controlaEstoque);   // só produtos com controle entram nos totais
  const units = prods.reduce((s,p)=>s+Number(p.estoque||0),0);
  const costValue = prods.reduce((s,p)=>s+Number(p.estoque||0)*Number(p.precoCusto||0),0);
  const saleValue = prods.reduce((s,p)=>s+Number(p.estoque||0)*Number(p.precoVenda||0),0);
  const low = prods.filter(p=>stockStatusOf(p)==='low').length;
  const zero = prods.filter(p=>stockStatusOf(p)==='zero').length;
  document.getElementById('stockKpis').innerHTML = `
    <div class="kpi k-revenue"><div class="kpi-label">Produtos cadastrados</div><div class="kpi-value">${all.length}</div><div class="kpi-note">${units} unidades em estoque${all.length>prods.length ? ` · ${all.length-prods.length} sem controle` : ''}</div></div>
    <div class="kpi k-cost"><div class="kpi-label">Valor em estoque (custo)</div><div class="kpi-value">${fmt(costValue)}</div><div class="kpi-note">Quanto você investiu nas peças e produtos</div></div>
    <div class="kpi k-profit"><div class="kpi-label">Valor em estoque (venda)</div><div class="kpi-value">${fmt(saleValue)}</div><div class="kpi-note">Lucro potencial: ${fmt(saleValue-costValue)}</div></div>
    <div class="kpi k-expense"><div class="kpi-label">Precisam de reposição</div><div class="kpi-value">${low+zero}</div><div class="kpi-note">${zero} sem estoque · ${low} com estoque baixo</div></div>`;
}

function renderStock(){
  renderStockKpis();

  /* categorias do filtro (mantém a escolha atual) */
  const catSel = document.getElementById('stockCategory');
  const currentCat = catSel.value;
  const cats = Array.from(new Set(state.products.map(p=>p.categoria).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
  catSel.innerHTML = '<option value="">Todas</option>' + cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  catSel.value = cats.includes(currentCat) ? currentCat : '';

  const q = (document.getElementById('stockSearch').value||'').trim().toLowerCase();
  const cat = catSel.value;
  const status = document.getElementById('stockStatus').value;

  let list = state.products.slice().sort((a,b)=>a.nome.localeCompare(b.nome));
  if(q) list = list.filter(p=> (p.nome||'').toLowerCase().includes(q)
    || (p.marca||'').toLowerCase().includes(q)
    || (p.modelo||'').toLowerCase().includes(q)
    || (p.codigoBarras||'').toLowerCase().includes(q));
  if(cat) list = list.filter(p=>p.categoria===cat);
  if(status) list = list.filter(p=>stockStatusOf(p)===status);

  const asCards = stockViewMode==='cards';
  document.querySelectorAll('[data-stock-view]').forEach(b=>{
    const on = b.dataset.stockView===stockViewMode;
    b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.getElementById('stockTableWrap').style.display = asCards ? 'none' : '';
  document.getElementById('stockCards').style.display = asCards ? '' : 'none';
  document.getElementById('stockListPanel').style.display = (asCards && list.length) ? 'none' : '';
  document.getElementById('stockEmpty').style.display = list.length===0 ? '' : 'none';
  document.getElementById('stockFoot').textContent = list.length ? `${list.length} de ${state.products.length} produtos` : '';
  if(asCards){
    document.getElementById('stockCards').innerHTML = list.map(stockCardHtml).join('')
      + `<div class="table-foot stock-cards-foot">${list.length} de ${state.products.length} produtos</div>`;
    document.getElementById('stockTableBody').innerHTML = '';
    return;
  }
  document.getElementById('stockCards').innerHTML = '';

  document.getElementById('stockTableBody').innerHTML = list.map(p=>{
    const margin = p.precoVenda>0 ? ((p.precoVenda-p.precoCusto)/p.precoVenda*100) : 0;
    const st = stockStatusOf(p);
    const stPill = st==='zero' ? 'pill-red' : st==='low' ? 'pill-amber' : st==='free' ? 'pill-muted' : 'pill-teal';
    const stText = st==='zero' ? 'Sem estoque' : st==='free' ? 'Sem controle' : `${p.estoque} un.`;
    const marginPill = margin>=40 ? 'pill-teal' : margin>=20 ? 'pill-amber' : 'pill-red';
    const subParts = [p.marca, p.modelo].filter(Boolean).join(' · ');
    return `<tr>
      <td><div class="prod-cell">${p.fotoUrl ? `<img class="prod-thumb" src="${esc(p.fotoUrl)}" alt="" loading="lazy">` : ''}<div>
        <div class="prod-name">${p.cor ? `<span class="color-dot" style="background:${esc(p.cor)}"></span>` : ''}${esc(p.nome)}
        ${p.observacoes ? `<svg title="${esc(p.observacoes)}" viewBox="0 0 24 24" fill="none" stroke="var(--copper-dark)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="obs-ico"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>` : ''}</div>
        ${subParts ? `<div class="subtle">${esc(subParts)}</div>` : ''}
        ${p.codigoBarras ? `<div class="subtle">Cód. ${esc(p.codigoBarras)}</div>` : ''}
      </div></div></td>
      <td>${p.categoria ? `<span class="pill pill-muted">${esc(p.categoria)}</span>` : '—'}</td>
      <td class="right num">${fmt(p.precoCusto)}</td>
      <td class="right num">${fmt(p.precoVenda)}</td>
      <td class="right"><span class="pill ${marginPill}">${margin.toFixed(0)}%</span></td>
      <td class="right"><span class="pill ${stPill}">${stText}</span></td>
      <td class="t-actions">
        <button class="icon-btn" title="Vender este produto" data-sell-prod="${p.id}" ${st==='zero'?'disabled style="opacity:.35;cursor:not-allowed"':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M1 1h4l2.6 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg></button>
        <button class="icon-btn" title="Editar" data-edit-prod="${p.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
        <button class="icon-btn btn-danger" title="Excluir" data-del-prod="${p.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
      </td>
    </tr>`;
  }).join('');
}
/* Card de um produto (modo cards) */
function stockCardHtml(p){
  const margin = p.precoVenda>0 ? ((p.precoVenda-p.precoCusto)/p.precoVenda*100) : 0;
  const st = stockStatusOf(p);
  const stPill = st==='zero' ? 'pill-red' : st==='low' ? 'pill-amber' : st==='free' ? 'pill-muted' : 'pill-teal';
  const stText = st==='zero' ? 'Sem estoque' : st==='free' ? 'Sem controle' : st==='low' ? `Baixo · ${p.estoque} un.` : `${p.estoque} un.`;
  const marginPill = margin>=40 ? 'pill-teal' : margin>=20 ? 'pill-amber' : 'pill-red';
  const subParts = [p.marca, p.modelo].filter(Boolean).join(' · ');
  const ico = (d)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  return `<article class="stock-card st-${st}">
    ${p.fotoUrl ? `<img class="sc-photo" src="${esc(p.fotoUrl)}" alt="" loading="lazy">` : ''}
    <div class="sc-top">
      <span class="pill ${stPill}">${stText}</span>
      ${p.categoria ? `<span class="pill pill-muted">${esc(p.categoria)}</span>` : ''}
    </div>
    <div class="sc-name">${p.cor ? `<span class="color-dot" style="background:${esc(p.cor)}"></span>` : ''}${esc(p.nome)}</div>
    ${subParts ? `<div class="subtle">${esc(subParts)}</div>` : ''}
    ${p.codigoBarras ? `<div class="subtle">Cód. ${esc(p.codigoBarras)}</div>` : ''}
    ${p.observacoes ? `<div class="sc-obs">${esc(p.observacoes)}</div>` : ''}
    <div class="sc-price">
      <div><div class="sc-lbl">Preço</div><div class="sc-val">${fmt(p.precoVenda)}</div></div>
      <div><div class="sc-lbl">Custo</div><div class="sc-cost">${fmt(p.precoCusto)}</div></div>
      <div class="sc-margin"><span class="pill ${marginPill}">${margin.toFixed(0)}%</span><div class="sc-lbl">margem</div></div>
    </div>
    <div class="sc-actions">
      <button class="btn btn-primary sc-sell" data-sell-prod="${p.id}" ${st==='zero'?'disabled':''}>${ico('<circle cx="9" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M1 1h4l2.6 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>')}Vender</button>
      <button class="icon-btn" title="Editar" aria-label="Editar" data-edit-prod="${p.id}">${ico('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>')}</button>
      <button class="icon-btn btn-danger" title="Excluir" aria-label="Excluir" data-del-prod="${p.id}">${ico('<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/>')}</button>
    </div>
  </article>`;
}

async function onStockAction(e){
  const ed = e.target.closest('[data-edit-prod]');
  const del = e.target.closest('[data-del-prod]');
  const sell = e.target.closest('[data-sell-prod]');
  if(sell && !sell.disabled) openCartModal(sell.dataset.sellProd);
  if(ed) openProductModal(state.products.find(p=>p.id===ed.dataset.editProd));
  if(del){
    if(confirm('Excluir este produto?')){
      const id = del.dataset.delProd;
      try{
        const {error} = await sb.from('products').delete().eq('id', id);
        if(error) throw error;
        const gone = state.products.find(p=>p.id===id);
        if(gone && gone.fotoPath){ try{ await sb.storage.from(MEDIA_BUCKET).remove([gone.fotoPath]); }catch(e){} }
        state.products = state.products.filter(p=>p.id!==id);
        renderStock(); renderDashboard(); showToast('Produto excluído');
      }catch(err){ showToast('Erro ao excluir: ' + err.message); }
    }
  }
}
document.getElementById('stockTableBody').addEventListener('click', onStockAction);
document.getElementById('stockCards').addEventListener('click', onStockAction);

function categoryOptionsHtml(){
  const defaults = ['Peças','Acessórios','Celulares','Notebooks','Manutenção','Outros'];
  const fromProducts = state.products.map(p=>p.categoria).filter(Boolean);
  const all = Array.from(new Set([...defaults, ...fromProducts]));
  return all.map(c=>`<option value="${esc(c)}"></option>`).join('');
}

function openProductModal(product){
  const editing = !!product;
  product = product || {id:null, nome:'', categoria:'', marca:'', modelo:'', cor:'', codigoBarras:'', precoCusto:0, precoVenda:0, estoque:0, estoqueMinimo:0, observacoes:'', controlaEstoque:true};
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
      <div class="field"><label>Código de barras (opcional)</label><div class="input-with-btn"><input id="f_barcode" value="${esc(product.codigoBarras||'')}" placeholder="Escaneie ou digite"><button type="button" class="btn btn-sm" data-scan="f_barcode">Câmera</button></div></div>
      <div class="field full"><label>Foto do produto <span class="opt">(opcional)</span></label>
        <div class="photo-field">
          <div id="f_fotoPrev">${product.fotoUrl ? `<img src="${esc(product.fotoUrl)}" alt="">` : '<div class="photo-ph">Sem foto</div>'}</div>
          <div class="acc-photo-btns">
            <button type="button" class="btn btn-sm" id="f_fotoPick">${product.fotoUrl ? 'Trocar foto' : 'Tirar ou escolher foto'}</button>
            <button type="button" class="btn btn-sm" id="f_fotoLink">Usar link</button>
            <button type="button" class="btn btn-sm" id="f_fotoDel" ${product.fotoUrl ? '' : 'hidden'}>Remover</button>
            <input type="file" id="f_fotoFile" accept="image/*" hidden>
          </div>
        </div>
        <div class="photo-link" id="f_fotoLinkRow" hidden>
          <input id="f_fotoUrl" type="url" inputmode="url" placeholder="Cole o link da imagem (https://...)" autocomplete="off">
          <button type="button" class="btn btn-sm btn-primary" id="f_fotoUrlOk">Usar esta imagem</button>
        </div>
        <div class="subtle" id="f_fotoHint" style="font-size:12px;margin-top:4px;" hidden>Use o link direto da imagem (clique com o botão direito na foto e escolha "Copiar endereço da imagem"). Se o site de origem tirar a foto do ar, ela some daqui também.</div>
      </div>
      <div class="field"><label>Preço de custo (R$)</label><input id="f_pcusto" type="number" step="0.01" min="0" value="${product.precoCusto}"></div>
      <div class="field"><label>Preço de venda (R$)</label><input id="f_pvenda" type="number" step="0.01" min="0" value="${product.precoVenda}"></div>
      <div class="field full">
        <label class="checkbox-row" style="text-transform:none; cursor:pointer;">
          <input type="checkbox" id="f_controla" ${product.controlaEstoque ? 'checked' : ''}>
          <span><b>Controlar quantidade em estoque</b><br><span class="subtle">Desmarque para películas, capinhas e itens de muita variedade: o produto só existe para registrar a venda, sem quantidade.</span></span>
        </label>
      </div>
      <div class="field" data-stock-field><label>Estoque atual</label><input id="f_estoque" type="number" step="1" min="0" value="${product.estoque}"></div>
      <div class="field" data-stock-field><label>Estoque mínimo</label><input id="f_estmin" type="number" step="1" min="0" value="${product.estoqueMinimo}"></div>
      <div class="field full">
        <label>Comentários / condições de venda</label>
        <textarea id="f_obs" rows="3" placeholder="Ex: Aceito cartão de crédito em até 6x sem juros. No Pix/dinheiro, R$ 950. Recursos: 128GB, tela AMOLED...">${esc(product.observacoes||'')}</textarea>
      </div>
    </div>`;
  /* foto do produto: só vai para o Storage ao clicar em Salvar. undefined = não mexeu; null = remover; Blob = nova foto; {url} = foto por link */
  let pendingFoto;
  const prev = document.getElementById('f_fotoPrev'), delBtn = document.getElementById('f_fotoDel'), pickBtn = document.getElementById('f_fotoPick');
  pickBtn.addEventListener('click', ()=> document.getElementById('f_fotoFile').click());
  document.getElementById('f_fotoFile').addEventListener('change', async ev=>{
    const f = ev.target.files && ev.target.files[0]; if(!f) return;
    if(!f.type.startsWith('image/')){ showToast('Envie apenas fotos'); return; }
    pendingFoto = await resizeImage(f, 900, 0.8);
    prev.innerHTML = `<img src="${URL.createObjectURL(pendingFoto)}" alt="">`;
    delBtn.hidden = false; pickBtn.textContent = 'Trocar foto';
  });
  const linkRow = document.getElementById('f_fotoLinkRow'), linkHint = document.getElementById('f_fotoHint');
  document.getElementById('f_fotoLink').addEventListener('click', ()=>{
    linkRow.hidden = !linkRow.hidden; linkHint.hidden = linkRow.hidden;
    if(!linkRow.hidden) document.getElementById('f_fotoUrl').focus();
  });
  document.getElementById('f_fotoUrlOk').addEventListener('click', async ()=>{
    let url = document.getElementById('f_fotoUrl').value.trim();
    if(/^http:\/\//i.test(url)) url = 'https://' + url.slice(7);    // o sistema é https: links http não carregam
    if(!/^https:\/\/[^\s]+$/i.test(url)){ showToast('Cole um link que comece com https://'); return; }
    const okBtn = document.getElementById('f_fotoUrlOk'); okBtn.disabled = true; okBtn.textContent = 'Verificando...';
    const ok = await new Promise(res=>{ const im = new Image(); const t = setTimeout(()=>res(false), 8000);
      im.onload = ()=>{ clearTimeout(t); res(true); }; im.onerror = ()=>{ clearTimeout(t); res(false); }; im.src = url; });
    okBtn.disabled = false; okBtn.textContent = 'Usar esta imagem';
    if(!ok){ showToast('Não consegui abrir essa imagem. Use o link direto da foto (que termina em .jpg, .png ou .webp).'); return; }
    pendingFoto = {url};
    prev.innerHTML = `<img src="${esc(url)}" alt="">`;
    delBtn.hidden = false; pickBtn.textContent = 'Trocar foto'; linkRow.hidden = true; linkHint.hidden = true;
  });
  delBtn.addEventListener('click', ()=>{
    pendingFoto = null; prev.innerHTML = '<div class="photo-ph">Sem foto</div>'; delBtn.hidden = true; pickBtn.textContent = 'Tirar ou escolher foto';
  });
  /* mostra/esconde os campos de quantidade conforme a caixa "Controlar quantidade" */
  const controlaEl = document.getElementById('f_controla');
  const syncStockFields = ()=> document.querySelectorAll('[data-stock-field]').forEach(el=> el.style.display = controlaEl.checked ? '' : 'none');
  controlaEl.addEventListener('change', syncStockFields); syncStockFields();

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
    product.controlaEstoque = controlaEl.checked;
    if(product.controlaEstoque){
      product.estoque = Number(document.getElementById('f_estoque').value||0);
      product.estoqueMinimo = Number(document.getElementById('f_estmin').value||0);
    } else { product.estoque = 0; product.estoqueMinimo = 0; }   // sem controle: zera para não confundir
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
      if(pendingFoto !== undefined) await saveProductPhoto(product, pendingFoto);
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderStock(); renderDashboard();
    showToast(editing ? 'Produto atualizado' : 'Produto cadastrado');
    return true;
  });
}

/* envia (ou remove) a foto do produto; o arquivo antigo sai do Storage. Se o banco ainda não tem as colunas, o produto já foi salvo: só avisa. */
async function saveProductPhoto(product, blob){
  const oldPath = product.fotoPath || '';
  let fields = {foto_url:null, foto_path:null}, newPath = '';
  if(blob && blob.url){                       // foto por link: nada vai para o Storage
    fields = {foto_url: blob.url, foto_path: null};
  } else if(blob){
    newPath = `${currentUser.id}/products/${product.id}/${Date.now()}.jpg`;
    const {error:upErr} = await sb.storage.from(MEDIA_BUCKET).upload(newPath, blob, {contentType:'image/jpeg'});
    if(upErr) throw upErr;
    fields = {foto_url: sb.storage.from(MEDIA_BUCKET).getPublicUrl(newPath).data.publicUrl, foto_path:newPath};
  }
  const {error} = await sb.from('products').update(fields).eq('id', product.id);
  if(error){
    if(newPath){ try{ await sb.storage.from(MEDIA_BUCKET).remove([newPath]); }catch(e){} }
    showToast(/foto_|schema cache|column/i.test(error.message||'') ? 'Produto salvo, mas falta uma coluna no Supabase para a foto: rode o migracoes.sql' : 'Produto salvo, mas a foto falhou: ' + error.message);
    return;
  }
  product.fotoUrl = fields.foto_url || ''; product.fotoPath = fields.foto_path || '';
  if(oldPath && oldPath !== newPath){ try{ await sb.storage.from(MEDIA_BUCKET).remove([oldPath]); }catch(e){} }
}
