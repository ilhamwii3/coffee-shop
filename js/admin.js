let adminUser = null;
let currentPage = 'overview';

(async ()=>{
  adminUser = await requireAuth('admin');
  if(!adminUser) return;
  const cafe = await loadCafeSettings();
  if(cafe) document.getElementById('brandName').textContent = cafe.cafe_name;
  showPage('overview');
})();

function showPage(page){
  currentPage = page;
  document.querySelectorAll('.sidebar nav a').forEach(a=>a.classList.toggle('active', a.dataset.page===page));
  document.querySelector('.sidebar').classList.remove('open');
  const c = document.getElementById('pageContent');
  c.innerHTML = '<div class="empty">Loading...</div>';
  if(page==='overview') renderOverview();
  else if(page==='orders') renderOrders();
  else if(page==='products') renderProductsAdmin();
  else if(page==='customers') renderCustomers();
  else if(page==='rewards') renderRewards();
  else if(page==='vouchers') renderVouchers();
  else if(page==='staff') renderStaff();
  else if(page==='reports') renderReports();
  else if(page==='settings') renderSettings();
}

async function renderOverview(){
  const today = new Date().toISOString().split('T')[0];
  const { data: orders } = await db.from('orders').select('*').gte('created_at', today);
  const { data: profiles } = await db.from('profiles').select('id');
  const { data: visits } = await db.from('visits').select('*').eq('visit_date', today);
  const { data: grants } = await db.from('reward_grants').select('*');
  const { data: redemptions } = await db.from('reward_redemptions').select('*');
  const revenue = (orders||[]).filter(o=>o.status==='selesai').reduce((s,o)=>s+Number(o.total),0);

  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Dashboard</h1>
    <p class="page-sub">Ringkasan bisnis hari ini</p>
    <div class="stat-grid">
      <div class="stat"><div class="label">Pendapatan Hari Ini</div><div class="value">${formatRupiah(revenue)}</div></div>
      <div class="stat"><div class="label">Transaksi Hari Ini</div><div class="value">${(orders||[]).length}</div></div>
      <div class="stat"><div class="label">Total Pelanggan</div><div class="value">${(profiles||[]).length}</div></div>
      <div class="stat"><div class="label">Kunjungan Hari Ini</div><div class="value">${(visits||[]).length}</div></div>
      <div class="stat"><div class="label">Reward Diberikan</div><div class="value">${(grants||[]).length}</div></div>
      <div class="stat"><div class="label">Reward Ditukar</div><div class="value">${(redemptions||[]).length}</div></div>
    </div>
  `;
}

async function renderOrders(){
  const { data: orders } = await db.from('orders').select('*').order('created_at',{ascending:false}).limit(50);
  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Pesanan</h1>
    <p class="page-sub">Semua pesanan terbaru</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Kode</th><th>Pelanggan</th><th>Total</th><th>Status</th><th>Waktu</th><th>Aksi</th></tr></thead>
      <tbody>${(orders||[]).map(o=>`<tr>
        <td><b>${o.order_code}</b></td>
        <td>${o.customer_name||'-'}</td>
        <td>${formatRupiah(o.total)}</td>
        <td><span class="badge-status s-${o.status}">${o.status.replace(/_/g,' ')}</span></td>
        <td class="text-xs">${new Date(o.created_at).toLocaleString('id-ID')}</td>
        <td><button class="btn btn-ghost btn-sm" onclick="changeOrderStatus('${o.id}','${o.status}')">Ubah</button></td>
      </tr>`).join('')}</tbody>
    </table></div>
  `;
}

