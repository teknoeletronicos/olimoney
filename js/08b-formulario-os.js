/* ============================================================
   ORDENS DE SERVIÇO — FORMULÁRIO (nova OS / editar OS)
   Pensado para cadastrar um aparelho em menos de um minuto:
     - nome do cliente com sugestão (preenche telefone/CPF/endereço de OS antigas)
     - marca e defeitos comuns com um toque
     - checklist de entrada e de saída dentro de seções recolhidas
     - garantia por atalhos (30 / 60 / 90 / 180 dias)
     - opção de já imprimir o recibo de entrada ao salvar
   ============================================================ */
"use strict";

const ORDER_STATUSES = ['Aberta','Em Andamento','Aguardando Peça','Finalizada','Entregue','Cancelada'];
const PAY_METHODS = ['Dinheiro','Pix','Cartão','Outro'];
const COMMON_BRANDS = ['Samsung','Motorola','Xiaomi','Apple','Realme','Infinix','LG','Positivo','Asus','Outra'];
const COMMON_DEFECTS = ['Tela quebrada','Não carrega','Bateria viciada','Não liga','Caiu na água','Sem áudio','Touch falhando','Câmera com defeito','Revisão geral'];

/* marcas já usadas nas suas OS aparecem primeiro nas sugestões e no filtro */
function orderBrands(){
  const used = state.orders.map(o=>o.marca).filter(Boolean);
  return Array.from(new Set([...used, ...COMMON_BRANDS])).sort((a,b)=>a.localeCompare(b));
}

function checklistProgress(cl){
  const done = CHECKLIST_ITEMS.filter(it=> cl[it.key] && cl[it.key]!=='nt').length;
  return `${done}/${CHECKLIST_ITEMS.length} testados`;
}

