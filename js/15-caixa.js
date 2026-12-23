/* ============================================================
   FECHAMENTO DO DIA (CAIXA)
   Mostra tudo que entrou e saiu em um dia, por forma de pagamento,
   e compara o dinheiro esperado na gaveta com o dinheiro contado.
   Os valores digitados (fundo de caixa, contado) ficam salvos neste aparelho, por dia.
   ============================================================ */
"use strict";
const cashDateEl = document.getElementById('cashDate');
cashDateEl.value = todayISO();
cashDateEl.addEventListener('change', ()=>{ if(!cashDateEl.value) cashDateEl.value = todayISO(); renderCash(); });
document.getElementById('cashPrev').addEventListener('click', ()=>shiftCashDay(-1));
document.getElementById('cashNext').addEventListener('click', ()=>shiftCashDay(1));
document.getElementById('cashToday').addEventListener('click', ()=>{ cashDateEl.value = todayISO(); renderCash(); });
document.getElementById('cashPrint').addEventListener('click', printCashClosing);
document.getElementById('cashWhats').addEventListener('click', ()=>{
  window.open('https://wa.me/?text=' + encodeURIComponent(cashSummaryText(computeCash(cashDateEl.value))), '_blank', 'noopener');
});

function shiftCashDay(n){
  const d = parseISODateLocal(cashDateEl.value || todayISO()); d.setDate(d.getDate()+n);
  cashDateEl.value = localISODate(d); renderCash();
}

const CASH_METHODS = ['Dinheiro','Pix','Cartão','Outro','Não informada'];
function cashStoreKey(date){ return 'olimoney_caixa_' + date; }
function loadCashInputs(date){
  try{ return JSON.parse(localStorage.getItem(cashStoreKey(date))||'{}'); }catch(e){ return {}; }
}
function saveCashInputs(date, data){
  try{ localStorage.setItem(cashStoreKey(date), JSON.stringify(data)); }catch(e){ /* sem armazenamento: ignora */ }
}

/* soma tudo de um dia */
function computeCash(date){
  const byMethod = {}; CASH_METHODS.forEach(m=>byMethod[m]=0);
  const lines = [];
  let fees = 0;
  state.orders.forEach(o=>{
    if(o.pago && o.dataPagamento===date && o.formaPagamento!=='Fiado'){
      formaPartes(o.formaPagamento, orderRevenue(o)).forEach(pt=>{
        const m = CASH_METHODS.includes(pt.forma) ? pt.forma : 'Não informada';
        byMethod[m] += pt.valor;
        lines.push({tipo:'Serviço', desc:`${o.cliente} — ${orderDeviceLabel(o)}`, forma:m, valor:pt.valor});
      });
    }
  });
  state.sales.forEach(s=>{
    if(s.data===date && s.formaPagamento!=='Fiado'){
      fees += Number(s.taxaMaquina||0);
      const items = state.saleItems.filter(i=>i.saleId===s.id).map(i=>`${i.quantidade}x ${i.produtoNome}`).join(', ');
      formaPartes(s.formaPagamento, Number(s.total)).forEach(pt=>{
        const m = CASH_METHODS.includes(pt.forma) ? pt.forma : 'Outro';
        byMethod[m] += pt.valor;
        lines.push({tipo:'Venda', desc:items||'Venda', forma:m, valor:pt.valor});
      });
    }
  });
  state.devices.forEach(d=>{
    if(d.status==='Vendido' && d.dataVenda===date && d.formaPagamento!=='Fiado'){
      fees += Number(d.taxaMaquina||0);
      formaPartes(d.formaPagamento, deviceRevenue(d)).forEach(pt=>{
        const m = CASH_METHODS.includes(pt.forma) ? pt.forma : 'Outro';
        byMethod[m] += pt.valor;
        lines.push({tipo:'Celular', desc:`${deviceLabel(d)}${d.cor?' '+d.cor:''}${d.compradorNome?' — '+d.compradorNome:''}`, forma:m, valor:pt.valor});
      });
    }
  });
  /* fiado: só entra no caixa o dinheiro que o cliente realmente pagou (entrada e cada pagamento) */
  if(typeof fiadoPagamentosDoDia==='function') fiadoPagamentosDoDia(date).forEach(({f,p})=>{
    const m = CASH_METHODS.includes(p.forma) ? p.forma : 'Outro';
    byMethod[m] += Number(p.valor);
    lines.push({tipo:'Fiado', desc:`${f.cliente} — ${p.tipo==='entrada'?'entrada':'pagamento'}${f.descricao?' ('+f.descricao+')':''}`, forma:m, valor:Number(p.valor)});
  });
  const expenses = state.expenses.filter(g=>g.data===date);
  expenses.forEach(g=>lines.push({tipo:'Gasto', desc:g.descricao, forma:g.categoria, valor:-Number(g.valor)}));
  const totalIn = Object.values(byMethod).reduce((a,b)=>a+b,0);
  const totalOut = expenses.reduce((s,g)=>s+Number(g.valor),0);
  return {date, byMethod, lines, fees, totalIn, totalOut, net: totalIn-totalOut, inputs: loadCashInputs(date)};
}
/* dinheiro esperado na gaveta */
function expectedCash(c){
  const fundo = Number(c.inputs.fundo||0);
  const gastosDoCaixa = c.inputs.descontarGastos ? c.totalOut : 0;
  return fundo + c.byMethod['Dinheiro'] - gastosDoCaixa;
}

