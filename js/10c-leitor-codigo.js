/* ============================================================
   LEITOR DE CÓDIGO DE BARRAS PELA CÂMERA
   Usa o leitor do próprio navegador (BarcodeDetector) quando existe; senão carrega o ZXing (funciona no iPhone).
   Botões com data-scan="idDoCampo" abrem a câmera e preenchem o campo.
   O leitor USB e a digitação continuam funcionando.
   ============================================================ */
"use strict";
let scannerStream = null, scannerTimer = null;
const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';

function closeBarcodeScanner(){
  clearInterval(scannerTimer); scannerTimer = null;
  if(scannerStream){ scannerStream.getTracks().forEach(t=>t.stop()); scannerStream = null; }
  const el = document.getElementById('scannerOverlay'); if(el) el.remove();
}

/* leitor alternativo (ZXing), carregado só quando preciso: funciona no iPhone e em navegadores sem BarcodeDetector */
function loadZXing(){
  if(window.ZXing) return Promise.resolve(window.ZXing);
  return new Promise((resolve, reject)=>{
    const s = document.createElement('script');
    s.src = ZXING_URL; s.onload = ()=>resolve(window.ZXing); s.onerror = ()=>reject(new Error('Sem internet para carregar o leitor'));
    document.head.appendChild(s);
  });
}

/* devolve uma função async (video) => texto do código ou null */
async function makeBarcodeDecoder(){
  if('BarcodeDetector' in window){
    try{
      const detector = new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','code_128','code_39','qr_code']});
      return async video=>{ const r = await detector.detect(video); return r.length ? r[0].rawValue : null; };
    }catch(e){ /* cai no ZXing */ }
  }
  const Z = await loadZXing();
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.QR_CODE]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader(); reader.setHints(hints);
  const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', {willReadFrequently:true});
  return async video=>{
    const w = video.videoWidth, h = video.videoHeight; if(!w || !h) return null;
    canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
    try{
      const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
      return reader.decode(bitmap).getText();
    }catch(e){ return null; /* nenhum código no quadro: tenta de novo */ }
  };
}

async function openBarcodeScanner(onCode){
  if(!requirePro('A leitura de código de barras pela câmera')) return;
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    showToast('Este navegador não abre a câmera. Use o Chrome ou o Safari atualizado, ou digite o código.');
    return;
  }
  showToast('Abrindo a câmera...');
  let decode;
  try{ decode = await makeBarcodeDecoder(); }
  catch(e){ showToast(e.message + '. Digite o código ou use um leitor USB.'); return; }
  try{
    scannerStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:720}}, audio:false});
  }catch(e){ showToast('Não consegui abrir a câmera. Permita o acesso à câmera nas configurações do navegador.'); return; }

  const overlay = document.createElement('div');
  overlay.id = 'scannerOverlay'; overlay.className = 'scanner-overlay';
  overlay.innerHTML = `<div class="scanner-box"><video playsinline muted autoplay></video><div class="scanner-line"></div></div>
    <div class="scanner-hint">Aponte a câmera para o código de barras e segure firme</div>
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
      const code = await decode(video);
      if(code){ closeBarcodeScanner(); if(navigator.vibrate) navigator.vibrate(60); onCode(code); }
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
