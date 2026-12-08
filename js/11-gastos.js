/* ============================================================
   GASTOS
   Despesas do negócio, organizadas por mês:
   navegação de mês, resumo por categoria, busca, "copiar fixos do mês anterior"
   e opção de repetir um gasto pelos próximos meses.
   ============================================================ */
"use strict";
const EXPENSE_CATEGORIES = ['Aluguel','Energia','Água','Internet/Telefone','Fornecedores','Salários','Marketing','Manutenção','Outros'];
const FIXED_CATEGORIES = ['Aluguel','Energia','Água','Internet/Telefone','Salários'];
const CAT_COLORS = {'Aluguel':'#2F5BFF','Energia':'#D18A12','Água':'#1E9BC4','Internet/Telefone':'#7A52D1','Fornecedores':'#12805C','Salários':'#C8372D','Marketing':'#D1559B','Manutenção':'#6B7A8A','Outros':'#9AA5B1'};
let expenseCatFilter = '';

const expMonthEl = document.getElementById('expMonth');
const expSearchEl = document.getElementById('expenseSearch');
expMonthEl.value = monthISO();
expMonthEl.addEventListener('change', ()=>{ if(!expMonthEl.value) expMonthEl.value = monthISO(); renderExpenses(); });
expSearchEl.addEventListener('input', renderExpenses);
document.getElementById('expPrev').addEventListener('click', ()=>shiftExpMonth(-1));
document.getElementById('expNext').addEventListener('click', ()=>shiftExpMonth(1));
document.getElementById('btnNewExpense').addEventListener('click', ()=>openExpenseModal());
document.getElementById('btnCopyFixed').addEventListener('click', copyFixedExpenses);

function shiftExpMonth(n){
  const [y,m] = (expMonthEl.value||monthISO()).split('-').map(Number);
  const d = new Date(y, m-1+n, 1);
  expMonthEl.value = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  expenseCatFilter = '';
  renderExpenses();
}
/* soma N meses a uma data ISO mantendo o dia (31 vira o último dia do mês, se preciso) */
function addMonthsISO(iso, n){
  const [y,m,d] = iso.split('-').map(Number);
  const target = new Date(y, m-1+n, 1);
  const last = new Date(target.getFullYear(), target.getMonth()+1, 0).getDate();
  target.setDate(Math.min(d, last));
  return localISODate(target);
}
function monthLabel(ym){
  const [y,m] = ym.split('-').map(Number);
  return new Date(y, m-1, 1).toLocaleDateString('pt-BR', {month:'long', year:'numeric'});
}
function expensesOfMonth(ym){
  const [from,to] = monthRange(ym);
  return state.expenses.filter(g=>inRange(g.data, from, to));
}

