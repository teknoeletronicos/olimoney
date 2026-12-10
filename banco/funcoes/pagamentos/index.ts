// =====================================================================
// OliMoney — função "pagamentos" (Supabase Edge Function)
// Faz 3 coisas com o Mercado Pago:
//   1) checkout : cria o link de pagamento (assinatura no cartão OU pagamento avulso Pix/boleto/cartão)
//   2) cancelar : cancela a assinatura recorrente
//   3) webhook  : o Mercado Pago avisa que pagou -> libera o plano na conta do cliente
// Os PREÇOS ficam aqui no servidor (o navegador não decide quanto cobrar).
// Segredos (Supabase > Edge Functions > Secrets): MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, SITE_URL
// Passo a passo completo: banco/funcoes/pagamentos/LEIA-ME.md
// =====================================================================

// ---- preços: mantenha igual a js/01-config-estado-utils.js (PLANOS_PRECOS) e js/landing.js (PLANOS) ----
const PRECOS = {
  essencial:    { mensal: 29.90, anual: 299.00 },
  profissional: { mensal: 39.99, anual: 399.90 },
};
const NOMES = { essencial: 'Essencial', profissional: 'Profissional' };
const DIAS_ARREPENDIMENTO = 7;   // direito de arrependimento em compra online (CDC, art. 49)
const DIAS_CARENCIA = 3;   // tolerância depois do vencimento, antes de bloquear
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
}
function timingEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const maxDate = (a, b) => (!a ? b : !b ? a : (a > b ? a : b));
function parseRef(ref) {   // "assin|<uuid>|<plano>|<ciclo>" ou "avulso|<uuid>|<plano>|<ciclo>"
  const [tipo, uid, plano, ciclo] = String(ref || '').split('|');
  if (!['assin', 'avulso'].includes(tipo) || !UUID.test(uid || '') || !PRECOS[plano] || !PRECOS[plano][ciclo]) return null;
  return { tipo, uid, plano, ciclo };
}

