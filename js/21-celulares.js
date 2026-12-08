/* ============================================================
   CELULARES PARA REVENDA — lista, cadastro e custos
   Cada aparelho usado é único (IMEI, estado, custo próprio), por isso não
   entra no Estoque de produtos. Aqui você acompanha: compra -> preparação ->
   à venda -> reservado -> vendido, com o lucro real de cada aparelho.
   Venda, anúncio e impressões estão em 21b-celulares-venda.js.
   ============================================================ */
"use strict";
const DEVICE_STATUSES = ['Em preparação','À venda','Reservado','Vendido'];
const DEVICE_STAGES = [
  {key:'estoque', label:'No estoque', test:d=>d.status!=='Vendido'},
  {key:'Em preparação', label:'Em preparação', test:d=>d.status==='Em preparação'},
  {key:'À venda', label:'À venda', test:d=>d.status==='À venda'},
  {key:'Reservado', label:'Reservados', test:d=>d.status==='Reservado'},
  {key:'Vendido', label:'Vendidos', test:d=>d.status==='Vendido'},
  {key:'todos', label:'Todos', test:()=>true}
];
const DEVICE_NEXT = {
  'Em preparação':{to:'À venda', label:'Pronto para vender'},
  'Reservado':{to:'À venda', label:'Voltar para à venda'}
};
const IPHONE_MODELS = ['iPhone 8','iPhone 8 Plus','iPhone X','iPhone XR','iPhone XS','iPhone XS Max','iPhone 11','iPhone 11 Pro','iPhone 11 Pro Max','iPhone SE (2020)','iPhone SE (2022)','iPhone 12 mini','iPhone 12','iPhone 12 Pro','iPhone 12 Pro Max','iPhone 13 mini','iPhone 13','iPhone 13 Pro','iPhone 13 Pro Max','iPhone 14','iPhone 14 Plus','iPhone 14 Pro','iPhone 14 Pro Max','iPhone 15','iPhone 15 Plus','iPhone 15 Pro','iPhone 15 Pro Max','iPhone 16','iPhone 16 Pro'];
const DEVICE_BRANDS = ['Apple','Samsung','Motorola','Xiaomi','Realme','Infinix','LG','Asus','Outra'];
const DEVICE_STORAGE = ['32GB','64GB','128GB','256GB','512GB','1TB'];
const DEVICE_COLORS = ['Preto','Branco','Azul','Vermelho','Verde','Roxo','Rosa','Dourado','Prateado','Grafite','Titânio'];
const DEVICE_CONDITIONS = ['Novo','Seminovo','Usado'];
const DEVICE_ACCESSORIES = ['Caixa','Carregador','Cabo','Capinha','Película'];
const DEVICE_CHANNELS = ['Facebook','Instagram','WhatsApp','Loja','OLX'];
const REPAIR_QUICK = ['Tela','Bateria','Carcaça / tampa','Conector de carga','Câmera','Face ID','Película e capa','Mão de obra','Outros'];
let devicesStage = 'estoque';

const deviceSearchEl = document.getElementById('deviceSearch');
const deviceSortEl = document.getElementById('deviceSort');
[deviceSearchEl, deviceSortEl].forEach(el=>el.addEventListener('input', renderDevices));
document.getElementById('btnNewDevice').addEventListener('click', ()=>openDeviceModal());

/* IMEI tem 15 dígitos e o último é um dígito verificador (algoritmo de Luhn) */
function imeiIsValid(v){
  const s = String(v||'').replace(/\D/g,'');
  if(s.length!==15) return false;
  let sum = 0;
  for(let i=0;i<15;i++){ let n = Number(s[i]); if(i%2===1){ n*=2; if(n>9) n-=9; } sum += n; }
  return sum%10===0;
}
function deviceDaysInStock(d){
  const base = d.dataCompra || d.criadoEm || todayISO();
  const end = d.status==='Vendido' && d.dataVenda ? d.dataVenda : todayISO();
  return Math.max(0, Math.round((parseISODateLocal(end) - parseISODateLocal(base)) / 86400000));
}
function deviceProfit(d){
  if(d.status==='Vendido') return deviceRevenue(d) - deviceTotalCost(d) - Number(d.taxaMaquina||0);
  return Number(d.precoVenda||0) - deviceTotalCost(d);
}
function devicePill(status){
  const map = {'Em preparação':'pill-amber','À venda':'pill-copper','Reservado':'pill-red','Vendido':'pill-teal'};
  return `<span class="pill ${map[status]||'pill-muted'}">${esc(status)}</span>`;
}
function roundPrice(v){ return Math.ceil(v/10)*10; }

