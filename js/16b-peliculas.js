/* ============================================================
   PELÍCULAS — compatibilidade
   Cada GRUPO é uma película que serve em vários aparelhos (mesmo tamanho de tela).
   Digite o modelo do cliente e veja o grupo, os outros modelos que usam a mesma película
   e o que você tem no estoque. Os grupos ficam salvos no perfil da loja (profiles.pelicula_grupos);
   se a coluna ainda não existir, ficam neste aparelho (localStorage).
   A lista inicial é só uma sugestão (grupos de iPhone pelo tamanho da tela):
   a loja confirma, edita ou apaga cada grupo.
   ============================================================ */
"use strict";
const PELICULA_LS = 'olimoney_peliculas';
const PELICULA_SEED = [
  {nome:'iPhone 4,7"',            modelos:['iPhone 6','iPhone 6s','iPhone 7','iPhone 8','iPhone SE 2020','iPhone SE 2022'], nota:'Tela de 4,7" com botão home.'},
  {nome:'iPhone 5,5" (Plus)',     modelos:['iPhone 6 Plus','iPhone 6s Plus','iPhone 7 Plus','iPhone 8 Plus'], nota:''},
  {nome:'iPhone 5,8" (notch)',    modelos:['iPhone X','iPhone XS','iPhone 11 Pro'], nota:''},
  {nome:'iPhone 6,1" (XR)',       modelos:['iPhone XR','iPhone 11'], nota:''},
  {nome:'iPhone 6,5" (Max)',      modelos:['iPhone XS Max','iPhone 11 Pro Max'], nota:''},
  {nome:'iPhone 5,4" (mini)',     modelos:['iPhone 12 mini','iPhone 13 mini'], nota:'Confira o recorte do notch antes de vender.'},
  {nome:'iPhone 12 / 12 Pro',     modelos:['iPhone 12','iPhone 12 Pro'], nota:''},
  {nome:'iPhone 13 / 14',         modelos:['iPhone 13','iPhone 13 Pro','iPhone 14'], nota:'Mesmo tamanho; o recorte do notch é menor que o do iPhone 12.'},
  {nome:'iPhone 6,7" (Pro Max)',  modelos:['iPhone 12 Pro Max','iPhone 13 Pro Max','iPhone 14 Plus'], nota:''},
  {nome:'iPhone 14 Pro',          modelos:['iPhone 14 Pro'], nota:'Ilha dinâmica.'},
  {nome:'iPhone 15 / 16',         modelos:['iPhone 15','iPhone 15 Pro','iPhone 16'], nota:'Confira a ilha dinâmica e a borda antes de vender.'}
].map((g,i)=>Object.assign({id:'seed'+i, sugerida:true}, g));


/* Samsung linha A. Grupos com mais de um modelo só onde anúncios de várias lojas concordam;
   os demais ficam sozinhos (a busca acha, mas sem afirmar compatibilidade). Confirme com o aparelho. */
const PELICULA_SEED_SAMSUNG = [
  {nome:'Galaxy A15 / A24 / A25 / M15', modelos:['Galaxy A15','Galaxy A15 5G','Galaxy A24','Galaxy A25','Galaxy A25 5G','Galaxy M15'], nota:'Tela de 6,5". Anúncios de várias lojas listam estes modelos juntos.'},
  {nome:'Galaxy A05 / A05s',            modelos:['Galaxy A05','Galaxy A05s'], nota:'Anúncios também pareiam com o Redmi 13C.'},
  {nome:'Galaxy A04 / A04s',            modelos:['Galaxy A04','Galaxy A04s'], nota:''},
  {nome:'Galaxy A03',                   modelos:['Galaxy A03'], nota:'Inclui a versão A035.'}
].concat(['A02','A02s','A03s','A04e','A06','A07','A10','A10s','A11','A12','A13','A13 5G','A14','A14 5G','A16','A17','A20','A21s','A22','A23',
  'A26','A30','A31','A32','A33','A34','A35','A36','A37','A50','A51','A52','A53','A54','A55','A56','A57','A71','A72','A73'
].map(m=>({nome:'Galaxy '+m, modelos:['Galaxy '+m], nota:'Sem outros modelos confirmados: confira com o aparelho.'})));

const PELICULA_SEEDS = PELICULA_SEED.concat(PELICULA_SEED_SAMSUNG.map((g,i)=>Object.assign({id:'sam'+i, sugerida:true}, g)));
const PELICULA_SEED_V = 2;   // sobe quando entram grupos novos na lista inicial
let peliculaGrupos = null;   // lista atual

