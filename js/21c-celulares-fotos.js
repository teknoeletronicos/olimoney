/* ============================================================
   CELULARES PARA REVENDA — FOTOS
   Várias fotos por aparelho (câmera ou galeria), foto de capa, exclusão
   e compartilhamento das fotos junto com o anúncio.
   Os arquivos ficam no bucket "order-media", na pasta devices/.
   ============================================================ */
"use strict";

function devicePhotos(deviceId){
  const list = state.deviceMedia.filter(m=>m.deviceId===deviceId);
  /* a capa vem primeiro; as demais seguem a ordem de envio */
  return list.slice().sort((a,b)=> (b.capa?1:0)-(a.capa?1:0));
}
function deviceCover(deviceId){ return devicePhotos(deviceId)[0] || null; }

async function uploadDevicePhoto(device, file){
  if(!file.type.startsWith('image/')){ showToast('Envie apenas fotos'); return; }
  const blob = await resizeImage(file);
  const path = `${currentUser.id}/devices/${device.id}/${Date.now()}-${Math.random().toString(36).slice(2,7)}.jpg`;
  try{
    const {error:upErr} = await sb.storage.from(MEDIA_BUCKET).upload(path, blob, {contentType:'image/jpeg'});
    if(upErr) throw upErr;
    const {data:pub} = sb.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    const isFirst = devicePhotos(device.id).length===0;
    const {data, error} = await sb.from('device_media').insert({device_id:device.id, user_id:currentUser.id, path, url:pub.publicUrl, capa:isFirst}).select().single();
    if(error){ await sb.storage.from(MEDIA_BUCKET).remove([path]); throw error; }
    state.deviceMedia.push(deviceMediaFromDb(data));
  }catch(e){
    const missing = /device_media|relation|schema cache/i.test(e.message||'');
    showToast(missing ? 'Falta a tabela de fotos no Supabase: rode o migracoes.sql' : 'Erro ao enviar: ' + e.message);
  }
}

async function deleteDevicePhoto(media){
  if(!confirm('Excluir esta foto?')) return;
  try{
    await sb.storage.from(MEDIA_BUCKET).remove([media.path]);
    const {error} = await sb.from('device_media').delete().eq('id', media.id);
    if(error) throw error;
    state.deviceMedia = state.deviceMedia.filter(m=>m.id!==media.id);
    /* se a capa foi excluída, a próxima foto vira capa */
    const rest = devicePhotos(media.deviceId);
    if(rest.length && !rest.some(m=>m.capa)) await setDeviceCover(rest[0], true);
    showToast('Foto excluída');
  }catch(e){ showToast('Erro ao excluir: ' + e.message); }
}

async function setDeviceCover(media, silent){
  try{
    await sb.from('device_media').update({capa:false}).eq('device_id', media.deviceId);
    const {error} = await sb.from('device_media').update({capa:true}).eq('id', media.id);
    if(error) throw error;
    state.deviceMedia.forEach(m=>{ if(m.deviceId===media.deviceId) m.capa = (m.id===media.id); });
    if(!silent) showToast('Foto de capa definida');
  }catch(e){ showToast('Erro: ' + e.message); }
}

/* apaga do Storage todas as fotos de um aparelho (usado ao excluir o aparelho) */
async function removeDevicePhotosFromStorage(deviceId){
  const paths = state.deviceMedia.filter(m=>m.deviceId===deviceId).map(m=>m.path);
  if(paths.length){ try{ await sb.storage.from(MEDIA_BUCKET).remove(paths); }catch(e){ /* sem problema: o aparelho já será excluído */ } }
  state.deviceMedia = state.deviceMedia.filter(m=>m.deviceId!==deviceId);
}