/* ---------- lista ---------- */
function renderDevices(){
  const inStock = state.devices.filter(d=>d.status!=='Vendido');
  const [from,to] = monthRange(monthISO());
  const soldMonth = state.devices.filter(d=>d.status==='Vendido' && inRange(d.dataVenda, from, to));
  const invested = inStock.reduce((s,d)=>s+deviceTotalCost(d),0);
  const expected = inStock.filter(d=>d.precoVenda>0).reduce((s,d)=>s+deviceProfit(d),0);
  const profitMonth = soldMonth.reduce((s,d)=>s+deviceProfit(d),0);
  document.getElementById('devKpiCount').textContent = inStock.length;
  document.getElementById('devKpiCountNote').textContent = `${inStock.filter(d=>d.status==='À venda').length} à venda agora`;
  document.getElementById('devKpiInvested').textContent = fmt(invested);
  document.getElementById('devKpiExpected').textContent = fmt(expected);
  document.getElementById('devKpiMonth').textContent = fmt(profitMonth);
  document.getElementById('devKpiMonthNote').textContent = `${soldMonth.length} aparelho(s) vendido(s) no mês`;

  document.getElementById('deviceStages').innerHTML = DEVICE_STAGES.map(s=>{
    const n = state.devices.filter(s.test).length;
    return `<button class="stage-chip ${devicesStage===s.key?'on':''}" data-dstage="${s.key}">${esc(s.label)} <span class="stage-n">${n}</span></button>`;
  }).join('');

  const q = (deviceSearchEl.value||'').toLowerCase().trim();
  const stage = DEVICE_STAGES.find(s=>s.key===devicesStage) || DEVICE_STAGES[0];
  let list = state.devices.filter(stage.test);
  if(q) list = list.filter(d=>[d.marca,d.modelo,d.capacidade,d.cor,d.imei,d.origemNome,d.compradorNome].join(' ').toLowerCase().includes(q));
  const sort = deviceSortEl.value;
  list.sort((a,b)=> sort==='lucro' ? deviceProfit(b)-deviceProfit(a) : sort==='modelo' ? deviceLabel(a).localeCompare(deviceLabel(b)) :
    sort==='recentes' ? ((b.dataCompra||b.criadoEm||'')<(a.dataCompra||a.criadoEm||'')?-1:1) : ((a.dataCompra||a.criadoEm||'')<(b.dataCompra||b.criadoEm||'')?-1:1));

  const el = document.getElementById('deviceList');
  if(!list.length){
    el.innerHTML = `<div class="panel"><div class="empty"><div class="empty-title">${state.devices.length?'Nenhum aparelho com esses filtros':'Nenhum celular cadastrado ainda'}</div><div>${state.devices.length?'Troque a etapa ou limpe a busca.':'Toque em "Novo celular" para cadastrar o primeiro aparelho que você comprou.'}</div></div></div>`;
    return;
  }
  el.innerHTML = list.map(deviceCardHtml).join('');
}