function peliculaNorm(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }

function loadPeliculaGrupos(){
  if(peliculaGrupos) return peliculaGrupos;
  let list = profile && Array.isArray(profile.pelicula_grupos) ? profile.pelicula_grupos : null;
  if(!list){ try{ const raw = JSON.parse(localStorage.getItem(PELICULA_LS)||'null'); if(Array.isArray(raw)) list = raw; }catch(e){} }
  if(!list){
    peliculaGrupos = PELICULA_SEEDS.map(g=>Object.assign({}, g, {modelos:g.modelos.slice()}));
    return peliculaGrupos;
  }
  const meta = list.find(g=>g.id==='_meta');
  peliculaGrupos = list.filter(g=>g.id!=='_meta').map(g=>Object.assign({}, g));
  if(!meta || meta.v < PELICULA_SEED_V){
    /* lista inicial ganhou grupos novos: acrescenta só os que ainda não existem (nunca mexe nos seus) */
    const have = new Set(peliculaGrupos.map(g=>g.id));
    const haveNames = new Set(peliculaGrupos.map(g=>peliculaNorm(g.nome)));
    PELICULA_SEEDS.forEach(g=>{ if(!have.has(g.id) && !haveNames.has(peliculaNorm(g.nome)) && (meta || !g.id.startsWith('seed'))) peliculaGrupos.push(Object.assign({}, g, {modelos:g.modelos.slice()})); });
    if(meta || list.length) setTimeout(()=>{ savePeliculaGrupos(); }, 0);
  }
  return peliculaGrupos;
}
function resetPeliculaCache(){ peliculaGrupos = null; }

async function savePeliculaGrupos(){
  const out = peliculaGrupos.concat([{id:'_meta', v:PELICULA_SEED_V}]);
  try{ localStorage.setItem(PELICULA_LS, JSON.stringify(out)); }catch(e){}
  try{
    const {error} = await sb.from('profiles').update({pelicula_grupos: out}).eq('id', currentUser.id);
    if(error) throw error;
    if(profile) profile.pelicula_grupos = out;
  }catch(e){
    showToast('Salvo só neste aparelho. Para salvar na conta, rode a linha de películas do migracoes.sql no Supabase.');
  }
}

/* produtos do estoque que parecem película e citam um modelo do grupo.
   Vale o modelo MAIS LONGO citado no nome ("iPhone 11 Pro Max" não cai no grupo do "iPhone 11"). */
function peliculaStock(g){
  const keys = m=>{ const n = peliculaNorm(m); return !n ? [] : n.startsWith('galaxy ') ? [n, n.slice(7)] : [n]; };   // "Galaxy A15" também vale como "A15"
  const all = []; loadPeliculaGrupos().forEach(x=>x.modelos.forEach(m=>keys(m).forEach(k=>all.push(k))));
  const mine = [].concat.apply([], g.modelos.map(keys));
  return state.products.filter(p=>{
    const hay = ' ' + peliculaNorm([p.nome,p.categoria,p.marca,p.modelo].join(' ')) + ' ';
    if(!/ pelicula | peliculas | hidrogel | vidro | ceramica /.test(hay)) return false;
    const found = all.filter(m=>hay.includes(' '+m+' '));
    if(!found.length) return false;
    const best = Math.max.apply(null, found.map(m=>m.length));
    return mine.some(m=>m.length===best && found.includes(m));
  });
}

function peliculaCard(g, q){
  const hit = q ? g.modelos.filter(m=>peliculaNorm(m).includes(q)) : [];
  const stock = peliculaStock(g);
  return `<article class="pel-card" data-gid="${esc(g.id)}">
    <div class="pel-head"><b>${esc(g.nome)}</b>${g.sugerida?'<span class="pill pill-muted" title="Lista sugerida: confirme antes de vender">sugerida</span>':''}</div>
    <div class="pel-chips">${g.modelos.map(m=>`<span class="pel-chip ${hit.includes(m)?'pel-hit':''}">${esc(m)}</span>`).join('')}</div>
    ${g.nota?`<div class="subtle pel-nota">${esc(g.nota)}</div>`:''}
    <div class="pel-stock">${stock.length
      ? stock.map(p=>`<span class="pel-st">${esc(p.nome)} · ${fmt(p.precoVenda)} · ${p.controlaEstoque?(p.estoque>0?p.estoque+' un.':'<b class="pel-zero">sem estoque</b>'):'sem controle'}</span>`).join('')
      : '<span class="subtle">Nenhum produto do estoque ligado a este grupo.</span>'}</div>
    <div class="pel-actions">
      ${g.sugerida?'<button class="btn btn-sm" data-pel="ok">Confirmar</button>':''}
      <button class="btn btn-sm" data-pel="edit">Editar</button>
      <button class="btn btn-sm btn-danger" data-pel="del">Excluir</button>
    </div>
  </article>`;
}

