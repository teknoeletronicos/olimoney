/* ============================================================
   PAGAMENTO DIVIDIDO
   Uma venda/serviço pago em mais de uma forma (ex.: R$ 50 em dinheiro + R$ 100 no Pix).
   Guardamos no mesmo campo "forma de pagamento", no formato  Dinheiro:50.00|Pix:100.00
   (sem precisar de coluna nova no banco). Quem lê a forma usa formaPartes() / formaTexto().
   ============================================================ */
"use strict";
const SPLIT_FORMAS = ['Dinheiro','Pix','Cartão','Outro'];

function formaEhDividida(forma){ return typeof forma==='string' && /^[^:|]+:\d/.test(forma); }
/* devolve [{forma, valor}] — para forma simples, uma parte só com o total */
function formaPartes(forma, total){
  if(formaEhDividida(forma)){
    return forma.split('|').map(x=>{ const [f,v] = x.split(':'); return {forma:f, valor:Number(v)||0}; });
  }
  return [{forma:forma||'', valor:Number(total||0)}];
}
function formaTexto(forma){
  if(!formaEhDividida(forma)) return forma || '';
  return formaPartes(forma).map(p=>`${p.forma} ${fmt(p.valor)}`).join(' + ');
}
function formaCodificar(partes){ return partes.map(p=>`${p.forma}:${(Math.round(p.valor*100)/100).toFixed(2)}`).join('|'); }