function renderExpenses(){
  const ym = expMonthEl.value || monthISO();
  const monthList = expensesOfMonth(ym);
  const total = monthList.reduce((s,g)=>s+Number(g.valor),0);
  const prevYm = (()=>{ const [y,m]=ym.split('-').map(Number); const d=new Date(y,m-2,1); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; })();
  const prevTotal = expensesOfMonth(prevYm).reduce((s,g)=>s+Number(g.valor),0);

  document.getElementById('expKpiTotal').textContent = fmt(total);
  const deltaEl = document.getElementById('expKpiDelta');
  if(prevTotal>0){
    const pct = (total-prevTotal)/prevTotal*100;
    deltaEl.textContent = `${pct>0?'+':''}${pct.toFixed(0)}% em relação a ${monthLabel(prevYm)}`;
    deltaEl.style.color = pct>0 ? 'var(--red)' : 'var(--teal)';
  } else { deltaEl.textContent = 'Sem gastos no mês anterior para comparar'; deltaEl.style.color = ''; }

  /* por categoria */
  const byCat = {};
  monthList.forEach(g=>{ byCat[g.categoria] = (byCat[g.categoria]||0) + Number(g.valor); });
  const cats = Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
  document.getElementById('expKpiTop').textContent = cats.length ? cats[0][0] : '—';
  document.getElementById('expKpiTopNote').textContent = cats.length ? `${fmt(cats[0][1])} · ${(cats[0][1]/total*100).toFixed(0)}% do total` : 'Nenhum gasto no mês';
  document.getElementById('expKpiCount').textContent = monthList.length;
  document.getElementById('expKpiAvg').textContent = monthList.length ? `Média de ${fmt(total/monthList.length)} por lançamento` : '—';

  const [from,to] = monthRange(ym);
  const t = computeTotals(from, to);
  const resEl = document.getElementById('expKpiResult');
  resEl.textContent = fmt(t.profit);
  resEl.style.color = t.profit<0 ? 'var(--red)' : 'var(--ink)';

  const catsEl = document.getElementById('expCats');
  if(!cats.length){ catsEl.style.display='none'; }
  else {
    catsEl.style.display='';
    catsEl.innerHTML = `<div class="gx-cats-head"><b>Para onde foi o dinheiro</b>${expenseCatFilter?`<button class="btn btn-sm" id="expClearCat">Mostrar todas</button>`:'<span class="subtle">Toque numa categoria para filtrar</span>'}</div>` +
      cats.map(([c,v])=>`<button class="cat-row ${expenseCatFilter===c?'on':''}" data-cat="${esc(c)}">
        <span class="cat-name"><i class="dot" style="background:${CAT_COLORS[c]||'#9AA5B1'}"></i>${esc(c)}</span>
        <span class="cat-bar"><span style="width:${(v/total*100).toFixed(1)}%;background:${CAT_COLORS[c]||'#9AA5B1'}"></span></span>
        <span class="cat-val num">${fmt(v)}</span><span class="cat-pct">${(v/total*100).toFixed(0)}%</span>
      </button>`).join('');
  }

  const q = (expSearchEl.value||'').toLowerCase().trim();
  let list = monthList.slice().sort((a,b)=>(a.data||'')<(b.data||'')?1:-1);
  if(expenseCatFilter) list = list.filter(g=>g.categoria===expenseCatFilter);
  if(q) list = list.filter(g=>(g.descricao||'').toLowerCase().includes(q) || (g.categoria||'').toLowerCase().includes(q));
  document.getElementById('expenseEmpty').style.display = list.length===0 ? '' : 'none';
  document.getElementById('expenseTableBody').innerHTML = list.map(g=>`
    <tr>
      <td>${esc(g.descricao)}</td>
      <td><span class="type-badge"><i class="dot" style="background:${CAT_COLORS[g.categoria]||'#9AA5B1'}"></i>${esc(g.categoria)}</span></td>
      <td class="num">${fmtDate(g.data)}</td>
      <td class="right num" style="color:var(--red);">${fmt(g.valor)}</td>
      <td class="t-actions">
        <button class="icon-btn" title="Duplicar neste mês" data-dup-exp="${g.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
        <button class="icon-btn" title="Editar" data-edit-exp="${g.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
        <button class="icon-btn btn-danger" title="Excluir" data-del-exp="${g.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
      </td>
    </tr>`).join('');
}

document.getElementById('expCats').addEventListener('click', e=>{
  if(e.target.closest('#expClearCat')){ expenseCatFilter=''; return renderExpenses(); }
  const r = e.target.closest('[data-cat]'); if(!r) return;
  expenseCatFilter = expenseCatFilter===r.dataset.cat ? '' : r.dataset.cat;
  renderExpenses();
});

document.getElementById('expenseTableBody').addEventListener('click', async e=>{
  const ed = e.target.closest('[data-edit-exp]');
  const del = e.target.closest('[data-del-exp]');
  const dup = e.target.closest('[data-dup-exp]');
  if(ed) openExpenseModal(state.expenses.find(g=>g.id===ed.dataset.editExp));
  if(dup){
    const g = state.expenses.find(x=>x.id===dup.dataset.dupExp);
    if(g) openExpenseModal(Object.assign({}, g, {id:null, data:todayISO()}), true);
  }
  if(del){
    const g = state.expenses.find(x=>x.id===del.dataset.delExp);
    if(g && confirm(`Excluir o gasto "${g.descricao}" (${fmt(g.valor)})?`)){
      try{
        const {error} = await sb.from('expenses').delete().eq('id', g.id);
        if(error) throw error;
        state.expenses = state.expenses.filter(x=>x.id!==g.id);
        renderExpenses(); renderDashboard(); showToast('Gasto excluído');
      }catch(err){ showToast('Erro ao excluir: ' + err.message); }
    }
  }
});

