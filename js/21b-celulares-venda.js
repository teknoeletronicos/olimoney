/* ============================================================
   CELULARES PARA REVENDA — venda, anúncio e termos impressos
   - Vender: comprador, valor final, forma de pagamento, garantia (entra no caixa, histórico e lucro)
   - Anúncio: texto pronto para Facebook/Instagram/WhatsApp
   - Termo de venda (com IMEI e garantia) e termo de compra (do vendedor)
   ============================================================ */
"use strict";

/* ---------- vender ---------- */
function openSellModal(d){
  let forma = d.formaPagamento || 'Pix';
  let garantia = d.garantiaDias!=null ? d.garantiaDias : 30;
  document.querySelector('#modalBackdrop .modal').classList.remove('modal-wide');
  document.getElementById('modalTitle').textContent = `Vender ${deviceLabel(d)}`;
  document.getElementById('modalBody').innerHTML = `
    <div class="subtle" style="margin-bottom:10px;">${esc(d.cor||'')}${d.imei?' · IMEI '+esc(d.imei):''} · custo total ${fmt(deviceTotalCost(d))}</div>
    <div class="os-row">
      <div class="field"><label for="s_preco">Valor da venda (R$)</label><input id="s_preco" type="number" step="0.01" min="0" inputmode="decimal" value="${d.precoVenda||''}"></div>
      <div class="field"><label for="s_data">Data da venda</label><input id="s_data" type="date" value="${todayISO()}"></div>
    </div>
    <div class="field"><label>Forma de pagamento</label>
      <div class="chip-row" id="s_formaChips" style="margin-top:0;">${PAY_METHODS_FIADO.map(p=>`<button type="button" class="chip ${p===forma?'chip-on':''}" data-forma="${p}">${p}</button>`).join('')}</div></div>
    <div id="s_pixHost" style="display:${forma==='Pix'?'':'none'};margin-bottom:10px;"></div>
    <div id="s_cardHost" style="display:${forma==='Cartão'?'':'none'};margin-bottom:10px;"></div>
    <div id="s_fiadoHost" style="display:none;margin-bottom:10px;"></div>
    <div id="s_splitHost" style="display:none;margin-bottom:10px;"></div>
    <div class="os-row">
      <div class="field"><label for="s_nome">Nome do comprador</label><input id="s_nome" value="${esc(d.compradorNome||'')}"></div>
      <div class="field"><label for="s_tel">Telefone</label><input id="s_tel" inputmode="tel" value="${esc(d.compradorTelefone||'')}"></div>
    </div>
    <div class="field"><label>Garantia</label>
      <div class="chip-row" id="s_garChips" style="margin-top:0;">${[0,7,30,90].map(g=>`<button type="button" class="chip ${g===garantia?'chip-on':''}" data-gar="${g}">${g===0?'Sem garantia':g+' dias'}</button>`).join('')}</div></div>
    <div class="os-profit" id="s_profit"></div>
    <label class="checkbox-row os-check"><input type="checkbox" id="s_print" checked><span><b>Imprimir o termo de venda e garantia</b></span></label>`;
  const $ = id => document.getElementById(id);
  let pixCtl = null, cardCtl = null, fiadoCtl = null, splitCtl = null;
  /* o que o comprador paga e a taxa da maquininha (se a taxa for repassada, o valor sobe) */
  const efetivo = ()=>{
    const base = Number($('s_preco').value||0);
    if(forma==='Cartão' && cardCtl){ const c = cardCtl.calc(); return {price:c.clientTotal, taxa:c.feeAmount}; }
    if(forma==='Dividido' && splitCtl) return {price:base, taxa:splitCtl.taxa()};
    return {price:base, taxa:0};
  };
  const upd = ()=>{
    const ef = efetivo(), price = ef.price, taxa = ef.taxa;
    const lucro = price - deviceTotalCost(d) - taxa;
    if(pixCtl && forma==='Pix') pixCtl.refresh();
    if(cardCtl && forma==='Cartão') cardCtl.refresh();
    if(fiadoCtl && forma==='Fiado') fiadoCtl.refresh();
    if(splitCtl && forma==='Dividido') splitCtl.refresh();
    $('s_profit').innerHTML = `Lucro desta venda: <b style="color:${lucro<0?'var(--red)':'var(--teal)'};">${fmt(lucro)}</b> <span class="subtle">${price>0?`(${(lucro/price*100).toFixed(0)}% do valor)`:''}</span>`;
  };
  $('s_preco').addEventListener('input', upd);
  if(forma==='Cartão') cardCtl = cardBox($('s_cardHost'), ()=>Number($('s_preco').value||0), upd);
  upd();
  if(forma==='Pix') pixCtl = pixBox($('s_pixHost'), ()=>Number($('s_preco').value||0));
  $('s_formaChips').addEventListener('click', e=>{
    const b = e.target.closest('[data-forma]'); if(!b) return;
    forma = b.dataset.forma; document.querySelectorAll('#s_formaChips .chip').forEach(c=>c.classList.toggle('chip-on', c===b));
    $('s_cardHost').style.display = forma==='Cartão' ? '' : 'none';
    if(forma==='Cartão' && !cardCtl) cardCtl = cardBox($('s_cardHost'), ()=>Number($('s_preco').value||0), upd);
    $('s_pixHost').style.display = forma==='Pix' ? '' : 'none';
    if(forma==='Pix' && !pixCtl) pixCtl = pixBox($('s_pixHost'), ()=>Number($('s_preco').value||0));
    $('s_splitHost').style.display = forma==='Dividido' ? '' : 'none';
    if(forma==='Dividido' && !splitCtl) splitCtl = splitBox($('s_splitHost'), {getTotal:()=>Number($('s_preco').value||0), fee:true, onChange:upd});
    $('s_fiadoHost').style.display = forma==='Fiado' ? '' : 'none';
    if(forma==='Fiado' && !fiadoCtl) fiadoCtl = fiadoBox($('s_fiadoHost'), {getTotal:()=>Number($('s_preco').value||0), askClient:false});
    upd();
  });
  $('s_garChips').addEventListener('click', e=>{
    const b = e.target.closest('[data-gar]'); if(!b) return;
    garantia = Number(b.dataset.gar); document.querySelectorAll('#s_garChips .chip').forEach(c=>c.classList.toggle('chip-on', c===b));
  });
  openModal(async ()=>{
    const price = Number($('s_preco').value||0);
    if(!(price>0)){ showToast('Informe o valor da venda'); return false; }
    let fi = null;
    if(forma==='Fiado'){ fi = fiadoCtl.read({nome:$('s_nome').value, tel:$('s_tel').value}); if(fi.erro){ showToast(fi.erro); return false; } }
    let formaFinal = forma;
    if(forma==='Dividido'){ const sp = splitCtl.read(); if(sp.erro){ showToast(sp.erro); return false; } formaFinal = sp.forma; }
    const ef = efetivo();
    const loc = {status:'Vendido', dataVenda:$('s_data').value||todayISO(), precoFinal:ef.price, formaPagamento:formaFinal,
      taxaMaquina: ef.taxa,
      compradorNome:$('s_nome').value.trim(), compradorTelefone:$('s_tel').value.trim(), garantiaDias:garantia};
    const db = {status:'Vendido', data_venda:loc.dataVenda, preco_final:ef.price, forma_pagamento:formaFinal, taxa_maquina:loc.taxaMaquina,
      comprador_nome:loc.compradorNome, comprador_telefone:loc.compradorTelefone, garantia_dias:garantia};
    try{
      await patchDevice(d, db, loc);
      if(fi) await fiadoCriarSeguro({origem:'celular', origemId:d.id, cliente:fi.nome, telefone:fi.tel, descricao:`${deviceLabel(d)}${d.cor?' '+d.cor:''}`, total:fi.total, entrada:fi.entrada, formaEntrada:fi.formaEntrada, vencimento:fi.vencimento, data:loc.dataVenda});
      renderDevices(); renderDashboard(); if(typeof renderAlerts==='function') renderAlerts();
      showToast('Venda registrada');
      if($('s_print').checked) setTimeout(()=>printSaleTerm(d), 300);
      return true;
    }catch(e){ showToast('Erro: ' + e.message); return false; }
  });
  document.getElementById('modalSave').textContent = 'Confirmar venda';
  setTimeout(()=>$('s_preco').focus(), 80);
}

