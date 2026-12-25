/* ============================================================
   MAPEAMENTO BANCO <-> APP
   Converte linhas do Postgres (snake_case) para objetos do app (camelCase) e vice-versa: xFromDb / xToDb. Também carrega tudo (fetchAllData).
   ============================================================ */
"use strict";
function productFromDb(r){
  return {id:r.id, nome:r.nome, categoria:r.categoria, marca:r.marca||'', modelo:r.modelo||'', cor:r.cor||'',
    codigoBarras:r.codigo_barras||'', precoCusto:Number(r.preco_custo||0), precoVenda:Number(r.preco_venda||0),
    estoque:Number(r.estoque||0), estoqueMinimo:Number(r.estoque_minimo||0), observacoes:r.observacoes||'',
    /* false = produto "sem controle de quantidade" (película, capinha...). Registros antigos sem a coluna contam como controlados. */
    controlaEstoque: r.controla_estoque !== false,
    fotoUrl: r.foto_url||'', fotoPath: r.foto_path||''};
}
function productToDb(p){
  return {nome:p.nome, categoria:p.categoria, marca:p.marca, modelo:p.modelo, cor:p.cor,
    codigo_barras:p.codigoBarras, preco_custo:p.precoCusto, preco_venda:p.precoVenda,
    estoque:p.estoque, estoque_minimo:p.estoqueMinimo, observacoes:p.observacoes,
    controla_estoque:p.controlaEstoque};
}
function orderFromDb(r){
  return {id:r.id, cliente:r.cliente, telefone:r.telefone||'', cpf:r.cpf||'', rua:r.rua||'', numero:r.numero||'',
    bairro:r.bairro||'', senhaAparelho:r.senha_aparelho||'', aparelho:r.aparelho, defeito:r.defeito||'',
    valorServico:Number(r.valor_servico||0), custoPecas:Number(r.custo_pecas||0), status:r.status,
    dataAbertura:r.data_abertura, pago:r.pago, dataPagamento:r.data_pagamento||'', observacoes:r.observacoes||'',
    garantiaDias:r.garantia_dias==null?90:Number(r.garantia_dias), garantiaAte:r.garantia_ate||'',
    retornouGarantia:!!r.retornou_garantia, dataRetornoGarantia:r.data_retorno_garantia||'',
    marca:r.marca||'', telefone2:r.telefone2||'', formaPagamento:r.forma_pagamento||'', checklist: r.checklist || {}, checklistSaida: r.checklist_saida || {}};
}
/* legacy=true omite as colunas mais novas (marca, checklist_saida, forma_pagamento): usado só se o banco ainda não recebeu o SQL de migração */
function orderToDb(o, legacy){
  const row = {cliente:o.cliente, telefone:o.telefone, cpf:o.cpf, rua:o.rua, numero:o.numero, bairro:o.bairro,
    senha_aparelho:o.senhaAparelho, aparelho:o.aparelho, defeito:o.defeito, valor_servico:o.valorServico,
    custo_pecas:o.custoPecas, status:o.status, data_abertura:o.dataAbertura, pago:o.pago,
    data_pagamento:o.dataPagamento||null, observacoes:o.observacoes, garantia_dias:o.garantiaDias,
    garantia_ate:o.garantiaAte||null, retornou_garantia:o.retornouGarantia,
    data_retorno_garantia:o.dataRetornoGarantia||null, checklist:o.checklist||{}};
  if(!legacy){ row.telefone2 = o.telefone2||''; row.marca = o.marca||''; row.checklist_saida = o.checklistSaida||{}; row.forma_pagamento = o.formaPagamento||null; }
  return row;
}

const CHECKLIST_ITEMS = [
  {key:'tela', label:'Tela / Touch'},
  {key:'tela_trincada', label:'Tela trincada ou arranhada'},
  {key:'cam_frontal', label:'Câmera frontal'},
  {key:'cam_traseira', label:'Câmera traseira'},
  {key:'flash', label:'Flash'},
  {key:'alto_falante', label:'Alto-falante (mãos livres)'},
  {key:'auricular', label:'Auricular (chamada)'},
  {key:'microfone', label:'Microfone'},
  {key:'btn_liga', label:'Botão liga/desliga'},
  {key:'btn_volume', label:'Botões de volume'},
  {key:'biometria', label:'Biometria (digital/facial)'},
  {key:'carregamento', label:'Carregamento'},
  {key:'bateria', label:'Bateria'},
  {key:'wifi', label:'Wi-Fi'},
  {key:'bluetooth', label:'Bluetooth'},
  {key:'sinal', label:'Sinal / Chip'},
  {key:'vibracao', label:'Vibração'},
  {key:'sensor_prox', label:'Sensor de proximidade'},
  {key:'carcaca', label:'Carcaça / tampa traseira'}
];
const CHECKLIST_STATUS_LABEL = {ok:'OK', falha:'Falha', nt:'Não testado'};