function deviceCardHtml(d){
  const sold = d.status==='Vendido';
  const cost = deviceTotalCost(d);
  const profit = deviceProfit(d);
  const margin = (sold ? deviceRevenue(d) : d.precoVenda) > 0 ? profit/(sold?deviceRevenue(d):d.precoVenda)*100 : 0;
  const days = deviceDaysInStock(d);
  const ageBadge = sold ? `<span class="age">vendido em ${days} ${days===1?'dia':'dias'}</span>` : `<span class="age ${days>=30?'age-late':''}">${days} ${days===1?'dia':'dias'} em estoque</span>`;
  const imeiOk = !d.imei || imeiIsValid(d.imei);
  const next = DEVICE_NEXT[d.status];
  const repairs = deviceRepairCost(d);
  const noPrice = !sold && !(d.precoVenda>0);
  const cover = deviceCover(d.id);
  const photoCount = devicePhotos(d.id).length;
  return `<article class="os-card dev-card st-dev-${d.status.normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,'-')}">
    <div class="os-card-head">
      ${cover ? `<button class="dev-thumb" data-dphotos="${d.id}" title="Ver fotos"><img src="${cover.url}" alt="" loading="lazy"></button>` :
        `<button class="dev-icon" data-dphotos="${d.id}" title="Adicionar fotos"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg></button>`}
      <div class="os-main">
        <div class="os-client">${esc(deviceLabel(d))}${d.cor?` <span class="dev-color">· ${esc(d.cor)}</span>`:''}</div>
        <div class="os-device">${esc(d.condicao)}${d.bateria!==''?` · bateria ${d.bateria}%`:''}${d.imei?` · IMEI ${esc(d.imei)}`:''}${!imeiOk?' <span class="pill pill-red">IMEI inválido?</span>':''}</div>
      </div>
      <div class="os-money">
        <div class="os-price num">${sold ? fmt(deviceRevenue(d)) : (d.precoVenda>0 ? fmt(d.precoVenda) : '<span class="subtle">sem preço</span>')}</div>
        <div class="dev-profit ${profit<0?'neg':'pos'}">${noPrice ? 'defina o preço' : `${profit<0?'- ':'+ '}${fmt(Math.abs(profit))} (${margin.toFixed(0)}%)`}</div>
      </div>
    </div>
    <div class="os-card-mid">
      <select class="os-status-select" data-dstatus="${d.id}" aria-label="Situação do aparelho">${DEVICE_STATUSES.map(s=>`<option ${d.status===s?'selected':''}>${s}</option>`).join('')}</select>
      <span class="os-meta">Custo ${fmt(cost)}${repairs>0?` (compra ${fmt(d.precoCompra)} + reparos ${fmt(repairs)})`:''}</span>
      ${ageBadge}
      ${sold?`<span class="pill pill-teal">${esc(d.compradorNome||'Comprador')} · ${fmtDate(d.dataVenda)}</span>`:''}
      ${sold && d.garantiaDias>0?`<span class="pill pill-muted">Garantia ${d.garantiaDias} dias</span>`:''}
    </div>
    <div class="os-card-actions">
      ${!sold && d.status!=='Reservado' ? `<button class="btn btn-sm btn-primary" data-dsell="${d.id}">Vender</button>`:''}
      ${d.status==='Reservado' ? `<button class="btn btn-sm btn-primary" data-dsell="${d.id}">Concluir venda</button>`:''}
      ${next ? `<button class="btn btn-sm" data-dnext="${d.id}">${next.label}</button>`:''}
      ${d.status==='À venda' ? `<button class="btn btn-sm" data-dnext-reserve="${d.id}">Reservar</button>`:''}
      <button class="btn btn-sm" data-dphotos="${d.id}">Fotos${photoCount?` (${photoCount})`:''}</button>
      ${!sold ? `<button class="btn btn-sm" data-dcost="${d.id}">+ Custos</button><button class="btn btn-sm" data-dad="${d.id}">Anúncio</button>`:''}
      ${sold ? `<button class="btn btn-sm" data-dterm-sale="${d.id}">Termo de venda</button><button class="btn btn-sm" data-dundo="${d.id}">Desfazer venda</button>`:''}
      <span class="os-icons">
        <button class="icon-btn" title="Termo de compra (do vendedor)" data-dterm-buy="${d.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg></button>
        <button class="icon-btn" title="Editar" data-dedit="${d.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
        <button class="icon-btn btn-danger" title="Excluir" data-ddel="${d.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
      </span>
    </div>
  </article>`;
}

/* ---------- gravação ---------- */
async function saveDeviceToDb(d, editing){
  try{
    if(!editing){
      const {data, error} = await sb.from('devices').insert(Object.assign(deviceToDb(d), {user_id: currentUser.id})).select().single();
      if(error) throw error;
      return deviceFromDb(data);
    }
    const {error} = await sb.from('devices').update(deviceToDb(d)).eq('id', d.id);
    if(error) throw error;
    return d;
  }catch(e){
    if(/devices|relation|schema cache/i.test(e.message||'')) throw new Error('A tabela de celulares ainda não existe no Supabase. Rode o arquivo migracoes.sql no SQL Editor.');
    throw e;
  }
}
async function patchDevice(d, dbFields, local){
  const {error} = await sb.from('devices').update(dbFields).eq('id', d.id);
  if(error) throw error;
  Object.assign(d, local);
}
async function changeDeviceStatus(d, status){
  if(!d || d.status===status) return;
  if(status==='Vendido'){ renderDevices(); return openSellModal(d); }
  try{
    const loc = {status}, db = {status};
    if(d.status==='Vendido'){ Object.assign(loc, {dataVenda:'', precoFinal:null, compradorNome:'', compradorTelefone:'', formaPagamento:'', taxaMaquina:0}); Object.assign(db, {data_venda:null, preco_final:null, comprador_nome:'', comprador_telefone:'', forma_pagamento:null, taxa_maquina:0}); }
    await patchDevice(d, db, loc);
    renderDevices(); renderDashboard(); showToast(`${deviceLabel(d)}: ${status}`);
  }catch(e){ showToast('Erro: ' + e.message); renderDevices(); }
}