async function changeOrderStatus(id, current){
  const opts = ['menunggu_konfirmasi','menunggu_pembayaran','dibayar','sedang_disiapkan','siap_diambil','selesai','dibatalkan'];
  const overlay = document.createElement('div');
  overlay.className='overlay show';
  overlay.innerHTML = `<div class="dialog">
    <h3 style="margin-bottom:12px">Ubah Status</h3>
    <select class="input" id="newStatus">${opts.map(o=>`<option value="${o}" ${o===current?'selected':''}>${o.replace(/_/g,' ')}</option>`).join('')}</select>
    <div class="dialog-actions">
      <button class="btn btn-ghost" onclick="this.closest('.overlay').remove()">Batal</button>
      <button class="btn btn-primary" id="okBtn">Simpan</button>
    </div></div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#okBtn').onclick = async ()=>{
    const newStatus = overlay.querySelector('#newStatus').value;
    if(newStatus==='selesai'){
      await db.rpc('complete_order', { p_order_id: id });
    } else {
      await db.from('orders').update({ status: newStatus }).eq('id', id);
    }
    overlay.remove();
    toast('Status diubah','success');
    renderOrders();
  };
}

async function renderProductsAdmin(){
  const { data: prods } = await db.from('menu_products').select('*, menu_categories(name)').order('name');
  const { data: cats } = await db.from('menu_categories').select('*');
  document.getElementById('pageContent').innerHTML = `
    <div class="flex between items-center" style="margin-bottom:16px">
      <div><h1 class="page-title">Menu</h1><p class="page-sub">Kelola produk</p></div>
      <button class="btn btn-primary btn-sm" onclick="editProduct()">+ Tambah</button>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Produk</th><th>Kategori</th><th>Harga</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>${(prods||[]).map(p=>`<tr>
        <td><b>${p.name}</b></td>
        <td>${p.menu_categories?.name||'-'}</td>
        <td>${formatRupiah(p.price)}</td>
        <td>${p.is_available?'<span class="badge-status s-selesai">Tersedia</span>':'<span class="badge-status s-dibatalkan">Habis</span>'}</td>
        <td><button class="btn btn-ghost btn-sm" onclick="editProduct('${p.id}')">Edit</button></td>
      </tr>`).join('')}</tbody>
    </table></div>
  `;
}

async function editProduct(id){
  const { data: cats } = await db.from('menu_categories').select('*');
  const { data: prod } = id ? await db.from('menu_products').select('*').eq('id',id).single() : {data:null};
  
  // Ambil nama file saja dari path yang tersimpan
  const currentFilename = prod?.image_url 
    ? prod.image_url.split('/').pop() 
    : '';
  
  const overlay = document.createElement('div');
  overlay.className='overlay show';
  overlay.innerHTML = `<div class="dialog" style="max-width:500px;width:92%;max-height:90vh;overflow-y:auto">
    <h3 style="margin-bottom:12px">${id?'Edit':'Tambah'} Produk</h3>
    
    <div class="field"><label>Nama Produk</label>
      <input class="input" id="pName" value="${prod?.name||''}">
    </div>
    
    <div class="field"><label>Kategori</label>
      <select class="input" id="pCat">
        ${(cats||[]).map(c=>`<option value="${c.id}" ${prod?.category_id===c.id?'selected':''}>${c.name}</option>`).join('')}
      </select>
    </div>
    
    <div class="field"><label>Harga</label>
      <input type="number" class="input" id="pPrice" value="${prod?.price||0}">
    </div>
    
    <div class="field"><label>Deskripsi</label>
      <textarea class="input" id="pDesc">${prod?.description||''}</textarea>
    </div>
    
    <div class="field">
      <label>📷 Nama File Foto</label>
      <input class="input" id="pImg" value="${currentFilename}" placeholder="contoh: espresso.jpg">
      <small class="text-xs text-muted" style="margin-top:6px;display:block;line-height:1.5">
        Taruh file di folder: <code style="background:var(--bg3);padding:2px 6px;border-radius:4px">assets/images/menu/</code><br>
        Tulis nama file saja (contoh: <b>espresso.jpg</b>)
      </small>
    </div>
    
    <div id="imgPreview" style="margin:12px 0"></div>
    
    <div class="field">
      <label><input type="checkbox" id="pAvail" ${prod?.is_available!==false?'checked':''}> Tersedia</label>
    </div>
    
    <div class="dialog-actions">
      ${id?`<button class="btn btn-danger" onclick="delProduct('${id}')">Hapus</button>`:''}
      <button class="btn btn-ghost" onclick="this.closest('.overlay').remove()">Batal</button>
      <button class="btn btn-primary" id="saveBtn">Simpan</button>
    </div>
  </div>`;
  document.body.appendChild(overlay);
  
  // Preview foto live saat user ketik nama file
  const imgInput = overlay.querySelector('#pImg');
  const preview = overlay.querySelector('#imgPreview');
  
  const updatePreview = () => {
    const fn = imgInput.value.trim();
    if (!fn) { preview.innerHTML = ''; return; }
    preview.innerHTML = `
      <div style="position:relative;border-radius:10px;overflow:hidden;background:var(--bg3)">
        <img src="assets/images/menu/${fn}" 
             style="width:100%;max-height:180px;object-fit:cover;display:block"
             onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">
        <div style="display:none;place-items:center;padding:40px;text-align:center;color:var(--muted);font-size:13px">
          ⚠️ File <b>${fn}</b> tidak ditemukan<br>
          <span style="font-size:11px">Pastikan sudah ditaruh di assets/images/menu/</span>
        </div>
      </div>`;
  };
  
  imgInput.addEventListener('input', updatePreview);
  if (currentFilename) updatePreview();
  
  overlay.querySelector('#saveBtn').onclick = async ()=>{
    const filename = imgInput.value.trim();
    
    // Simpan full path ke database
    const imageUrl = filename ? `assets/images/menu/${filename}` : null;
    
    const data = {
      name: overlay.querySelector('#pName').value.trim(),
      category_id: overlay.querySelector('#pCat').value,
      price: +overlay.querySelector('#pPrice').value,
      description: overlay.querySelector('#pDesc').value.trim(),
      image_url: imageUrl,
      is_available: overlay.querySelector('#pAvail').checked
    };
    
    let error;
    if(id) ({ error } = await db.from('menu_products').update(data).eq('id',id));
    else ({ error } = await db.from('menu_products').insert(data));
    
    if(error){ toast(error.message,'error'); return; }
    overlay.remove(); 
    toast('Produk tersimpan ✅','success'); 
    renderProductsAdmin();
  };
}

async function delProduct(id){
  if(!(await confirmDialog('Hapus produk ini?'))) return;
  await db.from('menu_products').delete().eq('id', id);
  document.querySelector('.overlay')?.remove();
  toast('Produk dihapus','success');
  renderProductsAdmin();
}

async function renderCustomers(){
  const { data: profiles } = await db.from('profiles').select('*').order('created_at',{ascending:false});
  const { data: visits } = await db.from('visits').select('user_id');
  const { data: grants } = await db.from('reward_grants').select('user_id').eq('is_used',false);
  const visitCount = {}, rewardCount = {};
  (visits||[]).forEach(v=>visitCount[v.user_id]=(visitCount[v.user_id]||0)+1);
  (grants||[]).forEach(g=>rewardCount[g.user_id]=(rewardCount[g.user_id]||0)+1);

  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Pelanggan</h1>
    <p class="page-sub">${(profiles||[]).length} pelanggan terdaftar</p>
    <div class="table-wrap"><table>
      <thead><tr><th>#</th><th>Nama</th><th>Membership</th><th>Kunjungan</th><th>Reward</th></tr></thead>
      <tbody>${(profiles||[]).map((p,i)=>`<tr>
        <td>${i+1}</td>
        <td>${p.full_name}</td>
        <td>#${p.membership_id||'-'}</td>
        <td>${visitCount[p.id]||0}</td>
        <td>${rewardCount[p.id]||0}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  `;
}

async function renderRewards(){
  const { data: rewards } = await db.from('rewards').select('*');
  const { data: ls } = await db.from('loyalty_settings').select('*').eq('id',1).single();
  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Reward</h1>
    <div class="card" style="margin-bottom:16px">
      <div class="field"><label>Target Kunjungan</label><input type="number" class="input" id="visitTarget" value="${ls?.visit_target||10}"></div>
      <div class="field"><label>Masa Berlaku (hari)</label><input type="number" class="input" id="validity" value="${ls?.reward_validity_days||90}"></div>
      <button class="btn btn-primary btn-sm" onclick="saveLoyalty()">Simpan</button>
    </div>
    <div class="flex between items-center" style="margin-bottom:12px"><h3>Daftar Hadiah</h3><button class="btn btn-primary btn-sm" onclick="addReward()">+ Tambah</button></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Nama</th><th>Deskripsi</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>${(rewards||[]).map(r=>`<tr>
        <td>${r.name}</td>
        <td class="text-sm">${r.description||'-'}</td>
        <td>${r.is_active?'Aktif':'Nonaktif'}</td>
        <td><button class="btn btn-ghost btn-sm" onclick="delReward('${r.id}')">Hapus</button></td>
      </tr>`).join('')}</tbody>
    </table></div>
  `;
}
async function saveLoyalty(){
  const t = +document.getElementById('visitTarget').value;
  const v = +document.getElementById('validity').value;
  await db.from('loyalty_settings').update({ visit_target: t, reward_validity_days: v }).eq('id',1);
  await db.from('cafe_settings').update({ membership_target: t }).eq('id',1);
  toast('Disimpan','success');
}
async function addReward(){
  const name = prompt('Nama reward:'); if(!name) return;
  const desc = prompt('Deskripsi:')||'';
  await db.from('rewards').insert({ name, description: desc, type: 'free_item' });
  toast('Reward ditambahkan','success');
  renderRewards();
}
async function delReward(id){
  if(!(await confirmDialog('Hapus reward ini?'))) return;
  await db.from('rewards').delete().eq('id', id);
  renderRewards();
}

