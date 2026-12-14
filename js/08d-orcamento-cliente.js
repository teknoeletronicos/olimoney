/* ============================================================
   ORÇAMENTO PARA O CLIENTE
   Monta uma folha de orçamento (imprimir ou WhatsApp) antes de abrir a OS.
   Se o cliente aprovar, um botão cria a OS já preenchida.
   ============================================================ */
"use strict";
document.getElementById('btnQuote').addEventListener('click', ()=>openQuoteModal());

function openQuoteModal(prefill){
  if(!requirePro('O orçamento para o cliente')) return;
  const q = Object.assign({cliente:'', telefone:'', marca:'', aparelho:'', validadeDias:3, prazo:'', obs:'', itens:[{desc:'', valor:''}]}, prefill||{});
  document.querySelector('#modalBackdrop .modal').classList.add('modal-wide');
  document.getElementById('modalTitle').textContent = 'Orçamento para o cliente';
  document.getElementById('modalBody').innerHTML = `
    <div class="os-form">
      <div class="os-col"><div class="os-block"><div class="os-block-title">Cliente e aparelho</div>
        <div class="field"><label for="q_cliente">Nome</label><input id="q_cliente" value="${esc(q.cliente)}" placeholder="Nome do cliente"></div>
        <div class="field"><label for="q_tel">Telefone / WhatsApp</label><input id="q_tel" inputmode="tel" value="${esc(q.telefone)}"></div>
        <div class="os-row">
          <div class="field"><label for="q_marca">Marca</label><input id="q_marca" list="brandOptionsQ" value="${esc(q.marca)}"><datalist id="brandOptionsQ">${orderBrands().map(b=>`<option value="${esc(b)}"></option>`).join('')}</datalist></div>
          <div class="field"><label for="q_modelo">Modelo</label><input id="q_modelo" value="${esc(q.aparelho)}"></div>
        </div></div></div>
      <div class="os-col"><div class="os-block"><div class="os-block-title">Serviços e valores</div>
        <div id="quoteItems"></div>
        <button type="button" class="btn btn-sm" id="quoteAdd">+ Adicionar item</button>
        <div class="pay-big num" id="quoteTotal" style="margin-top:12px;">R$ 0,00</div>
        <div class="os-row">
          <div class="field"><label for="q_prazo">Prazo de entrega</label><input id="q_prazo" value="${esc(q.prazo)}" placeholder="Ex: 1 dia útil"></div>
          <div class="field"><label for="q_val">Orçamento válido por (dias)</label><input id="q_val" type="number" min="1" value="${q.validadeDias}"></div>
        </div>
        <div class="field"><label for="q_obs">Observações</label><textarea id="q_obs" rows="2">${esc(q.obs)}</textarea></div>
      </div></div>
      <div class="os-full quote-actions">
        <button type="button" class="btn" id="quoteWhats" style="color:#1FA855;">Enviar PDF no WhatsApp</button>
        <button type="button" class="btn" id="quotePdf">Baixar PDF</button>
        <button type="button" class="btn" id="quoteText">Enviar só texto</button>
        <button type="button" class="btn btn-primary" id="quoteToOs">Cliente aprovou: criar OS</button>
      </div>
    </div>`;
  const itemsEl = document.getElementById('quoteItems');
  const items = q.itens.map(i=>({desc:i.desc, valor:i.valor}));
  const draw = ()=>{
    itemsEl.innerHTML = items.map((it,i)=>`<div class="quote-item">
      <input data-qi="${i}" data-f="desc" value="${esc(it.desc)}" placeholder="Ex: Troca de tela" aria-label="Descrição do item">
      <input data-qi="${i}" data-f="valor" type="number" step="0.01" min="0" inputmode="decimal" value="${it.valor}" placeholder="0,00" aria-label="Valor">
      ${items.length>1?`<button type="button" class="icon-btn btn-danger" data-qdel="${i}" title="Remover">×</button>`:'<span></span>'}
    </div>`).join('');
    total();
  };
  const total = ()=>{ document.getElementById('quoteTotal').textContent = fmt(items.reduce((s,i)=>s+Number(i.valor||0),0)); };
  itemsEl.addEventListener('input', e=>{ const t=e.target; if(t.dataset.qi==null) return; items[t.dataset.qi][t.dataset.f] = t.value; total(); });
  itemsEl.addEventListener('click', e=>{ const d=e.target.closest('[data-qdel]'); if(d){ items.splice(Number(d.dataset.qdel),1); draw(); } });
  document.getElementById('quoteAdd').addEventListener('click', ()=>{ items.push({desc:'',valor:''}); draw(); });
  draw();

  const read = ()=>({
    cliente:document.getElementById('q_cliente').value.trim(), telefone:document.getElementById('q_tel').value.trim(),
    marca:document.getElementById('q_marca').value.trim(), aparelho:document.getElementById('q_modelo').value.trim(),
    prazo:document.getElementById('q_prazo').value.trim(), validadeDias:Number(document.getElementById('q_val').value||3),
    obs:document.getElementById('q_obs').value.trim(),
    itens:items.filter(i=>i.desc.trim()||Number(i.valor)>0).map(i=>({desc:i.desc.trim()||'Serviço', valor:Number(i.valor||0)}))
  });
  const sum = d => d.itens.reduce((s,i)=>s+i.valor,0);
  const device = d => [d.marca,d.aparelho].filter(Boolean).join(' ') || 'aparelho';

  const pdfData = d => ({cliente:d.cliente, telefone:d.telefone, aparelho:[d.marca,d.aparelho].filter(Boolean).join(' '), prazo:d.prazo,
    validadeDias:d.validadeDias, obs:d.obs, itens:d.itens, resumo:[{label:'Total', valor:fmt(sum(d)), destaque:true}]});
  document.getElementById('quoteWhats').addEventListener('click', ()=>{
    const d = read();
    if(!d.itens.length){ showToast('Adicione ao menos um item'); return; }
    enviarOrcamentoPdf(pdfData(d), 'whats');
  });
  document.getElementById('quotePdf').addEventListener('click', ()=>{
    const d = read();
    if(!d.itens.length){ showToast('Adicione ao menos um item'); return; }
    enviarOrcamentoPdf(pdfData(d), 'baixar');
  });
  document.getElementById('quoteText').addEventListener('click', ()=>{
    const d = read();
    if(!d.itens.length){ showToast('Adicione ao menos um item'); return; }
    const msg = [`Olá${d.cliente?', '+d.cliente:''}! Segue o orçamento da ${BUSINESS_DISPLAY_NAME} para o seu ${device(d)}:`, '',
      ...d.itens.map(i=>`• ${i.desc}: ${fmt(i.valor)}`), '', `*Total: ${fmt(sum(d))}*`,
      d.prazo?`Prazo: ${d.prazo}`:'', `Orçamento válido por ${d.validadeDias} dia(s).`, d.obs||''].filter((l,i,a)=>l!==''||a[i-1]!=='').join('\n');
    let digits = d.telefone.replace(/\D/g,''); if(digits.length>=10 && digits.length<=11) digits='55'+digits;
    window.open(`https://wa.me/${digits.length>=12?digits:''}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });
  document.getElementById('quoteToOs').addEventListener('click', ()=>{
    const d = read();
    if(!d.cliente){ showToast('Informe o nome do cliente'); return; }
    closeModal();
    openOrderModal({cliente:d.cliente, telefone:d.telefone, marca:d.marca, aparelho:d.aparelho, valorServico:sum(d), defeito:d.itens.map(i=>i.desc).join('; ')}, true);
  });

  openModal(async ()=>{
    const d = read();
    if(!d.itens.length){ showToast('Adicione ao menos um item'); return false; }
    const until = (()=>{ const x=new Date(); x.setDate(x.getDate()+d.validadeDias); return localISODate(x); })();
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Orçamento</title><style>${PRINT_CSS} td.v{text-align:right;width:120px;} .total td{font-weight:700;font-size:15px;border-top:2px solid #0D1B2A;}</style></head><body>
      <h1>Orçamento de serviço</h1><div class="sub">Emitido em ${fmtDate(todayISO())} — válido até ${fmtDate(until)}</div>
      ${printBusinessBlock()}
      <h2>Cliente</h2><table><tr><td class="lbl">Nome</td><td>${esc(d.cliente||'—')}</td></tr><tr><td class="lbl">Telefone</td><td>${esc(d.telefone||'—')}</td></tr><tr><td class="lbl">Aparelho</td><td>${esc(device(d))}</td></tr></table>
      <h2>Serviços</h2><table>${d.itens.map(i=>`<tr><td>${esc(i.desc)}</td><td class="v">${fmt(i.valor)}</td></tr>`).join('')}<tr class="total"><td>Total</td><td class="v">${fmt(sum(d))}</td></tr></table>
      ${d.prazo?`<table><tr><td class="lbl">Prazo de entrega</td><td>${esc(d.prazo)}</td></tr></table>`:''}
      ${d.obs?`<div class="decl">${esc(d.obs)}</div>`:''}
      <div class="decl">Este orçamento não é uma ordem de serviço. O reparo só começa após a aprovação do cliente. Os valores podem mudar se for encontrado outro defeito durante a avaliação, e o cliente será avisado antes.</div>
      <div class="sign"><div>De acordo (cliente)</div><div>${esc(BUSINESS_DISPLAY_NAME)}</div></div></body></html>`;
    printHtmlDocument(html, 'Não foi possível gerar o orçamento.');
    return true;
  });
  document.getElementById('modalSave').textContent = 'Imprimir orçamento';
  setTimeout(()=>document.getElementById('q_cliente').focus(), 80);
}