function renderPeliculas(){
  const root = document.getElementById('peliculasRoot'); if(!root) return;
  const list = loadPeliculaGrupos();
  const input = document.getElementById('pelSearch');
  const q = peliculaNorm(input ? input.value : '');
  let shown = list;
  if(q){
    shown = list.filter(g=>peliculaNorm(g.nome+' '+g.modelos.join(' ')).includes(q));
    /* o modelo exato digitado vem primeiro ("iPhone 11" antes de "iPhone 11 Pro") */
    const exact = g=>g.modelos.some(m=>peliculaNorm(m)===q) ? 0 : 1;
    shown = shown.slice().sort((a,b)=>exact(a)-exact(b));
  }
  const box = document.getElementById('pelList');
  box.innerHTML = shown.length ? shown.map(g=>peliculaCard(g,q)).join('')
    : `<div class="empty">Nenhum grupo com "${esc(input.value)}". <button class="btn btn-sm btn-primary" id="pelAddFromSearch">Criar grupo com este modelo</button></div>`;
  document.getElementById('pelCount').textContent = list.length + (list.length===1?' grupo':' grupos');
  const add = document.getElementById('pelAddFromSearch');
  if(add) add.addEventListener('click', ()=>openPeliculaForm(null, input.value.trim()));
}

function openPeliculaForm(g, firstModel){
  const editing = !!g;
  g = g || {id:'g'+Date.now().toString(36), nome:'', modelos:firstModel?[firstModel]:[], nota:''};
  document.getElementById('modalTitle').textContent = editing ? 'Editar grupo de película' : 'Novo grupo de película';
  document.getElementById('modalBody').innerHTML = `
    <div class="field"><label for="f_pnome">Nome do grupo</label>
      <input id="f_pnome" autocomplete="off" value="${esc(g.nome)}" placeholder='Ex: Galaxy A15 / A25 / M15'></div>
    <div class="field"><label for="f_pmods">Modelos que usam esta película</label>
      <textarea id="f_pmods" rows="5" placeholder="Um modelo por linha">${esc(g.modelos.join('\n'))}</textarea>
      <div class="subtle">Escreva um modelo por linha. A busca acha qualquer um deles.</div></div>
    <div class="field"><label for="f_pnota">Observação (opcional)</label>
      <input id="f_pnota" autocomplete="off" value="${esc(g.nota||'')}" placeholder="Ex: serve só vidro 3D; hidrogel não tem problema"></div>`;
  openModal(async ()=>{
    const nome = document.getElementById('f_pnome').value.trim();
    const modelos = document.getElementById('f_pmods').value.split('\n').map(s=>s.trim()).filter(Boolean);
    if(!nome){ showToast('Dê um nome ao grupo'); return false; }
    if(!modelos.length){ showToast('Informe pelo menos um modelo'); return false; }
    const list = loadPeliculaGrupos();
    const novo = {id:g.id, nome, modelos, nota:document.getElementById('f_pnota').value.trim()};
    const i = list.findIndex(x=>x.id===g.id);
    if(i>=0) list[i] = novo; else list.unshift(novo);
    await savePeliculaGrupos(); renderPeliculas();
  });
}

(function initPeliculas(){
  const input = document.getElementById('pelSearch'); if(!input) return;
  input.addEventListener('input', renderPeliculas);
  document.getElementById('pelAdd').addEventListener('click', ()=>openPeliculaForm(null, input.value.trim()));
  document.getElementById('pelList').addEventListener('click', async e=>{
    const b = e.target.closest('[data-pel]'); if(!b) return;
    const id = b.closest('[data-gid]').dataset.gid;
    const list = loadPeliculaGrupos(); const g = list.find(x=>x.id===id); if(!g) return;
    if(b.dataset.pel==='edit') openPeliculaForm(g);
    if(b.dataset.pel==='ok'){ delete g.sugerida; await savePeliculaGrupos(); renderPeliculas(); }
    if(b.dataset.pel==='del'){
      if(!confirm('Excluir o grupo "'+g.nome+'"?')) return;
      peliculaGrupos = list.filter(x=>x.id!==id); await savePeliculaGrupos(); renderPeliculas();
    }
  });
})();
