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