/* ---------- cliques ---------- */
document.getElementById('deviceStages').addEventListener('click', e=>{
  const b = e.target.closest('[data-dstage]'); if(!b) return;
  devicesStage = b.dataset.dstage; renderDevices();
});
document.getElementById('deviceList').addEventListener('change', e=>{
  const sel = e.target.closest('[data-dstatus]'); if(!sel) return;
  changeDeviceStatus(state.devices.find(d=>d.id===sel.dataset.dstatus), sel.value);
});
document.getElementById('deviceList').addEventListener('click', async e=>{
  const find = attr => { const el = e.target.closest(`[${attr}]`); return el ? state.devices.find(d=>d.id===el.getAttribute(attr)) : null; };
  let d;
  if((d=find('data-dedit'))) return openDeviceModal(d);
  if((d=find('data-dsell'))) return openSellModal(d);
  if((d=find('data-dnext'))) return changeDeviceStatus(d, DEVICE_NEXT[d.status].to);
  if((d=find('data-dnext-reserve'))) return changeDeviceStatus(d, 'Reservado');
  if((d=find('data-dphotos'))) return openDevicePhotosModal(d);
  if((d=find('data-dcost'))) return openCostModal(d);
  if((d=find('data-dad'))) return openAdModal(d);
  if((d=find('data-dterm-sale'))) return printSaleTerm(d);
  if((d=find('data-dterm-buy'))) return printPurchaseTerm(d);
  if((d=find('data-dundo'))){ if(confirm('Desfazer a venda? O aparelho volta para "À venda" e o valor sai do caixa e do lucro.')) changeDeviceStatus(d, 'À venda'); return; }
  if((d=find('data-ddel')) && confirm(`Excluir ${deviceLabel(d)}${d.imei?' (IMEI '+d.imei+')':''}? Isso não pode ser desfeito.`)){
    try{
      await removeDevicePhotosFromStorage(d.id);
      const {error} = await sb.from('devices').delete().eq('id', d.id);
      if(error) throw error;
      state.devices = state.devices.filter(x=>x.id!==d.id);
      renderDevices(); renderDashboard(); showToast('Aparelho excluído');
    }catch(err){ showToast('Erro ao excluir: ' + err.message); }
  }
});

