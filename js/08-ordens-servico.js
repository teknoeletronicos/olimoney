/* ============================================================
   ORDENS DE SERVIÇO
   Lista, formulário, checklist de entrada, termo de garantia e impressão (iframe oculto).
   ============================================================ */
"use strict";
function statusPill(status){
  const map = {
    'Aberta':'pill-amber', 'Em Andamento':'pill-copper', 'Aguardando Peça':'pill-red',
    'Finalizada':'pill-teal', 'Entregue':'pill-teal', 'Cancelada':'pill-muted'
  };
  return `<span class="pill ${map[status]||'pill-muted'}">${esc(status)}</span>`;
}

document.getElementById('orderSearch').addEventListener('input', renderOrders);
document.getElementById('orderStatusFilter').addEventListener('change', renderOrders);
document.getElementById('btnNewOrder').addEventListener('click', ()=>openOrderModal());

const ordersMonthInput = document.getElementById('ordersMonth');
ordersMonthInput.value = monthISO();
ordersMonthInput.addEventListener('change', renderOrdersKpis);

function renderOrdersKpis(){
  const month = ordersMonthInput.value || monthISO();
  const [from,to] = monthRange(month);
  let revenue=0, cost=0;
  state.orders.forEach(o=>{
    if(o.pago && inRange(o.dataPagamento, from, to)){
      revenue += orderRevenue(o);
      cost += orderCost(o);
    }
  });
  const profit = revenue - cost;
  document.getElementById('ordersKpiRevenue').textContent = fmt(revenue);
  document.getElementById('ordersKpiCost').textContent = fmt(cost);
  const profitEl = document.getElementById('ordersKpiProfit');
  profitEl.textContent = fmt(profit);
  profitEl.style.color = profit<0 ? 'var(--red)' : 'var(--ink)';
  const margin = revenue>0 ? (profit/revenue*100) : 0;
  document.getElementById('ordersKpiMargin').textContent = `Margem: ${margin.toFixed(1)}%`;
}

function renderOrders(){
  renderOrdersKpis();
  const q = (document.getElementById('orderSearch').value||'').toLowerCase();
  const statusF = document.getElementById('orderStatusFilter').value;
  let list = state.orders.slice().sort((a,b)=> (a.dataAbertura||'')<(b.dataAbertura||'') ? 1 : -1);
  if(q) list = list.filter(o => (o.cliente||'').toLowerCase().includes(q) || (o.aparelho||'').toLowerCase().includes(q));
  if(statusF) list = list.filter(o=>o.status===statusF);

  const el = document.getElementById('ordersList');
  if(list.length===0){
    el.innerHTML = `<div class="panel"><div class="empty">
      <div class="empty-title">Nenhuma ordem de serviço</div>
      <div>Clique em "Nova Ordem" para registrar um reparo.</div>
    </div></div>`;
    return;
  }
  const todayS = todayISO();
  el.innerHTML = list.map(o=>{
    const shortId = o.id.slice(-5).toUpperCase();
    let warrantyBadge = '';
    if(o.retornouGarantia){
      warrantyBadge = `<span class="pill pill-red">Retornou em garantia (${fmtDate(o.dataRetornoGarantia)})</span>`;
    } else if(o.garantiaAte){
      warrantyBadge = o.garantiaAte>=todayS
        ? `<span class="pill pill-teal">Garantia até ${fmtDate(o.garantiaAte)}</span>`
        : `<span class="pill pill-muted">Garantia expirada</span>`;
    }
    return `<div class="ticket">
      <div class="ticket-stub"><div class="osnum">#${shortId}</div><div class="oslabel">OS</div></div>
      <div class="perf"></div>
      <div class="ticket-body">
        <div class="ticket-top">
          <div>
            <div class="ticket-client">${esc(o.cliente)}</div>
            <div class="ticket-device">${esc(o.aparelho)}</div>
          </div>
          ${statusPill(o.status)}
        </div>
        ${o.defeito ? `<div class="ticket-problem">${esc(o.defeito)}</div>` : ''}
        <div class="ticket-meta">
          <div class="meta-item">Aberta: <b>${fmtDate(o.dataAbertura)}</b></div>
          <div class="meta-item">Serviço: <b>${fmt(o.valorServico)}</b></div>
          ${Number(o.custoPecas)>0 ? `<div class="meta-item">Peças: <b>${fmt(o.custoPecas)}</b></div>` : ''}
          <div class="meta-item">${o.pago ? `<span class="pill pill-teal">Pago em ${fmtDate(o.dataPagamento)}</span>` : `<span class="pill pill-amber">Não pago</span>`}</div>
          ${warrantyBadge ? `<div class="meta-item">${warrantyBadge}</div>` : ''}
          <div class="ticket-actions">
            <button class="icon-btn" title="Imprimir recibo de entrada" data-print-intake="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15l2 2 4-4"/></svg></button>
            <button class="icon-btn" title="Imprimir termo de garantia" data-print-order="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg></button>
            <button class="icon-btn" title="${o.retornouGarantia ? 'Desfazer retorno em garantia' : 'Marcar retorno em garantia'}" data-toggle-warranty="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg></button>
            <button class="icon-btn" title="Fotos e vídeos" data-media-order="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></button>
            <button class="icon-btn" title="Editar" data-edit-order="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
            <button class="icon-btn btn-danger" title="Excluir" data-del-order="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
          </div>
        </div>
      </div>
    </div>`;
  }).join('');
}

