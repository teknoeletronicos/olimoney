/* ============================================================
   APP INSTALÁVEL (PWA)
   Registra o service worker e cuida do botão "Instalar como app".
   ============================================================ */
"use strict";
let deferredInstallPrompt = null;
const btnInstall = document.getElementById('btnInstall');
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
if(isStandalone && btnInstall) btnInstall.style.display = 'none';

window.addEventListener('beforeinstallprompt', e=>{ e.preventDefault(); deferredInstallPrompt = e; });
window.addEventListener('appinstalled', ()=>{ if(btnInstall) btnInstall.style.display = 'none'; showToast('App instalado!'); });

if(btnInstall) btnInstall.addEventListener('click', async ()=>{
  if(deferredInstallPrompt){
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(()=>{});
    deferredInstallPrompt = null;
    return;
  }
  document.getElementById('modalTitle').textContent = 'Instalar o OliMoney no celular';
  document.getElementById('modalBody').innerHTML = `
    <p style="margin:0 0 10px;">O sistema fica com ícone na tela inicial e abre em tela cheia, como um aplicativo.</p>
    <p style="margin:0 0 6px;"><b>Android (Chrome):</b> toque nos três pontinhos e em "Instalar app" ou "Adicionar à tela inicial".</p>
    <p style="margin:0;"><b>iPhone (Safari):</b> toque no botão Compartilhar e em "Adicionar à Tela de Início".</p>`;
  document.getElementById('modalSave').style.display = 'none';
  document.getElementById('modalCancel').textContent = 'Fechar';
  openModal(async ()=>true);
});

if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{ /* sem suporte: segue normal */ }); });
}