/* ---------- formulário de cadastro ---------- */
function openDeviceModal(device){
  const editing = !!device;
  const d = device ? Object.assign({}, device, {custos:(device.custos||[]).slice()}) :
    {id:null, marca:'Apple', modelo:'', capacidade:'', cor:'', imei:'', condicao:'Seminovo', bateria:'', acessorios:'',
     origemNome:'', origemTelefone:'', origemDocumento:'', dataCompra:todayISO(), precoCompra:'', custos:[], precoVenda:'', status:'Em preparação',
     anunciadoEm:'', observacoes:'', garantiaDias:30};
  const acc = new Set(String(d.acessorios||'').split(',').map(s=>s.trim()).filter(Boolean));
  const channels = new Set(String(d.anunciadoEm||'').split(',').map(s=>s.trim()).filter(Boolean));
  let condicao = d.condicao;

  document.querySelector('#modalBackdrop .modal').classList.add('modal-wide');
  document.getElementById('modalTitle').textContent = editing ? `Editar ${deviceLabel(d)}` : 'Novo celular para revenda';
  const chips = (list, attr, active)=> list.map(x=>`<button type="button" class="chip ${active(x)?'chip-on':''}" ${attr}="${esc(x)}">${esc(x)}</button>`).join('');
  document.getElementById('modalBody').innerHTML = `
    <div class="os-form">
      <div class="os-col">
        <div class="os-block"><div class="os-block-title">Aparelho</div>
          <div class="os-row">
            <div class="field"><label for="d_marca">Marca</label><input id="d_marca" list="devBrands" value="${esc(d.marca)}"><datalist id="devBrands">${DEVICE_BRANDS.map(b=>`<option value="${b}"></option>`).join('')}</datalist></div>
            <div class="field"><label for="d_modelo">Modelo</label><input id="d_modelo" list="devModels" value="${esc(d.modelo)}" placeholder="Ex: iPhone 11"><datalist id="devModels">${IPHONE_MODELS.map(b=>`<option value="${b}"></option>`).join('')}</datalist></div>
          </div>
          <div class="field"><label>Capacidade</label>
            <div class="chip-row" id="d_storageChips" style="margin-top:0;">${chips(DEVICE_STORAGE,'data-storage',x=>x===d.capacidade)}</div>
            <input id="d_capacidade" value="${esc(d.capacidade)}" placeholder="Ou digite" style="margin-top:6px;">
          </div>
          <div class="os-row">
            <div class="field"><label for="d_cor">Cor</label><input id="d_cor" list="devColors" value="${esc(d.cor)}"><datalist id="devColors">${DEVICE_COLORS.map(b=>`<option value="${b}"></option>`).join('')}</datalist></div>
            <div class="field"><label for="d_bateria">Saúde da bateria (%)</label><input id="d_bateria" type="number" min="0" max="100" inputmode="numeric" value="${d.bateria}"></div>
          </div>
          <div class="field"><label for="d_imei">IMEI</label><input id="d_imei" inputmode="numeric" maxlength="17" value="${esc(d.imei)}" placeholder="15 dígitos (disque *#06#)"><div class="subtle" id="imeiHint"></div></div>
          <div class="field"><label>Condição</label><div class="chip-row" id="d_condChips" style="margin-top:0;">${chips(DEVICE_CONDITIONS,'data-cond',x=>x===condicao)}</div></div>
          <div class="field"><label>Acompanha</label><div class="chip-row" id="d_accChips" style="margin-top:0;">${chips(DEVICE_ACCESSORIES,'data-acc',x=>acc.has(x))}</div></div>
          <div class="field"><label for="d_obs">Observações (detalhes, riscos, histórico)</label><textarea id="d_obs" rows="2">${esc(d.observacoes)}</textarea></div>
        </div>
      </div>
      <div class="os-col">
        <div class="os-block"><div class="os-block-title">Compra</div>
          <div class="os-row">
            <div class="field"><label for="d_origem">Comprado de</label><input id="d_origem" value="${esc(d.origemNome)}" placeholder="Nome de quem vendeu"></div>
            <div class="field"><label for="d_origemTel">Telefone</label><input id="d_origemTel" inputmode="tel" value="${esc(d.origemTelefone)}"></div>
          </div>
          <div class="field"><label for="d_origemDoc">CPF / RG do vendedor</label><input id="d_origemDoc" value="${esc(d.origemDocumento||'')}" placeholder="Para o termo de compra"></div>
          <div class="os-row">
            <div class="field"><label for="d_compra">Valor pago (R$)</label><input id="d_compra" type="number" step="0.01" min="0" inputmode="decimal" value="${d.precoCompra}"></div>
            <div class="field"><label for="d_dataCompra">Data da compra</label><input id="d_dataCompra" type="date" value="${d.dataCompra||todayISO()}"></div>
          </div>
        </div>
        <div class="os-block"><div class="os-block-title">Venda</div>
          <div class="os-row">
            <div class="field"><label for="d_preco">Preço anunciado (R$)</label><input id="d_preco" type="number" step="0.01" min="0" inputmode="decimal" value="${d.precoVenda}"></div>
            <div class="field"><label for="d_status">Situação</label><select id="d_status">${DEVICE_STATUSES.filter(s=>s!=='Vendido'||d.status==='Vendido').map(s=>`<option ${d.status===s?'selected':''}>${s}</option>`).join('')}</select></div>
          </div>
          <div class="field"><label>Sugerir preço com margem de</label><div class="chip-row" id="d_markup" style="margin-top:0;">${[20,30,40,50].map(m=>`<button type="button" class="chip" data-markup="${m}">${m}%</button>`).join('')}</div></div>
          <div class="field"><label>Anunciado em</label><div class="chip-row" id="d_chanChips" style="margin-top:0;">${chips(DEVICE_CHANNELS,'data-chan',x=>channels.has(x))}</div></div>
          <div class="os-profit" id="d_profit"></div>
        </div>
        ${editing && d.custos.length ? `<div class="subtle">Este aparelho tem ${d.custos.length} custo(s) de recondicionamento (${fmt(deviceRepairCost(d))}). Use o botão "+ Custos" no cartão para alterar.</div>`:`<div class="subtle">Depois de salvar, use "+ Custos" para lançar tela, bateria e outros reparos.</div>`}
      </div>
    </div>`;

  const $ = id => document.getElementById(id);
  const toggle = (set, v, el)=>{ if(set.has(v)) set.delete(v); else set.add(v); el.classList.toggle('chip-on', set.has(v)); };
  const updateProfit = ()=>{
    const cost = Number($('d_compra').value||0) + deviceRepairCost(d);
    const price = Number($('d_preco').value||0);
    const lucro = price - cost;
    $('d_profit').innerHTML = `Custo total: <b>${fmt(cost)}</b>${price>0?` · Lucro previsto: <b style="color:${lucro<0?'var(--red)':'var(--teal)'};">${fmt(lucro)}</b> <span class="subtle">(${(lucro/price*100).toFixed(0)}% do preço)</span>`:''}`;
  };
  const updateImei = ()=>{
    const v = $('d_imei').value.replace(/\D/g,'');
    const dup = v && state.devices.find(x=>x.id!==d.id && x.imei && x.imei.replace(/\D/g,'')===v);
    $('imeiHint').textContent = !v ? '' : dup ? `Atenção: este IMEI já está cadastrado (${deviceLabel(dup)}).` : v.length<15 ? `${v.length}/15 dígitos` : imeiIsValid(v) ? 'IMEI válido.' : 'IMEI com dígito verificador inválido: confira.';
    $('imeiHint').style.color = dup || (v.length===15 && !imeiIsValid(v)) ? 'var(--red)' : '';
  };
  ['d_compra','d_preco'].forEach(id=>$(id).addEventListener('input', updateProfit));
  $('d_imei').addEventListener('input', updateImei);
  updateProfit(); updateImei();

  document.querySelector('.os-form').addEventListener('click', e=>{
    const st = e.target.closest('[data-storage]');
    if(st){ $('d_capacidade').value = st.dataset.storage; document.querySelectorAll('#d_storageChips .chip').forEach(c=>c.classList.toggle('chip-on', c===st)); return; }
    const cd = e.target.closest('[data-cond]');
    if(cd){ condicao = cd.dataset.cond; document.querySelectorAll('#d_condChips .chip').forEach(c=>c.classList.toggle('chip-on', c===cd)); return; }
    const ac = e.target.closest('[data-acc]'); if(ac) return toggle(acc, ac.dataset.acc, ac);
    const ch = e.target.closest('[data-chan]'); if(ch) return toggle(channels, ch.dataset.chan, ch);
    const mk = e.target.closest('[data-markup]');
    if(mk){
      const cost = Number($('d_compra').value||0) + deviceRepairCost(d);
      if(!(cost>0)){ showToast('Informe o valor pago primeiro'); return; }
      $('d_preco').value = roundPrice(cost*(1+Number(mk.dataset.markup)/100)); updateProfit();
    }
  });
  $('d_capacidade').addEventListener('input', ()=>document.querySelectorAll('#d_storageChips .chip').forEach(c=>c.classList.toggle('chip-on', c.dataset.storage===$('d_capacidade').value.trim())));

  openModal(async ()=>{
    const modelo = $('d_modelo').value.trim();
    if(!modelo){ showToast('Informe o modelo do celular'); $('d_modelo').focus(); return false; }
    const imei = $('d_imei').value.replace(/\D/g,'');
    const dup = imei && state.devices.find(x=>x.id!==d.id && x.imei && x.imei.replace(/\D/g,'')===imei);
    if(dup && !confirm(`Já existe um aparelho com este IMEI (${deviceLabel(dup)}). Salvar mesmo assim?`)) return false;
    if(imei && !imeiIsValid(imei) && !confirm('O IMEI parece inválido (dígito verificador não confere). Salvar mesmo assim?')) return false;
    const updated = Object.assign({}, d, {
      marca:$('d_marca').value.trim(), modelo, capacidade:$('d_capacidade').value.trim(), cor:$('d_cor').value.trim(), imei,
      condicao, bateria:$('d_bateria').value, acessorios:Array.from(acc).join(', '),
      origemNome:$('d_origem').value.trim(), origemTelefone:$('d_origemTel').value.trim(), origemDocumento:$('d_origemDoc').value.trim(),
      dataCompra:$('d_dataCompra').value || todayISO(), precoCompra:Number($('d_compra').value||0),
      precoVenda:Number($('d_preco').value||0), status:$('d_status').value, anunciadoEm:Array.from(channels).join(', '),
      observacoes:$('d_obs').value.trim()
    });
    try{
      const saved = await saveDeviceToDb(updated, editing);
      if(editing){ Object.assign(device, saved); } else { state.devices.unshift(saved); }
      devicesStage = (editing ? devicesStage : 'estoque');
      renderDevices(); renderDashboard();
      showToast(editing ? 'Aparelho atualizado' : 'Celular cadastrado');
      return true;
    }catch(e){ showToast(e.message); return false; }
  });
  setTimeout(()=>$('d_modelo').focus(), 80);
}