/* ---------- anúncio ---------- */
function buildAdText(d){
  const title = deviceLabel(d) + (d.cor?` ${d.cor}`:'');
  const lines = [`📱 ${title}`, ''];
  lines.push(`✅ Condição: ${d.condicao}`);
  if(d.bateria!=='') lines.push(`🔋 Bateria: ${d.bateria}%`);
  if(d.acessorios) lines.push(`📦 Acompanha: ${d.acessorios}`);
  if(d.observacoes) lines.push(`ℹ️ ${d.observacoes}`);
  lines.push(`🛡️ Garantia de ${d.garantiaDias>0?d.garantiaDias:30} dias`);
  if(d.precoVenda>0) lines.push('', `💰 ${fmt(d.precoVenda)}`);
  lines.push('', `📍 ${BUSINESS_DISPLAY_NAME}${BUSINESS_ADDRESS?' — '+BUSINESS_ADDRESS:''}`);
  if(BUSINESS_HOURS) lines.push(`🕘 ${BUSINESS_HOURS}`);
  if(BUSINESS_PHONE) lines.push(`📲 Chame no WhatsApp: ${BUSINESS_PHONE}`);
  return lines.join('\n');
}
function openAdModal(d){
  document.querySelector('#modalBackdrop .modal').classList.remove('modal-wide');
  document.getElementById('modalTitle').textContent = 'Texto do anúncio';
  document.getElementById('modalBody').innerHTML = `
    <div class="subtle" style="margin-bottom:8px;">Edite se quiser, depois copie e cole no Facebook, Instagram ou WhatsApp.</div>
    <textarea id="adText" rows="13" style="width:100%;font-family:inherit;">${esc(buildAdText(d))}</textarea>
    <div class="backup-options" style="margin-top:10px;">
      <button class="btn btn-primary" id="adCopy">Copiar texto</button>
      <button class="btn" id="adWhats">Enviar no WhatsApp</button>
    </div>
    <div class="backup-options" style="margin-top:8px;">
      <button class="btn" id="adShare">Compartilhar com fotos</button>
      <button class="btn" id="adDownload">Baixar fotos (${devicePhotos(d.id).length})</button>
    </div>
    <div class="subtle" style="margin-top:8px;">${devicePhotos(d.id).length?'No celular, "Compartilhar com fotos" abre o WhatsApp, Facebook ou Instagram já com as fotos e o texto.':'Este aparelho ainda não tem fotos. Adicione pelo botão "Fotos" no cartão.'}</div>`;
  document.getElementById('adCopy').addEventListener('click', async ()=>{
    const t = document.getElementById('adText');
    try{ await navigator.clipboard.writeText(t.value); }catch(e){ t.select(); document.execCommand('copy'); }
    showToast('Texto copiado');
  });
  document.getElementById('adShare').addEventListener('click', ()=>shareDeviceAd(d, document.getElementById('adText').value));
  document.getElementById('adDownload').addEventListener('click', ()=>downloadDevicePhotos(d));
  document.getElementById('adWhats').addEventListener('click', ()=>window.open('https://wa.me/?text='+encodeURIComponent(document.getElementById('adText').value), '_blank', 'noopener'));
  document.getElementById('modalSave').style.display = 'none';
  document.getElementById('modalCancel').textContent = 'Fechar';
  openModal(async ()=>true);
}

