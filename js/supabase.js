// Initialize Supabase client (loaded via CDN in HTML)
const { createClient } = supabase;
window.db = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true }
});

// Helpers
window.formatRupiah = (n) => 'Rp ' + (Number(n)||0).toLocaleString('id-ID');
window.toast = (msg, type='success') => {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(()=>el.classList.add('show'), 10);
  setTimeout(()=>{el.classList.remove('show'); setTimeout(()=>el.remove(),300);}, 3000);
};
window.confirmDialog = (msg) => new Promise(res=>{
  const overlay = document.createElement('div');
  overlay.className = 'overlay show';
  overlay.innerHTML = `<div class="dialog">
    <p>${msg}</p>
    <div class="dialog-actions">
      <button class="btn btn-ghost" id="cd-no">Batal</button>
      <button class="btn btn-danger" id="cd-yes">Ya</button>
    </div></div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#cd-yes').onclick = ()=>{overlay.remove();res(true)};
  overlay.querySelector('#cd-no').onclick = ()=>{overlay.remove();res(false)};
});

window.requireAuth = async (role=null) => {
  const { data: { session } } = await db.auth.getSession();
  if (!session) { location.href = 'login.html'; return null; }
  if (role) {
    const { data } = await db.from('user_roles').select('role').eq('user_id', session.user.id);
    const roles = (data||[]).map(r=>r.role);
    if (!roles.includes(role) && !roles.includes('admin')) { location.href = 'index.html'; return null; }
  }
  return session.user;
};

window.getProfile = async (uid) => {
  const { data } = await db.from('profiles').select('*').eq('id', uid).single();
  return data;
};

window.loadCafeSettings = async () => {
  const { data } = await db.from('cafe_settings').select('*').eq('id',1).single();
  return data;
};

// Tampilkan link Admin / Kasir di navigasi hanya untuk yang punya peran itu
(async () => {
  try {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return;
    const { data } = await db.from('user_roles').select('role').eq('user_id', session.user.id);
    const roles = (data || []).map(r => r.role);
    const links = [];
    if (roles.includes('admin')) links.push(['admin.html', 'Admin'], ['cashier.html', 'Kasir']);
    else if (roles.includes('cashier')) links.push(['cashier.html', 'Kasir']);
    if (!links.length) return;

    const gear = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>';
    const bottom = document.querySelector('.bottomnav');
    const top = document.querySelector('.nav-links');
    links.forEach(([href, label]) => {
      if (bottom) bottom.insertAdjacentHTML('beforeend', `<a href="${href}">${gear}<span>${label}</span></a>`);
      if (top) top.insertAdjacentHTML('beforeend', `<a href="${href}">${label}</a>`);
    });
  } catch (e) { console.error(e); }
})();
