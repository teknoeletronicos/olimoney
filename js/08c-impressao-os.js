/* ============================================================
   ORDENS DE SERVIÇO — IMPRESSÃO
   Dois documentos separados:
     1) Recibo de entrada   -> impresso quando o aparelho chega (checklist de ENTRADA)
     2) Termo de garantia   -> impresso na entrega (checklist de SAÍDA + cláusulas)
   A impressão usa um iframe oculto, que funciona também no celular
   (popups de nova aba costumam ser bloqueados no mobile).
   ============================================================ */
"use strict";

/* ---------- utilitários ---------- */
function orderShortId(o){ return o.id.slice(-5).toUpperCase(); }
function orderAddress(o){ return [o.rua, o.numero ? `nº ${o.numero}` : '', o.bairro].filter(Boolean).join(', ') || '—'; }
function orderDeviceLabel(o){ return [o.marca, o.aparelho].filter(Boolean).join(' ') || '—'; }

/* tabela de itens do checklist em 2 colunas (usada nos dois documentos) */
function buildChecklistTableHtml(checklist){
  const cl = checklist || {};
  const symbol = {ok:'✓ OK', falha:'✗ Falha', nt:'— Não testado'};
  const color = {ok:'#12805C', falha:'#C8372D', nt:'#888'};
  const cols = [[],[]];
  CHECKLIST_ITEMS.forEach((it,i)=> cols[i%2].push(it));
  const rowsCount = Math.max(cols[0].length, cols[1].length);
  let rows = '';
  for(let i=0;i<rowsCount;i++){
    rows += '<tr>';
    [0,1].forEach(c=>{
      const it = cols[c][i];
      if(it){
        const st = cl[it.key] || 'nt';
        rows += `<td style="width:38%;">${esc(it.label)}</td><td style="width:12%; font-weight:600; color:${color[st]};">${symbol[st]}</td>`;
      } else rows += `<td></td><td></td>`;
    });
    rows += '</tr>';
  }
  return rows;
}
/* true se o usuário marcou pelo menos um item (OK ou Falha) */
function checklistWasFilled(checklist){
  return Object.values(checklist || {}).some(v => v==='ok' || v==='falha');
}

/* estilo e cabeçalho comuns aos dois documentos */
const PRINT_CSS = `
  body{font-family:Arial,Helvetica,sans-serif; color:#0D1B2A; padding:36px; max-width:720px; margin:0 auto; font-size:13.5px; line-height:1.55;}
  h1{font-size:20px; margin-bottom:2px;}
  h2{font-size:13px; text-transform:uppercase; letter-spacing:.06em; margin:22px 0 8px 0; border-bottom:1px solid #ccc; padding-bottom:4px;}
  .sub{color:#555; margin-bottom:18px; font-size:12px;}
  table{width:100%; border-collapse:collapse; margin-bottom:6px;}
  td{padding:4px 0; vertical-align:top; font-size:13px;}
  td.lbl{color:#666; width:170px; font-weight:600;}
  .checklist-print td{font-size:12px; padding:3px 4px; border-bottom:1px dashed #ddd;}
  .clauses{font-size:12px; color:#333; margin-top:8px;}
  .decl{font-size:12px; color:#333; margin-top:16px; background:#f5f5f0; padding:12px 14px; border-radius:6px;}
  .sign{display:flex; justify-content:space-between; margin-top:60px;}
  .sign div{width:45%; text-align:center; border-top:1px solid #333; padding-top:6px; font-size:12px;}
  @media print{ body{padding:10mm;} }`;