/* ---------- celulares para revenda (tabela devices) ---------- */
function deviceFromDb(r){
  return {id:r.id, marca:r.marca||'', modelo:r.modelo||'', capacidade:r.capacidade||'', cor:r.cor||'', imei:r.imei||'',
    condicao:r.condicao||'Seminovo', bateria:r.bateria==null?'':Number(r.bateria), acessorios:r.acessorios||'',
    origemNome:r.origem_nome||'', origemTelefone:r.origem_telefone||'', origemDocumento:r.origem_documento||'', dataCompra:r.data_compra||'',
    precoCompra:Number(r.preco_compra||0), custos:Array.isArray(r.custos)?r.custos:[], precoVenda:Number(r.preco_venda||0),
    status:r.status||'Em preparação', anunciadoEm:r.anunciado_em||'', observacoes:r.observacoes||'',
    dataVenda:r.data_venda||'', precoFinal:r.preco_final==null?null:Number(r.preco_final), formaPagamento:r.forma_pagamento||'',
    taxaMaquina:Number(r.taxa_maquina||0), compradorNome:r.comprador_nome||'', compradorTelefone:r.comprador_telefone||'',
    garantiaDias:r.garantia_dias==null?30:Number(r.garantia_dias), criadoEm:(r.created_at||'').slice(0,10)};
}
function deviceToDb(d){
  return {marca:d.marca, modelo:d.modelo, capacidade:d.capacidade, cor:d.cor, imei:d.imei, condicao:d.condicao,
    bateria:d.bateria===''||d.bateria==null?null:Number(d.bateria), acessorios:d.acessorios,
    origem_nome:d.origemNome, origem_telefone:d.origemTelefone, origem_documento:d.origemDocumento, data_compra:d.dataCompra||null,
    preco_compra:d.precoCompra, custos:d.custos||[], preco_venda:d.precoVenda, status:d.status,
    anunciado_em:d.anunciadoEm, observacoes:d.observacoes, data_venda:d.dataVenda||null,
    preco_final:d.precoFinal==null?null:d.precoFinal, forma_pagamento:d.formaPagamento||null, taxa_maquina:d.taxaMaquina||0,
    comprador_nome:d.compradorNome, comprador_telefone:d.compradorTelefone, garantia_dias:d.garantiaDias};
}
function deviceMediaFromDb(r){ return {id:r.id, deviceId:r.device_id, path:r.path, url:r.url, capa:!!r.capa, createdAt:r.created_at}; }
/* custo total do aparelho = compra + recondicionamento (+ taxa da maquininha quando vendido) */
function deviceRepairCost(d){ return (d.custos||[]).reduce((s,c)=>s+Number(c.valor||0),0); }
function deviceTotalCost(d){ return Number(d.precoCompra||0) + deviceRepairCost(d); }
function deviceRevenue(d){ return d.status==='Vendido' ? Number(d.precoFinal!=null?d.precoFinal:d.precoVenda) : 0; }
function deviceLabel(d){ return [d.marca==='Apple'&&/iphone/i.test(d.modelo)?'':d.marca, d.modelo, d.capacidade].filter(Boolean).join(' '); }

function expenseFromDb(r){ return {id:r.id, descricao:r.descricao, categoria:r.categoria, valor:Number(r.valor||0), data:r.data}; }
function expenseToDb(g){ return {descricao:g.descricao, categoria:g.categoria, valor:g.valor, data:g.data}; }
function saleFromDb(r){
  return {id:r.id, formaPagamento:r.forma_pagamento||'Dinheiro', desconto:Number(r.desconto||0),
    taxaMaquina:Number(r.taxa_maquina||0), subtotal:Number(r.subtotal||0), total:Number(r.total||0), data:r.data};
}
function saleToDb(s){
  return {forma_pagamento:s.formaPagamento, desconto:s.desconto, taxa_maquina:s.taxaMaquina,
    subtotal:s.subtotal, total:s.total, data:s.data};
}
function saleItemFromDb(r){
  return {id:r.id, saleId:r.sale_id, produtoId:r.produto_id, produtoNome:r.produto_nome,
    marca:r.marca||'', modelo:r.modelo||'', cor:r.cor||'', quantidade:Number(r.quantidade||0),
    precoUnit:Number(r.preco_unit||0), custoUnit:Number(r.custo_unit||0)};
}
function saleItemToDb(si){
  return {sale_id:si.saleId, produto_id:si.produtoId, produto_nome:si.produtoNome, marca:si.marca,
    modelo:si.modelo, cor:si.cor, quantidade:si.quantidade, preco_unit:si.precoUnit, custo_unit:si.custoUnit};
}
function orderMediaFromDb(r){
  return {id:r.id, orderId:r.order_id, tipo:r.tipo, etapa:r.etapa, path:r.path, url:r.url, createdAt:r.created_at};
}

