/* ============================================================
   FIADO (venda a prazo)
   - Forma de pagamento "Fiado" no balcão (PDV), na OS e na venda de celular:
     o cliente pode dar uma entrada e pagar o resto depois.
   - Faturamento, lucro e Caixa do dia só contam o que o cliente realmente pagou (entrada e cada pagamento),
     no dia do pagamento; o custo entra na mesma proporção.
   - A aba "Fiado" mostra quem deve, registra cada pagamento e cobra pelo WhatsApp.
   Os dados ficam na tabela "receivables" (SQL em banco/migracoes.sql).
   ============================================================ */
"use strict";
const FIADO_FORMAS = ['Dinheiro','Pix','Cartão','Outro'];
const PAY_METHODS_FIADO = PAY_METHODS.concat(['Dividido','Fiado']);   // formas na venda/OS (Dividido: ver 26-dividido.js)
state.receivables = state.receivables || [];
let fiadoTabelaOk = true;
let fiadoErroMsg = '';          // false quando o SQL ainda não foi rodado
let fiadoFiltro = 'abertos';

const r2 = n => Math.round(Number(n||0)*100)/100;
function fiadoUid(){ try{ return crypto.randomUUID(); }catch(e){ return 'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,8); } }
function fiadoFromDb(r){
  return {id:r.id, origem:r.origem||'', origemId:r.origem_id||null, cliente:r.cliente||'', telefone:r.telefone||'',
    descricao:r.descricao||'', total:Number(r.total||0), vencimento:r.vencimento||'', data:r.data||'',
    pagamentos:Array.isArray(r.pagamentos)?r.pagamentos:[]};
}
function fiadoPago(f){ return r2(f.pagamentos.reduce((s,p)=>s+Number(p.valor||0),0)); }
function fiadoSaldo(f){ return Math.max(0, r2(f.total - fiadoPago(f))); }
function fiadoQuitado(f){ return fiadoSaldo(f) <= 0.004; }
function fiadoAtrasado(f){ return !fiadoQuitado(f) && !!f.vencimento && f.vencimento < todayISO(); }
function fiadoDiasAtraso(f){ return fiadoAtrasado(f) ? daysSince(f.vencimento) : 0; }
function addDaysISO(n){ const d = new Date(); d.setDate(d.getDate()+n); return localISODate(d); }

/* ---------- carregar ---------- */
async function fiadoCarregar(){
  try{
    const {data, error} = await sb.from('receivables').select('*').order('data', {ascending:false});
    if(error){ fiadoTabelaOk = false; fiadoErroMsg = error.message || String(error); state.receivables = []; console.warn('Tabela receivables ausente: rode o SQL de migração', error.message); return; }
    fiadoTabelaOk = true; fiadoErroMsg = '';
    state.receivables = data.map(fiadoFromDb);
    fiadoSincronizarTotais().then(()=>{ try{ renderDashboard(); }catch(e){} });
  }catch(e){ fiadoTabelaOk = false; fiadoErroMsg = e.message || String(e); }
}

/* o valor do fiado acompanha o valor da OS/venda/celular: se alguém editar o valor depois, o total do fiado é corrigido
   (senão a parte já recebida seria calculada sobre o total antigo e o lucro ficaria errado) */
function fiadoValorAtual(f){
  if(f.origem==='os'){ const o = state.orders.find(x=>x.id===f.origemId); return o ? orderRevenue(o) : null; }
  if(f.origem==='venda'){ const v = state.sales.find(x=>x.id===f.origemId); return v ? Number(v.total) : null; }
  if(f.origem==='celular'){ const d = state.devices.find(x=>x.id===f.origemId); return d && d.status==='Vendido' ? deviceRevenue(d) : null; }
  return null;
}
async function fiadoSincronizarTotais(){
  for(const f of (state.receivables||[])){
    const v = fiadoValorAtual(f);
    if(v==null || !(v>0) || Math.abs(v - Number(f.total))<0.005) continue;
    try{
      const {error} = await sb.from('receivables').update({total:r2(v)}).eq('id', f.id);
      if(!error) f.total = r2(v);
    }catch(e){ console.warn('fiado: não sincronizou total', e); }
  }
}

/* ---------- criar / receber / apagar ---------- */
async function fiadoCriar(d){
  const pags = [];
  if(d.entrada>0) pags.push({id:fiadoUid(), data:d.data, valor:r2(d.entrada), forma:d.formaEntrada||'Dinheiro', tipo:'entrada'});
  const row = {user_id:currentUser.id, origem:d.origem, origem_id:d.origemId||null, cliente:d.cliente, telefone:d.telefone||'',
    descricao:d.descricao||'', total:r2(d.total), vencimento:d.vencimento||null, data:d.data, pagamentos:pags};
  const {data, error} = await sb.from('receivables').insert(row).select().single();
  if(error) throw error;
  state.receivables.push(fiadoFromDb(Object.assign({}, row, data)));
}
async function fiadoSalvarPagamentos(f, pagamentos){
  const {error} = await sb.from('receivables').update({pagamentos}).eq('id', f.id);
  if(error) throw error;
  f.pagamentos = pagamentos;
}
/* depois de salvar a venda: cria o fiado e avisa se o banco ainda não tem a tabela */
async function fiadoCriarSeguro(d){
  try{ await fiadoCriar(d); return true; }
  catch(e){ showToast('Venda salva, mas o fiado NÃO foi registrado: ' + (e.message||e) + '. Rode o SQL de migração no Supabase.'); return false; }
}

/* ---------- caixa do dia: o que entrou de pagamentos de fiado ---------- */
function fiadoPagamentosDoDia(date){
  const out = [];
  state.receivables.forEach(f=>f.pagamentos.forEach(p=>{ if(p.data===date) out.push({f, p}); }));
  return out;
}

/* ---------- campos que aparecem quando a forma é "Fiado" ---------- */
function fiadoBox(host, opts){
  const id = 'fb'+Math.random().toString(36).slice(2,7);
  const $ = s => host.querySelector('[data-'+s+']');
  let forma = 'Dinheiro';
  host.innerHTML = `<div class="fiadobox">
    <div class="fb-title">Venda fiada</div>
    ${fiadoTabelaOk ? '' : '<div class="fb-warn">O Fiado ainda não está ativo na sua conta. Rode o SQL de migração (banco/migracoes.sql) no Supabase.</div>'}
    ${opts.askClient ? `<div class="os-row">
      <div class="field"><label>Nome do cliente</label><input data-nome autocomplete="off" placeholder="Quem vai pagar depois" value="${esc(opts.nome||'')}"></div>
      <div class="field"><label>WhatsApp</label><input data-tel inputmode="tel" placeholder="(91) 9..." value="${esc(opts.tel||'')}"></div></div>` : ''}
    <div class="os-row">
      <div class="field"><label>Entrada agora (R$)</label><input data-entrada type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00"></div>
      <div class="field"><label>Pagar até</label><input data-venc type="date" value="${addDaysISO(15)}"></div>
    </div>
    <div class="field" data-formawrap style="display:none;"><label>A entrada foi paga em</label>
      <div class="chip-row" data-chips style="margin-top:0;">${FIADO_FORMAS.map(p=>`<button type="button" class="chip ${p===forma?'chip-on':''}" data-forma="${p}">${p}</button>`).join('')}</div></div>
    <div class="fb-sum" data-sum></div>
    <div class="subtle">O faturamento, o lucro e o Caixa só contam o que o cliente pagar, no dia em que pagar.</div>
  </div>`;
  const refresh = ()=>{
    const total = Number(opts.getTotal()||0), ent = Number($('entrada').value||0);
    host.querySelector('[data-formawrap]').style.display = ent>0 ? '' : 'none';
    const saldo = Math.max(0, total-ent);
    $('sum').innerHTML = total>0 ? `Total <b>${fmt(total)}</b> · Entrada <b>${fmt(Math.min(ent,total))}</b> · Fica devendo <b class="${saldo>0?'fb-red':''}">${fmt(saldo)}</b>` : '';
  };
  host.addEventListener('input', refresh);
  host.querySelector('[data-chips]').addEventListener('click', e=>{
    const b = e.target.closest('[data-forma]'); if(!b) return; forma = b.dataset.forma;
    host.querySelectorAll('[data-chips] .chip').forEach(c=>c.classList.toggle('chip-on', c===b));
  });
  refresh();
  return {
    refresh,
    /* devolve os dados ou {erro} */
    read(extra){
      extra = extra || {};
      if(!fiadoTabelaOk) return {erro:'O Fiado ainda não está ativo: rode o SQL de migração no Supabase'};
      const total = Number(opts.getTotal()||0), entrada = r2($('entrada').value||0);
      const nome = (opts.askClient ? $('nome').value : (extra.nome||'')).trim();
      const tel = (opts.askClient ? $('tel').value : (extra.tel||'')).trim();
      if(!nome) return {erro:'Informe o nome do cliente para lançar o fiado'};
      if(!(total>0)) return {erro:'Informe o valor da venda'};
      if(entrada<0) return {erro:'A entrada não pode ser negativa'};
      if(entrada>=total) return {erro:'A entrada cobre o valor todo: escolha Dinheiro, Pix ou Cartão'};
      const vencimento = $('venc').value;
      if(!vencimento) return {erro:'Informe até quando o cliente vai pagar'};
      return {nome, tel, total, entrada, formaEntrada:forma, vencimento};
    }
  };
}

/* ---------- tela "Fiado" ---------- */
function fiadoResumo(){
  const abertos = state.receivables.filter(f=>!fiadoQuitado(f));
  const aReceber = abertos.reduce((s,f)=>s+fiadoSaldo(f),0);
  const atrasados = abertos.filter(fiadoAtrasado);
  const mes = todayISO().slice(0,7);
  let recebidoMes = 0;
  state.receivables.forEach(f=>f.pagamentos.forEach(p=>{ if((p.data||'').slice(0,7)===mes && p.tipo!=='entrada') recebidoMes += Number(p.valor||0); }));
  return {abertos, aReceber, atrasados, atrasadoValor:atrasados.reduce((s,f)=>s+fiadoSaldo(f),0), recebidoMes};
}
function fiadoLinha(f){
  const saldo = fiadoSaldo(f), quit = fiadoQuitado(f), atr = fiadoAtrasado(f);
  const pct = f.total>0 ? Math.min(100, Math.round(fiadoPago(f)/f.total*100)) : 0;
  const venc = quit ? '<span class="pill pill-ok">Quitado</span>'
    : atr ? `<span class="pill fi-late">Atrasado há ${fiadoDiasAtraso(f)} dia(s)</span>`
    : (f.vencimento===todayISO() ? '<span class="pill fi-today">Vence hoje</span>' : `<span class="pill pill-muted">Vence ${fmtDate(f.vencimento)}</span>`);
  const hist = f.pagamentos.length ? f.pagamentos.map(p=>`<div class="fi-pay"><span>${fmtDate(p.data)} · ${esc(p.forma||'')}${p.tipo==='entrada'?' · entrada':''}</span><b class="num">${fmt(p.valor)}</b><button type="button" class="icon-btn" data-fi-delpay="${f.id}|${p.id}" title="Apagar este pagamento" aria-label="Apagar pagamento">✕</button></div>`).join('') : '<div class="subtle">Nenhum pagamento ainda.</div>';
  return `<div class="fi-card ${atr?'is-late':''} ${quit?'is-done':''}" data-fi="${f.id}">
    <div class="fi-top">
      <div><div class="fi-name">${esc(f.cliente)}</div><div class="subtle">${esc(f.descricao||'—')} · ${fmtDate(f.data)}</div></div>
      <div class="fi-saldo"><div class="num ${quit?'':'fb-red'}">${fmt(saldo)}</div><div class="subtle">${quit?'pago':'a receber'} · total ${fmt(f.total)}</div></div>
    </div>
    <div class="fi-bar"><i style="width:${pct}%"></i></div>
    <div class="fi-meta">${venc}<span class="subtle">Pago ${fmt(fiadoPago(f))} de ${fmt(f.total)}</span></div>
    <div class="fi-actions">
      ${quit?'':`<button class="btn btn-sm btn-primary" type="button" data-fi-receber="${f.id}">Receber</button>
      <button class="btn btn-sm" type="button" data-fi-cobrar="${f.id}" style="color:#1FA855;">Cobrar no WhatsApp</button>
      <button class="btn btn-sm" type="button" data-fi-venc="${f.id}">Mudar data</button>`}
      <details class="fi-hist"><summary>Pagamentos (${f.pagamentos.length})</summary>${hist}
        <button class="btn btn-sm btn-danger" type="button" data-fi-del="${f.id}" style="margin-top:8px;">Apagar este fiado</button></details>
    </div></div>`;
}
function renderFiado(){
  const el = document.getElementById('fiadoBody'); if(!el) return;
  const q = (document.getElementById('fiadoSearch')||{}).value || '';
  const s = fiadoResumo();
  document.getElementById('fiadoKpis').innerHTML = `
    <div class="kpi k-expense"><div class="kpi-label">Total a receber</div><div class="kpi-value num">${fmt(s.aReceber)}</div><div class="kpi-note">${s.abertos.length} cliente(s) devendo</div></div>
    <div class="kpi k-expense"><div class="kpi-label">Em atraso</div><div class="kpi-value num ${s.atrasados.length?'fb-red':''}">${fmt(s.atrasadoValor)}</div><div class="kpi-note">${s.atrasados.length} fiado(s) vencido(s)</div></div>
    <div class="kpi k-profit"><div class="kpi-label">Recebido neste mês</div><div class="kpi-value num">${fmt(s.recebidoMes)}</div><div class="kpi-note">Pagamentos de fiado</div></div>`;
  document.querySelectorAll('#fiadoFilters [data-fi-filtro]').forEach(b=>b.classList.toggle('chip-on', b.dataset.fiFiltro===fiadoFiltro));
  if(!fiadoTabelaOk){
    el.innerHTML = `<div class="empty"><div class="empty-title">O Fiado ainda não foi ativado</div><div>Rode o bloco "Fiado" do SQL de migração no Supabase e atualize a página.</div><div class="subtle" style="margin-top:8px;">Mensagem do banco: ${esc(fiadoErroMsg||'—')}</div><button class="btn btn-sm" type="button" id="fiadoRetry" style="margin-top:10px;">Tentar de novo</button></div>`;
    const rb = document.getElementById('fiadoRetry'); if(rb) rb.onclick = async ()=>{ await fiadoCarregar(); renderFiado(); };
    return;
  }
  let list = state.receivables.slice();
  if(fiadoFiltro==='abertos') list = list.filter(f=>!fiadoQuitado(f));
  else if(fiadoFiltro==='atrasados') list = list.filter(fiadoAtrasado);
  else if(fiadoFiltro==='quitados') list = list.filter(fiadoQuitado);
  if(q.trim()){ const t = q.trim().toLowerCase(); list = list.filter(f=>(f.cliente+' '+f.descricao+' '+f.telefone).toLowerCase().includes(t)); }
  list.sort((a,b)=> (fiadoQuitado(a)-fiadoQuitado(b)) || ((a.vencimento||'9999')<(b.vencimento||'9999')?-1:1));
  el.innerHTML = list.length ? list.map(fiadoLinha).join('')
    : `<div class="empty"><div class="empty-title">${fiadoFiltro==='quitados'?'Nenhum fiado quitado':'Ninguém devendo'}</div><div>Para vender fiado, escolha "Fiado" como forma de pagamento na venda, na OS ou na venda de celular.</div></div>`;
}

/* receber um pagamento */
function fiadoReceber(f){
  let forma = 'Pix';
  const saldo = fiadoSaldo(f);
  document.getElementById('modalTitle').textContent = 'Receber pagamento';
  document.getElementById('modalBody').innerHTML = `
    <div style="font-size:15px;margin-bottom:4px;"><b>${esc(f.cliente)}</b></div>
    <div class="subtle" style="margin-bottom:10px;">${esc(f.descricao||'')} · deve ${fmt(saldo)}</div>
    <div class="os-row">
      <div class="field"><label for="fr_valor">Valor recebido (R$)</label><input id="fr_valor" type="number" min="0" step="0.01" inputmode="decimal" value="${saldo.toFixed(2)}"></div>
      <div class="field"><label for="fr_data">Data</label><input id="fr_data" type="date" value="${todayISO()}"></div>
    </div>
    <div class="field"><label>Como pagou?</label><div class="chip-row" id="fr_chips" style="margin-top:0;">${FIADO_FORMAS.map(p=>`<button type="button" class="chip ${p===forma?'chip-on':''}" data-forma="${p}">${p}</button>`).join('')}</div></div>
    <div class="subtle" id="fr_rest"></div>`;
  const upd = ()=>{ const v = Number(document.getElementById('fr_valor').value||0);
    document.getElementById('fr_rest').textContent = v>0 ? (v>=saldo-0.004 ? 'Com este pagamento o fiado fica quitado.' : `Depois deste pagamento ainda falta ${fmt(saldo-v)}.`) : ''; };
  document.getElementById('fr_valor').addEventListener('input', upd); upd();
  document.getElementById('fr_chips').addEventListener('click', e=>{
    const b = e.target.closest('[data-forma]'); if(!b) return; forma = b.dataset.forma;
    document.querySelectorAll('#fr_chips .chip').forEach(c=>c.classList.toggle('chip-on', c===b));
  });
  openModal(async ()=>{
    const v = r2(document.getElementById('fr_valor').value||0);
    if(!(v>0)){ showToast('Informe o valor recebido'); return false; }
    if(v>saldo+0.004){ showToast('O valor é maior do que o cliente deve (' + fmt(saldo) + ')'); return false; }
    const pags = f.pagamentos.concat([{id:fiadoUid(), data:document.getElementById('fr_data').value||todayISO(), valor:v, forma, tipo:'pagamento'}]);
    try{ await fiadoSalvarPagamentos(f, pags); }catch(e){ showToast('Erro: '+e.message); return false; }
    renderFiado(); if(typeof renderAlerts==='function') renderAlerts();
    showToast(fiadoQuitado(f) ? 'Fiado quitado!' : 'Pagamento registrado');
    return true;
  });
  document.getElementById('modalSave').textContent = 'Confirmar recebimento';
}

function fiadoCobrar(f){
  const phone = typeof formatPhoneForWhatsapp==='function' ? formatPhoneForWhatsapp(f.telefone) : '';
  const loja = BUSINESS_DISPLAY_NAME || 'nossa loja';
  const saldo = fiadoSaldo(f);
  const atr = fiadoAtrasado(f);
  const msg = atr
    ? `Oi, ${f.cliente}! Tudo bem? Aqui é da ${loja}.\n\nPassando para lembrar do pagamento de ${fmt(saldo)} (${f.descricao||'sua compra'}), que venceu em ${fmtDate(f.vencimento)}. Consegue acertar hoje? Se já pagou, me avisa por favor.`
    : `Oi, ${f.cliente}! Tudo bem? Aqui é da ${loja}.\n\nSó lembrando do pagamento de ${fmt(saldo)} (${f.descricao||'sua compra'}) combinado para ${fmtDate(f.vencimento)}. Qualquer dúvida é só chamar.`;
  if(!phone){ showToast('Esse fiado não tem WhatsApp. Edite o cliente na OS ou cadastre o número.'); return; }
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const url = (isMobile ? 'https://wa.me/' + phone + '?text=' : 'https://web.whatsapp.com/send?phone=' + phone + '&text=') + encodeURIComponent(msg);
  window.open(url, '_blank', 'noopener');
}

function fiadoMudarVenc(f){
  document.getElementById('modalTitle').textContent = 'Nova data para pagar';
  document.getElementById('modalBody').innerHTML = `<div class="subtle" style="margin-bottom:8px;">${esc(f.cliente)} · deve ${fmt(fiadoSaldo(f))}</div>
    <div class="field"><label for="fv_data">Pagar até</label><input id="fv_data" type="date" value="${f.vencimento||addDaysISO(7)}"></div>`;
  openModal(async ()=>{
    const v = document.getElementById('fv_data').value; if(!v){ showToast('Informe a data'); return false; }
    const {error} = await sb.from('receivables').update({vencimento:v}).eq('id', f.id);
    if(error){ showToast('Erro: '+error.message); return false; }
    f.vencimento = v; renderFiado(); if(typeof renderAlerts==='function') renderAlerts(); showToast('Data atualizada'); return true;
  });
}

async function fiadoApagar(f){
  if(!confirm(`Apagar o fiado de ${f.cliente}? A venda continua registrada; só some a cobrança e os pagamentos lançados aqui.`)) return;
  const {error} = await sb.from('receivables').delete().eq('id', f.id);
  if(error){ showToast('Erro: '+error.message); return; }
  state.receivables = state.receivables.filter(x=>x.id!==f.id);
  renderFiado(); if(typeof renderAlerts==='function') renderAlerts(); showToast('Fiado apagado');
}
async function fiadoApagarPagamento(f, pid){
  if(!confirm('Apagar este pagamento? O saldo do cliente volta a subir.')) return;
  try{ await fiadoSalvarPagamentos(f, f.pagamentos.filter(p=>p.id!==pid)); }catch(e){ showToast('Erro: '+e.message); return; }
  renderFiado(); if(typeof renderAlerts==='function') renderAlerts();
}

document.addEventListener('click', e=>{
  const g = k => e.target.closest('['+k+']');
  const find = id => state.receivables.find(f=>f.id===id);
  let b;
  if((b=g('data-fi-receber'))) return fiadoReceber(find(b.dataset.fiReceber));
  if((b=g('data-fi-cobrar'))) return fiadoCobrar(find(b.dataset.fiCobrar));
  if((b=g('data-fi-venc'))) return fiadoMudarVenc(find(b.dataset.fiVenc));
  if((b=g('data-fi-del'))) return fiadoApagar(find(b.dataset.fiDel));
  if((b=g('data-fi-delpay'))){ const [fid,pid] = b.dataset.fiDelpay.split('|'); return fiadoApagarPagamento(find(fid), pid); }
  if((b=g('data-fi-filtro'))){ fiadoFiltro = b.dataset.fiFiltro; return renderFiado(); }
});
document.getElementById('fiadoSearch').addEventListener('input', renderFiado);