/* logo da loja (enviada em Minha conta) para os documentos; vazio se não houver */
function printLogoHtml(h){
  return BUSINESS_LOGO ? `<img src="${BUSINESS_LOGO}" alt="" style="max-height:${h||64}px;max-width:${(h||64)*3}px;object-fit:contain;">` : '';
}
function printBusinessBlock(){
  const logo = printLogoHtml(64);
  return `<h2>Dados da assistência técnica</h2>
    <div style="display:flex;align-items:center;gap:16px;">
    ${logo ? `<div style="flex:0 0 auto;">${logo}</div>` : ''}
    <table style="flex:1;">
      <tr><td class="lbl">Empresa</td><td>${esc(BUSINESS_DISPLAY_NAME)}</td></tr>
      ${BUSINESS_ADDRESS?`<tr><td class="lbl">Endereço</td><td>${esc(BUSINESS_ADDRESS)}</td></tr>`:''}
      ${BUSINESS_PHONE?`<tr><td class="lbl">Telefone</td><td>${esc(BUSINESS_PHONE)}</td></tr>`:''}
    </table></div>`;
}
function printCustomerBlock(o){
  return `<h2>Dados do cliente</h2>
    <table>
      <tr><td class="lbl">Nome</td><td>${esc(o.cliente)}</td></tr>
      <tr><td class="lbl">CPF</td><td>${esc(o.cpf||'—')}</td></tr>
      <tr><td class="lbl">Endereço</td><td>${esc(orderAddress(o))}</td></tr>
      <tr><td class="lbl">Telefone</td><td>${esc(o.telefone||'—')}${o.telefone2?' / '+esc(o.telefone2):''}</td></tr>
    </table>`;
}

/* abre a janela de impressão com o HTML pronto */
function printHtmlDocument(htmlContent, errorMessage){
  let printFrame = document.getElementById('printFrame');
  if(!printFrame){
    printFrame = document.createElement('iframe');
    printFrame.id = 'printFrame';
    Object.assign(printFrame.style, {position:'fixed', right:'0', bottom:'0', width:'0', height:'0', border:'0'});
    document.body.appendChild(printFrame);
  }
  try{
    const doc = printFrame.contentWindow.document;
    doc.open(); doc.write(htmlContent); doc.close();
    setTimeout(()=>{
      try{ printFrame.contentWindow.focus(); printFrame.contentWindow.print(); }
      catch(e){ showToast('Não foi possível abrir a impressão neste navegador.'); }
    }, 350);
  }catch(e){ showToast(errorMessage); }
}