/* ---------- custos de recondicionamento ---------- */
function openCostModal(d){
  document.querySelector('#modalBackdrop .modal').classList.remove('modal-wide');
  document.getElementById('modalTitle').textContent = `Custos: ${deviceLabel(d)}`;
  let desc = '';
  const draw = ()=>{
    const total = deviceRepairCost(d);
    document.getElementById('modalBody').innerHTML = `
      <div class="cash-line"><span>Valor pago na compra</span><b class="num">${fmt(d.precoCompra)}</b></div>
      ${(d.custos||[]).map((c,i)=>`<div class="cash-line"><span>${esc(c.desc)} <span class="subtle">${c.data?fmtDate(c.data):''}</span></span><span><b class="num">${fmt(c.valor)}</b> <button class="icon-btn btn-danger" data-cdel="${i}" title="Remover">×</button></span></div>`).join('') || '<div class="subtle" style="padding:10px 0;">Nenhum custo de recondicionamento lançado.</div>'}
      <div class="cash-line"><span><b>Custo total do aparelho</b></span><b class="num">${fmt(deviceTotalCost(d))}</b></div>
      <div class="os-block" style="margin-top:14px;"><div class="os-block-title">Adicionar custo</div>
        <div class="chip-row" id="costChips" style="margin-top:0;margin-bottom:10px;">${REPAIR_QUICK.map(x=>`<button type="button" class="chip ${desc===x?'chip-on':''}" data-cq="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <div class="quote-item" style="grid-template-columns:1fr 110px auto;">
          <input id="c_desc" value="${esc(desc)}" placeholder="Descrição (peça ou serviço)" aria-label="Descrição">
          <input id="c_valor" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Valor" aria-label="Valor">
          <button type="button" class="btn btn-primary btn-sm" id="c_add">Adicionar</button>
        </div>
      </div>`;
    document.getElementById('costChips').addEventListener('click', e=>{ const b=e.target.closest('[data-cq]'); if(!b) return; desc=b.dataset.cq; document.getElementById('c_desc').value=desc; document.querySelectorAll('#costChips .chip').forEach(c=>c.classList.toggle('chip-on', c===b)); document.getElementById('c_valor').focus(); });
    document.getElementById('c_add').addEventListener('click', addCost);
    document.getElementById('c_valor').addEventListener('keydown', e=>{ if(e.key==='Enter') addCost(); });
    document.getElementById('modalBody').querySelectorAll('[data-cdel]').forEach(b=>b.addEventListener('click', ()=>removeCost(Number(b.dataset.cdel))));
  };
  const persist = async novo=>{
    try{ await patchDevice(d, {custos:novo}, {custos:novo}); renderDevices(); renderDashboard(); desc=''; draw(); }
    catch(e){ showToast('Erro: ' + e.message); }
  };
  const addCost = ()=>{
    const text = document.getElementById('c_desc').value.trim();
    const valor = Number(document.getElementById('c_valor').value||0);
    if(!text){ showToast('Descreva o custo'); return; }
    if(!(valor>0)){ showToast('Informe o valor'); return; }
    persist((d.custos||[]).concat([{desc:text, valor, data:todayISO()}]));
  };
  const removeCost = i=>{ const c = d.custos[i]; if(c && confirm(`Remover o custo "${c.desc}" (${fmt(c.valor)})?`)) persist(d.custos.filter((_,k)=>k!==i)); };
  draw();
  document.getElementById('modalSave').style.display = 'none';
  document.getElementById('modalCancel').textContent = 'Fechar';
  openModal(async ()=>true);
}
