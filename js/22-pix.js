/* ============================================================
   PIX — QR Code e "copia e cola" na hora de receber
   - Cada loja cadastra suas contas Pix (apelido + chave) em Minha conta.
   - Na venda (balcão, celular, ordem de serviço) o usuário escolhe em qual conta
     vai receber e o QR Code já sai com o valor certo.
   - Usa o padrão BR Code do Banco Central (Pix estático). Não passa por nenhuma
     empresa de pagamento: o dinheiro cai direto na conta, sem taxa.
   - O sistema não é avisado quando o Pix cai: quem confere é o usuário no app do banco.
   Contas ficam em profiles.pix_contas (jsonb), com cópia neste aparelho como reserva.
   ============================================================ */
"use strict";
const PIX_LS = 'olimoney_pix_contas';
const PIX_LAST_LS = 'olimoney_pix_ultima';
const PIX_TIPOS = [['cpfcnpj','CPF ou CNPJ'],['celular','Celular'],['email','E-mail'],['aleatoria','Chave aleatória']];
let pixCache = null;

/* ---------- contas ---------- */
function pixContas(){
  if(pixCache) return pixCache;
  let list = null;
  { const c = typeof prefLer==='function' ? prefLer('pix_contas', null) : null; if(Array.isArray(c)) list = c; }      // conta: sempre a versão mais nova
  if(!list && profile && Array.isArray(profile.pix_contas)) list = profile.pix_contas;
  if(!list){ try{ const raw = JSON.parse(localStorage.getItem(PIX_LS)||'null'); if(Array.isArray(raw)) list = raw; }catch(e){} }
  pixCache = (list||[]).filter(c=>c && c.id && c.chave);
  return pixCache;
}
function resetPixCache(){ pixCache = null; }
async function savePixContas(list){
  pixCache = list;
  try{ localStorage.setItem(PIX_LS, JSON.stringify(list)); }catch(e){}
  if(profile) profile.pix_contas = list;
  const [naConta, naColuna] = await Promise.all([
    prefSalvar('pix_contas', list, true),
    sb.from('profiles').update({pix_contas: list}).eq('id', currentUser.id).then(r=>!r.error, ()=>false)
  ]);
  if(!naColuna && profile) delete profile.pix_contas;
  if(!naConta && !naColuna){ showToast('Salvo só neste aparelho. Verifique a internet e salve de novo para valer nos outros aparelhos.'); if(profile) profile.pix_contas = list; return false; }
  return true;
}
function pixUltima(){ try{ return localStorage.getItem(PIX_LAST_LS)||''; }catch(e){ return ''; } }
function pixLembrar(id){ try{ localStorage.setItem(PIX_LAST_LS, id); }catch(e){} }
function pixContaPadrao(){
  const list = pixContas(); if(!list.length) return null;
  return list.find(c=>c.id===pixUltima()) || list[0];
}