function renderDevicePhotoGrid(deviceId){
  const wrap = document.getElementById('devicePhotoGrid'); if(!wrap) return;
  const photos = devicePhotos(deviceId);
  if(!photos.length){
    wrap.innerHTML = `<div class="empty" style="padding:20px 4px;"><div class="empty-title">Nenhuma foto ainda</div><div>Tire fotos da frente, do verso, da tela ligada e da bateria. Anúncio com foto vende mais rápido.</div></div>`;
    return;
  }
  wrap.innerHTML = `<div class="media-grid">` + photos.map(m=>`
    <div class="media-item dev-photo ${m.capa?'is-cover':''}">
      <a href="${m.url}" target="_blank" rel="noopener"><img src="${m.url}" loading="lazy" alt="Foto do aparelho"></a>
      ${m.capa?'<span class="media-tag">Capa</span>':`<button class="media-tag media-cover-btn" data-cover-photo="${m.id}" title="Usar como capa">Usar como capa</button>`}
      <button class="icon-btn media-del" data-del-dphoto="${m.id}" title="Excluir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
    </div>`).join('') + `</div>`;
}

function openDevicePhotosModal(device){
  if(!device) return;
  document.querySelector('#modalBackdrop .modal').classList.remove('modal-wide');
  document.getElementById('modalTitle').textContent = `Fotos — ${deviceLabel(device)}`;
  document.getElementById('modalBody').innerHTML = `
    <div style="display:flex; gap:8px; margin-bottom:16px; flex-wrap:wrap;">
      <label class="btn btn-primary upload-label" style="flex:1;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        Tirar foto
        <input type="file" id="devCameraInput" accept="image/*" capture="environment" style="display:none;">
      </label>
      <label class="btn upload-label" style="flex:1;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
        Galeria
        <input type="file" id="devGalleryInput" accept="image/*" multiple style="display:none;">
      </label>
    </div>
    <div id="devicePhotoGrid"></div>`;
  renderDevicePhotoGrid(device.id);
  const handle = async files=>{
    const list = Array.from(files); if(!list.length) return;
    showToast(`Enviando ${list.length} foto(s)...`);
    for(const f of list) await uploadDevicePhoto(device, f);
    renderDevicePhotoGrid(device.id); renderDevices();
  };
  document.getElementById('devCameraInput').addEventListener('change', e=>{ handle(e.target.files); e.target.value=''; });
  document.getElementById('devGalleryInput').addEventListener('change', e=>{ handle(e.target.files); e.target.value=''; });
  document.getElementById('devicePhotoGrid').addEventListener('click', async e=>{
    const del = e.target.closest('[data-del-dphoto]');
    if(del){ const m = state.deviceMedia.find(x=>x.id===del.dataset.delDphoto); if(m){ await deleteDevicePhoto(m); renderDevicePhotoGrid(device.id); renderDevices(); } return; }
    const cov = e.target.closest('[data-cover-photo]');
    if(cov){ const m = state.deviceMedia.find(x=>x.id===cov.dataset.coverPhoto); if(m){ await setDeviceCover(m); renderDevicePhotoGrid(device.id); renderDevices(); } }
  });
  document.getElementById('modalSave').textContent = 'Concluído';
  openModal(async ()=>true);
}

/* ---------- compartilhar / baixar as fotos (para postar o anúncio) ---------- */
async function fetchDevicePhotoFiles(deviceId){
  const photos = devicePhotos(deviceId);
  return Promise.all(photos.map(async (m,i)=>{
    const res = await fetch(m.url); const blob = await res.blob();
    return new File([blob], `foto-${i+1}.jpg`, {type:'image/jpeg'});
  }));
}
async function shareDeviceAd(device, text){
  try{
    const files = await fetchDevicePhotoFiles(device.id);
    if(files.length && navigator.canShare && navigator.canShare({files})){
      await navigator.share({files, text});
      return;
    }
    if(navigator.share){ await navigator.share({text}); return; }
    showToast('Este aparelho não compartilha direto. Use "Baixar fotos" e "Copiar texto".');
  }catch(e){ if(e && e.name!=='AbortError') showToast('Não foi possível compartilhar: ' + e.message); }
}
async function downloadDevicePhotos(device){
  const photos = devicePhotos(device.id);
  if(!photos.length){ showToast('Este aparelho ainda não tem fotos'); return; }
  try{
    const files = await fetchDevicePhotoFiles(device.id);
    files.forEach((f,i)=> setTimeout(()=>downloadBlob(f, `${deviceLabel(device).replace(/\s+/g,'-')}-${i+1}.jpg`), i*300));
    showToast(`${files.length} foto(s) baixada(s)`);
  }catch(e){ showToast('Erro ao baixar: ' + e.message); }
}
