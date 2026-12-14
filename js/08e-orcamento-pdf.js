/* ============================================================
   ORÇAMENTO EM PDF
   Gera um PDF (A4) com a logo e os dados da loja, os itens, o total e as condições de pagamento.
   - Celular: abre o compartilhamento do aparelho já com o PDF anexado (é só escolher o WhatsApp).
   - Computador: baixa o PDF e abre a conversa do WhatsApp para você anexar o arquivo.
   Usa a biblioteca jsPDF (MIT), carregada só quando o usuário gera o primeiro PDF.

   Dados de entrada (d):
     cliente, telefone, aparelho, prazo, validadeDias, obs
     itens:  [{desc, valor}]
     resumo: [{label, valor (texto), destaque}]   — linhas de total/condições; a última com destaque vira o quadro do total
   ============================================================ */
"use strict";
let jsPdfPromise = null;
function carregarJsPdf(){
  if(window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if(!jsPdfPromise) jsPdfPromise = new Promise((resolve, reject)=>{
    const s = document.createElement('script');
    s.src = 'js/vendor/jspdf.umd.min.js';
    s.onload = ()=> window.jspdf && window.jspdf.jsPDF ? resolve(window.jspdf.jsPDF) : reject(new Error('gerador de PDF indisponível'));
    s.onerror = ()=>{ jsPdfPromise = null; reject(new Error('Não foi possível carregar o gerador de PDF. Verifique a conexão e tente de novo.')); };
    document.head.appendChild(s);
  });
  return jsPdfPromise;
}
function pdfImgInfo(src){
  return new Promise(resolve=>{
    const img = new Image();
    img.onload = ()=> resolve({w:img.naturalWidth, h:img.naturalHeight});
    img.onerror = ()=> resolve(null);
    img.src = src;
  });
}
const pdfTxt = s => String(s==null?'':s).replace(/[  ]/g,' ').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[–—]/g,'-').replace(/•/g,'-');

