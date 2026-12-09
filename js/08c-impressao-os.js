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

function printBusinessBlock(){
  return `<h2>Dados da assistência técnica</h2>
    <table>
      <tr><td class="lbl">Empresa</td><td>${esc(BUSINESS_DISPLAY_NAME)}</td></tr>
      ${BUSINESS_ADDRESS?`<tr><td class="lbl">Endereço</td><td>${esc(BUSINESS_ADDRESS)}</td></tr>`:''}
      ${BUSINESS_PHONE?`<tr><td class="lbl">Telefone</td><td>${esc(BUSINESS_PHONE)}</td></tr>`:''}
    </table>`;
}
function printCustomerBlock(o){
  return `<h2>Dados do cliente</h2>
    <table>
      <tr><td class="lbl">Nome</td><td>${esc(o.cliente)}</td></tr>
      <tr><td class="lbl">CPF</td><td>${esc(o.cpf||'—')}</td></tr>
      <tr><td class="lbl">Endereço</td><td>${esc(orderAddress(o))}</td></tr>
      <tr><td class="lbl">Telefone</td><td>${esc(o.telefone||'—')}</td></tr>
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

/* ---------- 2) Termo de garantia (cláusulas 1 a 4) ---------- */
const WARRANTY_CLAUSES_HTML = `
      <h2>1. DA COBERTURA DA GARANTIA</h2>
      <div class="clauses">
        <p style="margin:8px 0; font-size:12px;">1.1. A garantia concedida pela ${esc(BUSINESS_NAME)} aplica-se exclusivamente ao serviço executado e/ou à peça, componente ou módulo substituído, conforme descrito na respectiva Ordem de Serviço.</p>
        
        <p style="margin:8px 0; font-size:12px;"><strong>1.2. Durante o prazo de garantia, serão avaliados e, quando constatada a responsabilidade do serviço ou da peça instalada, poderão ser corrigidos sem custo adicional ao cliente:</strong></p>
        <ul style="margin:4px 0 8px 20px; padding:0; font-size:12px;">
          <li>a) defeitos de funcionamento diretamente relacionados à peça ou componente substituído;</li>
          <li>b) falhas decorrentes comprovadamente de erro de instalação, montagem ou execução do serviço realizado pela assistência técnica;</li>
          <li>c) defeitos de fabricação apresentados pela peça ou componente instalado, desde que não decorrentes de dano externo, mau uso ou qualquer outra condição posterior à entrega do aparelho;</li>
          <li>d) problemas que apresentem relação direta e comprovada com o reparo realizado, desde que o aparelho permaneça nas mesmas condições em que foi entregue e não tenha sofrido intervenção posterior.</li>
        </ul>

        <p style="margin:8px 0; font-size:12px;">1.3. A garantia não representa cobertura integral do aparelho. Componentes, funções ou defeitos que não estejam relacionados ao serviço realizado ou à peça substituída não estarão automaticamente abrangidos pela garantia.</p>

        <p style="margin:8px 0; font-size:12px;">1.4. Em serviços realizados em placa, circuito eletrônico ou componentes internos, a garantia ficará limitada à área, componente ou defeito efetivamente reparado, não abrangendo outros componentes ou defeitos que venham a surgir posteriormente sem relação comprovada com o serviço executado.</p>

        <p style="margin:8px 0; font-size:12px;">1.5. A constatação de eventual defeito coberto pela garantia dependerá de avaliação técnica realizada pela ${esc(BUSINESS_NAME)}. O simples fato de o aparelho apresentar algum problema durante o período de garantia não significa, por si só, que o reparo será considerado coberto.</p>
      </div>

      <h2>2. DAS SITUAÇÕES NÃO COBERTAS PELA GARANTIA</h2>
      <div class="clauses">
        <p style="margin:8px 0; font-size:12px;">2.1. A garantia não abrangerá danos, defeitos ou falhas decorrentes de fatos posteriores à realização do serviço, incluindo, mas não se limitando a:</p>
        <ul style="margin:4px 0 8px 20px; padding:0; font-size:11.5px;">
          <li>a) quedas, impactos, pressão, torção ou qualquer outro dano físico;</li>
          <li>b) contato ou exposição a água, líquidos, umidade, vapor ou outros agentes que possam causar oxidação ou corrosão;</li>
          <li>c) mau uso, utilização inadequada ou em desacordo com as características e recomendações do fabricante;</li>
          <li>d) danos provocados por carregadores, cabos, fontes, baterias, acessórios ou outros componentes incompatíveis ou defeituosos;</li>
          <li>e) sobretensão, curto-circuito, descarga elétrica ou outras ocorrências de origem elétrica externas ao serviço realizado;</li>
          <li>f) abertura, desmontagem, alteração, modificação ou tentativa de reparo realizada pelo cliente ou por terceiros após a entrega do aparelho;</li>
          <li>g) remoção, rompimento ou alteração de lacres de identificação ou elementos de segurança eventualmente utilizados pela assistência;</li>
          <li>h) danos estéticos ou físicos ocorridos após a entrega do equipamento, incluindo riscos, trincas, quebras, amassados, deformações ou descolamentos decorrentes de impacto ou manuseio inadequado;</li>
          <li>i) desgaste natural decorrente do uso do aparelho ou de componentes sujeitos a desgaste, quando não caracterizado defeito relacionado ao serviço ou à peça instalada;</li>
          <li>j) defeitos ou falhas em componentes que não tenham sido objeto do serviço realizado;</li>
          <li>k) problemas decorrentes de acessórios, periféricos ou componentes adicionais instalados pelo cliente após a realização do serviço;</li>
          <li>l) danos decorrentes de vírus, aplicativos, alterações de software, atualizações, restaurações, desbloqueios, modificações de sistema ou outras intervenções de software, quando não relacionadas ao serviço contratado;</li>
          <li>m) perda, corrupção ou indisponibilidade de dados, arquivos, fotos, vídeos, contatos, aplicativos ou demais informações armazenadas no aparelho.</li>
        </ul>

        <p style="margin:8px 0; font-size:12px;">2.2. Nos casos em que houver indícios de líquido, oxidação, impacto, intervenção de terceiros ou qualquer outra condição que possa ter relação com o defeito apresentado, o aparelho poderá ser submetido à avaliação técnica antes da definição da cobertura da garantia.</p>

        <p style="margin:8px 0; font-size:12px;">2.3. Caso seja constatado que o problema apresentado não possui relação com o serviço executado ou com a peça instalada, o atendimento será considerado fora da garantia, sendo o cliente informado sobre eventual necessidade de novo orçamento antes da realização de qualquer serviço adicional.</p>
      </div>

      <h2>3. DA GARANTIA DE PEÇAS E COMPONENTES</h2>
      <div class="clauses">
        <p style="margin:8px 0; font-size:12px;">3.1. Quando o serviço envolver a substituição de peça ou componente, a garantia estará vinculada à peça efetivamente instalada e ao respectivo serviço de instalação, observadas as condições deste Termo e o prazo informado na Ordem de Serviço.</p>

        <p style="margin:8px 0; font-size:12px;">3.2. A substituição de uma peça durante o período de garantia não implica renovação automática ou reinício do prazo de garantia originalmente aplicável, salvo quando houver disposição legal ou condição expressamente estabelecida pela assistência.</p>

        <p style="margin:8px 0; font-size:12px;">3.3. Peças que apresentem sinais de dano físico, líquido, oxidação, quebra, mau uso ou intervenção posterior poderão ser submetidas à análise para determinação da cobertura.</p>
      </div>

      <h2>4. DA ANÁLISE E ATENDIMENTO EM GARANTIA</h2>
      <div class="clauses">
        <p style="margin:8px 0; font-size:12px;">4.1. Para solicitar atendimento em garantia, o cliente deverá apresentar o aparelho para avaliação técnica e, quando solicitado, a Ordem de Serviço e/ou o Termo de Garantia correspondente.</p>

        <p style="margin:8px 0; font-size:12px;">4.2. O aparelho deverá ser apresentado em condições que permitam a realização da análise técnica.</p>

        <p style="margin:8px 0; font-size:12px;">4.3. A ${esc(BUSINESS_NAME)} poderá realizar testes e procedimentos técnicos necessários para identificar a origem do problema informado pelo cliente.</p>

        <p style="margin:8px 0; font-size:12px;">4.4. Sendo constatado que o problema está abrangido pela garantia, será realizado o procedimento necessário para correção do defeito, observadas as condições técnicas aplicáveis.</p>

        <p style="margin:8px 0; font-size:12px;">4.5. Caso seja constatado que o problema não está relacionado ao serviço ou à peça anteriormente instalada, qualquer novo reparo dependerá de prévia autorização e, quando aplicável, de novo orçamento.</p>

        <p style="margin:8px 0; font-size:12px;">4.6. A garantia será considerada aplicável somente aos problemas efetivamente relacionados ao serviço realizado ou à peça substituída, não abrangendo automaticamente outros defeitos identificados durante a análise.</p>
      </div>

