/* ============================================================
   MAQUININHA — taxas do cartão, quanto o cliente paga e quanto você recebe
   - Cada loja cadastra as taxas da própria maquininha em Minha conta (débito e crédito de 1x a 21x).
   - Na venda no cartão, o usuário escolhe débito/crédito, as parcelas e QUEM PAGA A TAXA:
       Eu assumo      -> o cliente paga o valor normal; a taxa sai do lucro.
       Repassar       -> o valor sobe para que, descontada a taxa, você receba o preço cheio.
   - As taxas ficam em profiles.maquininha (jsonb), com cópia neste aparelho como reserva.
   ============================================================ */
"use strict";
const MAQ_LS = 'olimoney_maquininha';
const MAQ_PREFS_LS = 'olimoney_card_prefs';
const MAQ_MAX_PARCELAS = 21;
/* valores iniciais (exemplo); cada loja ajusta para o seu plano em Minha conta */
const MAQ_PADRAO = {
  nome:'Ton', debito:0.0198,
  credito:{1:0.0486, 2:0.1086, 3:0.1224, 4:0.1359, 5:0.1492, 6:0.1622, 7:0.1750, 8:0.1876, 9:0.1999, 10:0.2119, 11:0.2139,
    12:0.2139, 13:0.2203, 14:0.2267, 15:0.2331, 16:0.2395, 17:0.2459, 18:0.2523, 19:0.2587, 20:0.2651, 21:0.2715}
};
let maqCache = null;

function maquinaTaxas(){
  if(maqCache) return maqCache;
  let m = null;
  { const c = typeof prefLer==='function' ? prefLer('maquininha', null) : null; if(c && typeof c==='object') m = c; }      // conta: sempre a versão mais nova
  if(!m && profile && profile.maquininha && typeof profile.maquininha==='object') m = profile.maquininha;
  if(!m){ try{ const raw = JSON.parse(localStorage.getItem(MAQ_LS)||'null'); if(raw && typeof raw==='object') m = raw; }catch(e){} }
  const padrao = !m;          // o usuário ainda não cadastrou as taxas da maquininha dele
  m = m || MAQ_PADRAO;
  const credito = {}; for(let n=1;n<=MAQ_MAX_PARCELAS;n++){ const v = Number(m.credito && m.credito[n]); credito[n] = isFinite(v) && v>=0 ? v : (MAQ_PADRAO.credito[n]); }
  const deb = Number(m.debito);
  maqCache = {padrao, nome:m.nome||'Maquininha', debito: isFinite(deb) && deb>=0 ? deb : MAQ_PADRAO.debito, credito};
  return maqCache;
}
function resetMaqCache(){ maqCache = null; }
async function saveMaquininha(m){
  maqCache = null;
  try{ localStorage.setItem(MAQ_LS, JSON.stringify(m)); }catch(e){}
  if(profile) profile.maquininha = m;
  /* guarda na conta (vale em todos os aparelhos) e, se existir, na coluna da tabela de perfil */
  const [naConta, naColuna] = await Promise.all([
    prefSalvar('maquininha', m, true),
    sb.from('profiles').update({maquininha: m}).eq('id', currentUser.id).then(r=>!r.error, ()=>false)
  ]);
  if(!naColuna && profile) delete profile.maquininha;     // sem a coluna: a leitura cai para a conta
  if(!naConta && !naColuna){
    if(profile) profile.maquininha = m;
    return 'local';
  }
  if(typeof renderBudgetCart==='function') renderBudgetCart();   // atualiza o orçamento que estiver aberto
  return 'conta';
}
/* aviso reutilizado nas telas que calculam cartão (venda, celular, orçamento) */
function maqAviso(curto){
  const t = maquinaTaxas();
  return t.padrao
    ? `<b>Taxas padrão da Ton.</b> O sistema ainda só traz as taxas da Ton, e elas variam conforme o seu plano. Se a sua maquininha for outra, cadastre as suas taxas em <b>Minha conta &gt; Maquininha de cartão</b>; senão o cálculo fica errado.`
    : (curto ? `Taxas da sua maquininha (${esc(t.nome)}), cadastradas em Minha conta.` : `Taxas da sua maquininha <b>${esc(t.nome)}</b>, cadastradas em Minha conta.`);
}
const maqPct = v => (v*100).toFixed(2).replace('.',',') + '%';