async function gerarOrcamentoPdf(d){
  const JsPDF = await carregarJsPdf();
  const doc = new JsPDF({unit:'mm', format:'a4', compress:true});
  const W = 210, M = 16, R = W - M, BOTTOM = 278;
  const INK = [13,27,42], SOFT = [68,84,106], TEAL = [18,128,92], TINT = [221,243,234], LINE = [220,226,234], ZEBRA = [247,249,251];
  let y = M;
  const txt = (t, x, yy, o)=> doc.text(pdfTxt(t), x, yy, o);
  const color = c => doc.setTextColor(c[0], c[1], c[2]);
  const font = (size, style)=>{ doc.setFont('helvetica', style||'normal'); doc.setFontSize(size); };
  const novaPagina = ()=>{ doc.addPage(); y = M; };
  const garante = h => { if(y + h > BOTTOM) novaPagina(); };

  /* ----- cabeçalho: logo + dados da loja à esquerda, título à direita ----- */
  let xTxt = M;
  if(BUSINESS_LOGO){
    try{
      const info = await pdfImgInfo(BUSINESS_LOGO);
      if(info){
        const maxH = 20, maxW = 46; let h = maxH, w = h*info.w/info.h; if(w>maxW){ w = maxW; h = w*info.h/info.w; }
        const fmtImg = /^data:image\/jpe?g/i.test(BUSINESS_LOGO) ? 'JPEG' : 'PNG';
        doc.addImage(BUSINESS_LOGO, fmtImg, M, y, w, h);
        xTxt = M + w + 5;
      }
    }catch(e){ /* sem logo, segue */ }
  }
  font(15, 'bold'); color(INK); txt(BUSINESS_DISPLAY_NAME || 'Orçamento', xTxt, y + 6);
  font(9, 'normal'); color(SOFT);
  let ly = y + 11.5;
  [BUSINESS_ADDRESS, BUSINESS_PHONE ? 'Telefone: ' + BUSINESS_PHONE : '', BUSINESS_HOURS ? 'Atendimento: ' + BUSINESS_HOURS : ''].filter(Boolean).forEach(l=>{
    doc.splitTextToSize(pdfTxt(l), R - xTxt - 52).slice(0,2).forEach(p=>{ txt(p, xTxt, ly); ly += 4.4; });
  });
  font(20, 'bold'); color(TEAL); txt('ORÇAMENTO', R, y + 7, {align:'right'});
  const validade = Number(d.validadeDias||0);
  const ate = (()=>{ if(!validade) return ''; const x = new Date(); x.setDate(x.getDate()+validade); return fmtDate(localISODate(x)); })();
  font(9, 'normal'); color(SOFT);
  txt('Emitido em ' + fmtDate(todayISO()), R, y + 13, {align:'right'});
  if(ate) txt('Válido até ' + ate, R, y + 17.5, {align:'right'});
  y = Math.max(ly, y + 22) + 3;
  doc.setDrawColor(TEAL[0],TEAL[1],TEAL[2]); doc.setLineWidth(0.7); doc.line(M, y, R, y); y += 8;

  /* ----- cliente ----- */
  const cli = [['Cliente', d.cliente], ['Telefone', d.telefone], ['Aparelho', d.aparelho]].filter(r=>r[1]);
  if(cli.length){
    const h = 8 + cli.length*5.6;
    garante(h + 4);
    doc.setFillColor(ZEBRA[0],ZEBRA[1],ZEBRA[2]); doc.setDrawColor(LINE[0],LINE[1],LINE[2]); doc.setLineWidth(0.3);
    doc.roundedRect(M, y, R-M, h, 2, 2, 'FD');
    let cy = y + 6.5;
    cli.forEach(r=>{ font(9, 'bold'); color(SOFT); txt(r[0], M+5, cy); font(10.5, 'normal'); color(INK); txt(r[1], M+30, cy); cy += 5.6; });
    y += h + 8;
  }

  /* ----- itens ----- */
  garante(20);
  doc.setFillColor(INK[0],INK[1],INK[2]); doc.rect(M, y, R-M, 8, 'F');
  font(9.5, 'bold'); doc.setTextColor(255,255,255); txt('Serviço / peça', M+4, y+5.4); txt('Valor', R-4, y+5.4, {align:'right'});
  y += 8;
  (d.itens||[]).forEach((it, i)=>{
    const linhas = doc.splitTextToSize(pdfTxt(it.desc), R - M - 48);
    const h = Math.max(9, linhas.length*4.8 + 4.4);
    garante(h);
    if(i%2===0){ doc.setFillColor(ZEBRA[0],ZEBRA[1],ZEBRA[2]); doc.rect(M, y, R-M, h, 'F'); }
    font(10.5, 'normal'); color(INK);
    linhas.forEach((l, k)=> txt(l, M+4, y + 6 + k*4.8));
    txt(fmt(it.valor), R-4, y + 6, {align:'right'});
    y += h;
  });
  doc.setDrawColor(LINE[0],LINE[1],LINE[2]); doc.setLineWidth(0.3); doc.line(M, y, R, y);
  y += 6;

  /* ----- total e condições de pagamento ----- */
  const resumo = d.resumo || [];
  const idxTotal = (()=>{ for(let i=resumo.length-1;i>=0;i--) if(resumo[i].destaque) return i; return -1; })();
  resumo.forEach((r, i)=>{
    if(i===idxTotal){
      const linhas = doc.splitTextToSize(pdfTxt(r.label), 92);
      const h = Math.max(15, linhas.length*5 + 8);
      garante(h + 3);
      doc.setFillColor(TINT[0],TINT[1],TINT[2]); doc.roundedRect(M, y, R-M, h, 2, 2, 'F');
      font(11, 'bold'); color(INK); linhas.forEach((l,k)=> txt(l, M+5, y + (h - (linhas.length-1)*5)/2 + 1.4 + k*5));
      font(17, 'bold'); color(TEAL); txt(r.valor, R-5, y + h/2 + 2.8, {align:'right'});
      y += h + 5;
    } else {
      garante(8);
      font(10.5, r.destaque?'bold':'normal'); color(INK);
      const linhas = doc.splitTextToSize(pdfTxt(r.label), R - M - 50);
      linhas.forEach((l,k)=> txt(l, M+4, y + k*4.8));
      if(r.valor) txt(r.valor, R-4, y, {align:'right'});
      y += linhas.length*4.8 + 2.4;
    }
  });
  y += 3;

  /* ----- prazo, observações ----- */
  const extras = [];
  if(d.prazo) extras.push(['Prazo de entrega', d.prazo]);
  if(d.obs) extras.push(['Observações', d.obs]);
  extras.forEach(([t, v])=>{
    const linhas = doc.splitTextToSize(pdfTxt(v), R - M - 2);
    garante(8 + linhas.length*4.8);
    font(9, 'bold'); color(SOFT); txt(t, M+1, y); y += 5;
    font(10.5, 'normal'); color(INK); linhas.forEach(l=>{ txt(l, M+1, y); y += 4.8; });
    y += 3;
  });

  /* ----- aviso e rodapé ----- */
  const aviso = (d.aviso !== undefined ? d.aviso : 'Este orçamento não é uma ordem de serviço. O reparo só começa após a aprovação do cliente. Os valores podem mudar se for encontrado outro defeito durante a avaliação, e o cliente será avisado antes.');
  if(aviso){
    const linhas = doc.splitTextToSize(pdfTxt(aviso), R - M);
    garante(linhas.length*4 + 6);
    y += 2; font(8.5, 'normal'); color(SOFT); linhas.forEach(l=>{ txt(l, M, y); y += 4; });
  }
  const pages = doc.getNumberOfPages();
  for(let p=1; p<=pages; p++){
    doc.setPage(p);
    doc.setDrawColor(LINE[0],LINE[1],LINE[2]); doc.setLineWidth(0.3); doc.line(M, 285, R, 285);
    font(8.5, 'normal'); color(SOFT);
    txt('Obrigado pela preferência! ' + (BUSINESS_DISPLAY_NAME||'') + (BUSINESS_PHONE ? '  |  ' + BUSINESS_PHONE : ''), W/2, 290, {align:'center'});
    if(pages>1) txt(p + '/' + pages, R, 290, {align:'right'});
  }
  const nomeBase = ('Orcamento ' + (d.cliente || BUSINESS_DISPLAY_NAME || '')).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9 ._-]/g,'').replace(/\s+/g,' ').trim().slice(0,60) || 'Orcamento';
  return {blob: doc.output('blob'), filename: nomeBase + '.pdf'};
}