function openOrderModal(orderOrPrefill, forceNew){
  const editing = !!orderOrPrefill && !forceNew;
  const defaults = {id:null, cliente:'', telefone:'', telefone2:'', cpf:'', rua:'', numero:'', bairro:'', senhaAparelho:'',
    marca:'', aparelho:'', defeito:'', valorServico:0, custoPecas:0,
    status:'Aberta', dataAbertura:todayISO(), pago:false, dataPagamento:'', observacoes:'',
    garantiaDias:90, garantiaAte:'', retornouGarantia:false, dataRetornoGarantia:'', formaPagamento:'', checklist:{}, checklistSaida:{}};
  const order = editing ? orderOrPrefill : Object.assign({}, defaults, orderOrPrefill||{});

  /* cópias de trabalho dos checklists (só valem se o usuário salvar) */
  const makeState = src => { const s = {}; CHECKLIST_ITEMS.forEach(it=> s[it.key] = (src && src[it.key]) || 'nt'); return s; };
  const checks = { entrada: makeState(order.checklist), saida: makeState(order.checklistSaida) };

  document.querySelector('#modalBackdrop .modal').classList.add('modal-wide');
  document.getElementById('modalTitle').textContent = editing ? `Editar OS #${orderShortId(order)}` : 'Nova ordem de serviço';

  const hasAddress = order.rua || order.numero || order.bairro;
  document.getElementById('modalBody').innerHTML = `
    <div class="os-form">
      <!-- ===== Coluna 1: cliente e aparelho ===== -->
      <div class="os-col">
        <div class="os-block">
          <div class="os-block-title">Cliente</div>
          <div class="field"><label for="f_cliente">Nome</label>
            <input id="f_cliente" list="clientNames" autocomplete="off" value="${esc(order.cliente)}" placeholder="Nome do cliente">
            <datalist id="clientNames">${Array.from(new Set(state.orders.map(o=>o.cliente).filter(Boolean))).sort().map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>
          </div>
          <div class="os-row">
            <div class="field"><label for="f_telefone2">Telefone 2 (outro contato)</label><input id="f_telefone2" inputmode="tel" value="${esc(order.telefone2||'')}" placeholder="Outra pessoa para avisar, se quiser"></div>
          </div>
          <div class="os-row">
            <div class="field"><label for="f_telefone">Telefone / WhatsApp</label><input id="f_telefone" inputmode="tel" value="${esc(order.telefone)}" placeholder="(00) 00000-0000"></div>
            <div class="field"><label for="f_cpf">CPF</label><input id="f_cpf" inputmode="numeric" value="${esc(order.cpf||'')}" placeholder="000.000.000-00"></div>
          </div>
          <details class="os-more" ${hasAddress?'open':''}>
            <summary>Endereço do cliente (opcional)</summary>
            <div class="os-row">
              <div class="field"><label for="f_rua">Rua</label><input id="f_rua" value="${esc(order.rua||'')}"></div>
              <div class="field"><label for="f_numero">Número</label><input id="f_numero" value="${esc(order.numero||'')}"></div>
            </div>
            <div class="field"><label for="f_bairro">Bairro</label><input id="f_bairro" value="${esc(order.bairro||'')}"></div>
          </details>
        </div>

        <div class="os-block">
          <div class="os-block-title">Aparelho</div>
          <div class="os-row">
            <div class="field"><label for="f_marca">Marca</label>
              <input id="f_marca" list="brandOptions" autocomplete="off" value="${esc(order.marca||'')}" placeholder="Ex: Samsung">
              <datalist id="brandOptions">${orderBrands().map(b=>`<option value="${esc(b)}"></option>`).join('')}</datalist>
            </div>
            <div class="field"><label for="f_aparelho">Modelo</label><input id="f_aparelho" value="${esc(order.aparelho)}" placeholder="Ex: A15, iPhone 12"></div>
          </div>
          <div class="field"><label for="f_senha">Senha do aparelho (uso interno)</label><input id="f_senha" value="${esc(order.senhaAparelho||'')}" placeholder="PIN / padrão"></div>
          <div class="field"><label for="f_defeito">Defeito relatado</label>
            <textarea id="f_defeito" rows="2" placeholder="Descreva o problema ou toque nas opções abaixo">${esc(order.defeito)}</textarea>
            <div class="chip-row" id="defectChips">${COMMON_DEFECTS.map(d=>`<button type="button" class="chip" data-defect="${esc(d)}">${esc(d)}</button>`).join('')}</div>
          </div>
        </div>
      </div>

      <!-- ===== Coluna 2: serviço, pagamento e garantia ===== -->
      <div class="os-col">
        <div class="os-block">
          <div class="os-block-title">Serviço e valores</div>
          <div class="os-row">
            <div class="field"><label for="f_status">Situação</label>
              <select id="f_status">${ORDER_STATUSES.map(s=>`<option ${order.status===s?'selected':''}>${s}</option>`).join('')}</select>
            </div>
            <div class="field"><label for="f_dataAbertura">Data de entrada</label><input id="f_dataAbertura" type="date" value="${order.dataAbertura||todayISO()}"></div>
          </div>
          <div class="os-row">
            <div class="field"><label for="f_valor">Valor cobrado (R$)</label><input id="f_valor" type="number" step="0.01" min="0" inputmode="decimal" value="${order.valorServico}"></div>
            <div class="field"><label for="f_custo">Custo das peças (R$)</label><input id="f_custo" type="number" step="0.01" min="0" inputmode="decimal" value="${order.custoPecas}"></div>
          </div>
          <div class="os-profit" id="osProfit"></div>
          <div class="field"><label for="f_obs">Serviço realizado / observações</label><textarea id="f_obs" rows="2">${esc(order.observacoes||'')}</textarea></div>
        </div>

        <div class="os-block">
          <div class="os-block-title">Pagamento</div>
          <label class="checkbox-row os-check"><input type="checkbox" id="f_pago" ${order.pago?'checked':''}><span><b>Cliente já pagou</b></span></label>
          <label class="checkbox-row os-check"><input type="checkbox" id="f_fiadoCk" ${order.pago && order.formaPagamento==='Fiado'?'checked':''}><span><b>Cliente vai pagar depois (fiado)</b><br><span class="subtle">Lança a entrada e a data combinada, e o resto fica na aba Fiado.</span></span></label>
          <div class="os-row" id="wrap_dataPagamento" style="${order.pago?'':'display:none;'}">
            <div class="field"><label for="f_dataPagamento">Data do pagamento</label><input id="f_dataPagamento" type="date" value="${order.dataPagamento||todayISO()}"></div>
            <div class="field"><label for="f_forma">Forma de pagamento</label><select id="f_forma"><option value="">Não informada</option>${PAY_METHODS_FIADO.map(p=>`<option ${(formaEhDividida(order.formaPagamento)?'Dividido':order.formaPagamento)===p?'selected':''}>${p}</option>`).join('')}</select></div>
          </div>
          <div id="osPixHost" style="display:none;"></div>
          <div id="osFiadoHost" style="display:none;"></div>
          <div id="osSplitHost" style="display:none;"></div>
        </div>

        <div class="os-block">
          <div class="os-block-title">Garantia</div>
          <div class="chip-row" id="warrantyChips" style="margin-top:0;">
            ${[0,30,60,90,180].map(d=>`<button type="button" class="chip" data-wdays="${d}">${d===0?'Sem garantia':d+' dias'}</button>`).join('')}
          </div>
          <div class="os-row" style="margin-top:10px;">
            <div class="field"><label for="f_garantiaDias">Prazo (dias)</label><input id="f_garantiaDias" type="number" min="0" step="1" value="${order.garantiaDias!=null?order.garantiaDias:90}"></div>
            <div class="field"><label for="f_garantiaAte">Válida até</label><input id="f_garantiaAte" type="date" value="${order.garantiaAte||''}" title="Em branco: calculado automaticamente quando a OS é paga"></div>
          </div>
          <div class="subtle">A data de validade é calculada sozinha quando a OS é marcada como paga.</div>
          <label class="checkbox-row os-check" style="margin-top:10px;"><input type="checkbox" id="f_retornouGarantia" ${order.retornouGarantia?'checked':''}><span>Aparelho retornou em garantia</span></label>
          <div class="field" id="wrap_dataRetorno" style="${order.retornouGarantia?'':'display:none;'}"><label for="f_dataRetorno">Data do retorno</label><input id="f_dataRetorno" type="date" value="${order.dataRetornoGarantia||todayISO()}"></div>
        </div>
      </div>

      <!-- ===== Checklists (largura total, recolhidos) ===== -->
      <div class="os-full">
        <details class="os-check-section" id="detEntrada">
          <summary>Checklist de entrada <span class="subtle" id="progEntrada"></span></summary>
          <div class="subtle" style="margin:6px 0;">Como o aparelho chegou, antes do reparo. Sai impresso no recibo de entrada.</div>
          <div class="check-tools"><button type="button" class="btn btn-sm" data-allok="entrada">Marcar tudo OK</button><button type="button" class="btn btn-sm" data-clear="entrada">Limpar</button></div>
          <div class="check-grid" id="checkEntrada"></div>
        </details>
        <details class="os-check-section" id="detSaida">
          <summary>Checklist de saída <span class="subtle" id="progSaida"></span></summary>
          <div class="subtle" style="margin:6px 0;">Teste final na entrega, depois do reparo. Sai impresso no termo de garantia.</div>
          <div class="check-tools"><button type="button" class="btn btn-sm" data-allok="saida">Marcar tudo OK</button><button type="button" class="btn btn-sm" data-clear="saida">Limpar</button></div>
          <div class="check-grid" id="checkSaida"></div>
        </details>
        ${editing ? '' : `<label class="checkbox-row os-check" style="margin-top:12px;"><input type="checkbox" id="f_printIntake" checked><span><b>Imprimir o recibo de entrada ao salvar</b></span></label>`}
      </div>
    </div>`;

  /* ---------- checklists ---------- */
  function renderCheck(kind){
    const wrapId = kind==='entrada' ? 'checkEntrada' : 'checkSaida';
    const s = checks[kind];
    document.getElementById(wrapId).innerHTML = CHECKLIST_ITEMS.map(it=>`
      <div class="checklist-row">
        <span class="checklist-label">${esc(it.label)}</span>
        <div class="checklist-btns">
          <button type="button" class="checklist-btn ${s[it.key]==='ok'?'active-ok':''}" data-kind="${kind}" data-check-key="${it.key}" data-check-status="ok">OK</button>
          <button type="button" class="checklist-btn ${s[it.key]==='falha'?'active-falha':''}" data-kind="${kind}" data-check-key="${it.key}" data-check-status="falha">Falha</button>
          <button type="button" class="checklist-btn ${s[it.key]==='nt'?'active-nt':''}" data-kind="${kind}" data-check-key="${it.key}" data-check-status="nt">N/T</button>
        </div>
      </div>`).join('');
    document.getElementById(kind==='entrada' ? 'progEntrada' : 'progSaida').textContent = '· ' + checklistProgress(s);
  }
  renderCheck('entrada'); renderCheck('saida');
  /* na edição de OS pronta/entregue, abre direto o checklist de saída */
  if(editing && ['Finalizada','Entregue'].includes(order.status)) document.getElementById('detSaida').open = true;
  if(!editing) document.getElementById('detEntrada').open = true;

  document.querySelector('.os-form').addEventListener('click', e=>{
    const btn = e.target.closest('[data-check-key]');
    if(btn){ checks[btn.dataset.kind][btn.dataset.checkKey] = btn.dataset.checkStatus; renderCheck(btn.dataset.kind); return; }
    const all = e.target.closest('[data-allok]');
    if(all){ CHECKLIST_ITEMS.forEach(it=> checks[all.dataset.allok][it.key]='ok'); renderCheck(all.dataset.allok); return; }
    const clr = e.target.closest('[data-clear]');
    if(clr){ CHECKLIST_ITEMS.forEach(it=> checks[clr.dataset.clear][it.key]='nt'); renderCheck(clr.dataset.clear); return; }
    const defect = e.target.closest('[data-defect]');
    if(defect){
      const ta = document.getElementById('f_defeito');
      const cur = ta.value.trim();
      if(!cur.toLowerCase().includes(defect.dataset.defect.toLowerCase())) ta.value = cur ? `${cur}; ${defect.dataset.defect}` : defect.dataset.defect;
      return;
    }
    const wd = e.target.closest('[data-wdays]');
    if(wd){ document.getElementById('f_garantiaDias').value = wd.dataset.wdays; document.getElementById('f_garantiaAte').value = ''; return; }
  });

  /* ---------- lucro estimado em tempo real ---------- */
  function updateProfit(){
    const v = Number(document.getElementById('f_valor').value||0), c = Number(document.getElementById('f_custo').value||0);
    const lucro = v - c, margem = v>0 ? lucro/v*100 : 0;
    document.getElementById('osProfit').innerHTML = `Lucro estimado: <b style="color:${lucro<0?'var(--red)':'var(--teal)'};">${fmt(lucro)}</b> <span class="subtle">(${margem.toFixed(0)}% do valor cobrado)</span>`;
  }
  ['f_valor','f_custo'].forEach(id=>document.getElementById(id).addEventListener('input', updateProfit));
  updateProfit();

  /* ---------- cliente conhecido: preenche os dados da última OS ---------- */
  document.getElementById('f_cliente').addEventListener('change', ()=>{
    if(editing) return;
    const name = document.getElementById('f_cliente').value.trim().toLowerCase();
    const prev = state.orders.filter(o=>(o.cliente||'').trim().toLowerCase()===name)
      .sort((a,b)=>(b.dataAbertura||'')<(a.dataAbertura||'')?-1:1)[0];
    if(!prev) return;
    [['f_telefone','telefone'],['f_cpf','cpf'],['f_rua','rua'],['f_numero','numero'],['f_bairro','bairro']].forEach(([id,k])=>{
      const el = document.getElementById(id); if(!el.value) el.value = prev[k]||'';
    });
    showToast('Dados do cliente preenchidos da última OS');
  });

  let osPix = null;
  const syncOsPix = ()=>{
    const on = document.getElementById('f_pago').checked && document.getElementById('f_forma').value==='Pix';
    const host = document.getElementById('osPixHost');
    host.style.display = on ? '' : 'none';
    if(on){ if(!osPix) osPix = pixBox(host, ()=>Number(document.getElementById('f_valor').value||0)); else osPix.refresh(); }
  };
  /* fiado: entrada + data combinada (se a OS já tem fiado lançado, só mostra o saldo) */
  let osFiado = null;
  const fiadoDaOs = ()=> editing ? state.receivables.find(f=>f.origem==='os' && f.origemId===order.id) : null;
  const syncOsFiado = ()=>{
    document.getElementById('f_fiadoCk').checked = document.getElementById('f_pago').checked && document.getElementById('f_forma').value==='Fiado';
    const on = document.getElementById('f_pago').checked && document.getElementById('f_forma').value==='Fiado';
    const host = document.getElementById('osFiadoHost');
    host.style.display = on ? '' : 'none';
    if(!on) return;
    const ex = fiadoDaOs();
    if(ex){ host.innerHTML = `<div class="fiadobox"><div class="fb-title">Fiado já lançado</div><div class="subtle">Saldo: <b>${fmt(fiadoSaldo(ex))}</b>. Veja e receba pagamentos na aba Fiado.</div></div>`; osFiado = null; return; }
    if(!osFiado){ osFiado = fiadoBox(host, {getTotal:()=>Number(document.getElementById('f_valor').value||0), askClient:false}); } else osFiado.refresh();
  };
  document.getElementById('f_pago').addEventListener('change', function(){
    document.getElementById('wrap_dataPagamento').style.display = this.checked ? '' : 'none';
    syncOsPix(); syncOsFiado();
  });
  document.getElementById('f_forma').addEventListener('change', ()=>{ syncOsPix(); syncOsFiado(); });
  document.getElementById('f_valor').addEventListener('input', ()=>{ if(osPix && document.getElementById('osPixHost').style.display!=='none') osPix.refresh(); if(osFiado) osFiado.refresh(); });
  /* caixinha "vai pagar depois": marca como pago na forma Fiado (ou desfaz) */
  document.getElementById('f_fiadoCk').addEventListener('change', function(){
    const pago = document.getElementById('f_pago'), forma = document.getElementById('f_forma');
    if(this.checked){ pago.checked = true; forma.value = 'Fiado'; }
    else { forma.value = ''; pago.checked = false; }
    document.getElementById('wrap_dataPagamento').style.display = pago.checked ? '' : 'none';
    syncOsPix(); syncOsFiado();
  });
  /* pagamento dividido (ex.: parte em dinheiro, parte no Pix) */
  let osSplit = null;
  const syncOsSplit = ()=>{
    const on = document.getElementById('f_pago').checked && document.getElementById('f_forma').value==='Dividido';
    const host = document.getElementById('osSplitHost'); host.style.display = on ? '' : 'none';
    if(on && !osSplit) osSplit = splitBox(host, {getTotal:()=>Number(document.getElementById('f_valor').value||0), fee:false, inicial: formaEhDividida(order.formaPagamento) ? formaPartes(order.formaPagamento) : null});
    else if(on) osSplit.refresh();
  };
  document.getElementById('f_pago').addEventListener('change', syncOsSplit);
  document.getElementById('f_forma').addEventListener('change', syncOsSplit);
  document.getElementById('f_valor').addEventListener('input', ()=>{ if(osSplit) osSplit.refresh(); });
  syncOsSplit();
  syncOsFiado();
  document.getElementById('f_retornouGarantia').addEventListener('change', function(){
    document.getElementById('wrap_dataRetorno').style.display = this.checked ? '' : 'none';
  });

  /* ---------- salvar ---------- */
  /* rascunho: se a página atualizar, devolve também o checklist do aparelho */
  if(typeof registrarRascunhoExtra==='function') registrarRascunhoExtra(
    ()=>({checks:JSON.parse(JSON.stringify(checks))}),
    x=>{ ['entrada','saida'].forEach(k=>{ if(x.checks && x.checks[k]){ Object.assign(checks[k], x.checks[k]); renderCheck(k); } }); });
  openModal(async ()=>{
    const cliente = document.getElementById('f_cliente').value.trim();
    if(!cliente){ showToast('Informe o nome do cliente'); document.getElementById('f_cliente').focus(); return false; }
    const val = id => document.getElementById(id).value.trim();

    const updated = Object.assign({}, order, {
      cliente, telefone:val('f_telefone'), telefone2:val('f_telefone2'), cpf:val('f_cpf'), rua:val('f_rua'), numero:val('f_numero'), bairro:val('f_bairro'),
      senhaAparelho:val('f_senha'), marca:val('f_marca'), aparelho:val('f_aparelho'), defeito:val('f_defeito'),
      valorServico:Number(val('f_valor')||0), custoPecas:Number(val('f_custo')||0),
      status:document.getElementById('f_status').value,
      dataAbertura:document.getElementById('f_dataAbertura').value || todayISO(),
      pago:document.getElementById('f_pago').checked,
      observacoes:val('f_obs'),
      garantiaDias:Number(val('f_garantiaDias')||0),
      retornouGarantia:document.getElementById('f_retornouGarantia').checked,
      checklist:checks.entrada, checklistSaida:checks.saida
    });
    updated.formaPagamento = updated.pago ? document.getElementById('f_forma').value : '';
    if(updated.pago && updated.formaPagamento==='Dividido'){
      const sp = osSplit ? osSplit.read() : {erro:'Preencha as formas de pagamento'};
      if(sp.erro){ showToast(sp.erro); return false; }
      updated.formaPagamento = sp.forma;
    }
    updated.dataPagamento = updated.pago ? (document.getElementById('f_dataPagamento').value || todayISO()) : '';
    updated.dataRetornoGarantia = updated.retornouGarantia ? (document.getElementById('f_dataRetorno').value || todayISO()) : '';
    updated.garantiaAte = document.getElementById('f_garantiaAte').value;
    if(!updated.garantiaAte && updated.pago && updated.garantiaDias>0) updated.garantiaAte = warrantyEndDate(updated.dataPagamento, updated.garantiaDias);

    let fi = null;
    if(updated.pago && updated.formaPagamento==='Fiado' && !fiadoDaOs()){
      fi = osFiado ? osFiado.read({nome:cliente, tel:updated.telefone}) : {erro:'Preencha os dados do fiado'};
      if(fi.erro){ showToast(fi.erro); return false; }
    }
    try{
      const saved = await saveOrderToDb(updated, editing);
      if(editing) Object.assign(order, saved); else state.orders.push(saved);
      if(fi) await fiadoCriarSeguro({origem:'os', origemId:saved.id, cliente:fi.nome, telefone:fi.tel, descricao:`${orderDeviceLabel(saved)}${saved.defeito?' — '+saved.defeito:''}`, total:fi.total, entrada:fi.entrada, formaEntrada:fi.formaEntrada, vencimento:fi.vencimento, data:updated.dataPagamento});
      if(editing) await fiadoSincronizarTotais();
      renderOrders(); renderDashboard();
      showToast(editing ? 'Ordem atualizada' : 'Ordem criada');
      const printBox = document.getElementById('f_printIntake');
      if(!editing && printBox && printBox.checked) setTimeout(()=>printIntakeReceipt(saved), 300);
      return true;
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
  });
  setTimeout(()=>document.getElementById(editing ? 'f_valor' : 'f_cliente').focus(), 80);
}

/* data de fim da garantia = data base + N dias */
function warrantyEndDate(baseISO, days){
  const d = parseISODateLocal(baseISO); d.setDate(d.getDate() + Number(days));
  return localISODate(d);
}

/* grava a OS no banco (insert ou update). Devolve o objeto salvo.
   Se o banco ainda não tem as colunas novas (marca, checklist_saida), tenta de novo sem elas
   e avisa para rodar o SQL de migração. */
async function saveOrderToDb(order, editing){
  const run = async legacy => {
    if(!editing){
      const payload = Object.assign(orderToDb(order, legacy), {user_id: currentUser.id});
      const {data, error} = await sb.from('orders').insert(payload).select().single();
      if(error) throw error;
      return Object.assign({}, order, {id:data.id});
    }
    const {error} = await sb.from('orders').update(orderToDb(order, legacy)).eq('id', order.id);
    if(error) throw error;
    return order;
  };
  try{ return await run(false); }
  catch(e){
    if(/marca|checklist_saida|forma_pagamento|telefone2/i.test(e.message||'')){
      const saved = await run(true);
      showToast('Salvo, mas sem a marca, o checklist de saída e o telefone 2: rode o SQL de migração no Supabase');
      return saved;
    }
    throw e;
  }
}