function renderCash(){
  const date = cashDateEl.value || todayISO();
  const c = computeCash(date);
  const wd = parseISODateLocal(date).toLocaleDateString('pt-BR', {weekday:'long', day:'2-digit', month:'long'});
  document.getElementById('cashDayLabel').textContent = wd.charAt(0).toUpperCase() + wd.slice(1);
  document.getElementById('cashIn').textContent = fmt(c.totalIn);
  document.getElementById('cashOut').textContent = fmt(c.totalOut);
  const netEl = document.getElementById('cashNet');
  netEl.textContent = fmt(c.net); netEl.style.color = c.net<0 ? 'var(--red)' : 'var(--teal)';
  document.getElementById('cashFees').textContent = c.fees>0 ? `Taxa de maquininha do dia: ${fmt(c.fees)}` : 'Sem taxa de maquininha';

  document.getElementById('cashMethods').innerHTML = CASH_METHODS.filter(m=>c.byMethod[m]>0 || ['Dinheiro','Pix','Cartão'].includes(m)).map(m=>{
    const v = c.byMethod[m];
    return `<div class="cash-line"><span>${m}${m==='Não informada'?' <span class="subtle">(serviços sem forma registrada)</span>':''}</span><b class="num">${fmt(v)}</b></div>`;
  }).join('');

  /* gaveta */
  const box = document.getElementById('cashDrawer');
  const exp = expectedCash(c);
  box.innerHTML = `
    <div class="os-row">
      <div class="field"><label for="cashFundo">Fundo de caixa (troco inicial)</label><input id="cashFundo" type="number" step="0.01" min="0" inputmode="decimal" value="${c.inputs.fundo??''}" placeholder="0,00"></div>
      <div class="field"><label for="cashContado">Dinheiro contado na gaveta</label><input id="cashContado" type="number" step="0.01" min="0" inputmode="decimal" value="${c.inputs.contado??''}" placeholder="0,00"></div>
    </div>
    <label class="checkbox-row os-check"><input type="checkbox" id="cashDesc" ${c.inputs.descontarGastos?'checked':''}><span>Os gastos do dia saíram do dinheiro da gaveta</span></label>
    <div class="cash-line" style="margin-top:10px;"><span>Dinheiro esperado</span><b class="num">${fmt(exp)}</b></div>
    <div class="cash-diff" id="cashDiff"></div>`;
  const updateDiff = ()=>{
    const data = {fundo: document.getElementById('cashFundo').value, contado: document.getElementById('cashContado').value, descontarGastos: document.getElementById('cashDesc').checked};
    saveCashInputs(date, data);
    const cc = computeCash(date);
    const expected = expectedCash(cc);
    const el = document.getElementById('cashDiff');
    if(data.contado===''){ el.className='cash-diff'; el.textContent='Conte o dinheiro da gaveta e digite acima.'; return; }
    const diff = Number(data.contado) - expected;
    if(Math.abs(diff)<0.005){ el.className='cash-diff ok'; el.textContent='Caixa batendo certinho.'; }
    else if(diff>0){ el.className='cash-diff over'; el.textContent=`Sobrando ${fmt(diff)} na gaveta.`; }
    else { el.className='cash-diff short'; el.textContent=`Faltando ${fmt(-diff)} na gaveta.`; }
    box.querySelectorAll('.cash-line b')[0].textContent = fmt(expected);
  };
  ['cashFundo','cashContado'].forEach(id=>document.getElementById(id).addEventListener('input', updateDiff));
  document.getElementById('cashDesc').addEventListener('change', updateDiff);
  updateDiff();

  /* movimentos */
  const list = document.getElementById('cashLines');
  list.innerHTML = c.lines.length ? c.lines.map(l=>`<tr>
      <td><span class="type-badge"><i class="dot" style="background:${l.tipo==='Gasto'?'var(--red)':l.tipo==='Venda'?'var(--copper)':l.tipo==='Celular'?'var(--amber)':'var(--teal)'}"></i>${l.tipo}</span></td>
      <td>${esc(l.desc)}</td><td>${esc(l.forma)}</td>
      <td class="right num" style="color:${l.valor<0?'var(--red)':'var(--teal)'};">${l.valor<0?'- ':''}${fmt(Math.abs(l.valor))}</td></tr>`).join('')
    : `<tr><td colspan="4"><div class="empty"><div class="empty-title">Nada movimentado neste dia</div></div></td></tr>`;
}

