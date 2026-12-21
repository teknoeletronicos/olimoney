/* ============================================================
   CONFIGURAÇÃO, ESTADO GLOBAL E FUNÇÕES UTILITÁRIAS
   Conexão com o Supabase, constantes do negócio, variável `state` (todos os dados em memória) e funções de data/moeda/escape usadas em todo o sistema.
   ============================================================ */
"use strict";
const SUPABASE_URL = "https://vaxbrfwdyxdacjosjear.supabase.co";
const SUPABASE_KEY = "sb_publishable_YVEp24EbGyRPoihYwbmxAA_ud0qJmwa";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const TRIAL_DAYS = 7;
/* Nome da função de pagamento no endereço do Supabase (Edge Functions > coluna URL, o final depois de /v1/) */
const FUNCAO_PAGAMENTO = 'hyper-function';

/* Preços mostrados na escolha de plano. Quem cobra de verdade é o servidor (banco/funcoes/pagamentos/index.ts):
   mantenha estes valores IGUAIS aos de lá e aos de js/landing.js. */
const PLANOS_PRECOS = {
  essencial:    { nome: 'Essencial',    mensal: 29.90, anual: 299.00 },
  profissional: { nome: 'Profissional', mensal: 39.99, anual: 399.90 }
};
/* Dados do negócio: vêm do perfil de cada usuário (aba "Minha conta") e aparecem nos documentos impressos e mensagens de WhatsApp. */
let BUSINESS_NAME = "";           // em maiúsculas, para mensagens
let BUSINESS_DISPLAY_NAME = "";   // nome nos documentos impressos
let BUSINESS_ADDRESS = "";        // endereço nos documentos impressos
let BUSINESS_PHONE = "";          // telefone/WhatsApp da loja
let BUSINESS_LOGO = "";           // logo/foto da loja (imagem em data URL) nos documentos
let BUSINESS_HOURS = "";          // horário de atendimento

/* ============================= STATE ============================= */
// Todos os dados do usuário logado ficam aqui em memória (carregados por fetchAllData).
function emptyState(){ return { products: [], orders: [], expenses: [], sales: [], saleItems: [], orderMedia: [], suppliers: [], supplierParts: [], devices: [], deviceMedia: [], receivables: [] }; }
let state = emptyState();
let currentUser = null;
let license = { trialStart: null, licensed: false, email: '', plano: null, ciclo: null, planoAte: null, assinaturaStatus: null };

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
