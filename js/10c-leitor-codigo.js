/* ============================================================
   LEITOR DE CÓDIGO DE BARRAS PELA CÂMERA
   Usa o BarcodeDetector do navegador (Chrome no Android e no computador).
   Botões com data-scan="idDoCampo" abrem a câmera e preenchem o campo.
   Se o navegador não tiver suporte, o leitor USB e a digitação continuam funcionando.
   ============================================================ */
"use strict";
let scannerStream = null, scannerTimer = null;

function closeBarcodeScanner(){
  clearInterval(scannerTimer); scannerTimer = null;
  if(scannerStream){ scannerStream.getTracks().forEach(t=>t.stop()); scannerStream = null; }
  const el = document.getElementById('scannerOverlay'); if(el) el.remove();
}

async function openBarcodeScanner(onCode){
  if(!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    showToast('Este navegador não lê código pela câmera. Use o Chrome, um leitor USB ou digite o código.');
    return;
  }
  let detector;
  try{ detector = new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','code_128','code_39','qr_code']}); }
  catch(e){ detector = new BarcodeDetector(); }
  try{
    scannerStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}, audio:false});
  }catch(e){ showToast('Não consegui abrir a câmera. Permita o acesso à câmera no navegador.'); return; }

  const overlay = document.createElement('div');
  overlay.id = 'scannerOverlay'; overlay.className = 'scanner-overlay';
  overlay.innerHTML = `<div class="scanner-box"><video playsinline muted></video><div class="scanner-line"></div></div>
    <div class="scanner-hint">Aponte a câmera para o código de barras</div>
    <button class="btn" id="scannerCancel">Cancelar</button>`;
  document.body.appendChild(overlay);
  const video = overlay.querySelector('video');
  video.srcObject = scannerStream; await video.play().catch(()=>{});
  document.getElementById('scannerCancel').addEventListener('click', closeBarcodeScanner);

  let busy = false;
  scannerTimer = setInterval(async ()=>{
    if(busy || video.readyState<2) return;
    busy = true;
    try{
      const codes = await detector.detect(video);
      if(codes.length){ const v = codes[0].rawValue; closeBarcodeScanner(); if(navigator.vibrate) navigator.vibrate(60); onCode(v); }
    }catch(e){ /* quadro sem código: tenta de novo */ }
    busy = false;
  }, 250);
}

/* qualquer botão [data-scan="idDoCampo"] */
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-scan]'); if(!b) return;
  const target = b.dataset.scan;
  openBarcodeScanner(code=>{
    const input = document.getElementById(target); if(!input) return;
    input.value = code;
    input.dispatchEvent(new Event('input', {bubbles:true}));
    /* na venda, o Enter já adiciona o produto ao carrinho */
    if(target==='pdvSearch') input.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true}));
    showToast('Código lido: ' + code);
  });
});
