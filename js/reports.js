async function renderReports(){
  const today = new Date();
  const startDay = today.toISOString().split('T')[0];
  const { data: orders } = await db.from('orders').select('*').eq('status','selesai');
  const { data: items } = await db.from('order_items').select('*, menu_products(name)');

  const totalRevenue = (orders||[]).reduce((s,o)=>s+Number(o.total),0);
  const totalDiscount = (orders||[]).reduce((s,o)=>s+Number(o.discount),0);
  const itemCount = {};
  (items||[]).forEach(i=>{
    const n = i.product_name;
    itemCount[n] = (itemCount[n]||0) + i.qty;
  });
  const topItems = Object.entries(itemCount).sort((a,b)=>b[1]-a[1]).slice(0,5);

  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Laporan</h1>
    <p class="page-sub">Analisis penjualan</p>
    <div class="stat-grid">
      <div class="stat"><div class="label">Total Pendapatan</div><div class="value">${formatRupiah(totalRevenue)}</div></div>
      <div class="stat"><div class="label">Total Transaksi</div><div class="value">${(orders||[]).length}</div></div>
      <div class="stat"><div class="label">Total Diskon</div><div class="value">${formatRupiah(totalDiscount)}</div></div>
    </div>
    <div class="card mt-4">
      <h3 style="margin-bottom:12px">Menu Terlaris</h3>
      ${topItems.map(([name,qty])=>`<div class="flex between text-sm" style="margin-bottom:6px"><span>${name}</span><b>${qty} terjual</b></div>`).join('') || '<div class="empty">Belum ada data</div>'}
    </div>
    <button class="btn btn-primary mt-4" onclick="exportCSV()">Ekspor CSV</button>
  `;
}

async function exportCSV(){
  const { data: orders } = await db.from('orders').select('*');
  const rows = [['Kode','Pelanggan','Total','Diskon','Status','Waktu']];
  (orders||[]).forEach(o=>rows.push([o.order_code, o.customer_name||'', o.total, o.discount, o.status, o.created_at]));
  const csv = rows.map(r=>r.map(v=>`"${v}"`).join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'laporan-pesanan-'+Date.now()+'.csv';
  a.click();
}