export function makeHandler(d) {   // d = { env, fetch, now, db, getUser }  (injetado: facilita o teste)
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
  const hoje = () => d.now().toISOString().slice(0, 10);
  async function mp(path, opt = {}) {
    const r = await d.fetch('https://api.mercadopago.com' + path, {
      ...opt, headers: { Authorization: 'Bearer ' + d.env('MP_ACCESS_TOKEN'), 'Content-Type': 'application/json', ...(opt.headers || {}) },
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Mercado Pago ' + r.status + ': ' + JSON.stringify(j).slice(0, 300));
    return j;
  }

  /* ---------- chamadas do app (usuário logado) ---------- */
  async function acao(req) {
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const user = jwt ? await d.getUser(jwt) : null;
    if (!user) return json({ erro: 'Entre na sua conta para continuar.' }, 401);
    const body = await req.json().catch(() => ({}));
    let site = String(d.env('SITE_URL') || '').trim().replace(/^["']+|["']+$/g, '').replace(/\/+$/, '');
    if (site && !/^https?:\/\//i.test(site)) site = 'https://' + site;   // aceita o segredo sem o https://
    const slug = new URL(req.url).pathname.split('/').filter(Boolean).pop() || 'pagamentos';   // nome real da função no endereço

    if (body.acao === 'checkout') {
      const { plano, ciclo, modo } = body;
      if (!PRECOS[plano] || !PRECOS[plano][ciclo] || !['assinatura', 'avulso'].includes(modo)) return json({ erro: 'Plano inválido.' }, 400);
      if (!site) return json({ erro: 'SITE_URL não configurado no servidor.' }, 500);
      const preco = PRECOS[plano][ciclo], nome = `OliMoney ${NOMES[plano]} (${ciclo === 'anual' ? 'anual' : 'mensal'})`;
      if (modo === 'assinatura') {
        const mpEmail = String(body.mp_email || '').trim().toLowerCase();
        if (mpEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mpEmail)) return json({ erro: 'E-mail do Mercado Pago inválido.' }, 400);
        const r = await mp('/preapproval', { method: 'POST', body: JSON.stringify({
          reason: nome, external_reference: `assin|${user.id}|${plano}|${ciclo}`, payer_email: mpEmail || user.email,
          auto_recurring: { frequency: ciclo === 'anual' ? 12 : 1, frequency_type: 'months', transaction_amount: preco, currency_id: 'BRL' },
          back_url: `${site}/olimoney.html?assinatura=ok`, status: 'pending',
        }) });
        return json({ url: r.init_point });
      }
      const r = await mp('/checkout/preferences', { method: 'POST', body: JSON.stringify({
        items: [{ title: nome, quantity: 1, unit_price: preco, currency_id: 'BRL' }],
        external_reference: `avulso|${user.id}|${plano}|${ciclo}`, payer: { email: user.email },
        back_urls: { success: `${site}/olimoney.html?assinatura=ok`, failure: `${site}/olimoney.html?assinatura=erro`, pending: `${site}/olimoney.html?assinatura=pendente` },
        auto_return: 'approved', notification_url: `${d.env('SUPABASE_URL')}/functions/v1/${slug}`, statement_descriptor: 'OLIMONEY',
      }) });
      return json({ url: r.init_point });
    }

    if (body.acao === 'diagnostico') {   // mostra o motivo da recusa (status_detail) de um pagamento SEU
      const pid = String(body.pagamento || '').replace(/\D/g, '');
      if (!pid) return json({ erro: 'Informe o número do pagamento.' }, 400);
      const p = await mp('/v1/payments/' + pid);
      if (!String(p.external_reference || '').includes(user.id)) return json({ erro: 'Este pagamento não é da sua conta.' }, 403);
      return json({ id: p.id, status: p.status, status_detail: p.status_detail, metodo: p.payment_method_id, tipo: p.payment_type_id, valor: p.transaction_amount, data: p.date_created });
    }
    if (body.acao === 'cancelar') {
      const prof = await d.db.getProfile(user.id);
      if (!prof || !prof.assinatura_id) return json({ erro: 'Você não tem assinatura recorrente ativa.' }, 400);
      await mp('/preapproval/' + prof.assinatura_id, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) });
      await d.db.updateProfile(user.id, { assinatura_status: 'cancelled' });   // o acesso continua até plano_ate
      return json({ ok: true });
    }
    if (body.acao === 'reembolsar') {
      const ult = await d.db.latestPayment(user.id);
      if (!ult) return json({ erro: 'Não encontramos um pagamento para reembolsar.' }, 400);
      if (ult.estornado_em) return json({ erro: 'Este pagamento já foi reembolsado.' }, 400);
      if (await d.db.hasRefund(user.id)) return json({ erro: 'O reembolso automático já foi usado nesta conta. Fale com o suporte.' }, 400);
      const dias = (d.now().getTime() - new Date(ult.criado_em).getTime()) / 86400000;
      if (dias > DIAS_ARREPENDIMENTO) return json({ erro: `O prazo de ${DIAS_ARREPENDIMENTO} dias para reembolso já passou. Você pode cancelar a assinatura e usar até o fim do período pago.` }, 400);
      await mp('/v1/payments/' + ult.id + '/refunds', { method: 'POST', body: JSON.stringify({}) });   // devolve o valor total no mesmo meio de pagamento
      const r = await estornar({ id: ult.id }, { tipo: ult.tipo === 'assin' ? 'assin' : 'avulso', uid: user.id, plano: ult.plano, ciclo: ult.ciclo });
      return json({ ok: true, resultado: r, valor: ult.valor });
    }
    return json({ erro: 'Ação desconhecida.' }, 400);
  }

  /* ---------- avisos do Mercado Pago ---------- */
  async function aplicarAssinatura(pre) {
    const ref = parseRef(pre.external_reference);
    if (!ref || ref.tipo !== 'assin') return 'ignorado';
    const prof = await d.db.getProfile(ref.uid);
    if (!prof) return 'sem perfil';
    /* aviso de uma assinatura antiga não pode apagar a assinatura nova que está ativa */
    if (prof.assinatura_id && prof.assinatura_id !== pre.id && prof.assinatura_status === 'authorized' && pre.status !== 'authorized') return 'assinatura antiga';
    const f = { assinatura_id: pre.id, assinatura_status: pre.status, plano: ref.plano, ciclo: ref.ciclo };
    if (pre.status === 'authorized') {
      const prox = String(pre.next_payment_date || '').slice(0, 10);
      const novo = addDays(prox || addDays(hoje(), ref.ciclo === 'anual' ? 365 : 30), DIAS_CARENCIA);
      f.licensed = true;
      f.plano_ate = maxDate(prof.plano_ate, novo);
    }
    await d.db.updateProfile(ref.uid, f);
    return 'assinatura ' + pre.status;
  }
  /* tira o acesso quando o pagamento é estornado (reembolso) ou contestado (chargeback) */
  async function revogar(uid, extra = {}) {
    await d.db.updateProfile(uid, { licensed: false, plano: null, ciclo: null, plano_ate: null, ...extra });
    return 'acesso removido (estorno)';
  }
  async function estornar(pay, ref) {
    const prof = await d.db.getProfile(ref.uid);
    if (!prof) return 'sem perfil';
    const marcou = await d.db.markRefunded(String(pay.id));   // registra a devolução (também impede um 2º reembolso automático)
    if (ref.tipo === 'avulso') {
      if (!marcou) return 'estorno já processado ou pagamento desconhecido';
      const dias = ref.ciclo === 'anual' ? 365 : 30;
      const ate = prof.plano_ate ? addDays(prof.plano_ate, -dias) : null;   // desconta só o período estornado
      if (!ate || ate <= hoje()) return revogar(ref.uid);
      await d.db.updateProfile(ref.uid, { plano_ate: ate });
      return 'estorno: prazo reduzido';
    }
    /* assinatura: para as próximas cobranças e tira o acesso */
    if (!prof.licensed) return 'já sem acesso';
    if (prof.assinatura_id && prof.assinatura_status === 'authorized') {
      try { await mp('/preapproval/' + prof.assinatura_id, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) }); }
      catch (e) { console.error('não consegui cancelar a assinatura', e); }
    }
    return revogar(ref.uid, { assinatura_status: 'cancelled' });
  }
  async function aplicarPagamento(pay) {
    const ref = parseRef(pay.external_reference);
    if (!ref) return 'ignorado';
    if (pay.status === 'refunded' || pay.status === 'charged_back') return estornar(pay, ref);
    if (pay.status !== 'approved') console.log('pagamento não aprovado', pay.id, pay.status, pay.status_detail, pay.payment_method_id);   // aparece em Logs
    if (pay.status !== 'approved') return ref.tipo === 'avulso' ? 'pagamento ' + pay.status : 'ignorado';
    if (ref.tipo === 'assin') {   // o acesso vem do aviso da assinatura; aqui só registra o pagamento (reembolso de 7 dias)
      await d.db.claimPayment({ id: String(pay.id), user_id: ref.uid, plano: ref.plano, ciclo: ref.ciclo, valor: Number(pay.transaction_amount), metodo: pay.payment_type_id || null, tipo: 'assin' });
      return 'pagamento da assinatura registrado';
    }
    const preco = PRECOS[ref.plano][ref.ciclo];
    if (Number(pay.transaction_amount) + 0.005 < preco) return 'valor menor que o plano';
    const prof = await d.db.getProfile(ref.uid);
    if (!prof) return 'sem perfil';
    const novo = await d.db.claimPayment({ id: String(pay.id), user_id: ref.uid, plano: ref.plano, ciclo: ref.ciclo, valor: Number(pay.transaction_amount), metodo: pay.payment_type_id || null, tipo: 'avulso' });
    if (!novo) return 'já processado';
    try {
      const inicio = maxDate(prof.plano_ate, hoje());
      await d.db.updateProfile(ref.uid, { licensed: true, plano: ref.plano, ciclo: ref.ciclo, plano_ate: addDays(inicio, ref.ciclo === 'anual' ? 365 : 30) });
    } catch (e) { await d.db.unclaimPayment(String(pay.id)); throw e; }
    return 'pagamento aprovado';
  }

  async function webhook(req, url) {
    const secret = d.env('MP_WEBHOOK_SECRET');
    if (!secret) return json({ erro: 'MP_WEBHOOK_SECRET não configurado.' }, 500);
    const parts = Object.fromEntries((req.headers.get('x-signature') || '').split(',').map((p) => { const i = p.indexOf('='); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
    const qid = url.searchParams.get('data.id') || '';
    const reqId = req.headers.get('x-request-id') || '';
    let manifest = '';
    if (qid) manifest += `id:${/^[a-z0-9]+$/i.test(qid) ? qid.toLowerCase() : qid};`;
    if (reqId) manifest += `request-id:${reqId};`;
    manifest += `ts:${parts.ts};`;
    if (!parts.ts || !parts.v1 || !timingEq(await hmacHex(secret, manifest), parts.v1)) return json({ erro: 'assinatura inválida' }, 401);

    const body = await req.json().catch(() => ({}));
    const tipo = body.type || url.searchParams.get('type') || url.searchParams.get('topic');
    const id = qid || (body.data && body.data.id);
    if (!id) return json({ ok: true, ignorado: 'sem id' });
    let r = 'ignorado';
    if (tipo === 'subscription_preapproval') r = await aplicarAssinatura(await mp('/preapproval/' + id));
    else if (tipo === 'subscription_authorized_payment') {
      const ap = await mp('/authorized_payments/' + id);
      if (ap.preapproval_id) {
        const pre = await mp('/preapproval/' + ap.preapproval_id);
        r = await aplicarAssinatura(pre);
        const ref = parseRef(pre.external_reference);
        if (ref && ref.tipo === 'assin' && ap.payment && ap.payment.id && ap.payment.status === 'approved') {   // guarda o pagamento para o reembolso de 7 dias
          await d.db.claimPayment({ id: String(ap.payment.id), user_id: ref.uid, plano: ref.plano, ciclo: ref.ciclo, valor: Number(ap.transaction_amount || PRECOS[ref.plano][ref.ciclo]), metodo: 'credit_card', tipo: 'assin' });
        }
      }
    } else if (tipo === 'payment') r = await aplicarPagamento(await mp('/v1/payments/' + id));
    return json({ ok: true, resultado: r });
  }

  return async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    try {
      if (req.headers.get('x-signature')) return await webhook(req, new URL(req.url));
      return await acao(req);
    } catch (e) {
      console.error(e);
      return json({ erro: String((e && e.message) || e) }, 500);   // 5xx faz o Mercado Pago tentar de novo
    }
  };
}

// ---- inicialização no Supabase (não roda nos testes) ----
if (typeof Deno !== 'undefined' && Deno.serve) {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  const admin = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  Deno.serve(makeHandler({
    env: (k) => Deno.env.get(k), fetch: (...a) => fetch(...a), now: () => new Date(),
    getUser: async (jwt) => { const { data, error } = await admin.auth.getUser(jwt); return error ? null : data.user; },
    db: {
      getProfile: async (uid) => (await admin.from('profiles').select('*').eq('id', uid).maybeSingle()).data,
      updateProfile: async (uid, f) => { const { error } = await admin.from('profiles').update(f).eq('id', uid); if (error) throw error; },
      claimPayment: async (row) => { const { error } = await admin.from('pagamentos').insert(row); if (!error) return true; if (error.code === '23505') return false; throw error; },
      unclaimPayment: async (id) => { await admin.from('pagamentos').delete().eq('id', id); },
      latestPayment: async (uid) => (await admin.from('pagamentos').select('*').eq('user_id', uid).order('criado_em', { ascending: false }).limit(1).maybeSingle()).data,
      hasRefund: async (uid) => { const { data } = await admin.from('pagamentos').select('id').eq('user_id', uid).not('estornado_em', 'is', null).limit(1); return !!(data && data.length); },
      markRefunded: async (id) => { const { data, error } = await admin.from('pagamentos').update({ estornado_em: new Date().toISOString() }).eq('id', id).is('estornado_em', null).select('id'); if (error) throw error; return !!(data && data.length); },
    },
  }));
}