async function fetchAllData(){
  try{
    const [pr, or_, ex, sa, si, om, sup, sp, dv, dm] = await Promise.all([
      sb.from('products').select('*').order('nome'),
      sb.from('orders').select('*').order('data_abertura', {ascending:false}),
      sb.from('expenses').select('*').order('data', {ascending:false}),
      sb.from('sales').select('*').order('data', {ascending:false}),
      sb.from('sale_items').select('*'),
      sb.from('order_media').select('*').order('created_at', {ascending:false}),
      sb.from('suppliers').select('*').order('nome'),
      sb.from('supplier_parts').select('*'),
      sb.from('devices').select('*').order('created_at', {ascending:false}),
      sb.from('device_media').select('*').order('created_at', {ascending:true})
    ]);
    if(pr.error) throw pr.error;
    if(or_.error) throw or_.error;
    if(ex.error) throw ex.error;
    if(sa.error) throw sa.error;
    if(si.error) throw si.error;
    if(om.error) throw om.error;
    if(sup.error) throw sup.error;
    if(sp.error) throw sp.error;
    /* tabela nova: se o SQL de migração ainda não rodou, o resto do sistema continua funcionando */
    state.devices = dv.error ? [] : dv.data.map(deviceFromDb);
    state.deviceMedia = dm.error ? [] : dm.data.map(deviceMediaFromDb);
    if(dv.error) console.warn('Tabela devices ausente: rode o SQL de migração', dv.error.message);
    state.products = pr.data.map(productFromDb);
    state.orders = or_.data.map(orderFromDb);
    state.expenses = ex.data.map(expenseFromDb);
    state.sales = sa.data.map(saleFromDb);
    state.saleItems = si.data.map(saleItemFromDb);
    state.orderMedia = om.data.map(orderMediaFromDb);
    state.suppliers = sup.data.map(supplierFromDb);
    state.supplierParts = sp.data.map(partFromDb);
    if(typeof fiadoCarregar==='function') await fiadoCarregar();
  }catch(e){
    showToast('Erro ao carregar dados: ' + e.message);
  }
}

function supplierFromDb(r){ return {id:r.id, nome:r.nome, contato:r.contato||'', whatsapp:r.whatsapp||''}; }
function supplierToDb(s){ return {nome:s.nome, contato:s.contato, whatsapp:s.whatsapp}; }
/* disponivel = false -> o fornecedor está sem a peça; qtdFornecedor = unidades que ele tem (null se não informado) */
function partFromDb(r){ return {id:r.id, supplierId:r.supplier_id, nome:r.nome, preco:Number(r.preco||0), categoria:r.categoria||'',
  disponivel: r.disponivel !== false, qtdFornecedor: r.qtd_fornecedor==null ? null : Number(r.qtd_fornecedor)}; }
function partToDb(p){
  const o = {supplier_id:p.supplierId, nome:p.nome, preco:p.preco, categoria:p.categoria};
  if(p.disponivel !== undefined) o.disponivel = p.disponivel;          // só envia quando informado
  if(p.qtdFornecedor !== undefined) o.qtd_fornecedor = p.qtdFornecedor;
  return o;
}
function partCategoryOptionsHtml(){
  const defaults = ['Tela','Subplaca','Bateria','Câmera','Conector de Carga','Alto-falante','Microfone','Flex','Carcaça','Botão','Sensor','Outros'];
  const fromParts = state.supplierParts.map(p=>p.categoria).filter(Boolean);
  const all = Array.from(new Set([...defaults, ...fromParts]));
  return all.map(c=>`<option value="${esc(c)}"></option>`).join('');
}
