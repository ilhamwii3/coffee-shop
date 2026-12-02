let allProducts = [], categories = [], cart = [], cashierUser = null;

(async ()=>{
  cashierUser = await requireAuth('cashier');
  if(!cashierUser) return;
  const cafe = await loadCafeSettings();
  const { data: cats } = await db.from('menu_categories').select('*').order('sort_order');
  categories = cats||[];
  const { data: prods } = await db.from('menu_products').select('*').eq('is_available',true);
  allProducts = prods||[];
  renderChips(); renderGrid(); renderCart();
})();

function renderChips(){
  const el = document.getElementById('catChips');
  el.innerHTML = `<button class="chip active" data-cat="all">Semua</button>` + categories.map(c=>`<button class="chip" data-cat="${c.slug}">${c.name}</button>`).join('');
  el.querySelectorAll('.chip').forEach(b=>b.onclick=()=>{
    el.querySelectorAll('.chip').forEach(x=>x.classList.remove('active')); b.classList.add('active');
    filterAndRender(b.dataset.cat);
  });
}

function filterAndRender(cat){
  const q = document.getElementById('searchInput').value.toLowerCase();
  let list = allProducts.filter(p=>p.name.toLowerCase().includes(q));
  if(cat!=='all'){
    const c = categories.find(x=>x.slug===cat);
    if(c) list = list.filter(p=>p.category_id===c.id);
  }
  renderGridList(list);
}

function renderGrid(){ filterAndRender('all'); }
function renderGridList(list){
  const el = document.getElementById('prodGrid');
  if(!list.length){el.innerHTML='<div class="empty">Tidak ada produk</div>';return;}
  el.innerHTML = list.map(p=>`
    <div class="prod" onclick="addToCart('${p.id}')" style="cursor:pointer">
      <img src="${p.image_url||''}" class="prod-img" alt="${p.name}" loading="lazy">
      <div class="prod-body">
        <div class="prod-name">${p.name}</div>
        <div class="prod-price">${formatRupiah(p.price)}</div>
      </div>
    </div>`).join('');
}
document.getElementById('searchInput').addEventListener('input', ()=>{
  const active = document.querySelector('#catChips .chip.active');
  filterAndRender(active?.dataset.cat||'all');
});

function addToCart(id){
  const p = allProducts.find(x=>x.id===id); if(!p) return;
  const idx = cart.findIndex(i=>i.product_id===id && !i.size && !i.sugar);
  if(idx>=0){ cart[idx].qty++; }
  else cart.push({product_id:p.id,name:p.name,price:+p.price,qty:1,size:null,sugar:null,temp:null,toppings:[],notes:''});
  renderCart();
}
function chg(i,d){cart[i].qty=Math.max(1,cart[i].qty+d);renderCart();}
function del(i){cart.splice(i,1);renderCart();}
function clearCart(){cart=[];renderCart();}

function renderCart(){
  const el = document.getElementById('cartList');
  if(!cart.length){ el.innerHTML='<div class="empty">Keranjang kosong</div>'; document.getElementById('cartTotal').textContent='Rp 0'; return; }
  el.innerHTML = cart.map((i,idx)=>`
    <div style="padding:8px;background:var(--bg3);border-radius:8px;margin-bottom:6px">
      <div class="flex between"><b class="text-sm">${i.name}</b><button class="text-xs" style="color:#e07a7a" onclick="del(${idx})">×</button></div>
      <div class="flex between items-center mt-2">
        <div class="flex items-center gap-2">
          <button class="btn btn-ghost btn-sm" onclick="chg(${idx},-1)">−</button>
          <span class="text-sm">${i.qty}</span>
          <button class="btn btn-ghost btn-sm" onclick="chg(${idx},1)">+</button>
        </div>
        <b class="text-sm">${formatRupiah(i.price*i.qty)}</b>
      </div>
    </div>`).join('');
  const total = cart.reduce((s,i)=>s+i.price*i.qty,0);
  document.getElementById('cartTotal').textContent = formatRupiah(total);
}

async function checkout(){
  if(!cart.length){ toast('Keranjang kosong','error'); return; }
  const total = cart.reduce((s,i)=>s+i.price*i.qty,0);
  const serving = document.getElementById('serving').value;
  const orderCode = 'CSH' + Date.now().toString().slice(-8);
  const { data: order, error } = await db.from('orders').insert({
    order_code: orderCode,
    cashier_id: cashierUser.id,
    customer_name: document.getElementById('custName').value.trim()||'Walk-in',
    table_number: document.getElementById('tableNum').value.trim()||null,
    serving_method: serving,
    subtotal: total, discount:0, total,
    payment_method: document.getElementById('payMethod').value,
    payment_status: 'paid',
    // Status awal 'dibayar'. Status 'selesai' diatur oleh fungsi complete_order di bawah.
    // (Kalau langsung 'selesai', complete_order menolak karena dianggap sudah selesai.)
    status: 'dibayar'
  }).select().single();
  if(error){ toast(error.message,'error'); return; }
  const items = cart.map(i=>({
    order_id: order.id, product_id: i.product_id, product_name: i.name,
    size:i.size, sugar_level:i.sugar, temperature:i.temp, toppings:i.toppings, notes:i.notes,
    price:i.price, qty:i.qty, subtotal:i.price*i.qty
  }));
  await db.from('order_items').insert(items);
  await db.from('payments').insert({ order_id: order.id, method: order.payment_method, amount: total, status:'verified', verified_by: cashierUser.id, verified_at: new Date().toISOString() });

  // Call complete_order to record visit
  const { error: completeError } = await db.rpc('complete_order', { p_order_id: order.id });
  if(completeError){
    console.error(completeError);
    toast('Gagal menyelesaikan pesanan: '+completeError.message,'error');
  }

  toast('Transaksi berhasil! '+orderCode,'success');
  cart=[]; renderCart();
  setTimeout(()=>printReceipt(order, items), 500);
}

function printReceipt(order, items){
  const w = window.open('', '_blank', 'width=400,height=600');
  w.document.write(`
    <html><head><title>Struk</title><style>
      body{font-family:monospace;padding:16px;max-width:320px;margin:0 auto}
      h3{text-align:center;margin:0 0 4px} hr{border:none;border-top:1px dashed #000;margin:8px 0}
      .row{display:flex;justify-content:space-between;font-size:12px}
    </style></head><body>
      <h3>COFFEE SHOP</h3>
      <div style="text-align:center;font-size:11px">${new Date().toLocaleString('id-ID')}</div>
      <hr>
      <div class="row"><span>${order.order_code}</span></div>
      <div class="row"><span>${order.customer_name}</span></div>
      <hr>
      ${items.map(i=>`<div class="row"><span>${i.qty}× ${i.product_name}</span><span>${formatRupiah(i.subtotal)}</span></div>`).join('')}
      <hr>
      <div class="row"><b>TOTAL</b><b>${formatRupiah(order.total)}</b></div>
      <div class="row"><span>Bayar</span><span>${order.payment_method}</span></div>
      <hr>
      <div style="text-align:center;font-size:10px;margin-top:8px">Terima kasih sudah berkunjung!</div>
      <script>window.print()</script>
    </body></html>
  `);
  w.document.close();
}

async function logout(){ await db.auth.signOut(); location.href='index.html'; }