`;

function printWarranty(order){
  if(!order) return;
  const garantiaTxt = order.garantiaAte
    ? `${order.garantiaDias || 90} dias, válida até ${fmtDate(order.garantiaAte)}`
    : `${order.garantiaDias || 90} dias a partir da entrega`;

  /* checklist de SAÍDA: o que foi testado na entrega do aparelho, depois do reparo */
  const saidaHtml = checklistWasFilled(order.checklistSaida)
    ? `<h2>Checklist de saída (testado na entrega, após o reparo)</h2>
       <table class="checklist-print">${buildChecklistTableHtml(order.checklistSaida)}</table>`
    : '';

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Termo de Garantia - OS #${orderShortId(order)}</title>
    <style>${PRINT_CSS}</style></head><body>
      <h1>Termo de Garantia</h1>
      <div class="sub">Ordem de Serviço nº ${orderShortId(order)} — emitido em ${fmtDate(todayISO())}</div>
      ${printBusinessBlock()}
      ${printCustomerBlock(order)}

      <h2>Dados do aparelho e serviço</h2>
      <table>
        <tr><td class="lbl">Aparelho / Modelo</td><td>${esc(orderDeviceLabel(order))}</td></tr>
        <tr><td class="lbl">Defeito relatado</td><td>${esc(order.defeito||'—')}</td></tr>
        <tr><td class="lbl">Serviço realizado</td><td>${esc(order.observacoes||'—')}</td></tr>
        <tr><td class="lbl">Valor do serviço</td><td>${fmt(order.valorServico)}</td></tr>
        <tr><td class="lbl">Data de conclusão</td><td>${fmtDate(order.dataPagamento || order.dataAbertura)}</td></tr>
        <tr><td class="lbl">Prazo de garantia</td><td>${esc(garantiaTxt)}</td></tr>
      </table>

      ${saidaHtml}
      ${WARRANTY_CLAUSES_HTML}

      <div class="sign"><div>Assinatura do cliente</div><div>Assinatura do técnico</div></div>
    </body></html>`;
  printHtmlDocument(html, 'Não foi possível gerar o termo de garantia.');
}
