/* ============================================================
   MINHA CONTA
   Perfil, dados do negócio (saem nos documentos), segurança (senha, e-mail, 2FA, sair por inatividade),
   plano e exclusão da conta. Usa as funções de senha de 04-autenticacao.js.
   ============================================================ */
"use strict";
let accMfaFactor = null;   // fator TOTP verificado, se houver

document.getElementById('sideUserLink').addEventListener('click', ()=> setView('account'));
document.getElementById('sideUserLink').addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); setView('account'); } });
document.getElementById('accountBtnMobile').addEventListener('click', ()=> setView('account'));

function initialsOf(name){ const p = String(name||'').trim().split(/\s+/).filter(Boolean); return ((p[0]||'?')[0] + (p.length>1 ? p[p.length-1][0] : '')).toUpperCase(); }
const AUTO_LOGOUT_OPTIONS = [[0,'Nunca'],[15,'Após 15 minutos parado'],[30,'Após 30 minutos parado'],[60,'Após 1 hora parado'],[240,'Após 4 horas parado']];
const SEGMENTS = ['Assistência técnica','Loja de celulares e acessórios','Revenda de usados','Outro'];

function renderAccount(){
  const p = profile || {}, u = currentUser || {};
  const segs = String(p.segmento||'').split(',').map(s=>s.trim()).filter(Boolean);
  const ps = planSummary(), plan = ps.pill;
  document.getElementById('accountRoot').innerHTML = `
  <div class="acc-hero panel">
    <div class="acc-avatar${p.logo?' has-img':''}" aria-hidden="true">${p.logo ? `<img src="${p.logo}" alt="">` : esc(initialsOf(p.nome||p.empresa||u.email))}</div>
    <div class="acc-hero-txt"><div class="acc-name">${esc(p.nome||'Sem nome')}</div><div class="subtle">${esc(u.email||'')}${p.empresa?' · '+esc(p.empresa):''}</div>
      <div class="acc-photo-btns" style="margin-top:8px;">
        <button class="btn btn-sm" type="button" data-acc="logo-pick">${p.logo?'Trocar logo / foto':'Adicionar logo / foto'}</button>
        ${p.logo?'<button class="btn btn-sm" type="button" data-acc="logo-remove">Remover</button>':''}
        <input type="file" id="accLogoInput" accept="image/*" hidden>
      </div>
      <div class="subtle" style="font-size:12px;margin-top:4px;">Aparece no menu e nos documentos impressos (garantia, recibo, orçamento).</div></div>
    <div class="acc-hero-plan">${plan}</div>
  </div>

  <div class="panel acc-sec">
    <div class="acc-h">Seus dados</div>
    <div class="acc-grid">
      <div class="field"><label for="accNome">Nome completo</label><input id="accNome" type="text" value="${esc(p.nome||'')}" autocomplete="name"></div>
      <div class="field"><label for="accTelefone">Seu WhatsApp</label><input id="accTelefone" type="tel" value="${esc(p.telefone||'')}" autocomplete="tel-national" inputmode="tel" placeholder="(00) 00000-0000"></div>
    </div>
    <div class="acc-actions"><button class="btn btn-primary" data-acc="save-person">Salvar meus dados</button></div>
  </div>

  <div class="panel acc-sec">
    <div class="acc-h">Dados do negócio</div>
    <p class="acc-note">Aparecem nas ordens de serviço impressas, orçamentos, termos de garantia e mensagens de WhatsApp.</p>
    <div class="acc-grid">
      <div class="field"><label for="accEmpresa">Nome da loja ou assistência</label><input id="accEmpresa" type="text" value="${esc(p.empresa||'')}" autocomplete="organization"></div>
      <div class="field"><label for="accTelLoja">Telefone / WhatsApp da loja</label><input id="accTelLoja" type="tel" value="${esc(p.telefone_loja||'')}" inputmode="tel" placeholder="(00) 00000-0000"></div>
      <div class="field full"><label for="accEndereco">Endereço</label><input id="accEndereco" type="text" value="${esc(p.endereco||'')}" placeholder="Rua, número, bairro" autocomplete="street-address"></div>
      <div class="field"><label for="accCidade">Cidade</label><input id="accCidade" type="text" value="${esc(p.cidade||'')}" autocomplete="address-level2"></div>
      <div class="field"><label for="accUF">UF</label><select id="accUF"><option value="">—</option>${UFS.map(x=>`<option${x===p.uf?' selected':''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label for="accHorario">Horário de atendimento</label><input id="accHorario" type="text" value="${esc(p.horario||'')}" placeholder="Ex: 9h às 12h e 16h às 19h"></div>
      <div class="field"><label for="accDocumento">CPF ou CNPJ <span class="opt">(opcional)</span></label><input id="accDocumento" type="text" value="${esc(p.documento||'')}" inputmode="numeric"></div>
      <div class="field full"><label>O que você faz</label>
        <div class="chip-row" id="accSegs">${SEGMENTS.map(s=>`<button type="button" class="chip${segs.includes(s)?' chip-on':''}" data-seg="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
    </div>
    <div class="acc-actions"><button class="btn btn-primary" data-acc="save-business">Salvar dados do negócio</button></div>
  </div>

  ${pixAccountHtml()}

  ${maqAccountHtml()}

  <div class="panel acc-sec">
    <div class="acc-h">Segurança</div>
    <div class="acc-row"><div><b>E-mail de acesso</b><div class="subtle">${esc(u.email||'')}</div></div><button class="btn btn-sm" data-acc="email">Alterar e-mail</button></div>
    <div class="acc-row"><div><b>Senha</b><div class="subtle">Use uma senha forte que você não usa em outros sites.</div></div><button class="btn btn-sm" data-acc="password">Alterar senha</button></div>
    <div class="acc-row"><div><b>Verificação em duas etapas</b><div class="subtle" id="accMfaText">Verificando...</div></div><button class="btn btn-sm" data-acc="mfa" id="accMfaBtn" disabled>...</button></div>
    <div class="acc-row"><div><b>Sair automaticamente</b><div class="subtle">Desconecta se o sistema ficar parado. Bom para computador compartilhado.</div></div>
      <select id="accAutoLogout" aria-label="Sair automaticamente">${AUTO_LOGOUT_OPTIONS.map(o=>`<option value="${o[0]}"${(+p.auto_logout_min||0)===o[0]?' selected':''}>${o[1]}</option>`).join('')}</select></div>
    <div class="acc-row"><div><b>Sessões abertas</b><div class="subtle">Encerra o login em todos os aparelhos, inclusive este.</div></div><button class="btn btn-sm" data-acc="signout-all">Sair de todos os aparelhos</button></div>
  </div>

  <div class="panel acc-sec">
    <div class="acc-h">Plano e pagamento</div>
    <div class="acc-row"><div><b>${esc(ps.title)}</b><div class="subtle">${esc(ps.text)}</div></div>
      <button class="btn btn-sm btn-primary" data-acc="plans">${ps.active?'Renovar ou mudar de plano':'Escolher plano'}</button></div>
    ${license.assinaturaStatus==='authorized' ? '<div class="acc-row"><div><b>Assinatura no cartão</b><div class="subtle">A cobrança renova sozinha. Ao cancelar, você continua usando até o fim do período já pago.</div></div><button class="btn btn-sm btn-danger" data-acc="cancel-sub">Cancelar assinatura</button></div>' : ''}
    <div id="accRefundSlot"></div>
  </div>

  <div class="panel acc-sec acc-danger">
    <div class="acc-h">Backup e exclusão</div>
    <div class="acc-row"><div><b>Backup</b><div class="subtle">Baixe uma cópia de tudo que está no sistema.</div></div><button class="btn btn-sm" data-acc="backup">Baixar backup</button></div>
    <div class="acc-row"><div><b>Excluir minha conta</b><div class="subtle">Apaga a conta e todos os dados (ordens, estoque, clientes, celulares). Não tem como desfazer.</div></div><button class="btn btn-sm btn-danger" data-acc="delete">Excluir conta</button></div>
  </div>`;
  document.getElementById('accTelefone').addEventListener('input', e=>{ e.target.value = maskPhone(e.target.value); });
  document.getElementById('accTelLoja').addEventListener('input', e=>{ e.target.value = maskPhone(e.target.value); });
  document.getElementById('accDocumento').addEventListener('input', e=>{ e.target.value = maskDoc(e.target.value); });
  refreshMfaStatus();
  renderRefundSlot();
  pixAccountBind(document.getElementById('accountRoot'));
  maqAccountBind(document.getElementById('accountRoot'));
}

async function saveProfileFields(fields){
  const {error} = await sb.from('profiles').update(fields).eq('id', currentUser.id);
  if(error) throw error;
  Object.assign(profile, fields);
  applyProfileToApp();
}

/* reduz a imagem para um logo leve (cabe no perfil e imprime na hora) */
function fileToLogoDataUrl(file){
  return new Promise((resolve, reject)=>{
    const rd = new FileReader();
    rd.onerror = ()=> reject(new Error('Não consegui ler a imagem.'));
    rd.onload = ()=>{
      const img = new Image();
      img.onerror = ()=> reject(new Error('Arquivo de imagem inválido.'));
      img.onload = ()=>{
        const draw = (max, type, q)=>{
          const k = Math.min(1, max/Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.max(1,Math.round(img.width*k)); c.height = Math.max(1,Math.round(img.height*k));
          const g = c.getContext('2d');
          if(type==='image/jpeg'){ g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); }
          g.drawImage(img,0,0,c.width,c.height);
          return c.toDataURL(type, q);
        };
        let out = /png|webp|gif|svg/i.test(file.type) ? draw(360,'image/png') : draw(360,'image/jpeg',0.85);
        if(out.length > 160000) out = draw(300,'image/jpeg',0.8);     // PNG pesado vira JPEG
        if(out.length > 160000) out = draw(220,'image/jpeg',0.75);
        resolve(out);
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
}
async function saveLogo(dataUrl){
  try{ await saveProfileFields({logo: dataUrl}); showToast(dataUrl ? 'Logo atualizado.' : 'Logo removido.'); renderAccount(); }
  catch(er){ showToast(/logo|schema cache|column/i.test(er.message||'') ? 'Falta uma coluna no Supabase: rode o migracoes.sql' : 'Erro ao salvar: ' + er.message); }
}
document.getElementById('accountRoot').addEventListener('change', async e=>{
  if(e.target.id !== 'accLogoInput') return;
  const f = e.target.files && e.target.files[0]; if(!f) return;
  if(!f.type.startsWith('image/')){ showToast('Envie uma imagem (PNG ou JPG).'); return; }
  try{ await saveLogo(await fileToLogoDataUrl(f)); }catch(er){ showToast(er.message); }
});

/* confere a senha atual SEM mexer na sessão (usa um cliente temporário) */
async function verifyCurrentPassword(password){
  if(!password) return false;
  try{
    const tmp = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}});
    const r = await tmp.auth.signInWithPassword({email: currentUser.email, password});
    if(r.error) return false;
    try{ await tmp.auth.signOut(); }catch(e){}
    return true;
  }catch(e){ return false; }
}

/* modal padrão desta tela */
function accModal(title, bodyHtml, saveLabel, onSave){
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalSave').textContent = saveLabel;
  openModal(async ()=>{
    const err = document.getElementById('accModalErr'); if(err) err.style.display='none';
    try{ return await onSave(); }
    catch(e){ const el = document.getElementById('accModalErr'); const m = translateAuthError(e.message||String(e)); if(el){ el.textContent = m; el.style.display='block'; } else showToast(m); return false; }
  });
}
const accErr = '<div class="auth-error" id="accModalErr" role="alert" style="display:none;"></div>';
const pwField = (id,label,ac,meter)=>`<div class="field full" style="margin-bottom:10px;"><label for="${id}">${label}</label><div class="pw-wrap"><input id="${id}" type="password" autocomplete="${ac}"><button type="button" class="pw-toggle" data-pw-toggle aria-label="Mostrar senha"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button></div>${meter?`<div class="pw-meter" id="${id}Meter" hidden><div class="pw-bar"><i></i></div><div class="pw-label"></div></div>`:''}</div>`;

async function refreshMfaStatus(){
  const txt = document.getElementById('accMfaText'), btn = document.getElementById('accMfaBtn');
  if(!txt) return;
  try{
    if(!sb.auth.mfa) throw new Error('indisponível');
    const f = await sb.auth.mfa.listFactors();
    if(f.error) throw f.error;
    accMfaFactor = (f.data.totp||[]).find(x=>x.status==='verified') || null;
    txt.textContent = accMfaFactor ? 'Ativada. Ao entrar, o sistema pede o código do seu app autenticador.' : 'Desativada. Peça um código do app autenticador (Google Authenticator, Authy...) além da senha.';
    btn.textContent = accMfaFactor ? 'Desativar' : 'Ativar'; btn.disabled = false;
  }catch(e){ txt.textContent = 'Não foi possível verificar agora.'; btn.textContent = 'Tentar de novo'; btn.disabled = false; accMfaFactor = undefined; }
}

async function enableMfaFlow(){
  /* remove tentativas antigas que ficaram sem confirmar */
  try{ const f = await sb.auth.mfa.listFactors(); for(const x of (f.data.all||[])) if(x.factor_type==='totp' && x.status!=='verified') await sb.auth.mfa.unenroll({factorId:x.id}); }catch(e){}
  const {data, error} = await sb.auth.mfa.enroll({factorType:'totp', friendlyName:'OliMoney '+new Date().toISOString().slice(0,16)});
  if(error){ showToast(translateAuthError(error.message)); return; }
  accModal('Ativar verificação em duas etapas', `
    <p style="margin:0 0 10px;"><b>1.</b> Abra um app autenticador (Google Authenticator, Microsoft Authenticator, Authy) e escaneie o QR code.</p>
    <div class="mfa-qr"><img alt="QR code para o app autenticador" src="${esc(data.totp.qr_code)}" width="170" height="170"></div>
    <p class="subtle" style="margin:6px 0 12px; text-align:center;">Sem câmera? Digite este código no app:<br><code class="mfa-secret">${esc(data.totp.secret)}</code></p>
    <p style="margin:0 0 8px;"><b>2.</b> Digite o código de 6 dígitos que o app mostrar:</p>
    ${accErr}<div class="field full"><input id="accMfaCode" type="text" class="auth-code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code" aria-label="Código de 6 dígitos"></div>`,
    'Ativar', async ()=>{
      const code = document.getElementById('accMfaCode').value.replace(/\D/g,'');
      if(code.length!==6) throw new Error('Digite os 6 números do código.');
      const r = await sb.auth.mfa.challengeAndVerify({factorId:data.id, code});
      if(r.error) throw r.error;
      showToast('Verificação em duas etapas ativada!'); refreshMfaStatus();
    });
  document.getElementById('accMfaCode').addEventListener('input', e=>{ e.target.value = e.target.value.replace(/\D/g,'').slice(0,6); });
}
function disableMfaFlow(){
  accModal('Desativar verificação em duas etapas', `<p style="margin:0 0 10px;">Sua conta ficará protegida só pela senha. Digite o código atual do app para confirmar.</p>${accErr}
    <div class="field full"><input id="accMfaCode" type="text" class="auth-code" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code" aria-label="Código de 6 dígitos"></div>`,
    'Desativar', async ()=>{
      const code = document.getElementById('accMfaCode').value.replace(/\D/g,'');
      if(code.length!==6) throw new Error('Digite os 6 números do código.');
      const v = await sb.auth.mfa.challengeAndVerify({factorId:accMfaFactor.id, code});
      if(v.error) throw v.error;
      const r = await sb.auth.mfa.unenroll({factorId:accMfaFactor.id});
      if(r.error) throw r.error;
      showToast('Verificação em duas etapas desativada.'); refreshMfaStatus();
    });
  document.getElementById('accMfaCode').addEventListener('input', e=>{ e.target.value = e.target.value.replace(/\D/g,'').slice(0,6); });
}

function changePasswordFlow(){
  accModal('Alterar senha', `${accErr}${pwField('accPwCur','Senha atual','current-password')}${pwField('accPwNew','Nova senha','new-password',true)}${pwField('accPwNew2','Repita a nova senha','new-password')}`, 'Salvar nova senha', async ()=>{
    const cur = document.getElementById('accPwCur').value, np = document.getElementById('accPwNew').value, np2 = document.getElementById('accPwNew2').value;
    if(!cur) throw new Error('Informe sua senha atual.');
    const prob = passwordProblem(np); if(prob) throw new Error(prob.replace('A senha precisa','A nova senha precisa'));
    if(np!==np2) throw new Error('As senhas não coincidem.');
    if(np===cur) throw new Error('A nova senha precisa ser diferente da atual.');
    if(!(await verifyCurrentPassword(cur))) throw new Error('Senha atual incorreta.');
    const {error} = await sb.auth.updateUser({password:np}); if(error) throw error;
    showToast('Senha alterada com sucesso!');
  });
  bindPasswordMeter('accPwNew');
}
function changeEmailFlow(){
  accModal('Alterar e-mail', `<p style="margin:0 0 10px;">Enviaremos um link de confirmação. O e-mail só muda depois que você clicar nele.</p>${accErr}
    <div class="field full" style="margin-bottom:10px;"><label for="accNewEmail">Novo e-mail</label><input id="accNewEmail" type="email" autocomplete="email" inputmode="email"></div>${pwField('accPwCur','Sua senha atual','current-password')}`, 'Enviar confirmação', async ()=>{
    const em = document.getElementById('accNewEmail').value.trim(), cur = document.getElementById('accPwCur').value;
    if(!validEmail(em)) throw new Error('Informe um e-mail válido.');
    if(em.toLowerCase()===String(currentUser.email).toLowerCase()) throw new Error('Esse já é o seu e-mail atual.');
    if(!(await verifyCurrentPassword(cur))) throw new Error('Senha incorreta.');
    const {error} = await sb.auth.updateUser({email:em}, {emailRedirectTo: location.origin + location.pathname}); if(error) throw error;
    showToast('Enviamos o link de confirmação. Confira a caixa de entrada.');
  });
}
function deleteAccountFlow(){
  accModal('Excluir minha conta', `<p style="margin:0 0 10px;"><b>Isso apaga tudo e não tem volta.</b> Se ainda não fez, baixe o backup antes.</p>${accErr}
    ${pwField('accPwCur','Sua senha','current-password')}
    <div class="field full"><label for="accDelConfirm">Digite EXCLUIR para confirmar</label><input id="accDelConfirm" type="text" autocomplete="off" autocapitalize="characters"></div>`, 'Excluir para sempre', async ()=>{
    if(document.getElementById('accDelConfirm').value.trim().toUpperCase()!=='EXCLUIR') throw new Error('Digite EXCLUIR para confirmar.');
    if(!(await verifyCurrentPassword(document.getElementById('accPwCur').value))) throw new Error('Senha incorreta.');
    const {error} = await sb.rpc('delete_my_account');
    if(error) throw new Error(/function|does not exist|schema cache/i.test(error.message) ? 'Falta atualizar o banco: rode o arquivo banco/migracoes.sql no Supabase.' : error.message);
    try{ ['olimoney_last_backup', ACT_KEY, LIM_KEY, LOCK_KEY].forEach(k=>localStorage.removeItem(k)); }catch(e){}
    try{ await sb.auth.signOut(); }catch(e){}
    showToast('Conta excluída. Sentiremos sua falta.');
  });
}

document.getElementById('accountRoot').addEventListener('click', async e=>{
  const seg = e.target.closest('#accSegs [data-seg]'); if(seg){ seg.classList.toggle('chip-on'); return; }
  const b = e.target.closest('[data-acc]'); if(!b) return;
  const act = b.dataset.acc, val = id => document.getElementById(id).value.trim();
  try{
    if(act==='refund'){ refundFlow(); return; }
    if(act==='logo-pick'){ document.getElementById('accLogoInput').click(); return; }
    if(act==='logo-remove'){ await saveLogo(null); return; }
    if(act==='save-person'){
      if(val('accNome').split(/\s+/).filter(Boolean).length<2){ showToast('Informe nome e sobrenome.'); return; }
      if(!validPhone(val('accTelefone'))){ showToast('Informe um WhatsApp com DDD.'); return; }
      b.disabled = true; await saveProfileFields({nome:val('accNome'), telefone:val('accTelefone')}); showToast('Dados salvos.'); renderAccount();
    }
    else if(act==='save-business'){
      if(val('accEmpresa').length<2){ showToast('Informe o nome da loja ou assistência.'); return; }
      if(val('accTelLoja') && !validPhone(val('accTelLoja'))){ showToast('Telefone da loja inválido. Use DDD.'); return; }
      if(!validDoc(val('accDocumento'))){ showToast('CPF ou CNPJ inválido.'); return; }
      const segmento = [...document.querySelectorAll('#accSegs .chip-on')].map(c=>c.dataset.seg).join(', ');
      b.disabled = true;
      await saveProfileFields({empresa:val('accEmpresa'), telefone_loja:val('accTelLoja')||null, endereco:val('accEndereco')||null, cidade:val('accCidade')||null,
        uf:document.getElementById('accUF').value||null, horario:val('accHorario')||null, documento:val('accDocumento')||null, segmento:segmento||null});
      showToast('Dados do negócio salvos.'); renderAccount();
    }
    else if(act==='password') changePasswordFlow();
    else if(act==='email') changeEmailFlow();
    else if(act==='mfa'){ if(accMfaFactor===undefined) refreshMfaStatus(); else if(accMfaFactor) disableMfaFlow(); else enableMfaFlow(); }
    else if(act==='signout-all'){
      accModal('Sair de todos os aparelhos', '<p style="margin:0;">Você será desconectado aqui e em todos os outros aparelhos. Será preciso entrar de novo.</p>', 'Sair de todos', async ()=>{ await sb.auth.signOut({scope:'global'}); });
    }
    else if(act==='plans') openPlansModal();
    else if(act==='cancel-sub') cancelSubscriptionFlow();
    else if(act==='backup') openBackupModal();
    else if(act==='delete') deleteAccountFlow();
  }catch(er){ showToast('Erro: ' + translateAuthError(er.message)); }
  finally{ if(b.isConnected) b.disabled = false; }
});
document.getElementById('accountRoot').addEventListener('change', async e=>{
  if(e.target.id!=='accAutoLogout') return;
  try{ await saveProfileFields({auto_logout_min:+e.target.value}); markActivity(true); showToast(+e.target.value ? 'Vamos desconectar quando o sistema ficar parado.' : 'Desconexão automática desligada.'); }
  catch(er){ showToast('Erro ao salvar: ' + er.message); }
});

/* aviso único por sessão: dados do negócio incompletos = documentos sem endereço/telefone */
function nudgeProfileCompletion(){
  try{ if(sessionStorage.getItem('olimoney_nudge')) return; sessionStorage.setItem('olimoney_nudge','1'); }catch(e){}
  if(!profile.endereco || !(profile.telefone_loja || profile.telefone)){
    setTimeout(()=> showToast('Complete os dados do seu negócio em "Minha conta" para eles saírem nos documentos.'), 1500);
  }
}