/* ---------- BR Code ---------- */
function pixTexto(s, max){   // maiúsculas, sem acento, só caracteres aceitos pelos bancos
  return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
}
function pixChaveNorm(tipo, chave){
  const c = String(chave||'').trim();
  if(tipo==='cpfcnpj') return c.replace(/\D/g,'');
  if(tipo==='celular'){ const d = c.replace(/\D/g,''); return '+' + (d.length>=12 && d.startsWith('55') ? d : '55'+d); }
  if(tipo==='email') return c.toLowerCase();
  return c.toLowerCase();
}
function pixChaveValida(tipo, chave){
  const c = pixChaveNorm(tipo, chave);
  if(tipo==='cpfcnpj') return c.length===11 || c.length===14;
  if(tipo==='celular') return /^\+55\d{10,11}$/.test(c);
  if(tipo==='email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length<=77;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(c);
}
function pixCrc16(str){
  let crc = 0xFFFF;
  for(let i=0;i<str.length;i++){
    crc ^= str.charCodeAt(i) << 8;
    for(let b=0;b<8;b++) crc = (crc & 0x8000) ? ((crc<<1) ^ 0x1021) & 0xFFFF : (crc<<1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4,'0');
}
function pixField(id, value){ return id + String(value.length).padStart(2,'0') + value; }

/* conta = {tipo, chave, nome, cidade}; valor em reais (0 = o cliente digita); "11" = QR estático reutilizável */
function pixPayload(conta, valor){
  const chave = pixChaveNorm(conta.tipo, conta.chave);
  const v = Number(valor||0);
  let p = pixField('00','01') + pixField('01','11')
    + pixField('26', pixField('00','br.gov.bcb.pix') + pixField('01', chave))
    + pixField('52','0000') + pixField('53','986')
    + (v>0 ? pixField('54', v.toFixed(2)) : '')
    + pixField('58','BR')
    + pixField('59', pixTexto(conta.nome,25) || 'LOJA')
    + pixField('60', pixTexto(conta.cidade,15) || 'BRASIL')
    + pixField('62', pixField('05','***'));
  p += '6304';
  return p + pixCrc16(p);
}
function pixQrSvg(text){
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for(let r=0;r<n;r++) for(let c=0;c<n;c++) if(q.isDark(r,c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n+4} ${n+4}" shape-rendering="crispEdges" role="img" aria-label="QR Code do Pix"><rect x="-2" y="-2" width="${n+4}" height="${n+4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/* ---------- formulário de conta (usado em Minha conta e na própria venda) ---------- */
function pixMask(tipo, v){
  if(tipo==='cpfcnpj'){ const d = v.replace(/\D/g,'').slice(0,14);
    return d.length<=11 ? d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2')
      : d.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/,'$1.$2.$3').replace(/\.(\d{3})(\d)/,'.$1/$2').replace(/(\d{4})(\d)/,'$1-$2'); }
  if(tipo==='celular'){ const d = v.replace(/\D/g,'').replace(/^55(?=\d{10,11}$)/,'').slice(0,11);
    return d.length>6 ? `(${d.slice(0,2)}) ${d.slice(2, d.length>10?7:6)}-${d.slice(d.length>10?7:6)}` : d.length>2 ? `(${d.slice(0,2)}) ${d.slice(2)}` : d; }
  return v.trim();
}
const PIX_PLACEHOLDER = {cpfcnpj:'000.000.000-00', celular:'(91) 90000-0000', email:'voce@email.com', aleatoria:'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'};

function pixForm(host, conta, onDone){
  const c = Object.assign({id:'', apelido:'', tipo:'celular', chave:'', nome:'', cidade:''}, conta||{});
  if(!c.id){ c.nome = c.nome || (profile && (profile.empresa||profile.nome)) || ''; c.cidade = c.cidade || (profile && profile.cidade) || ''; }
  host.innerHTML = `
    <div class="pixform">
      <div class="field"><label>Apelido da conta</label><input data-pf="apelido" maxlength="30" placeholder="Ex.: Nubank da loja" value="${esc(c.apelido)}"></div>
      <div class="os-row">
        <div class="field"><label>Tipo da chave</label><select data-pf="tipo">${PIX_TIPOS.map(t=>`<option value="${t[0]}" ${t[0]===c.tipo?'selected':''}>${t[1]}</option>`).join('')}</select></div>
        <div class="field"><label>Chave Pix</label><input data-pf="chave" autocomplete="off" inputmode="${c.tipo==='email'||c.tipo==='aleatoria'?'text':'numeric'}" placeholder="${PIX_PLACEHOLDER[c.tipo]}" value="${esc(c.chave)}"></div>
      </div>
      <div class="os-row">
        <div class="field"><label>Nome de quem recebe</label><input data-pf="nome" maxlength="25" value="${esc(c.nome)}"><div class="subtle" style="font-size:11.5px;">Aparece para o cliente no app do banco.</div></div>
        <div class="field"><label>Cidade</label><input data-pf="cidade" maxlength="15" value="${esc(c.cidade)}"></div>
      </div>
      <div class="pixform-btns"><button type="button" class="btn btn-sm btn-primary" data-pf-save>Salvar conta</button><button type="button" class="btn btn-sm" data-pf-cancel>Cancelar</button></div>
    </div>`;
  const q = k => host.querySelector(`[data-pf="${k}"]`);
  q('tipo').addEventListener('change', ()=>{ const t = q('tipo').value; q('chave').value = ''; q('chave').placeholder = PIX_PLACEHOLDER[t]; q('chave').inputMode = (t==='email'||t==='aleatoria') ? 'text' : 'numeric'; });
  q('chave').addEventListener('input', ()=>{ const t = q('tipo').value; if(t==='cpfcnpj'||t==='celular') q('chave').value = pixMask(t, q('chave').value); });
  host.querySelector('[data-pf-cancel]').addEventListener('click', ()=> onDone(null));
  host.querySelector('[data-pf-save]').addEventListener('click', async ()=>{
    const tipo = q('tipo').value, chave = q('chave').value.trim();
    if(!pixChaveValida(tipo, chave)){ showToast('Essa chave Pix não parece certa. Confira o tipo e o número.'); q('chave').focus(); return; }
    if(!q('nome').value.trim()){ showToast('Informe o nome de quem recebe'); q('nome').focus(); return; }
    const nova = {id:c.id || ('p'+Date.now().toString(36)), apelido:q('apelido').value.trim() || ('Conta ' + (pixContas().length+1)),
      tipo, chave, nome:q('nome').value.trim(), cidade:q('cidade').value.trim()};
    const list = pixContas().slice(); const i = list.findIndex(x=>x.id===nova.id);
    if(i>=0) list[i] = nova; else list.push(nova);
    await savePixContas(list); pixLembrar(nova.id);
    onDone(nova);
  });
  setTimeout(()=>{ const f = q('apelido'); if(f && !c.id) f.focus(); }, 30);
}

/* ---------- caixa do QR (venda, celular, OS) ----------
   host: elemento vazio; getValor(): valor atual a cobrar. Devolve {refresh(), contaAtual()} */
function pixBox(host, getValor){
  let contaId = (pixContaPadrao()||{}).id || '';
  let adding = false;

  function render(){
    const list = pixContas();
    if(adding || !list.length){
      host.innerHTML = `<div class="pixbox"><div class="pixbox-title">Receber por Pix</div>
        ${list.length ? '' : '<div class="subtle" style="margin-bottom:8px;">Cadastre uma chave Pix para gerar o QR Code. Só precisa fazer isso uma vez.</div>'}
        <div id="pixFormSlot"></div></div>`;
      pixForm(host.querySelector('#pixFormSlot'), null, nova=>{
        adding = false; if(nova) contaId = nova.id; render(); refresh();
      });
      if(adding && list.length === 0) adding = false;
      return;
    }
    if(!list.some(c=>c.id===contaId)) contaId = list[0].id;
    host.innerHTML = `<div class="pixbox">
      <div class="pixbox-title">Receber por Pix</div>
      ${list.length>1 ? `<div class="pixbox-label">Receber em qual conta?</div>
        <div class="chip-row pixbox-contas" style="margin-top:0;">${list.map(c=>`<button type="button" class="chip ${c.id===contaId?'chip-on':''}" data-pixconta="${esc(c.id)}">${esc(c.apelido)}</button>`).join('')}</div>`
        : `<div class="subtle">Conta: <b>${esc(list[0].apelido)}</b></div>`}
      <div class="pixbox-qr" id="pixQr"></div>
      <div class="pixbox-actions"><button type="button" class="btn btn-sm" data-pixcopy>Copiar Pix copia e cola</button><button type="button" class="btn btn-sm" data-pixnew>+ Outra conta</button></div>
      <div class="subtle pixbox-hint">Quando o dinheiro cair na conta, confirme no app do banco e finalize.</div>
    </div>`;
  }
  function conta(){ return pixContas().find(c=>c.id===contaId) || null; }
  function refresh(){
    const qr = host.querySelector('#pixQr'); if(!qr) return;
    const c = conta(), v = Number(getValor()||0);
    if(!c){ qr.innerHTML = ''; return; }
    if(!(v>0)){ qr.innerHTML = '<div class="subtle" style="padding:18px 6px;text-align:center;">Informe o valor para gerar o QR Code.</div>'; return; }
    const payload = pixPayload(c, v);
    qr.dataset.payload = payload;
    qr.innerHTML = `<div class="pixbox-code">${pixQrSvg(payload)}</div><div class="pixbox-valor num">${fmt(v)}</div><div class="subtle" style="font-size:12px;">${esc(c.nome)}</div>`;
  }
  host.addEventListener('click', async e=>{
    const ch = e.target.closest('[data-pixconta]');
    if(ch){ contaId = ch.dataset.pixconta; pixLembrar(contaId); render(); refresh(); return; }
    if(e.target.closest('[data-pixnew]')){ adding = true; render(); return; }
    if(e.target.closest('[data-pixcopy]')){
      const t = (host.querySelector('#pixQr')||{}).dataset && host.querySelector('#pixQr').dataset.payload;
      if(!t){ showToast('Informe o valor primeiro'); return; }
      try{ await navigator.clipboard.writeText(t); showToast('Pix copia e cola copiado'); }
      catch(er){ window.prompt('Copie o código Pix:', t); }
    }
  });
  render(); refresh();
  return {refresh, contaAtual:conta};
}

/* ---------- Minha conta: lista de contas Pix ---------- */
function pixAccountHtml(){
  const list = pixContas();
  return `<div class="panel acc-sec" id="accPixSec">
    <div class="acc-h">Receber por Pix</div>
    <div class="subtle" style="margin-bottom:10px;">Cadastre as contas em que você recebe. Na hora de cobrar, você escolhe a conta e o QR Code sai pronto, com o valor certo. Não tem taxa e o dinheiro cai direto na sua conta.</div>
    <div id="accPixList">${list.length ? list.map(c=>`
      <div class="acc-row"><div><b>${esc(c.apelido)}</b><div class="subtle">${esc((PIX_TIPOS.find(t=>t[0]===c.tipo)||[])[1]||'')} · ${esc(c.chave)} · ${esc(c.nome)}</div></div>
        <div style="display:flex;gap:6px;"><button class="btn btn-sm" data-pixedit="${esc(c.id)}">Editar</button><button class="btn btn-sm btn-danger" data-pixdel="${esc(c.id)}">Remover</button></div></div>`).join('')
      : '<div class="subtle">Nenhuma conta cadastrada ainda.</div>'}</div>
    <div id="accPixForm"></div>
    <div class="acc-actions"><button class="btn btn-sm btn-primary" data-pixadd>Adicionar conta Pix</button></div>
  </div>`;
}
function pixAccountBind(root){
  const sec = root.querySelector('#accPixSec'); if(!sec) return;
  const done = ()=>{ const fresh = document.createElement('div'); fresh.innerHTML = pixAccountHtml(); sec.replaceWith(fresh.firstElementChild); pixAccountBind(root); };
  sec.addEventListener('click', async e=>{
    if(e.target.closest('[data-pixadd]')){ pixForm(sec.querySelector('#accPixForm'), null, ()=>done()); return; }
    const ed = e.target.closest('[data-pixedit]');
    if(ed){ pixForm(sec.querySelector('#accPixForm'), pixContas().find(c=>c.id===ed.dataset.pixedit), ()=>done()); return; }
    const del = e.target.closest('[data-pixdel]');
    if(del){ if(!confirm('Remover esta conta Pix?')) return;
      await savePixContas(pixContas().filter(c=>c.id!==del.dataset.pixdel)); done(); }
  });
}