/* copia os gastos fixos do mês anterior que ainda não existem no mês aberto */
async function copyFixedExpenses(){
  const ym = expMonthEl.value || monthISO();
  const [y,m] = ym.split('-').map(Number);
  const prev = new Date(y, m-2, 1);
  const prevYm = `${prev.getFullYear()}-${String(prev.getMonth()+1).padStart(2,'0')}`;
  const current = expensesOfMonth(ym);
  const toCopy = expensesOfMonth(prevYm).filter(g=>FIXED_CATEGORIES.includes(g.categoria) &&
    !current.some(c=>c.categoria===g.categoria && (c.descricao||'').toLowerCase()===(g.descricao||'').toLowerCase()));
  if(!toCopy.length){ showToast(`Nada para copiar de ${monthLabel(prevYm)}`); return; }
  const total = toCopy.reduce((s,g)=>s+Number(g.valor),0);
  if(!confirm(`Copiar ${toCopy.length} gasto(s) fixo(s) de ${monthLabel(prevYm)} para ${monthLabel(ym)}?\nTotal: ${fmt(total)}.\nDepois você pode ajustar os valores (energia e água mudam).`)) return;
  try{
    const rows = toCopy.map(g=>Object.assign(expenseToDb(Object.assign({}, g, {data:addMonthsISO(g.data, 1)})), {user_id: currentUser.id}));
    const {data, error} = await sb.from('expenses').insert(rows).select();
    if(error) throw error;
    (data||[]).forEach(r=>state.expenses.push(expenseFromDb(r)));
    renderExpenses(); renderDashboard(); showToast(`${toCopy.length} gasto(s) copiado(s)`);
  }catch(e){ showToast('Erro ao copiar: ' + e.message); }
}

function openExpenseModal(expense, asNew){
  const editing = !!expense && !asNew;
  expense = expense || {id:null, descricao:'', categoria:'Outros', valor:0, data:todayISO()};
  let cat = expense.categoria;
  document.getElementById('modalTitle').textContent = editing ? 'Editar gasto' : 'Novo gasto';
  const descs = Array.from(new Set(state.expenses.map(g=>g.descricao).filter(Boolean))).sort();
  document.getElementById('modalBody').innerHTML = `
    <div class="field"><label for="f_desc">Descrição</label>
      <input id="f_desc" list="expDescList" autocomplete="off" value="${esc(expense.descricao)}" placeholder="Ex: Conta de energia">
      <datalist id="expDescList">${descs.map(d=>`<option value="${esc(d)}"></option>`).join('')}</datalist>
    </div>
    <div class="field"><label>Categoria</label>
      <div class="chip-row" id="expCatChips" style="margin-top:0;">${EXPENSE_CATEGORIES.map(c=>`<button type="button" class="chip ${c===cat?'chip-on':''}" data-catchip="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    </div>
    <div class="os-row">
      <div class="field"><label for="f_valorg">Valor (R$)</label><input id="f_valorg" type="number" step="0.01" min="0" inputmode="decimal" value="${expense.valor||''}"></div>
      <div class="field"><label for="f_datag">Data</label><input id="f_datag" type="date" value="${expense.data||todayISO()}"></div>
    </div>
    ${editing ? '' : `<div class="field"><label for="f_repeat">Repetir nos próximos meses</label>
      <select id="f_repeat"><option value="0">Só este lançamento</option>${[1,2,3,5,11].map(n=>`<option value="${n}">Mais ${n} ${n===1?'mês':'meses'}</option>`).join('')}</select>
      <div class="subtle">Útil para aluguel e internet: cria um lançamento por mês com o mesmo valor.</div></div>`}`;
  document.getElementById('expCatChips').addEventListener('click', e=>{
    const b = e.target.closest('[data-catchip]'); if(!b) return;
    cat = b.dataset.catchip;
    document.querySelectorAll('#expCatChips .chip').forEach(c=>c.classList.toggle('chip-on', c===b));
  });
  openModal(async ()=>{
    const desc = document.getElementById('f_desc').value.trim();
    const valor = Number(document.getElementById('f_valorg').value||0);
    if(!desc){ showToast('Informe a descrição do gasto'); return false; }
    if(!(valor>0)){ showToast('Informe o valor do gasto'); return false; }
    const data = document.getElementById('f_datag').value || todayISO();
    const repeat = editing ? 0 : Number(document.getElementById('f_repeat').value||0);
    const base = {descricao:desc, categoria:cat, valor, data};
    try{
      if(editing){
        const {error} = await sb.from('expenses').update(expenseToDb(base)).eq('id', expense.id);
        if(error) throw error;
        Object.assign(expense, base);
      } else {
        const rows = [];
        for(let i=0;i<=repeat;i++) rows.push(Object.assign(expenseToDb(Object.assign({}, base, {data:addMonthsISO(data,i)})), {user_id: currentUser.id}));
        const {data:saved, error} = await sb.from('expenses').insert(rows).select();
        if(error) throw error;
        (saved||[]).forEach(r=>state.expenses.push(expenseFromDb(r)));
      }
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    /* mostra o mês do lançamento salvo */
    expMonthEl.value = data.slice(0,7); expenseCatFilter = '';
    renderExpenses(); renderDashboard();
    showToast(editing ? 'Gasto atualizado' : (repeat ? `Gasto lançado em ${repeat+1} meses` : 'Gasto registrado'));
    return true;
  });
  setTimeout(()=>document.getElementById('f_desc').focus(), 80);
}