document.getElementById('ordersList').addEventListener('click', async e=>{
  const ed = e.target.closest('[data-edit-order]');
  const del = e.target.closest('[data-del-order]');
  const prt = e.target.closest('[data-print-order]');
  const prti = e.target.closest('[data-print-intake]');
  const wrt = e.target.closest('[data-toggle-warranty]');
  const med = e.target.closest('[data-media-order]');
  if(ed) openOrderModal(state.orders.find(o=>o.id===ed.dataset.editOrder));
  if(del){
    if(confirm('Excluir esta ordem de serviço?')){
      const id = del.dataset.delOrder;
      try{
        const {error} = await sb.from('orders').delete().eq('id', id);
        if(error) throw error;
        state.orders = state.orders.filter(o=>o.id!==id);
        renderOrders(); renderDashboard(); showToast('Ordem excluída');
      }catch(err){ showToast('Erro ao excluir: ' + err.message); }
    }
  }
  if(prt) printWarranty(state.orders.find(o=>o.id===prt.dataset.printOrder));
  if(prti) printIntakeReceipt(state.orders.find(o=>o.id===prti.dataset.printIntake));
  if(wrt) toggleWarrantyReturn(state.orders.find(o=>o.id===wrt.dataset.toggleWarranty));
  if(med) openMediaModal(state.orders.find(o=>o.id===med.dataset.mediaOrder));
});

async function toggleWarrantyReturn(order){
  if(!order) return;
  if(order.retornouGarantia){
    if(confirm('Desfazer o registro de retorno em garantia?')){
      try{
        const {error} = await sb.from('orders').update({retornou_garantia:false, data_retorno_garantia:null}).eq('id', order.id);
        if(error) throw error;
        order.retornouGarantia = false; order.dataRetornoGarantia = '';
        renderOrders(); showToast('Retorno em garantia removido');
      }catch(e){ showToast('Erro: ' + e.message); }
    }
  } else {
    if(confirm(`Marcar que "${order.cliente}" retornou o aparelho em garantia hoje?`)){
      const newStatus = (order.status==='Entregue' || order.status==='Finalizada') ? 'Em Andamento' : order.status;
      try{
        const {error} = await sb.from('orders').update({retornou_garantia:true, data_retorno_garantia:todayISO(), status:newStatus}).eq('id', order.id);
        if(error) throw error;
        order.retornouGarantia = true; order.dataRetornoGarantia = todayISO(); order.status = newStatus;
        renderOrders(); renderDashboard(); showToast('Retorno em garantia registrado');
      }catch(e){ showToast('Erro: ' + e.message); }
    }
  }
}