/* conta central: base = quanto você quer receber / preço de tabela */
function maqCalc(base, tipo, n, quemPaga){
  const t = maquinaTaxas();
  const fee = tipo==='debito' ? t.debito : (t.credito[n] != null ? t.credito[n] : t.credito[1]);
  base = Math.max(0, Number(base)||0);
  const clientTotal = (quemPaga==='cliente' && fee>0 && fee<1) ? Math.ceil(base/(1-fee)*100 - 1e-9)/100 : base;
  const feeAmount = Math.round(clientTotal*fee*100)/100;
  const parcelas = tipo==='credito' ? n : 1;
  return {fee, tipo, n:parcelas, quemPaga, base, clientTotal, feeAmount, liquido: Math.round((clientTotal-feeAmount)*100)/100, parcela: clientTotal/parcelas};
}

/* ---------- caixa de cartão na venda ----------
   host: elemento vazio; getBase(): valor sem taxa. Devolve {calc(), refresh()} */
function cardBox(host, getBase, onChange){
  let prefs = {tipo:'credito', n:1, quem:'loja'};
  try{ Object.assign(prefs, JSON.parse(localStorage.getItem(MAQ_PREFS_LS)||'{}')); }catch(e){}
  if(prefs.tipo!=='debito' && prefs.tipo!=='credito') prefs.tipo = 'credito';
  prefs.n = Math.min(MAQ_MAX_PARCELAS, Math.max(1, Number(prefs.n)||1));
  if(prefs.quem!=='cliente') prefs.quem = 'loja';
  const calc = ()=> maqCalc(getBase(), prefs.tipo, prefs.n, prefs.quem);
  const save = ()=>{ try{ localStorage.setItem(MAQ_PREFS_LS, JSON.stringify(prefs)); }catch(e){} };

  function render(){
    const t = maquinaTaxas(), c = calc();
    const opts = []; for(let i=1;i<=MAQ_MAX_PARCELAS;i++) opts.push(`<option value="${i}" ${i===prefs.n?'selected':''}>${i===1?'À vista (1x)':i+'x'} · taxa ${maqPct(t.credito[i])}</option>`);
    host.innerHTML = `<div class="cardbox">
      <div class="pixbox-title">Cartão · ${t.padrao ? 'taxas padrão da Ton' : esc(t.nome)}</div>
      <div class="maq-warn ${t.padrao?'on':''}">${maqAviso(true)}</div>
      <div class="chip-row" style="margin-top:0;"><button type="button" class="chip ${prefs.tipo==='debito'?'chip-on':''}" data-ctipo="debito">Débito · ${maqPct(t.debito)}</button><button type="button" class="chip ${prefs.tipo==='credito'?'chip-on':''}" data-ctipo="credito">Crédito</button></div>
      ${prefs.tipo==='credito' ? `<div class="field" style="margin-top:8px;"><label>Parcelas</label><select data-cparc>${opts.join('')}</select></div>` : ''}
      <div class="pixbox-label" style="margin-top:8px;">Quem paga a taxa da maquininha?</div>
      <div class="chip-row" style="margin-top:0;"><button type="button" class="chip ${prefs.quem==='loja'?'chip-on':''}" data-cquem="loja">Eu assumo</button><button type="button" class="chip ${prefs.quem==='cliente'?'chip-on':''}" data-cquem="cliente">Repassar ao cliente</button></div>
      <div class="cardbox-res" id="cardRes"></div>
    </div>`;
    fillRes();
  }
  function fillRes(){
    const el = host.querySelector('#cardRes'); if(!el) return;
    const c = calc();
    if(!(c.base>0)){ el.innerHTML = '<div class="subtle">Informe o valor para ver o cálculo.</div>'; return; }
    el.innerHTML = `
      <div class="cardbox-row"><span>Cliente paga</span><b class="num">${fmt(c.clientTotal)}</b></div>
      ${c.n>1 ? `<div class="cardbox-row sub"><span>${c.n}x de</span><b class="num">${fmt(c.parcela)}</b></div>` : ''}
      <div class="cardbox-row"><span>Taxa da maquininha (${maqPct(c.fee)})</span><b class="num">− ${fmt(c.feeAmount)}</b></div>
      <div class="cardbox-row sub"><span>${c.quemPaga==='cliente' ? 'A taxa já está somada no valor do cliente' : 'A taxa sai do seu lucro'}</span></div>
      <div class="cardbox-row total"><span>Você recebe</span><b class="num">${fmt(c.liquido)}</b></div>`;
  }
  host.addEventListener('click', e=>{
    const a = e.target.closest('[data-ctipo]'), b = e.target.closest('[data-cquem]');
    if(a){ prefs.tipo = a.dataset.ctipo; save(); render(); if(onChange) onChange(); }
    if(b){ prefs.quem = b.dataset.cquem; save(); render(); if(onChange) onChange(); }
  });
  host.addEventListener('change', e=>{
    if(e.target.matches('[data-cparc]')){ prefs.n = Number(e.target.value)||1; save(); fillRes(); if(onChange) onChange(); }
  });
  render();
  return {calc, refresh: fillRes};
}