/* caixa de campos: cada linha é uma forma + valor. opts: {getTotal, fee (calcular taxa do cartão)} */
function splitBox(host, opts){
  let rows = (opts.inicial && opts.inicial.length>=2) ? opts.inicial.map(p=>({forma:p.forma, valor:p.valor, modo:'d1'}))
    : [{forma:'Dinheiro', valor:'', modo:'d1'}, {forma:'Pix', valor:'', modo:'d1'}];
  let tocado = false;     // se o usuário já mexeu na 2ª linha, para de preencher sozinho
  const total = ()=>Number(opts.getTotal()||0);
  const modoOpts = sel=>{
    const t = maquinaTaxas(); let h = `<option value="d1" ${sel==='d1'?'selected':''}>Débito · ${maqPct(t.debito)}</option>`;
    for(let i=1;i<=MAQ_MAX_PARCELAS;i++) h += `<option value="c${i}" ${sel==='c'+i?'selected':''}>${i===1?'Crédito à vista':'Crédito '+i+'x'} · ${maqPct(t.credito[i])}</option>`;
    return h;
  };
  const taxaDe = r=>{
    if(!(opts.fee && r.forma==='Cartão')) return 0;
    const v = Number(r.valor||0); if(!(v>0)) return 0;
    const tipo = r.modo==='d1' ? 'debito' : 'credito', n = r.modo==='d1' ? 1 : Number(r.modo.slice(1))||1;
    return maqCalc(v, tipo, n, 'loja').feeAmount;
  };
  function resumo(){
    const soma = rows.reduce((s,r)=>s+Number(r.valor||0),0), tot = total(), dif = Math.round((tot-soma)*100)/100;
    const taxa = rows.reduce((s,r)=>s+taxaDe(r),0);
    const el = host.querySelector('[data-sp-sum]'); if(!el) return;
    el.innerHTML = (tot>0 ? (Math.abs(dif)<0.005 ? '<b class="sp-ok">Fechou: a soma bate com o valor.</b>'
        : dif>0 ? `Falta <b class="fb-red">${fmt(dif)}</b> para fechar ${fmt(tot)}` : `Passou <b class="fb-red">${fmt(-dif)}</b> do valor de ${fmt(tot)}`) : '')
      + (taxa>0 ? `<div class="subtle">Taxa da maquininha no cartão: ${fmt(taxa)} (sai do seu lucro)</div>` : '');
  }
  function render(){
    host.innerHTML = `<div class="splitbox"><div class="fb-title">Pagamento dividido</div>
      ${rows.map((r,i)=>`<div class="sp-row" data-i="${i}">
        <select data-sp-forma>${SPLIT_FORMAS.map(f=>`<option ${f===r.forma?'selected':''}>${f}</option>`).join('')}</select>
        <input data-sp-valor type="number" min="0" step="0.01" inputmode="decimal" placeholder="Valor" value="${r.valor===''?'':r.valor}">
        ${rows.length>2?`<button type="button" class="icon-btn" data-sp-del title="Tirar esta forma" aria-label="Tirar">✕</button>`:'<span></span>'}
        ${opts.fee && r.forma==='Cartão' ? `<select data-sp-modo class="sp-modo">${modoOpts(r.modo)}</select>` : ''}
      </div>`).join('')}
      <button type="button" class="btn btn-sm" data-sp-add>+ Adicionar outra forma</button>
      <div class="sp-sum" data-sp-sum></div>
      ${opts.fee ? '<div class="subtle">Se uma parte for no cartão, a taxa da maquininha sai do seu lucro.</div>' : ''}
    </div>`;
    resumo();
  }
  host.addEventListener('input', e=>{
    const row = e.target.closest('[data-i]'); if(!row) return; const i = Number(row.dataset.i);
    if(e.target.matches('[data-sp-valor]')){
      rows[i].valor = e.target.value;
      if(i===0 && rows.length===2 && !tocado){        // 2 formas: a segunda completa sozinha
        const rest = Math.max(0, Math.round((total()-Number(rows[0].valor||0))*100)/100);
        rows[1].valor = rest>0 ? rest : '';
        const inp = host.querySelectorAll('[data-sp-valor]')[1]; if(inp) inp.value = rows[1].valor;
      } else if(i>0) tocado = true;
      resumo(); if(opts.onChange) opts.onChange();
    }
  });
  host.addEventListener('change', e=>{
    const row = e.target.closest('[data-i]'); if(!row) return; const i = Number(row.dataset.i);
    if(e.target.matches('[data-sp-forma]')){ rows[i].forma = e.target.value; render(); if(opts.onChange) opts.onChange(); }
    if(e.target.matches('[data-sp-modo]')){ rows[i].modo = e.target.value; resumo(); if(opts.onChange) opts.onChange(); }
  });
  host.addEventListener('click', e=>{
    if(e.target.closest('[data-sp-add]')){ rows.push({forma:'Dinheiro', valor:'', modo:'d1'}); tocado = true; render(); return; }
    const d = e.target.closest('[data-sp-del]'); if(d){ rows.splice(Number(d.closest('[data-i]').dataset.i),1); render(); if(opts.onChange) opts.onChange(); }
  });
  render();
  return {
    refresh: resumo,
    /* só a taxa do cartão, para o resumo da venda (sem validar) */
    taxa: ()=>rows.reduce((s,r)=>s+taxaDe(r),0),
    read(){
      const tot = total(), partes = rows.map(r=>({forma:r.forma, valor:Math.round(Number(r.valor||0)*100)/100}));
      if(!(tot>0)) return {erro:'Informe o valor primeiro'};
      if(partes.some(p=>!(p.valor>0))) return {erro:'Preencha o valor de cada forma de pagamento'};
      const soma = partes.reduce((s,p)=>s+p.valor,0);
      if(Math.abs(soma-tot)>0.005) return {erro: soma<tot ? `Falta ${fmt(tot-soma)} para fechar o valor` : `Os valores passam ${fmt(soma-tot)} do total`};
      // junta formas repetidas
      const juntas = {}; partes.forEach(p=>{ juntas[p.forma] = (juntas[p.forma]||0) + p.valor; });
      const lista = Object.entries(juntas).map(([forma,valor])=>({forma, valor}));
      if(lista.length<2) return {erro:'Escolha formas diferentes, ou use uma forma só'};
      return {forma:formaCodificar(lista), partes:lista, taxa:rows.reduce((s,r)=>s+taxaDe(r),0)};
    }
  };
}