/* ---------- impressões ---------- */
function deviceFactsTable(d){
  return `<table>
    <tr><td class="lbl">Aparelho</td><td>${esc(deviceLabel(d))}${d.cor?' — '+esc(d.cor):''}</td></tr>
    <tr><td class="lbl">IMEI</td><td>${esc(d.imei||'não informado')}</td></tr>
    <tr><td class="lbl">Condição</td><td>${esc(d.condicao)}</td></tr>
    ${d.bateria!==''?`<tr><td class="lbl">Saúde da bateria</td><td>${d.bateria}%</td></tr>`:''}
    ${d.acessorios?`<tr><td class="lbl">Acompanha</td><td>${esc(d.acessorios)}</td></tr>`:''}
  </table>`;
}

function printSaleTerm(d){
  const until = d.garantiaDias>0 && d.dataVenda ? warrantyEndDate(d.dataVenda, d.garantiaDias) : '';
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Termo de venda</title><style>${PRINT_CSS}</style></head><body>
    <h1>Termo de Venda e Garantia de Aparelho</h1>
    <div class="sub">Venda realizada em ${fmtDate(d.dataVenda)}</div>
    ${printBusinessBlock()}
    <h2>Comprador</h2>
    <table><tr><td class="lbl">Nome</td><td>${esc(d.compradorNome||'—')}</td></tr><tr><td class="lbl">Telefone</td><td>${esc(d.compradorTelefone||'—')}</td></tr></table>
    <h2>Aparelho vendido</h2>${deviceFactsTable(d)}
    <h2>Valor</h2>
    <table><tr><td class="lbl">Valor pago</td><td><b>${fmt(deviceRevenue(d))}</b></td></tr><tr><td class="lbl">Forma de pagamento</td><td>${esc(formaTexto(d.formaPagamento)||'—')}</td></tr></table>
    <h2>Garantia</h2>
    <table><tr><td class="lbl">Prazo</td><td>${d.garantiaDias>0?`${d.garantiaDias} dias, até ${fmtDate(until)}`:'Sem garantia'}</td></tr></table>
    <div class="clauses">
      <p><b>1.</b> A garantia cobre defeitos de funcionamento que não tenham sido causados pelo uso, a partir da data da venda.</p>
      <p><b>2.</b> A garantia <b>não cobre</b>: quedas, impactos, tela trincada ou com mancha, contato com líquidos ou umidade, oxidação, sinais de abertura por terceiros, uso de carregadores ou peças não originais e atualizações ou instalações que causem falha.</p>
      <p><b>3.</b> O desgaste natural da bateria não é defeito. A saúde da bateria informada acima é a verificada no momento da venda.</p>
      <p><b>4.</b> O vendedor declara que o aparelho está livre de bloqueios de conta (iCloud ou Google) e de restrições de operadora no momento da entrega. O comprador não deve ativar o bloqueio por perda ou remover a conta do aparelho sem avisar o vendedor durante a garantia.</p>
      <p><b>5.</b> Para acionar a garantia, apresente este termo e o aparelho na loja, ${BUSINESS_HOURS?`no horário de atendimento: ${esc(BUSINESS_HOURS)}`:'no horário de atendimento'}.</p>
    </div>
    <div class="decl">O comprador declara que testou o aparelho, conferiu o IMEI acima e recebeu os itens listados em perfeito estado de funcionamento, concordando com as condições deste termo.</div>
    <div class="sign"><div>${esc(d.compradorNome||'Comprador')}</div><div>${esc(BUSINESS_DISPLAY_NAME)}</div></div></body></html>`;
  printHtmlDocument(html, 'Não foi possível gerar o termo de venda.');
}

function printPurchaseTerm(d){
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Termo de compra</title><style>${PRINT_CSS}</style></head><body>
    <h1>Termo de Compra de Aparelho Usado</h1>
    <div class="sub">Compra realizada em ${fmtDate(d.dataCompra)}</div>
    ${printBusinessBlock()}
    <h2>Vendedor</h2>
    <table><tr><td class="lbl">Nome</td><td>${esc(d.origemNome||'—')}</td></tr><tr><td class="lbl">CPF / RG</td><td>${esc(d.origemDocumento||'—')}</td></tr><tr><td class="lbl">Telefone</td><td>${esc(d.origemTelefone||'—')}</td></tr></table>
    <h2>Aparelho comprado</h2>${deviceFactsTable(d)}
    <h2>Valor</h2>
    <table><tr><td class="lbl">Valor pago ao vendedor</td><td><b>${fmt(d.precoCompra)}</b></td></tr></table>
    <div class="decl">O vendedor declara, sob sua responsabilidade, que é o legítimo proprietário do aparelho acima, que ele não é fruto de furto, roubo ou outra origem ilícita, que não possui pendências financeiras, que foi removida a conta pessoal (iCloud/Google) e que está ciente de que a venda é definitiva, recebendo o valor acima.</div>
    <div class="sign"><div>${esc(d.origemNome||'Vendedor')}</div><div>${esc(BUSINESS_DISPLAY_NAME)}</div></div></body></html>`;
  printHtmlDocument(html, 'Não foi possível gerar o termo de compra.');
}