/* ---------- 1) Recibo de entrada ---------- */
function printIntakeReceipt(order){
  if(!order) return;
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Recibo de Entrada - OS #${orderShortId(order)}</title>
    <style>${PRINT_CSS}</style></head><body>
      <h1>Recibo de Entrada de Aparelho</h1>
      <div class="sub">Ordem de Serviço nº ${orderShortId(order)} — recebido em ${fmtDate(order.dataAbertura)}</div>
      ${printBusinessBlock()}
      ${printCustomerBlock(order)}

      <h2>Dados do aparelho</h2>
      <table>
        <tr><td class="lbl">Aparelho / Modelo</td><td>${esc(orderDeviceLabel(order))}</td></tr>
        <tr><td class="lbl">Defeito relatado</td><td>${esc(order.defeito||'—')}</td></tr>
      </table>

      <h2>Checklist de diagnóstico (constatado na entrada)</h2>
      <table class="checklist-print">${buildChecklistTableHtml(order.checklist)}</table>

      <div class="decl">
        Declaro que o aparelho descrito acima foi entregue pelo cliente nas condições constatadas no checklist,
        antes de qualquer intervenção técnica. O orçamento e o prazo de garantia serão definidos após a avaliação/reparo.
      </div>
      <div class="sign"><div>Assinatura do cliente</div><div>Assinatura do técnico</div></div>
    </body></html>`;
  printHtmlDocument(html, 'Não foi possível gerar o recibo de entrada.');
}

/* ---------- 2) Termo de garantia (curto: cabe em uma folha A4) ---------- */
const WARRANTY_CSS = `
  @page{size:A4; margin:9mm 11mm;}
  *{box-sizing:border-box;}
  body{font-family:Arial,Helvetica,sans-serif; color:#0D1B2A; margin:0; padding:0; font-size:11.2px; line-height:1.42;}
  .wh{display:flex; align-items:center; gap:12px; border-bottom:2px solid #0D1B2A; padding-bottom:7px; margin-bottom:7px;}
  .wh .biz{flex:1; font-size:11px; line-height:1.35;}
  .wh .biz b{font-size:15px;}
  h1{font-size:15px; margin:0; text-align:center; letter-spacing:.04em;}
  .wsub{text-align:center; color:#555; font-size:10.5px; margin:1px 0 7px;}
  table.dt{width:100%; border-collapse:collapse; margin-bottom:6px;}
  table.dt td{border:1px solid #bbb; padding:2.5px 6px; vertical-align:top; font-size:11px;}
  table.dt td.l{background:#f1f1ec; font-weight:700; width:15%; color:#333;}
  .wprazo{border:1.5px solid #0D1B2A; padding:5px 8px; margin:0 0 7px; font-size:12px; text-align:center; font-weight:700;}
  .wchk{font-size:10.5px; margin:0 0 6px; padding:3px 6px; background:#f6f6f2;}
  ol.cl{margin:0 0 6px; padding-left:16px;}
  ol.cl li{margin:0 0 4.5px; text-align:justify;}
  .wdecl{font-size:10.5px; border:1px solid #bbb; padding:4px 7px; margin-bottom:4px; text-align:justify;}
  .wloc{margin:10px 0 0; font-size:11px;}
  .wsign{display:flex; justify-content:space-between; gap:30px; margin-top:26px;}
  .wsign div{flex:1; text-align:center; border-top:1px solid #333; padding-top:3px; font-size:10.5px;}`;

function warrantyChecklistLine(order){
  /* checklist de saída resumido em uma linha (só o que foi marcado) */
  if(!checklistWasFilled(order.checklistSaida)) return '';
  const cl = order.checklistSaida || {};
  const ok = CHECKLIST_ITEMS.filter(i=>cl[i.key]==='ok').map(i=>i.label);
  const bad = CHECKLIST_ITEMS.filter(i=>cl[i.key]==='falha').map(i=>i.label);
  return `<div class="wchk"><b>Testado na entrega:</b> ${ok.length?'<span style="color:#12805C">✓ '+ok.map(esc).join(', ')+'</span>':'—'}${bad.length?` &nbsp;<b style="color:#C8372D">Com falha/ressalva:</b> ${bad.map(esc).join(', ')}`:''}</div>`;
}

function printWarranty(order){
  if(!order) return;
  const dias = order.garantiaDias==null ? 90 : Number(order.garantiaDias);
  const prazoTxt = dias>0
    ? `GARANTIA DO SERVIÇO: ${dias} dias${order.garantiaAte ? ', válida até ' + fmtDate(order.garantiaAte) : ', contados da entrega do aparelho'}`
    : 'Sem garantia adicional do serviço (permanece a garantia legal do consumidor)';
  const loja = esc(BUSINESS_DISPLAY_NAME || 'a assistência técnica');
  const doc = (profile && profile.documento) ? ` · CPF/CNPJ ${esc(profile.documento)}` : '';
  const logo = printLogoHtml(54);
  const local = [(profile && profile.cidade), (profile && profile.uf)].filter(Boolean).join('/');
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Termo de Garantia - OS #${orderShortId(order)}</title>
    <style>${WARRANTY_CSS}</style></head><body>
      <div class="wh">${logo}<div class="biz"><b>${esc(BUSINESS_DISPLAY_NAME || 'Assistência técnica')}</b>${doc}
        ${BUSINESS_ADDRESS?`<br>${esc(BUSINESS_ADDRESS)}`:''}${BUSINESS_PHONE?`<br>Tel./WhatsApp: ${esc(BUSINESS_PHONE)}`:''}${BUSINESS_HOURS?` · Atendimento: ${esc(BUSINESS_HOURS)}`:''}</div></div>
      <h1>TERMO DE GARANTIA DE SERVIÇO</h1>
      <div class="wsub">Ordem de Serviço nº ${orderShortId(order)} · emitido em ${fmtDate(todayISO())}</div>

      <table class="dt">
        <tr><td class="l">Cliente</td><td>${esc(order.cliente)}</td><td class="l">CPF</td><td>${esc(order.cpf||'—')}</td></tr>
        <tr><td class="l">Telefone</td><td>${esc(order.telefone||'—')}${order.telefone2?' / '+esc(order.telefone2):''}</td><td class="l">Aparelho</td><td>${esc(orderDeviceLabel(order))}</td></tr>
        <tr><td class="l">Defeito relatado</td><td colspan="3">${esc(order.defeito||'—')}</td></tr>
        <tr><td class="l">Serviço realizado</td><td colspan="3">${esc(order.observacoes||'—')}</td></tr>
        <tr><td class="l">Valor</td><td>${fmt(order.valorServico)}</td><td class="l">Concluído em</td><td>${fmtDate(order.dataPagamento || order.dataAbertura)}</td></tr>
      </table>
      <div class="wprazo">${esc(prazoTxt)}</div>
      ${warrantyChecklistLine(order)}

      <ol class="cl">
        <li><b>O que é coberto.</b> A garantia cobre somente o serviço executado e/ou a peça substituída descritos acima, contra defeito de execução ou de fabricação da peça. Ela <u>não</u> é garantia do aparelho inteiro nem de outros componentes, funções ou defeitos sem relação comprovada com o serviço.</li>
        <li><b>O que NÃO é coberto</b> (perde-se a garantia): quedas, impactos, pressão ou trincas; contato com líquido, umidade ou oxidação; mau uso; carregadores, cabos ou acessórios inadequados e picos de energia; abertura, reparo ou tentativa de reparo por terceiros; rompimento ou remoção de lacre/selo; desgaste natural (como a bateria); danos estéticos posteriores à entrega; e problemas de software, aplicativos, atualizações, desbloqueios ou vírus.</li>
        <li><b>Itens não funcionais na entrada.</b> Funções ou componentes registrados como com falha ou não testados no recebimento do aparelho, ou fora do serviço contratado, não são cobertos.</li>
        <li><b>Como acionar.</b> Apresente o aparelho e este termo (ou o número da OS) em ${loja}${BUSINESS_HOURS?`, no horário de atendimento (${esc(BUSINESS_HOURS)})`:''}. A cobertura é definida por avaliação técnica da loja. Sendo defeito coberto, o serviço é corrigido ou a peça é substituída sem custo. Não sendo coberto, o cliente recebe novo orçamento e nada é feito sem a sua autorização.</li>
        <li><b>Prazo.</b> O reparo feito em garantia não renova nem prorroga o prazo original, que segue contando da data de entrega.</li>
        <li><b>Dados.</b> O cliente declara que fez, ou foi avisado para fazer, cópia de segurança do aparelho. A loja não se responsabiliza por perda de dados, arquivos, fotos, contas e senhas, e usa os dados do cliente apenas para esta OS, a garantia e o contato (LGPD).</li>
        <li><b>Retirada.</b> O aparelho pronto deve ser retirado em até 90 dias após o aviso de conclusão. Depois desse prazo, é considerado abandonado (Código Civil, art. 1.275, III), e a loja poderá dar a destinação permitida em lei para ressarcir os custos do serviço e da guarda.</li>
        <li><b>Direitos do consumidor.</b> Este termo complementa a garantia legal do Código de Defesa do Consumidor (Lei 8.078/90) e não limita os direitos que ela assegura.</li>
      </ol>

      <div class="wdecl">Declaro que recebi o aparelho acima, conferi o serviço e os testes feitos na entrega, e que li e concordo com este termo.</div>
      <div class="wloc">${local?esc(local)+', ':''}${fmtDate(todayISO())}.</div>
      <div class="wsign"><div>Assinatura do cliente</div><div>${esc(BUSINESS_DISPLAY_NAME || 'Assistência técnica')}</div></div>
    </body></html>`;
  printHtmlDocument(html, 'Não foi possível gerar o termo de garantia.');
}