/* ---------- Minha conta: taxas da maquininha ---------- */
function maqAccountHtml(){
  const t = maquinaTaxas();
  const inp = (id, v)=>`<input data-maq="${id}" type="number" min="0" max="50" step="0.01" inputmode="decimal" value="${(v*100).toFixed(2)}">`;
  let cred = ''; for(let n=1;n<=MAQ_MAX_PARCELAS;n++) cred += `<div class="field"><label>${n===1?'À vista':n+'x'} (%)</label>${inp('c'+n, t.credito[n])}</div>`;
  return `<div class="panel acc-sec" id="accMaqSec">
    <div class="acc-h">Maquininha de cartão</div>
    <div class="maq-warn on" id="accMaqStatus">${t.padrao
      ? '<b>Você ainda está usando as taxas padrão da Ton.</b> Por enquanto o sistema só traz as taxas da Ton, e elas variam conforme o plano. Se a sua maquininha for outra (Stone, PagBank, Mercado Pago, SumUp, InfinitePay...), preencha abaixo com as taxas do seu contrato e salve.'
      : 'Taxas salvas para a maquininha <b>' + esc(t.nome) + '</b>. ' + (typeof prefConta==='function' && prefConta().maquininha
          ? '<b>Guardadas na sua conta</b>: valem em todos os aparelhos. Se mudar de maquininha ou de plano, atualize aqui.'
          : '<b>Atenção:</b> estas taxas estão só neste aparelho. Toque em "Salvar taxas" para guardar na sua conta e valerem nos outros.')}</div>
    <div class="subtle" style="margin:8px 0 10px;">As taxas estão no app da sua maquininha ou no contrato. Na venda no cartão o sistema calcula quanto o cliente paga, a taxa e quanto você recebe, e deixa você escolher quem paga a taxa.</div>
    <div class="acc-grid"><div class="field"><label>Nome da maquininha</label><input data-maq="nome" maxlength="20" placeholder="Ex.: Ton, Moderninha" value="${esc(t.nome)}"></div>
      <div class="field"><label>Débito (%)</label>${inp('deb', t.debito)}</div></div>
    <div class="acc-h" style="font-size:13px;margin:6px 0;">Crédito por parcelas</div>
    <div class="maq-grid">${cred}</div>
    <div class="acc-actions"><button class="btn btn-primary" data-maq-save>${t.padrao ? 'Confirmar e salvar taxas' : 'Salvar taxas'}</button></div>
  </div>`;
}
function maqAccountBind(root){
  const sec = root.querySelector('#accMaqSec'); if(!sec) return;
  sec.querySelector('[data-maq-save]').addEventListener('click', async ()=>{
    const num = k => Number(String(sec.querySelector(`[data-maq="${k}"]`).value).replace(',','.'));
    const out = {nome: sec.querySelector('[data-maq="nome"]').value.trim() || 'Maquininha', debito: num('deb')/100, credito:{}};
    for(let n=1;n<=MAQ_MAX_PARCELAS;n++) out.credito[n] = num('c'+n)/100;
    const vals = [out.debito].concat(Object.values(out.credito));
    if(vals.some(v=>!isFinite(v) || v<0 || v>0.5)){ showToast('Confira as taxas: use números entre 0 e 50.'); return; }
    const estado = await saveMaquininha(out);
    if(estado==='local') showToast('Salvo só neste aparelho. Não deu para guardar na conta' + (prefUltimoErro ? ' (' + prefUltimoErro + ')' : '') + '. Verifique a internet e salve de novo.');
    if(estado){
      if(estado==='conta') showToast('Taxas salvas na sua conta. Valem em todos os aparelhos.');
      const st = sec.querySelector('#accMaqStatus'); if(st){ st.classList.remove('on'); st.innerHTML = 'Taxas salvas para a maquininha <b>' + esc(out.nome) + '</b>. Se mudar de maquininha ou de plano, atualize aqui.'; }
      sec.querySelector('[data-maq-save]').textContent = 'Salvar taxas';
    }
  });
}
