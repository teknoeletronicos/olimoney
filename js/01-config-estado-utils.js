/* ============================================================
   CONFIGURAÇÃO, ESTADO GLOBAL E FUNÇÕES UTILITÁRIAS
   Conexão com o Supabase, constantes do negócio, variável `state` (todos os dados em memória) e funções de data/moeda/escape usadas em todo o sistema.
   ============================================================ */
"use strict";
const SUPABASE_URL = "https://vaxbrfwdyxdacjosjear.supabase.co";
const SUPABASE_KEY = "sb_publishable_YVEp24EbGyRPoihYwbmxAA_ud0qJmwa";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const TRIAL_DAYS = 7;
const PAYMENT_LINK_URL = ""; // COLE AQUI o link de pagamento (Stripe/Mercado Pago) quando tiver
const LICENSE_SECRET = "olimoney-2026-troque-este-segredo";
const BUSINESS_NAME = "TEKNO ELETRÔNICOS"; // usado na mensagem de WhatsApp e em outros textos
const BUSINESS_DISPLAY_NAME = "Tekno Eletrônicos";                         // nome nos documentos impressos
const BUSINESS_ADDRESS = "Passagem Universal QH N39 - Terra Firme";         // endereço nos documentos impressos
const BUSINESS_PHONE = "(91) 98551-2757";                                   // telefone nos documentos impressos
const BUSINESS_HOURS = "9h às 12h e 16h às 19h";                            // usado nas mensagens de WhatsApp

/* ============================= STATE ============================= */
// Todos os dados do usuário logado ficam aqui em memória (carregados por fetchAllData).
function emptyState(){ return { products: [], orders: [], expenses: [], sales: [], saleItems: [], orderMedia: [], suppliers: [], supplierParts: [], devices: [], deviceMedia: [] }; }
let state = emptyState();
let currentUser = null;
let license = { trialStart: null, licensed: false, email: '' };

function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function pad2(n){ return String(n).padStart(2,'0'); }
function localISODate(d){ return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`; }
function localISOMonth(d){ return `${d.getFullYear()}-${pad2(d.getMonth()+1)}`; }
function parseISODateLocal(str){ const [y,m,d]=str.split('-').map(Number); return new Date(y, m-1, d); }
function todayISO(){ return localISODate(new Date()); }
function monthISO(){ return todayISO().slice(0,7); }
const BRL = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
function fmt(n){ return BRL.format(Number(n||0)); }
function fmtDate(iso){ if(!iso) return "—"; const [y,m,d]=iso.split('-'); return `${d}/${m}/${y}`; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(()=>t.classList.remove('show'), 2200);
}