async function renderVouchers(){
  const { data } = await db.from('vouchers').select('*').order('created_at',{ascending:false});
  document.getElementById('pageContent').innerHTML = `
    <div class="flex between items-center" style="margin-bottom:16px">
      <div><h1 class="page-title">Voucher</h1></div>
      <button class="btn btn-primary btn-sm" onclick="addVoucher()">+ Tambah</button>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Kode</th><th>Diskon</th><th>Min</th><th>Berlaku</th><th>Status</th></tr></thead>
      <tbody>${(data||[]).map(v=>`<tr>
        <td><b>${v.code}</b></td>
        <td>${v.discount_type==='percent'?v.discount_value+'%':formatRupiah(v.discount_value)}</td>
        <td>${formatRupiah(v.min_purchase)}</td>
        <td class="text-xs">${v.valid_from} s/d ${v.valid_until||'∞'}</td>
        <td>${v.is_active?'Aktif':'Nonaktif'}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  `;
}
async function addVoucher(){
  const code = prompt('Kode voucher:')?.toUpperCase(); if(!code) return;
  const type = prompt('Tipe (fixed/percent):','fixed')||'fixed';
  const val = +prompt('Nilai diskon:','10000');
  if(!val) return;
  const min = +prompt('Minimal pembelian:','0')||0;
  const until = prompt('Berlaku sampai (YYYY-MM-DD):', new Date(Date.now()+30*86400000).toISOString().split('T')[0]);
  await db.from('vouchers').insert({ code, discount_type:type, discount_value:val, min_purchase:min, valid_until:until, is_active:true });
  toast('Voucher dibuat','success');
  renderVouchers();
}

async function renderStaff(){
  // 1) Ambil daftar peran staff (tanpa join ke profiles, karena tidak ada relasi langsung)
  const { data: roles } = await db.from('user_roles').select('user_id, role').in('role',['cashier','admin']);

  // 2) Ambil nama dari tabel profiles berdasarkan user_id yang ditemukan
  const ids = [...new Set((roles||[]).map(r=>r.user_id))];
  const { data: profs } = ids.length
    ? await db.from('profiles').select('id, full_name').in('id', ids)
    : { data: [] };

  // 3) Buat kamus kecil: user_id -> nama
  const names = Object.fromEntries((profs||[]).map(p=>[p.id, p.full_name]));

  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Staff</h1>
    <p class="page-sub">Akun kasir dan admin</p>
    <div class="card"><p class="text-muted text-sm">Untuk menambah staff, daftarkan akun baru via halaman Register, lalu ubah role-nya di tabel user_roles melalui Supabase Dashboard.</p></div>
    <div class="table-wrap mt-4"><table>
      <thead><tr><th>Nama</th><th>Role</th></tr></thead>
      <tbody>${(roles||[]).map(r=>`<tr><td>${names[r.user_id]||'-'}</td><td>${r.role}</td></tr>`).join('')}</tbody>
    </table></div>
  `;
}

