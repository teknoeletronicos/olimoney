/* ============================================================
   FOTOS E VÍDEOS DA ORDEM
   Upload para o Storage (bucket order-media), galeria, câmera e exclusão.
   ============================================================ */
"use strict";
const MEDIA_BUCKET = 'order-media';
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function resizeImage(file, maxDim=1600, quality=0.82){
  return new Promise((resolve)=>{
    const reader = new FileReader();
    reader.onload = e=>{
      const img = new Image();
      img.onload = ()=>{
        let {width, height} = img;
        if(width>maxDim || height>maxDim){
          if(width>=height){ height = Math.round(height*(maxDim/width)); width = maxDim; }
          else { width = Math.round(width*(maxDim/height)); height = maxDim; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob(blob=> resolve(blob || file), 'image/jpeg', quality);
      };
      img.onerror = ()=> resolve(file);
      img.src = e.target.result;
    };
    reader.onerror = ()=> resolve(file);
    reader.readAsDataURL(file);
  });
}

async function uploadMediaFile(order, file, etapa){
  const isVideo = file.type.startsWith('video/');
  if(isVideo && file.size > MAX_VIDEO_BYTES){
    showToast('Vídeo muito grande (máx. 25MB) — grave um clipe mais curto');
    return;
  }
  showToast('Enviando...');
  let blobToUpload = file;
  let ext = 'jpg';
  if(!isVideo){
    blobToUpload = await resizeImage(file);
  } else {
    ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
  }
  const path = `${currentUser.id}/${order.id}/${Date.now()}-${Math.random().toString(36).slice(2,7)}.${ext}`;
  try{
    const {error: upErr} = await sb.storage.from(MEDIA_BUCKET).upload(path, blobToUpload, {
      contentType: isVideo ? file.type : 'image/jpeg'
    });
    if(upErr) throw upErr;
    const {data:pub} = sb.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    const payload = {order_id: order.id, user_id: currentUser.id, tipo: isVideo?'video':'foto', etapa, path, url: pub.publicUrl};
    const {data, error} = await sb.from('order_media').insert(payload).select().single();
    if(error) throw error;
    state.orderMedia.unshift(orderMediaFromDb(data));
    renderMediaGrid(order.id);
    showToast('Mídia adicionada');
  }catch(e){ showToast('Erro ao enviar: ' + e.message); }
}

async function deleteMedia(media){
  if(!confirm('Excluir esta foto/vídeo?')) return;
  try{
    await sb.storage.from(MEDIA_BUCKET).remove([media.path]);
    const {error} = await sb.from('order_media').delete().eq('id', media.id);
    if(error) throw error;
    state.orderMedia = state.orderMedia.filter(m=>m.id!==media.id);
    renderMediaGrid(media.orderId);
    showToast('Excluído');
  }catch(e){ showToast('Erro ao excluir: ' + e.message); }
}

function renderMediaGrid(orderId){
  const wrap = document.getElementById('mediaGrid');
  if(!wrap) return;
  const items = state.orderMedia.filter(m=>m.orderId===orderId);
  const etapaLabel = {entrada:'Entrada', durante:'Durante', entrega:'Entrega'};
  if(items.length===0){
    wrap.innerHTML = `<div class="empty" style="padding:20px 4px;"><div class="empty-title">Nenhuma foto ou vídeo ainda</div><div>Use os botões acima para adicionar.</div></div>`;
    return;
  }
  wrap.innerHTML = `<div class="media-grid">` + items.map(m=>`
    <a class="media-item" href="${m.url}" target="_blank" rel="noopener">
      ${m.tipo==='video' ? `<video src="${m.url}" muted></video><span class="media-play">▶</span>` : `<img src="${m.url}" loading="lazy">`}
      <span class="media-tag">${etapaLabel[m.etapa]||''}</span>
      <button class="icon-btn media-del" data-del-media="${m.id}" title="Excluir" onclick="event.preventDefault()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
    </a>`).join('') + `</div>`;
}
document.getElementById('modalBody').addEventListener('click', e=>{
  const del = e.target.closest('[data-del-media]');
  if(del){
    const m = state.orderMedia.find(x=>x.id===del.dataset.delMedia);
    if(m) deleteMedia(m);
  }
});

function openMediaModal(order){
  if(!order) return;
  document.getElementById('modalTitle').textContent = `Fotos e Vídeos — ${order.cliente}`;
  document.getElementById('modalBody').innerHTML = `
    <div class="field full" style="margin-bottom:12px;">
      <label>Etapa</label>
      <select id="mediaEtapa">
        <option value="entrada">Entrada do aparelho</option>
        <option value="durante" selected>Durante o reparo</option>
        <option value="entrega">Entrega / finalizado</option>
      </select>
    </div>
    <div style="display:flex; gap:8px; margin-bottom:18px; flex-wrap:wrap;">
      <label class="btn btn-primary upload-label" style="flex:1;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        Câmera
        <input type="file" id="mediaCameraInput" accept="image/*,video/*" capture="environment" style="display:none;">
      </label>
      <label class="btn upload-label" style="flex:1;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
        Galeria
        <input type="file" id="mediaGalleryInput" accept="image/*,video/*" multiple style="display:none;">
      </label>
    </div>
    <div id="mediaGrid"></div>`;
  renderMediaGrid(order.id);
  const handleFiles = files=>{
    const etapa = document.getElementById('mediaEtapa').value;
    Array.from(files).forEach(f=> uploadMediaFile(order, f, etapa));
  };
  document.getElementById('mediaCameraInput').addEventListener('change', e=>{ handleFiles(e.target.files); e.target.value=''; });
  document.getElementById('mediaGalleryInput').addEventListener('change', e=>{ handleFiles(e.target.files); e.target.value=''; });
  document.getElementById('modalSave').textContent = 'Concluído';
  openModal(()=> true);
}

function openOrderModal(orderOrPrefill, forceNew){
  const editing = !!orderOrPrefill && !forceNew;
  const defaults = {id:null, cliente:'', telefone:'', cpf:'', rua:'', numero:'', bairro:'', senhaAparelho:'',
    aparelho:'', defeito:'', valorServico:0, custoPecas:0,
    status:'Aberta', dataAbertura:todayISO(), pago:false, dataPagamento:'', observacoes:'',
    garantiaDias:90, garantiaAte:'', retornouGarantia:false, dataRetornoGarantia:'', checklist:{}};
  const order = editing ? orderOrPrefill : Object.assign({}, defaults, orderOrPrefill||{});
  let checklistState = {};
  CHECKLIST_ITEMS.forEach(it=> checklistState[it.key] = (order.checklist && order.checklist[it.key]) || 'nt');
  document.getElementById('modalTitle').textContent = editing ? 'Editar Ordem de Serviço' : 'Nova Ordem de Serviço';
  document.getElementById('modalBody').innerHTML = `
    <div class="form-grid">
      <div class="form-section-title" style="border-top:none; padding-top:0; margin-top:0;">Cliente</div>
      <div class="field full"><label>Nome do cliente</label><input id="f_cliente" value="${esc(order.cliente)}" placeholder="Nome do cliente"></div>
      <div class="field"><label>Telefone</label><input id="f_telefone" value="${esc(order.telefone)}" placeholder="(00) 00000-0000"></div>
      <div class="field"><label>CPF</label><input id="f_cpf" value="${esc(order.cpf||'')}" placeholder="000.000.000-00"></div>
      <div class="field"><label>Rua</label><input id="f_rua" value="${esc(order.rua||'')}" placeholder="Nome da rua"></div>
      <div class="field"><label>Número</label><input id="f_numero" value="${esc(order.numero||'')}" placeholder="Nº"></div>
      <div class="field full"><label>Bairro</label><input id="f_bairro" value="${esc(order.bairro||'')}" placeholder="Bairro"></div>

      <div class="form-section-title">Aparelho e serviço</div>
      <div class="field"><label>Aparelho / Modelo</label><input id="f_aparelho" value="${esc(order.aparelho)}" placeholder="Ex: iPhone 12"></div>
      <div class="field"><label>Senha do aparelho</label><input id="f_senha" value="${esc(order.senhaAparelho||'')}" placeholder="PIN / padrão (uso interno)"></div>
      <div class="field full"><label>Defeito relatado</label><textarea id="f_defeito" rows="2" placeholder="Descreva o problema...">${esc(order.defeito)}</textarea></div>

      <div class="form-section-title">Checklist de diagnóstico (teste na entrada)</div>
      <div class="field full" style="margin:0 0 4px 0;">
        <div class="subtle">Toque para marcar OK, Falha ou Não testado em cada item. Isso vai junto na impressão.</div>
      </div>
      <div class="field full" id="checklistWrap" style="margin-top:6px;"></div>

      <div class="field"><label>Valor do serviço (R$)</label><input id="f_valor" type="number" step="0.01" min="0" value="${order.valorServico}"></div>
      <div class="field"><label>Custo de peças (R$)</label><input id="f_custo" type="number" step="0.01" min="0" value="${order.custoPecas}"></div>
      <div class="field"><label>Status</label>
        <select id="f_status">
          ${['Aberta','Em Andamento','Aguardando Peça','Finalizada','Entregue','Cancelada'].map(s=>`<option ${order.status===s?'selected':''}>${s}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Data de abertura</label><input id="f_dataAbertura" type="date" value="${order.dataAbertura||todayISO()}"></div>
      <div class="field full">
        <label>Pagamento</label>
        <div class="checkbox-row">
          <input type="checkbox" id="f_pago" ${order.pago?'checked':''}>
          <label for="f_pago" style="text-transform:none; font-size:13px; color:var(--ink); font-weight:500;">Pago / recebido</label>
        </div>
      </div>
      <div class="field" id="wrap_dataPagamento" style="${order.pago?'':'display:none;'}"><label>Data do pagamento</label><input id="f_dataPagamento" type="date" value="${order.dataPagamento||todayISO()}"></div>
      <div class="field full"><label>Observações / serviço realizado</label><textarea id="f_obs" rows="2">${esc(order.observacoes||'')}</textarea></div>

      <div class="form-section-title">Garantia</div>
      <div class="field"><label>Prazo de garantia (dias)</label><input id="f_garantiaDias" type="number" min="0" step="1" value="${order.garantiaDias!=null?order.garantiaDias:90}"></div>
      <div class="field"><label>Válida até</label><input id="f_garantiaAte" type="date" value="${order.garantiaAte||''}" title="Deixe em branco para calcular automaticamente ao salvar como pago"></div>
      <div class="field full">
        <div class="checkbox-row">
          <input type="checkbox" id="f_retornouGarantia" ${order.retornouGarantia?'checked':''}>
          <label for="f_retornouGarantia" style="text-transform:none; font-size:13px; color:var(--ink); font-weight:500;">Aparelho retornou em garantia</label>
        </div>
      </div>
      <div class="field" id="wrap_dataRetorno" style="${order.retornouGarantia?'':'display:none;'}"><label>Data do retorno</label><input id="f_dataRetorno" type="date" value="${order.dataRetornoGarantia||todayISO()}"></div>
    </div>`;

  function renderChecklist(){
    const wrap = document.getElementById('checklistWrap');
    wrap.innerHTML = CHECKLIST_ITEMS.map(it=>{
      const s = checklistState[it.key];
      return `<div class="checklist-row">
        <span class="checklist-label">${esc(it.label)}</span>
        <div class="checklist-btns">
          <button type="button" class="checklist-btn ${s==='ok'?'active-ok':''}" data-check-key="${it.key}" data-check-status="ok">OK</button>
          <button type="button" class="checklist-btn ${s==='falha'?'active-falha':''}" data-check-key="${it.key}" data-check-status="falha">Falha</button>
          <button type="button" class="checklist-btn ${s==='nt'?'active-nt':''}" data-check-key="${it.key}" data-check-status="nt">N/T</button>
        </div>
      </div>`;
    }).join('');
  }
  renderChecklist();
  document.getElementById('checklistWrap').addEventListener('click', e=>{
    const btn = e.target.closest('[data-check-key]');
    if(!btn) return;
    checklistState[btn.dataset.checkKey] = btn.dataset.checkStatus;
    renderChecklist();
  });

  document.getElementById('f_pago').addEventListener('change', function(){
    document.getElementById('wrap_dataPagamento').style.display = this.checked ? '' : 'none';
  });
  document.getElementById('f_retornouGarantia').addEventListener('change', function(){
    document.getElementById('wrap_dataRetorno').style.display = this.checked ? '' : 'none';
  });
  openModal(async ()=>{
    const cliente = document.getElementById('f_cliente').value.trim();
    if(!cliente){ showToast('Informe o nome do cliente'); return false; }
    order.cliente = cliente;
    order.telefone = document.getElementById('f_telefone').value.trim();
    order.cpf = document.getElementById('f_cpf').value.trim();
    order.rua = document.getElementById('f_rua').value.trim();
    order.numero = document.getElementById('f_numero').value.trim();
    order.bairro = document.getElementById('f_bairro').value.trim();
    order.senhaAparelho = document.getElementById('f_senha').value.trim();
    order.aparelho = document.getElementById('f_aparelho').value.trim();
    order.defeito = document.getElementById('f_defeito').value.trim();
    order.valorServico = Number(document.getElementById('f_valor').value||0);
    order.custoPecas = Number(document.getElementById('f_custo').value||0);
    order.status = document.getElementById('f_status').value;
    order.dataAbertura = document.getElementById('f_dataAbertura').value || todayISO();
    order.pago = document.getElementById('f_pago').checked;
    order.dataPagamento = order.pago ? (document.getElementById('f_dataPagamento').value || todayISO()) : '';
    order.observacoes = document.getElementById('f_obs').value.trim();
    order.garantiaDias = Number(document.getElementById('f_garantiaDias').value||0);
    let garantiaAte = document.getElementById('f_garantiaAte').value;
    if(!garantiaAte && order.pago && order.garantiaDias>0){
      const base = parseISODateLocal(order.dataPagamento);
      base.setDate(base.getDate() + order.garantiaDias);
      garantiaAte = localISODate(base);
    }
    order.garantiaAte = garantiaAte;
    order.retornouGarantia = document.getElementById('f_retornouGarantia').checked;
    order.dataRetornoGarantia = order.retornouGarantia ? (document.getElementById('f_dataRetorno').value || todayISO()) : '';
    order.checklist = checklistState;
    try{
      if(!editing){
        const payload = Object.assign(orderToDb(order), {user_id: currentUser.id});
        const {data, error} = await sb.from('orders').insert(payload).select().single();
        if(error) throw error;
        order.id = data.id;
        state.orders.push(order);
      } else {
        const {error} = await sb.from('orders').update(orderToDb(order)).eq('id', order.id);
        if(error) throw error;
      }
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderOrders(); renderDashboard();
    showToast(editing ? 'Ordem atualizada' : 'Ordem criada');
    return true;
  });
}