function cashSummaryText(c){
  const exp = expectedCash(c);
  const lines = [`*Fechamento ${fmtDate(c.date)} — ${BUSINESS_DISPLAY_NAME}*`, ''];
  CASH_METHODS.forEach(m=>{ if(c.byMethod[m]>0) lines.push(`${m}: ${fmt(c.byMethod[m])}`); });
  lines.push(`*Entradas: ${fmt(c.totalIn)}*`, `Gastos: ${fmt(c.totalOut)}`, `*Saldo do dia: ${fmt(c.net)}*`);
  if(c.inputs.contado!=null && c.inputs.contado!==''){
    const diff = Number(c.inputs.contado) - exp;
    lines.push('', `Gaveta: esperado ${fmt(exp)}, contado ${fmt(Number(c.inputs.contado))} (${Math.abs(diff)<0.005?'bateu':diff>0?'sobra '+fmt(diff):'falta '+fmt(-diff)})`);
  }
  return lines.join('\n');
}

function printCashClosing(){
  const c = computeCash(cashDateEl.value || todayISO());
  const exp = expectedCash(c);
  const contado = c.inputs.contado!=null && c.inputs.contado!=='' ? Number(c.inputs.contado) : null;
  const rows = c.lines.map(l=>`<tr><td>${l.tipo}</td><td>${esc(l.desc)}</td><td>${esc(l.forma)}</td><td style="text-align:right">${l.valor<0?'- ':''}${fmt(Math.abs(l.valor))}</td></tr>`).join('');
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Fechamento ${fmtDate(c.date)}</title><style>${PRINT_CSS} td{border-bottom:1px dashed #ddd;}</style></head><body>
    <h1>Fechamento de caixa — ${fmtDate(c.date)}</h1><div class="sub">${esc(BUSINESS_DISPLAY_NAME)}</div>
    <h2>Entradas por forma de pagamento</h2>
    <table>${CASH_METHODS.filter(m=>c.byMethod[m]>0).map(m=>`<tr><td class="lbl">${m}</td><td>${fmt(c.byMethod[m])}</td></tr>`).join('')}
      <tr><td class="lbl"><b>Total de entradas</b></td><td><b>${fmt(c.totalIn)}</b></td></tr>
      <tr><td class="lbl">Gastos do dia</td><td>${fmt(c.totalOut)}</td></tr>
      <tr><td class="lbl"><b>Saldo do dia</b></td><td><b>${fmt(c.net)}</b></td></tr></table>
    <h2>Gaveta (dinheiro)</h2>
    <table><tr><td class="lbl">Fundo de caixa</td><td>${fmt(Number(c.inputs.fundo||0))}</td></tr>
      <tr><td class="lbl">Esperado</td><td>${fmt(exp)}</td></tr>
      <tr><td class="lbl">Contado</td><td>${contado==null?'—':fmt(contado)}</td></tr>
      <tr><td class="lbl">Diferença</td><td>${contado==null?'—':fmt(contado-exp)}</td></tr></table>
    <h2>Movimentos</h2><table>${rows||'<tr><td>Nada movimentado.</td></tr>'}</table>
    <div class="sign"><div>Responsável pelo caixa</div><div>Conferido por</div></div></body></html>`;
  printHtmlDocument(html, 'Não foi possível gerar o fechamento.');
}