async function renderSettings(){
  const c = await loadCafeSettings();
  document.getElementById('pageContent').innerHTML = `
    <h1 class="page-title">Pengaturan</h1>
    <div class="card" style="max-width:600px">
      <div class="field"><label>Nama Kafe</label><input class="input" id="cName" value="${c?.cafe_name||''}"></div>
      <div class="field"><label>Alamat</label><input class="input" id="cAddr" value="${c?.address||''}"></div>
      <div class="field"><label>WhatsApp</label><input class="input" id="cWa" value="${c?.whatsapp||''}"></div>
      <div class="field"><label>Jam Operasional</label><input class="input" id="cHours" value="${c?.open_hours||''}"></div>
      <div class="field"><label>Deskripsi</label><textarea class="input" id="cDesc">${c?.description||''}</textarea></div>
      <div class="field"><label>Footer Info</label><input class="input" id="cFooter" value="${c?.footer_info||''}"></div>
      <button class="btn btn-primary" onclick="saveCafe()">Simpan</button>
    </div>
  `;
}
async function saveCafe(){
  await db.from('cafe_settings').update({
    cafe_name: document.getElementById('cName').value.trim(),
    address: document.getElementById('cAddr').value.trim(),
    whatsapp: document.getElementById('cWa').value.trim(),
    open_hours: document.getElementById('cHours').value.trim(),
    description: document.getElementById('cDesc').value.trim(),
    footer_info: document.getElementById('cFooter').value.trim()
  }).eq('id',1);
  toast('Pengaturan disimpan','success');
  document.getElementById('brandName').textContent = document.getElementById('cName').value.trim();
}

async function logout(){ await db.auth.signOut(); location.href='index.html'; }