function buildChecklistTableHtml(order){
  const cl = order.checklist || {};
  const symbol = {ok:'✓ OK', falha:'✗ Falha', nt:'— Não testado'};
  const color = {ok:'#1F6F5C', falha:'#B23A2E', nt:'#888'};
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
      } else {
        rows += `<td></td><td></td>`;
      }
    });
    rows += '</tr>';
  }
  return rows;
}

function printIntakeReceipt(order){
  if(!order) return;
  const endereco = [order.rua, order.numero ? `nº ${order.numero}` : '', order.bairro].filter(Boolean).join(', ') || '—';
  const htmlContent = `
    <!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Recibo de Entrada - OS #${order.id.slice(-5).toUpperCase()}</title>
    <style>
      body{font-family:Arial,Helvetica,sans-serif; color:#182420; padding:36px; max-width:720px; margin:0 auto; font-size:13.5px; line-height:1.55;}
      h1{font-size:20px; margin-bottom:2px;}
      h2{font-size:13px; text-transform:uppercase; letter-spacing:.06em; margin:22px 0 8px 0; border-bottom:1px solid #ccc; padding-bottom:4px;}
      .sub{color:#555; margin-bottom:18px; font-size:12px;}
      table{width:100%; border-collapse:collapse; margin-bottom:6px;}
      td{padding:4px 0; vertical-align:top; font-size:13px;}
      td.lbl{color:#666; width:170px; font-weight:600;}
      .checklist-print td{font-size:12px; padding:3px 4px; border-bottom:1px dashed #ddd;}
      .decl{font-size:12px; color:#333; margin-top:16px; background:#f5f5f0; padding:12px 14px; border-radius:6px;}
      .sign{display:flex; justify-content:space-between; margin-top:60px;}
      .sign div{width:45%; text-align:center; border-top:1px solid #333; padding-top:6px; font-size:12px;}
      @media print{ body{padding:10mm;} }
    </style></head><body>
      <h1>Recibo de Entrada de Aparelho</h1>
      <div class="sub">Ordem de Serviço nº ${order.id.slice(-5).toUpperCase()} — recebido em ${fmtDate(order.dataAbertura)}</div>

      <h2>Dados da assistência técnica</h2>
      <table>
        <tr><td class="lbl">Empresa</td><td>Tekno Eletrônicos</td></tr>
        <tr><td class="lbl">Endereço</td><td>Passagem Universal QH N39 - Terra Firme</td></tr>
        <tr><td class="lbl">Telefone</td><td>(91) 98551-2757</td></tr>
      </table>

      <h2>Dados do cliente</h2>
      <table>
        <tr><td class="lbl">Nome</td><td>${esc(order.cliente)}</td></tr>
        <tr><td class="lbl">CPF</td><td>${esc(order.cpf||'—')}</td></tr>
        <tr><td class="lbl">Endereço</td><td>${esc(endereco)}</td></tr>
        <tr><td class="lbl">Telefone</td><td>${esc(order.telefone||'—')}</td></tr>
      </table>

      <h2>Dados do aparelho</h2>
      <table>
        <tr><td class="lbl">Aparelho / Modelo</td><td>${esc(order.aparelho)}</td></tr>
        <tr><td class="lbl">Defeito relatado</td><td>${esc(order.defeito||'—')}</td></tr>
      </table>

      <h2>Checklist de diagnóstico (constatado na entrada)</h2>
      <table class="checklist-print">
        ${buildChecklistTableHtml(order)}
      </table>

      <div class="decl">
        Declaro que o aparelho descrito acima foi entregue pelo cliente nas condições constatadas no checklist,
        antes de qualquer intervenção técnica. O orçamento e o prazo de garantia serão definidos após a avaliação/reparo.
      </div>

      <div class="sign">
        <div>Assinatura do cliente</div>
        <div>Assinatura do técnico</div>
      </div>
    </body></html>`;

  let printFrame = document.getElementById('printFrame');
  if(!printFrame){
    printFrame = document.createElement('iframe');
    printFrame.id = 'printFrame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);
  }
  try{
    const doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(htmlContent);
    doc.close();
    setTimeout(()=>{
      try{
        printFrame.contentWindow.focus();
        printFrame.contentWindow.print();
      }catch(e){ showToast('Não foi possível abrir a impressão neste navegador.'); }
    }, 350);
  }catch(e){ showToast('Não foi possível gerar o recibo de entrada.'); }
}

