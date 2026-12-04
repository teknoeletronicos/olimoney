/* ============================================================
   GASTOS
   Despesas fixas e variáveis (aluguel, luz, fornecedores...).
   ============================================================ */
"use strict";
document.getElementById('expenseCategoryFilter').addEventListener('change', renderExpenses);
document.getElementById('btnNewExpense').addEventListener('click', ()=>openExpenseModal());

function renderExpenses(){
  const catF = document.getElementById('expenseCategoryFilter').value;
  let list = state.expenses.slice().sort((a,b)=>(a.data||'')<(b.data||'')?1:-1);
  if(catF) list = list.filter(g=>g.categoria===catF);
  const body = document.getElementById('expenseTableBody');
  document.getElementById('expenseEmpty').style.display = list.length===0 ? '' : 'none';
  body.innerHTML = list.map(g=>`
    <tr>
      <td>${esc(g.descricao)}</td>
      <td><span class="pill pill-muted">${esc(g.categoria)}</span></td>
      <td class="num">${fmtDate(g.data)}</td>
      <td class="right num" style="color:var(--red);">${fmt(g.valor)}</td>
      <td class="t-actions">
        <button class="icon-btn" title="Editar" data-edit-exp="${g.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg></button>
        <button class="icon-btn btn-danger" title="Excluir" data-del-exp="${g.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>
      </td>
    </tr>`).join('');
}
document.getElementById('expenseTableBody').addEventListener('click', async e=>{
  const ed = e.target.closest('[data-edit-exp]');
  const del = e.target.closest('[data-del-exp]');
  if(ed) openExpenseModal(state.expenses.find(g=>g.id===ed.dataset.editExp));
  if(del){
    if(confirm('Excluir este gasto?')){
      const id = del.dataset.delExp;
      try{
        const {error} = await sb.from('expenses').delete().eq('id', id);
        if(error) throw error;
        state.expenses = state.expenses.filter(g=>g.id!==id);
        renderExpenses(); renderDashboard(); showToast('Gasto excluído');
      }catch(err){ showToast('Erro ao excluir: ' + err.message); }
    }
  }
});

function openExpenseModal(expense){
  const editing = !!expense;
  expense = expense || {id:null, descricao:'', categoria:'Outros', valor:0, data:todayISO()};
  document.getElementById('modalTitle').textContent = editing ? 'Editar Gasto' : 'Novo Gasto';
  document.getElementById('modalBody').innerHTML = `
    <div class="form-grid">
      <div class="field full"><label>Descrição</label><input id="f_desc" value="${esc(expense.descricao)}" placeholder="Ex: Conta de energia"></div>
      <div class="field"><label>Categoria</label>
        <select id="f_cat">
          ${['Aluguel','Energia','Água','Internet/Telefone','Fornecedores','Salários','Marketing','Manutenção','Outros'].map(c=>`<option ${expense.categoria===c?'selected':''}>${c}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Valor (R$)</label><input id="f_valorg" type="number" step="0.01" min="0" value="${expense.valor}"></div>
      <div class="field full"><label>Data</label><input id="f_datag" type="date" value="${expense.data||todayISO()}"></div>
    </div>`;
  openModal(async ()=>{
    const desc = document.getElementById('f_desc').value.trim();
    if(!desc){ showToast('Informe a descrição do gasto'); return false; }
    expense.descricao = desc;
    expense.categoria = document.getElementById('f_cat').value;
    expense.valor = Number(document.getElementById('f_valorg').value||0);
    expense.data = document.getElementById('f_datag').value || todayISO();
    try{
      if(!editing){
        const payload = Object.assign(expenseToDb(expense), {user_id: currentUser.id});
        const {data, error} = await sb.from('expenses').insert(payload).select().single();
        if(error) throw error;
        expense.id = data.id;
        state.expenses.push(expense);
      } else {
        const {error} = await sb.from('expenses').update(expenseToDb(expense)).eq('id', expense.id);
        if(error) throw error;
      }
    }catch(e){ showToast('Erro ao salvar: ' + e.message); return false; }
    renderExpenses(); renderDashboard();
    showToast(editing ? 'Gasto atualizado' : 'Gasto registrado');
    return true;
  });
}
