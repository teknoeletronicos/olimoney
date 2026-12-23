/* ============================================================
   BACKUP
   Baixa uma cópia dos seus dados: arquivo completo (.json, guarda tudo)
   ou planilha (.xls, abre no Excel). Guarda a data do último backup neste aparelho.
   ============================================================ */
"use strict";
document.getElementById('btnBackup').addEventListener('click', openBackupModal);
document.getElementById('btnBackupSide').addEventListener('click', openBackupModal);

function markBackupDone(){ try{ localStorage.setItem('olimoney_last_backup', todayISO()); }catch(e){} renderAlerts(); }
function downloadBlob(blob, filename){
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function openBackupModal(){
  let last = null; try{ last = localStorage.getItem('olimoney_last_backup'); }catch(e){}
  document.getElementById('modalTitle').textContent = 'Backup dos dados';
  document.getElementById('modalBody').innerHTML = `
    <p style="margin:0 0 12px;">Seus dados ficam guardados na nuvem (Supabase), mas uma cópia no seu computador é uma proteção extra. Guarde o arquivo em um lugar seguro, como o Google Drive.</p>
    <div class="subtle" style="margin-bottom:14px;">${last?`Último backup feito neste aparelho: ${fmtDate(last)}.`:'Nenhum backup feito neste aparelho ainda.'}</div>
    <div class="backup-options">
      <button class="btn btn-primary" id="bkJson">Baixar backup completo (.json)</button>
      <button class="btn" id="bkXls">Baixar planilha para Excel (.xls)</button>
    </div>
    <div class="subtle" style="margin-top:12px;">O arquivo .json guarda tudo (inclusive checklists) e serve para recuperar os dados. A planilha é para consultar e conferir.</div>`;
  document.getElementById('modalSave').style.display = 'none';
  document.getElementById('modalCancel').textContent = 'Fechar';
  openModal(async ()=>true);
  document.getElementById('bkJson').addEventListener('click', backupJson);
  document.getElementById('bkXls').addEventListener('click', backupExcel);
}

function backupJson(){
  const data = {app:'OliMoney', exportadoEm:new Date().toISOString(), version:1,
    produtos:state.products, ordens:state.orders, gastos:state.expenses, vendas:state.sales, itensVenda:state.saleItems,
    celulares:state.devices, fotosCelulares:state.deviceMedia.map(m=>({deviceId:m.deviceId, url:m.url, capa:m.capa})), fornecedores:state.suppliers, pecasFornecedores:state.supplierParts};
  downloadBlob(new Blob([JSON.stringify(data,null,2)], {type:'application/json'}), `olimoney-backup-${todayISO()}.json`);
  markBackupDone(); showToast('Backup completo baixado');
}

/* planilha no formato XML do Excel (várias abas, sem biblioteca externa) */
function xmlEsc(v){ return String(v==null?'':v).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function sheetXml(name, headers, rows){
  const cell = v => typeof v==='number' && isFinite(v) ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>` : `<Cell><Data ss:Type="String">${xmlEsc(v)}</Data></Cell>`;
  return `<Worksheet ss:Name="${xmlEsc(name)}"><Table><Row>${headers.map(h=>`<Cell ss:StyleID="h"><Data ss:Type="String">${xmlEsc(h)}</Data></Cell>`).join('')}</Row>${rows.map(r=>`<Row>${r.map(cell).join('')}</Row>`).join('')}</Table></Worksheet>`;
}
function backupExcel(){
  if(!requirePro('O backup em planilha Excel')) return;
  const d = x => x ? fmtDate(x) : '';
  const sheets = [
    sheetXml('Ordens de servico', ['OS','Cliente','Telefone','Marca','Aparelho','Defeito','Situacao','Entrada','Valor','Custo pecas','Pago','Data pagamento','Forma pagamento','Garantia ate'],
      state.orders.map(o=>[orderShortId(o),o.cliente,o.telefone,o.marca,o.aparelho,o.defeito,o.status,d(o.dataAbertura),Number(o.valorServico),Number(o.custoPecas),o.pago?'Sim':'Nao',d(o.dataPagamento),o.formaPagamento,d(o.garantiaAte)])),
    sheetXml('Vendas', ['Data','Forma','Subtotal','Desconto','Taxa maquininha','Total'],
      state.sales.map(s=>[d(s.data),formaTexto(s.formaPagamento),s.subtotal,s.desconto,s.taxaMaquina,s.total])),
    sheetXml('Itens vendidos', ['Data','Produto','Marca','Modelo','Qtd','Preco unit','Custo unit'],
      state.saleItems.map(i=>{ const s = state.sales.find(x=>x.id===i.saleId); return [s?d(s.data):'',i.produtoNome,i.marca,i.modelo,i.quantidade,i.precoUnit,i.custoUnit]; })),
    sheetXml('Celulares', ['Modelo','Capacidade','Cor','IMEI','Condicao','Bateria %','Situacao','Compra','Custo compra','Custo reparos','Preco anunciado','Data venda','Valor venda','Forma pagamento','Comprador','Lucro'],
      state.devices.map(x=>[x.modelo,x.capacidade,x.cor,x.imei,x.condicao,x.bateria===''?'':Number(x.bateria),x.status,d(x.dataCompra),x.precoCompra,deviceRepairCost(x),x.precoVenda,d(x.dataVenda),x.status==='Vendido'?deviceRevenue(x):'',formaTexto(x.formaPagamento),x.compradorNome,x.status==='Vendido'?deviceProfit(x):''])),
    sheetXml('Gastos', ['Data','Descricao','Categoria','Valor'], state.expenses.map(g=>[d(g.data),g.descricao,g.categoria,g.valor])),
    sheetXml('Estoque', ['Produto','Categoria','Marca','Modelo','Cor','Codigo','Custo','Venda','Estoque','Minimo','Controla estoque'],
      state.products.map(p=>[p.nome,p.categoria,p.marca,p.modelo,p.cor,p.codigoBarras,p.precoCusto,p.precoVenda,p.estoque,p.estoqueMinimo,p.controlaEstoque?'Sim':'Nao']))
  ].join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/></Style></Styles>${sheets}</Workbook>`;
  downloadBlob(new Blob([xml], {type:'application/vnd.ms-excel'}), `olimoney-dados-${todayISO()}.xls`);
  markBackupDone(); showToast('Planilha baixada (o Excel pode avisar sobre o formato; é normal)');
}