function printWarranty(order){
  if(!order) return;
  const endereco = [order.rua, order.numero ? `nº ${order.numero}` : '', order.bairro].filter(Boolean).join(', ') || '—';
  const garantiaTxt = order.garantiaAte ? `${order.garantiaDias || 90} dias, válida até ${fmtDate(order.garantiaAte)}` : `${order.garantiaDias || 90} dias a partir da entrega`;
  const htmlContent = `
    <!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Termo de Garantia - OS #${order.id.slice(-5).toUpperCase()}</title>
    <style>
      body{font-family:Arial,Helvetica,sans-serif; color:#182420; padding:36px; max-width:720px; margin:0 auto; font-size:13.5px; line-height:1.55;}
      h1{font-size:20px; margin-bottom:2px;}
      h2{font-size:13px; text-transform:uppercase; letter-spacing:.06em; margin:22px 0 8px 0; border-bottom:1px solid #ccc; padding-bottom:4px;}
      .sub{color:#555; margin-bottom:18px; font-size:12px;}
      table{width:100%; border-collapse:collapse; margin-bottom:6px;}
      td{padding:4px 0; vertical-align:top; font-size:13px;}
      td.lbl{color:#666; width:170px; font-weight:600;}
      .clauses{font-size:12px; color:#333; margin-top:8px;}
      .clauses li{margin-bottom:6px;}
      .sign{display:flex; justify-content:space-between; margin-top:60px;}
      .sign div{width:45%; text-align:center; border-top:1px solid #333; padding-top:6px; font-size:12px;}
      .checklist-print td{font-size:12px; padding:3px 4px; border-bottom:1px dashed #ddd;}
      @media print{ body{padding:10mm;} }
    </style></head><body>
      <h1>Termo de Garantia</h1>
      <div class="sub">Ordem de Serviço nº ${order.id.slice(-5).toUpperCase()} — emitido em ${fmtDate(todayISO())}</div>

      <h2>Dados da assistência técnica</h2>
      <table>
        <tr><td class="lbl">Empresa</td><td>Tekno Eletrônicos</td></tr>
        <tr><td class="lbl">Endereço</td><td>Passagem Universal QH N39 - Terra Firme</td></tr>
        <tr><td class="lbl">Telefone</td><td>(91) 98551-2757</td></tr>
      </table>

      <h2>Dados do cliente</h2>
      <table>
        <tr><td class="lbl">Nome</td><td>${esc(order.cliente)}</td></tr>
        <tr><td class="lbl">CPF</td><td>${esc(order.cpf||'—')}</td></tr>
        <tr><td class="lbl">Endereço</td><td>${esc(endereco)}</td></tr>
        <tr><td class="lbl">Telefone</td><td>${esc(order.telefone||'—')}</td></tr>
      </table>

      <h2>Dados do aparelho e serviço</h2>
      <table>
        <tr><td class="lbl">Aparelho / Modelo</td><td>${esc(order.aparelho)}</td></tr>
        <tr><td class="lbl">Defeito relatado</td><td>${esc(order.defeito||'—')}</td></tr>
        <tr><td class="lbl">Serviço realizado</td><td>${esc(order.observacoes||'—')}</td></tr>
        <tr><td class="lbl">Valor do serviço</td><td>${fmt(order.valorServico)}</td></tr>
        <tr><td class="lbl">Data de conclusão</td><td>${fmtDate(order.dataPagamento || order.dataAbertura)}</td></tr>
        <tr><td class="lbl">Prazo de garantia</td><td>${esc(garantiaTxt)}</td></tr>
      </table>

      <h2>Checklist de diagnóstico (teste na entrada)</h2>
      <table class="checklist-print">
        ${buildChecklistTableHtml(order)}
      </table>

      <h2>1. DA COBERTURA DA GARANTIA</h2>
      <div class="clauses">
        <p style="margin:8px 0; font-size:12px;">1.1. A garantia concedida pela TEKNO ELETRÔNICOS aplica-se exclusivamente ao serviço executado e/ou à peça, componente ou módulo substituído, conforme descrito na respectiva Ordem de Serviço.</p>
        
        <p style="margin:8px 0; font-size:12px;"><strong>1.2. Durante o prazo de garantia, serão avaliados e, quando constatada a responsabilidade do serviço ou da peça instalada, poderão ser corrigidos sem custo adicional ao cliente:</strong></p>
        <ul style="margin:4px 0 8px 20px; padding:0; font-size:12px;">
          <li>a) defeitos de funcionamento diretamente relacionados à peça ou componente substituído;</li>
          <li>b) falhas decorrentes comprovadamente de erro de instalação, montagem ou execução do serviço realizado pela assistência técnica;</li>
          <li>c) defeitos de fabricação apresentados pela peça ou componente instalado, desde que não decorrentes de dano externo, mau uso ou qualquer outra condição posterior à entrega do aparelho;</li>
          <li>d) problemas que apresentem relação direta e comprovada com o reparo realizado, desde que o aparelho permaneça nas mesmas condições em que foi entregue e não tenha sofrido intervenção posterior.</li>
        </ul>

        <p style="margin:8px 0; font-size:12px;">1.3. A garantia não representa cobertura integral do aparelho. Componentes, funções ou defeitos que não estejam relacionados ao serviço realizado ou à peça substituída não estarão automaticamente abrangidos pela garantia.</p>

        <p style="margin:8px 0; font-size:12px;">1.4. Em serviços realizados em placa, circuito eletrônico ou componentes internos, a garantia ficará limitada à área, componente ou defeito efetivamente reparado, não abrangendo outros componentes ou defeitos que venham a surgir posteriormente sem relação comprovada com o serviço executado.</p>

        <p style="margin:8px 0; font-size:12px;">1.5. A constatação de eventual defeito coberto pela garantia dependerá de avaliação técnica realizada pela TEKNO ELETRÔNICOS. O simples fato de o aparelho apresentar algum problema durante o período de garantia não significa, por si só, que o reparo será considerado coberto.</p>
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

        <p style="margin:8px 0; font-size:12px;">4.3. A TEKNO ELETRÔNICOS poderá realizar testes e procedimentos técnicos necessários para identificar a origem do problema informado pelo cliente.</p>

        <p style="margin:8px 0; font-size:12px;">4.4. Sendo constatado que o problema está abrangido pela garantia, será realizado o procedimento necessário para correção do defeito, observadas as condições técnicas aplicáveis.</p>

        <p style="margin:8px 0; font-size:12px;">4.5. Caso seja constatado que o problema não está relacionado ao serviço ou à peça anteriormente instalada, qualquer novo reparo dependerá de prévia autorização e, quando aplicável, de novo orçamento.</p>

        <p style="margin:8px 0; font-size:12px;">4.6. A garantia será considerada aplicável somente aos problemas efetivamente relacionados ao serviço realizado ou à peça substituída, não abrangendo automaticamente outros defeitos identificados durante a análise.</p>
      </div>

      <div class="sign">
        <div>Assinatura do cliente</div>
        <div>Assinatura do técnico</div>
      </div>
    </body></html>`;

  /* usa um iframe oculto em vez de window.open: no mobile, popups de nova aba
     costumam ser bloqueados ou não conseguem chamar print() corretamente */
  let printFrame = document.getElementById('printFrame');
  if(!printFrame){
    printFrame = document.createElement('iframe');
    printFrame.id = 'printFrame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);
  }
  try{
    const doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(htmlContent);
    doc.close();
    setTimeout(()=>{
      try{
        printFrame.contentWindow.focus();
        printFrame.contentWindow.print();
      }catch(e){ showToast('Não foi possível abrir a impressão neste navegador.'); }
    }, 350);
  }catch(e){ showToast('Não foi possível gerar o termo de garantia.'); }
}