function pdfBaixar(blob, filename){
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 30000);
}

/* Sobe o PDF para o armazenamento da loja e devolve um link público (endereço longo e impossível de adivinhar).
   Assim o cliente abre o PDF direto pelo WhatsApp e o lojista não precisa baixar nem anexar nada. */
async function publicarPdf(blob){
  const rand = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2,12));
  const path = `${currentUser.id}/orcamentos/${rand}.pdf`;
  const {error} = await sb.storage.from(MEDIA_BUCKET).upload(path, blob, {contentType:'application/pdf'});
  if(error) throw error;
  return sb.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/* modo: 'whats' (manda para o cliente sem baixar nada) ou 'baixar'
   - celular: abre o compartilhamento do aparelho com o PDF já anexado;
   - computador: envia o link do PDF na conversa do WhatsApp. */
async function enviarOrcamentoPdf(d, modo){
  const texto = `Olá${d.cliente ? ', ' + d.cliente : ''}! Segue o orçamento da ${BUSINESS_DISPLAY_NAME || 'nossa loja'} em PDF`;
  let digits = String(d.telefone||'').replace(/\D/g,''); if(digits.length>=10 && digits.length<=11) digits = '55'+digits;
  const waUrl = msg => `https://wa.me/${digits.length>=12 ? digits : ''}?text=${encodeURIComponent(msg)}`;

  let podeCompartilhar = false;
  try{ podeCompartilhar = !!(navigator.canShare && navigator.canShare({files:[new File(['x'], 'a.pdf', {type:'application/pdf'})]})); }catch(e){}
  /* abre a aba do WhatsApp já no clique, para o navegador não bloquear depois da espera */
  const aba = (modo==='whats' && !podeCompartilhar) ? window.open('about:blank', '_blank') : null;

  showToast('Gerando o PDF...');
  let pdf;
  try{ pdf = await gerarOrcamentoPdf(d); }
  catch(e){ if(aba) aba.close(); showToast(e.message || 'Não foi possível gerar o PDF.'); return; }
  if(modo==='baixar'){ pdfBaixar(pdf.blob, pdf.filename); showToast('PDF baixado.'); return; }

  if(podeCompartilhar){
    const file = new File([pdf.blob], pdf.filename, {type:'application/pdf'});
    try{ await navigator.share({files:[file], text:texto + '.'}); return; }
    catch(e){ if(e && e.name==='AbortError') return; /* outro erro: segue para o link */ }
  }
  try{
    const link = await publicarPdf(pdf.blob);
    const url = waUrl(texto + ':\n' + link);
    if(aba) aba.location.href = url; else window.open(url, '_blank', 'noopener');
    showToast('Pronto! O link do PDF já está na mensagem.');
  }catch(e){
    /* sem internet/permissão para guardar o PDF: baixa o arquivo para anexar à mão */
    pdfBaixar(pdf.blob, pdf.filename);
    const url = waUrl(texto + '.');
    if(aba) aba.location.href = url; else window.open(url, '_blank', 'noopener');
    showToast('Não deu para gerar o link. O PDF foi baixado: anexe no WhatsApp pelo clipe.');
  }
}
