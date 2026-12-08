/* ============================================================
   MODAL GENÉRICO
   openModal(handler) / closeModal — usado por todos os formulários.
   ============================================================ */
"use strict";
let currentSaveHandler = null;
function openModal(onSave){
  currentSaveHandler = onSave;
  document.getElementById('modalBackdrop').classList.add('open');
}
function closeModal(){
  document.getElementById('modalBackdrop').classList.remove('open');
  document.getElementById('modalSave').textContent = 'Salvar';
  document.getElementById('modalSave').style.display = '';
  document.getElementById('modalCancel').textContent = 'Cancelar';
  document.querySelector('#modalBackdrop .modal').classList.remove('modal-wide');   // volta ao tamanho normal
  currentSaveHandler = null;
}
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalCancel').addEventListener('click', closeModal);
document.getElementById('modalBackdrop').addEventListener('click', e=>{
  if(e.target.id==='modalBackdrop') closeModal();
});
document.getElementById('modalSave').addEventListener('click', async ()=>{
  if(!currentSaveHandler) return;
  const btn = document.getElementById('modalSave');
  btn.disabled = true;
  let result;
  try{ result = await currentSaveHandler(); }
  finally{ btn.disabled = false; }
  if(result !== false) closeModal();
});
