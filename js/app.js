/**
 * js/app.js — Panel internal (Stage 0): router, sesi, login, ganti sandi, beranda, pengguna, akun.
 *
 * Cara kerja singkat:
 * - Router hash: alamat #/beranda, #/pengguna, dst. Pindah halaman tidak memuat ulang browser.
 * - Halaman dibuat sekali lalu disembunyikan/ditampilkan (state & scroll tidak hilang).
 * - Penjaga akses di router: halaman owner tidak bisa dibuka staf, halaman panel tidak bisa
 *   dibuka tanpa login. Server tetap memeriksa ulang (frontend hanya kenyamanan, bukan keamanan).
 * - Sesi disimpan di localStorage (token + data layar pertama), jadi buka ulang app langsung
 *   tampil tanpa menunggu server. Token dicek ulang ke server di belakang layar.
 * - Stage 4 (PWA): beranda = daftar "perlu tindakan" + angka bulan ini dalam 1 panggilan,
 *   login bisa "Ingat perangkat ini" (30 hari) untuk app yang dipasang di HP.
 */

/* ---------- Sesi ---------- */
function simpanSesi(token, boot) {
  AppState.token = token; AppState.boot = boot; AppState.email = boot.user.email;
  Store.set('sesi', { token, boot });
}
function hapusSesi() {
  Store.clearUser(); Store.del('sesi');
  AppState.token = ''; AppState.boot = null; AppState.email = '';
  $$('#app .page').forEach(p => p.remove());           // halaman milik user lama dibuang
}
function onSessionExpired() {
  hapusSesi();
  toast('Sesi berakhir, silakan masuk lagi.', 'warn');
  go('masuk');
}
const peran = () => AppState.boot?.user?.role || 'public';
const RANK = { public: 0, member: 1, staff: 2, admin: 3, owner: 4 };

/* ---------- Router ---------- */
const Pages = {};
function registerPage(name, def) { Pages[name] = Object.assign({ auth: 'staff', menu: null }, def); }
function go(name) { const h = '#/' + name; if (location.hash === h) route(); else location.hash = h; }

function route() {
  let name = location.hash.replace(/^#\/?/, '').split('/')[0] || 'beranda';
  let def = Pages[name];
  if (!def) { name = 'beranda'; def = Pages.beranda; }
  const login = !!AppState.token;
  if (def.auth === 'guest' && login) return go(AppState.boot.user.gantiSandi ? 'ganti-sandi' : 'beranda');
  if (def.auth !== 'guest' && !login) return go('masuk');
  if (login && AppState.boot.user.gantiSandi && name !== 'ganti-sandi') return go('ganti-sandi');
  if (def.auth !== 'guest' && RANK[peran()] < RANK[def.auth]) { toast('Halaman itu khusus ' + def.auth + '.', 'warn'); return go('beranda'); }

  const tamu = def.auth === 'guest' || name === 'ganti-sandi' && AppState.boot?.user?.gantiSandi;
  $('#layar-tamu').hidden = !tamu;
  $('#layar-panel').hidden = tamu;
  const wadah = tamu ? $('#layar-tamu') : $('#app');
  if (!tamu) renderShell(name);

  let el = document.querySelector('.page[data-page="' + name + '"]');
  if (el && el.parentElement !== wadah) wadah.appendChild(el);   // contoh: ganti sandi wajib (layar tamu) → dari menu Akun (panel)
  if (!el) {
    el = document.createElement('section');
    el.className = 'page'; el.dataset.page = name;
    el.innerHTML = def.template();
    wadah.appendChild(el);
    def.init && def.init(el);
  }
  $$('.page').forEach(p => { p.hidden = p !== el; });
  document.title = (def.judul || 'Panel') + ' · Andromeda Techno Service';
  def.show && def.show(el);
  if (!tamu) window.scrollTo(0, 0);
}

function renderShell(aktif) {
  const items = Object.entries(Pages).filter(([, d]) => d.menu && RANK[peran()] >= RANK[d.auth]).sort((a, b) => (a[1].menu.urut || 50) - (b[1].menu.urut || 50));
  const u = AppState.boot.user;
  const link = (n, d, cls) => '<a href="#/' + n + '" class="' + cls + (n === aktif ? ' aktif' : '') + '"' + (n === aktif ? ' aria-current="page"' : '') + '>' + icon(d.menu.icon) + esc(d.menu.label) + '</a>';
  $('#nav-desktop').innerHTML = items.map(([n, d]) => link(n, d, 'nav-item')).join('');
  // HP: maksimal 5 slot. Kalau menu lebih banyak, 4 pertama + tombol "Lainnya" (sisanya di lembar bawah).
  const utama = items.length > 5 ? items.slice(0, 4) : items, sisa = items.length > 5 ? items.slice(4) : [];
  const sisaAktif = sisa.some(([n]) => n === aktif);
  $('#nav-mobile').innerHTML = utama.map(([n, d]) => link(n, d, 'tab-m')).join('') +
    (sisa.length ? '<button type="button" data-lainnya class="tab-m' + (sisaAktif ? ' aktif' : '') + '">' + icon('more') + 'Lainnya</button>' : '');
  const btn = $('#nav-mobile [data-lainnya]');
  if (btn) btn.onclick = () => bukaDialog('<div class="p-4"><p class="px-2 pb-2 text-xs uppercase tracking-[.2em] text-ink-4">Menu lainnya</p>' +
    sisa.map(([n, d]) => link(n, d, 'nav-item')).join('') + '</div>', dl => { $$('a', dl).forEach(a => a.onclick = () => dl.close()); });
  $('#sb-nama').textContent = u.nama;
  $('#sb-peran').textContent = u.role;
  $('#hd-peran').textContent = u.role;
  $('#banner-darurat').classList.toggle('hidden', !u.darurat);
}

/** Laci detail: panel kanan di desktop, layar penuh dari bawah di HP. Dialog #dlg tetap bisa dibuka di atasnya. */
function bukaLaci(html, init) {
  const d = $('#laci');
  if (d.open) d.close();
  d.innerHTML = html;
  d.showModal();
  d.onclick = e => { if (e.target === d) d.close(); };             // klik area gelap = tutup
  init && init(d);
  return d;
}

/* ---------- Dialog serbaguna ---------- */
function bukaDialog(html, init, lebar) {
  const d = $('#dlg');
  if (d.open) d.close();
  d.style.width = lebar ? 'min(94vw, 44rem)' : '';
  d.innerHTML = html;
  d.returnValue = '';                                   // tekan Esc = batal, bukan jawaban sebelumnya
  d.showModal();
  init && init(d);
  return d;
}
function konfirmasi(judul, isi, tombol = 'Lanjutkan', bahaya = false) {
  return new Promise(res => {
    const d = bukaDialog(
      '<form method="dialog" class="p-6"><h2 class="text-base font-semibold">' + esc(judul) + '</h2>' +
      '<p class="mt-2 text-sm text-ink-2">' + esc(isi) + '</p>' +
      '<div class="mt-6 flex justify-end gap-2"><button value="0" class="btn-ghost">Batal</button>' +
      '<button value="1" class="' + (bahaya ? 'btn-danger' : 'btn-primary') + '">' + esc(tombol) + '</button></div></form>');
    d.addEventListener('close', () => res(d.returnValue === '1'), { once: true });
  });
}
function tampilkanSandiSementara(judul, email, sandi) {
  bukaDialog(
    '<div class="p-6"><h2 class="text-base font-semibold">' + esc(judul) + '</h2>' +
    '<p class="mt-2 text-sm text-ink-2">Kirim ke <b class="text-ink">' + esc(email) + '</b> lewat jalur pribadi. Sandi ini <b class="text-ink">hanya tampil sekali</b>; saat login pertama dia wajib menggantinya.</p>' +
    '<div class="mt-4 flex items-center gap-2 rounded-xl border border-line-2 bg-surface px-3 py-2.5">' +
    '<code class="flex-1 font-mono text-sm tracking-wide break-all">' + esc(sandi) + '</code>' +
    '<button type="button" data-salin class="btn-ghost btn-sm">' + icon('copy', 'w-4 h-4') + 'Salin</button></div>' +
    '<div class="mt-6 flex justify-end"><button type="button" data-tutup class="btn-primary">Sudah saya catat</button></div></div>',
    d => {
      d.querySelector('[data-salin]').onclick = () => salin(sandi);
      d.querySelector('[data-tutup]').onclick = () => d.close();
    });
}

/* Tombol lihat/sembunyikan sandi */
function pasangMataSandi(root) {
  $$('[data-mata]', root).forEach(b => {
    b.onclick = () => {
      const inp = b.parentElement.querySelector('input');
      const lihat = inp.type === 'password';
      inp.type = lihat ? 'text' : 'password';
      b.innerHTML = icon(lihat ? 'eyeoff' : 'eye', 'w-4 h-4');
      b.setAttribute('aria-label', lihat ? 'Sembunyikan sandi' : 'Lihat sandi');
    };
  });
}
function fieldSandi(id, label, auto) {
  return '<div><label class="label" for="' + id + '">' + label + '</label><div class="relative">' +
    '<input id="' + id + '" name="' + id + '" type="password" class="field pr-11" autocomplete="' + auto + '" required>' +
    '<button type="button" data-mata class="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-4 hover:text-ink" aria-label="Lihat sandi">' + icon('eye', 'w-4 h-4') + '</button></div></div>';
}

/* ================= HALAMAN ================= */

/* ---------- Masuk ---------- */
registerPage('masuk', {
  auth: 'guest', judul: 'Masuk',
  template: () => `
    <div class="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10 bintang">
      <div class="pointer-events-none absolute inset-0 grid place-items-center opacity-90" aria-hidden="true">
        <div class="bh" id="bh"><span class="flare"></span></div>
      </div>
      <div class="relative w-full max-w-sm">
        <div class="mb-8 text-center">
          <span class="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full border border-line-2 font-display text-[10px] tracking-widest text-ink-3">LOGO</span>
          <h1 class="font-display text-xl tracking-[.25em]">ANDROMEDA</h1>
          <p class="mt-2 text-sm text-ink-3">Selamat datang kembali. Masuk ke panel internal.</p>
        </div>
        <div class="card bg-card/85 p-6 backdrop-blur">
          <form id="f-staf" class="space-y-4" novalidate>
            <div><label class="label" for="email">Email</label>
              <input id="email" name="email" type="email" class="field" autocomplete="username" inputmode="email" required></div>
            ${fieldSandi('password', 'Sandi', 'current-password')}
            <label class="flex items-start gap-3 text-sm text-ink-2"><input type="checkbox" name="ingat" class="mt-0.5 h-4 w-4 accent-white">
              <span>Ingat perangkat ini (30 hari)<span class="block text-[11px] text-ink-4">Hanya di HP/laptop pribadi. Bisa dicabut lewat Akun → Keluar dari semua perangkat.</span></span></label>
            <p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>
            <button class="btn-primary w-full">Masuk</button>
          </form>
          <form id="f-darurat" class="space-y-4" novalidate hidden>
            <p class="flex items-start gap-2 rounded-lg border border-warn/30 bg-warn-bg px-3 py-2 text-xs text-warn">${icon('shield', 'w-4 h-4 shrink-0')}Hanya untuk memulihkan akses owner. Setiap percobaan dicatat.</p>
            <div><label class="label" for="username">Username darurat</label>
              <input id="username" name="username" class="field" autocomplete="username" autocapitalize="none" required></div>
            ${fieldSandi('dpass', 'Sandi darurat', 'current-password')}
            <p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>
            <button class="btn-primary w-full">Masuk darurat</button>
          </form>
        </div>
        <button id="b-mode" type="button" class="mx-auto mt-5 block text-xs text-ink-4 hover:text-ink-2">Pakai akses darurat</button>
        <p class="mt-6 text-center text-xs text-ink-4"><a href="index.html" class="hover:text-ink-2">← Kembali ke halaman utama</a></p>
      </div>
    </div>`,
  init(el) {
    pasangMataSandi(el);
    const fS = $('#f-staf', el), fD = $('#f-darurat', el), bh = $('#bh', el);
    $('#b-mode', el).onclick = e => {
      const darurat = fD.hidden;
      fS.hidden = darurat; fD.hidden = !darurat;
      e.target.textContent = darurat ? 'Kembali ke login biasa' : 'Pakai akses darurat';
      (darurat ? $('#username', el) : $('#email', el)).focus();
    };
    async function kirim(form, action, data) {
      const err = $('[data-err]', form);
      err.classList.add('hidden');
      bh.classList.add('cepat');                        // cincin berputar cepat selama menunggu server
      const res = await sibuk($('button:not([type])', form) || form.querySelector('button.btn-primary'), 'Memeriksa…', () => api(action, data));
      bh.classList.remove('cepat');
      if (!res.success) { err.textContent = res.message; err.classList.remove('hidden'); return; }
      simpanSesi(res.data.token, res.data.boot);
      form.reset();
      go(res.data.boot.user.gantiSandi ? 'ganti-sandi' : 'beranda');
    }
    fS.onsubmit = e => {
      e.preventDefault();
      const email = fS.email.value.trim(), password = fS.password.value;
      if (!email || !password) { const er = $('[data-err]', fS); er.textContent = 'Isi email dan sandi.'; er.classList.remove('hidden'); return; }
      kirim(fS, 'loginStaff', { email, password, ingat: fS.ingat.checked });
    };
    fD.onsubmit = e => {
      e.preventDefault();
      kirim(fD, 'loginDarurat', { username: fD.username.value.trim(), password: fD.dpass.value });
    };
  },
  show(el) {
    $('#f-staf', el).ingat.checked = PWA.terpasang;          // app terpasang di HP: default diingat
    setTimeout(() => $('#email', el)?.focus(), 50);
  }
});

/* ---------- Ganti sandi (wajib saat pertama login, atau dari menu Akun) ---------- */
registerPage('ganti-sandi', {
  auth: 'staff', judul: 'Ganti sandi',
  template: () => `
    <div class="grid min-h-[70dvh] place-items-center px-4 py-10">
      <div class="w-full max-w-sm">
        <a href="#/akun" data-kembali class="mb-6 inline-flex items-center gap-2 text-sm text-ink-3 hover:text-ink">${icon('back', 'w-4 h-4')}Kembali</a>
        <h1 class="text-xl font-semibold">Ganti sandi</h1>
        <p data-info class="mt-2 text-sm text-ink-3">Sandi baru minimal 10 karakter, berisi huruf dan angka.</p>
        <form class="card mt-6 space-y-4 p-6" novalidate>
          ${fieldSandi('lama', 'Sandi saat ini', 'current-password')}
          ${fieldSandi('baru', 'Sandi baru', 'new-password')}
          ${fieldSandi('ulang', 'Ulangi sandi baru', 'new-password')}
          <p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>
          <button class="btn-primary w-full">Simpan sandi baru</button>
        </form>
      </div>
    </div>`,
  init(el) {
    pasangMataSandi(el);
    const f = $('form', el), err = $('[data-err]', el);
    f.onsubmit = async e => {
      e.preventDefault();
      err.classList.add('hidden');
      const lama = f.lama.value, baru = f.baru.value;
      const salah = baru.length < 10 || !/\d/.test(baru) || !/[A-Za-z]/.test(baru) ? 'Sandi baru minimal 10 karakter dan berisi huruf serta angka.'
        : baru !== f.ulang.value ? 'Ulangi sandi baru belum sama.' : '';
      if (salah) { err.textContent = salah; err.classList.remove('hidden'); return; }
      const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('gantiSandi', { lama, baru }));
      if (!res.success) { err.textContent = res.message; err.classList.remove('hidden'); return; }
      simpanSesi(res.data.token, res.data.boot);
      f.reset();
      toast('Sandi diganti. Perangkat lain otomatis keluar.');
      go('beranda');
    };
  },
  show(el) {
    const wajib = AppState.boot?.user?.gantiSandi;
    $('[data-kembali]', el).hidden = !!wajib;
    $('[data-info]', el).textContent = wajib
      ? 'Ini login pertamamu dengan sandi sementara. Buat sandi baru dulu (minimal 10 karakter, huruf dan angka).'
      : 'Sandi baru minimal 10 karakter, berisi huruf dan angka. Perangkat lain akan otomatis keluar.';
  }
});

/* ---------- Beranda: "hari ini ada apa?" ---------- */
const IKON_TINDAKAN = { order: 'cart', langganan: 'repeat' };
registerPage('beranda', {
  judul: 'Beranda', menu: { label: 'Beranda', icon: 'home', urut: 1 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div><p class="text-xs uppercase tracking-[.2em] text-ink-4" data-tanggal></p>
        <h1 class="mt-2 text-2xl font-semibold" data-salam></h1></div>
      <button data-segar class="btn-ghost h-10 px-3" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button>
    </div>
    <div data-pwa class="mt-6 empty:hidden"></div>
    <section class="mt-6">
      <div class="flex items-center justify-between"><h2 class="text-xs uppercase tracking-[.15em] text-ink-4">Perlu tindakan</h2><span data-n class="font-mono text-xs text-ink-4"></span></div>
      <div data-tindakan class="mt-3 space-y-2"><div class="card p-5 text-sm text-ink-4">Memuat…</div></div>
    </section>
    <section class="mt-8">
      <h2 class="text-xs uppercase tracking-[.15em] text-ink-4">Bulan ini</h2>
      <div data-angka class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3"></div>
    </section>
    <section class="mt-8">
      <h2 class="text-xs uppercase tracking-[.15em] text-ink-4">Pintasan</h2>
      <div data-pintas class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4"></div>
    </section>
    <details class="card mt-8 p-5">
      <summary class="flex cursor-pointer items-center justify-between text-sm font-medium">${'<span class="flex items-center gap-2">' + icon('activity', 'w-4 h-4 text-ink-3') + 'Koneksi server</span>'}<span data-status class="text-xs">—</span></summary>
      <dl class="mt-4 grid grid-cols-2 gap-y-3 text-sm">
        <dt class="text-ink-4">Waktu total</dt><dd data-total class="text-right font-mono text-ink-2">—</dd>
        <dt class="text-ink-4">Kerja server</dt><dd data-server class="text-right font-mono text-ink-2">—</dd>
        <dt class="text-ink-4">Versi API</dt><dd data-versi class="text-right font-mono text-ink-2">—</dd>
      </dl>
      <button data-cek class="btn-ghost btn-sm mt-4">${icon('refresh', 'w-4 h-4')}Cek ulang</button>
    </details>`,
  init(el) {
    const kartuAngka = (label, nilai, href) => '<a href="' + href + '" class="card block p-4 hover:border-line-2"><p class="text-xs text-ink-4">' + label + '</p><p class="mt-1 font-mono text-lg">' + nilai + '</p></a>';
    const baris = t => '<button data-t="' + esc(t.jenis) + '" data-id="' + esc(t.id) + '" class="card flex w-full items-center gap-3 p-4 text-left hover:border-line-2">' +
      '<span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl border ' + (t.prioritas === 1 ? 'border-warn/40 text-warn' : 'border-line-2 text-ink-3') + '">' + icon(IKON_TINDAKAN[t.jenis] || 'inbox', 'w-4 h-4') + '</span>' +
      '<span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">' + esc(t.judul) + '</span><span class="block truncate text-xs text-ink-3">' + esc(t.ket) + '</span></span>' +
      (t.nilai ? '<span class="whitespace-nowrap font-mono text-sm">' + rupiah(t.nilai) + '</span>' : '') + '<span class="text-ink-4">›</span></button>';
    el._render = d => {
      el._data = d;
      $('[data-n]', el).textContent = d.totalTindakan ? d.totalTindakan + ' item' : '';
      $('[data-tindakan]', el).innerHTML = d.tindakan.length ? d.tindakan.map(baris).join('') +
        (d.totalTindakan > d.tindakan.length ? '<p class="text-center text-xs text-ink-4">' + (d.totalTindakan - d.tindakan.length) + ' lainnya, buka menu Order / Langganan</p>' : '')
        : '<div class="card flex items-center gap-3 p-5 text-sm text-ink-3">' + icon('check', 'w-4 h-4 text-ok') + 'Tidak ada yang menunggu. Semua beres untuk saat ini.</div>';
      const a = d.angka;
      $('[data-angka]', el).innerHTML = kartuAngka('Pemasukan', rupiah(a.pemasukanBulanIni), '#/order') + kartuAngka('Order baru', a.orderBaruBulanIni, '#/order') +
        kartuAngka('Menunggu bayar', a.menungguBayar, '#/order') + kartuAngka('Sedang dikerjakan', a.dikerjakan, '#/order') +
        kartuAngka('Langganan aktif', a.langgananAktif, '#/langganan') + kartuAngka('Kontak baru', a.kontakBaruBulanIni, '#/pelanggan');
    };
    el._muat = force => swr('beranda', 'berandaRingkas', {}, d => el._render(d), { force, fresh: 30000, onError: r => {
      $('[data-tindakan]', el).innerHTML = '<div class="card p-5 text-sm"><p class="text-danger">' + esc(r.message) + '</p><button data-ulang class="btn-ghost btn-sm mt-3">Coba lagi</button></div>';
      $('[data-ulang]', el).onclick = () => el._muat(true);
    } });
    $('[data-tindakan]', el).onclick = e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'order') bukaDetailOrder(b.dataset.id, $('.page[data-page="order"]'));
      else go('langganan');
    };
    $('[data-segar]', el).onclick = () => el._muat(true);
    const cek = async () => {
      $('[data-status]', el).textContent = 'Memeriksa…';
      const t0 = performance.now();
      const res = await api('ping', {}, { tries: 1 });
      $('[data-status]', el).innerHTML = res.success ? '<span class="text-ok">Terhubung</span>' : '<span class="text-danger">Gagal</span>';
      $('[data-total]', el).textContent = Math.round(performance.now() - t0) + ' ms';
      $('[data-server]', el).textContent = res.ms != null ? res.ms + ' ms' : '—';
      $('[data-versi]', el).textContent = res.data?.versi || '—';
    };
    $('[data-cek]', el).onclick = cek;
    $('details', el).addEventListener('toggle', e => { if (e.target.open) cek(); });
    const pwa = () => { $('[data-pwa]', el).innerHTML = PWA.kartu(); };
    PWA.dengar.push(pwa); pwa();
  },
  show(el) {
    const jam = new Date().getHours();
    const salam = jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 18 ? 'Selamat sore' : 'Selamat malam';
    $('[data-salam]', el).textContent = salam + ', ' + (AppState.boot.user.nama || '').split(' ')[0] + '.';
    $('[data-tanggal]', el).textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const admin = RANK[peran()] >= RANK.admin;
    const pintas = [[admin ? 'order-baru' : '', 'cart', 'Order baru'], ['#/pelanggan', 'book', 'Pelanggan'], ['#/langganan', 'repeat', 'Langganan'], [admin ? '#/kupon' : '#/order', admin ? 'gift' : 'cart', admin ? 'Kupon' : 'Order']]
      .filter(x => x[0]);
    $('[data-pintas]', el).innerHTML = pintas.map(([h, i, l]) => h === 'order-baru'
      ? '<button data-order-baru class="card flex flex-col items-start gap-3 p-4 text-left text-sm hover:border-line-2">' + icon(i, 'w-5 h-5 text-ink-3') + l + '</button>'
      : '<a href="' + h + '" class="card flex flex-col items-start gap-3 p-4 text-sm hover:border-line-2">' + icon(i, 'w-5 h-5 text-ink-3') + l + '</a>').join('');
    const ob = $('[data-order-baru]', el); if (ob) ob.onclick = () => formOrder(null, $('.page[data-page="order"]'));
    el._muat();
    prefetchPanel();
  }
});

/**
 * Stage 6 — prefetch: saat HP/laptop sedang santai setelah beranda tampil, ambil data menu yang paling
 * sering dibuka dalam SATU panggilan batch. Hasilnya disimpan ke cache yang sama dengan swr() tiap menu,
 * jadi saat menu dibuka, isinya langsung tampil tanpa menunggu server. Hanya mengambil yang belum ada
 * atau sudah lebih tua dari 1 menit, dan paling sering 1x per 5 menit.
 */
function prefetchPanel() {
  if (!navigator.onLine || Date.now() - (prefetchPanel._t || 0) < 300000) return;
  prefetchPanel._t = Date.now();
  const r6 = typeof rentangPreset === 'function' ? rentangPreset('6') : null;
  const daftar = [['crm:', 'crmList', { segmen: '' }], ['crmStats', 'crmStats', {}], ['order:', 'orderList', { status: '' }], ['langgananList', 'langgananList', {}]];
  if (r6) daftar.push(['laporan:' + r6.dari + ':' + r6.sampai, 'laporan', r6]);
  if (RANK[peran()] >= RANK.admin) daftar.push(['kuponList', 'kuponList', {}], ['katalogAdmin', 'katalogAdmin', {}]);
  const perlu = daftar.filter(([k]) => { const c = Store.get(userKey(k), null); return !c || Date.now() - c.t > 60000; }).slice(0, 8);
  if (!perlu.length) return;
  const nanti = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 3000 }) : f => setTimeout(f, 1500);
  nanti(async () => {
    const res = await api('batch', { calls: perlu.map(([, action, data]) => ({ action, data })) }, { tries: 1 });
    if (!res.success) return;
    perlu.forEach(([k, action]) => {
      const r = res.data[action];
      if (r && r.success) Store.set(userKey(k), { t: Date.now(), h: hashStr(JSON.stringify(r.data)), data: r.data });
    });
  });
}

/* ---------- Pengguna (owner) ---------- */
const OPSI_PERAN = ['owner', 'admin', 'staff'];
registerPage('pengguna', {
  auth: 'owner', judul: 'Pengguna', menu: { label: 'Pengguna', icon: 'users', urut: 7 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Pengguna & peran</h1>
        <p class="mt-1 text-sm text-ink-3">Owner mengatur siapa yang bisa masuk panel. Perubahan peran membuat orang itu login ulang.</p></div>
      <button data-tambah class="btn-primary">${icon('plus', 'w-4 h-4')}Tambah pengguna</button>
    </div>
    <div data-list class="mt-6"></div>`,
  init(el) {
    $('[data-tambah]', el).onclick = () => formTambahUser(el);
    $('[data-list]', el).addEventListener('change', e => { if (e.target.matches('select[data-peran]')) ubahPeran(el, e.target); });
    $('[data-list]', el).addEventListener('click', e => {
      const b = e.target.closest('button[data-aksi]'); if (!b) return;
      const u = (el._users || []).find(x => x.id === b.dataset.id); if (!u) return;
      if (b.dataset.aksi === 'status') ubahStatus(el, u, b);
      if (b.dataset.aksi === 'reset') resetSandi(u, b);
    });
  },
  show(el) { muatUsers(el); }
});

function muatUsers(el, force) {
  const list = $('[data-list]', el);
  if (!el._users) list.innerHTML = '<div class="card p-6 text-sm text-ink-4">Memuat…</div>';
  return swr('users', 'usersList', {}, data => { el._users = data; renderUsers(el); }, {
    force, fresh: 30000,
    onError: res => { list.innerHTML = '<div class="card p-6 text-sm"><p class="text-danger">' + esc(res.message) + '</p><button data-ulang class="btn-ghost btn-sm mt-3">Coba lagi</button></div>'; $('[data-ulang]', list).onclick = () => muatUsers(el, true); }
  });
}

function renderUsers(el) {
  const saya = AppState.boot.user.email;
  const rows = (el._users || []).slice().sort((a, b) => RANK[b.role] - RANK[a.role] || a.nama.localeCompare(b.nama));
  const selectPeran = u => '<select data-peran data-id="' + esc(u.id) + '" class="field h-9 w-28 text-xs" aria-label="Peran ' + esc(u.nama) + '"' + (u.email === saya ? ' disabled title="Tidak bisa mengubah peran sendiri"' : '') + '>' +
    OPSI_PERAN.map(p => '<option value="' + p + '"' + (p === u.role ? ' selected' : '') + '>' + p + '</option>').join('') + '</select>';
  const status = u => u.status === 'aktif' ? '<span class="chip border-ok/40 text-ok">aktif</span>' : '<span class="chip text-ink-4">nonaktif</span>';
  const aksi = u => u.email === saya ? '<span class="text-xs text-ink-4">Akun kamu</span>' :
    '<button data-aksi="reset" data-id="' + esc(u.id) + '" class="btn-ghost btn-sm">' + icon('key', 'w-3.5 h-3.5') + 'Reset sandi</button>' +
    '<button data-aksi="status" data-id="' + esc(u.id) + '" class="' + (u.status === 'aktif' ? 'btn-danger' : 'btn-ghost') + ' btn-sm">' + (u.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan') + '</button>';
  const login = u => u.last_login ? new Date(u.last_login).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Belum pernah';
  $('[data-list]', el).innerHTML =
    // Desktop: tabel
    '<div class="card hidden overflow-x-auto md:block"><table class="w-full text-sm"><thead><tr class="border-b border-line text-left text-xs text-ink-4">' +
    '<th class="px-5 py-3 font-medium">Nama</th><th class="px-5 py-3 font-medium">Peran</th><th class="px-5 py-3 font-medium">Status</th><th class="px-5 py-3 font-medium">Login terakhir</th><th class="px-5 py-3"></th></tr></thead><tbody>' +
    rows.map(u => '<tr class="border-b border-line last:border-0"><td class="px-5 py-3"><p class="font-medium">' + esc(u.nama) + (u.harus_ganti_sandi ? ' <span class="chip ml-1">sandi sementara</span>' : '') + '</p><p class="text-xs text-ink-4">' + esc(u.email) + '</p></td>' +
      '<td class="px-5 py-3">' + selectPeran(u) + '</td><td class="px-5 py-3">' + status(u) + '</td><td class="px-5 py-3 text-xs text-ink-3">' + login(u) + '</td>' +
      '<td class="px-5 py-3"><div class="flex justify-end gap-2">' + aksi(u) + '</div></td></tr>').join('') +
    '</tbody></table></div>' +
    // HP: kartu
    '<div class="space-y-3 md:hidden">' + rows.map(u => '<div class="card p-4"><div class="flex items-start justify-between gap-3"><div class="min-w-0"><p class="truncate font-medium">' + esc(u.nama) + '</p><p class="truncate text-xs text-ink-4">' + esc(u.email) + '</p></div>' + status(u) + '</div>' +
      '<div class="mt-3 flex items-center justify-between gap-3 text-xs text-ink-3"><span>Login: ' + login(u) + '</span>' + selectPeran(u) + '</div>' +
      '<div class="mt-3 flex flex-wrap justify-end gap-2">' + aksi(u) + '</div></div>').join('') + '</div>';
}

function gantiUserLokal(el, u) {
  el._users = el._users.map(x => x.id === u.id ? Object.assign({}, x, u) : x);
  Store.set(userKey('users'), { t: Date.now(), h: hashStr(JSON.stringify(el._users)), data: el._users });
  renderUsers(el);
}

async function ubahPeran(el, sel) {
  const u = el._users.find(x => x.id === sel.dataset.id), lama = u.role, baru = sel.value;
  const ok = await konfirmasi('Ubah peran ' + u.nama + '?', 'Dari ' + lama + ' menjadi ' + baru + '. Dia akan diminta login ulang.', 'Ubah peran');
  if (!ok) { sel.value = lama; return; }
  sel.disabled = true;
  const res = await api('userUbah', { id: u.id, role: baru });
  sel.disabled = false;
  if (!res.success) { sel.value = lama; toast(res.message, 'error'); return; }
  gantiUserLokal(el, res.data);
  toast('Peran diubah.');
}

async function ubahStatus(el, u, btn) {
  const nonaktif = u.status === 'aktif';
  const ok = await konfirmasi(nonaktif ? 'Nonaktifkan ' + u.nama + '?' : 'Aktifkan lagi ' + u.nama + '?',
    nonaktif ? 'Dia langsung keluar dari semua perangkat dan tidak bisa masuk sampai diaktifkan lagi.' : 'Dia bisa masuk lagi dengan sandi terakhirnya.',
    nonaktif ? 'Nonaktifkan' : 'Aktifkan', nonaktif);
  if (!ok) return;
  const res = await sibuk(btn, '…', () => api('userUbah', { id: u.id, status: nonaktif ? 'nonaktif' : 'aktif' }));
  if (!res.success) { toast(res.message, 'error'); return; }
  gantiUserLokal(el, res.data);
  toast(nonaktif ? 'Pengguna dinonaktifkan.' : 'Pengguna aktif lagi.');
}

async function resetSandi(u, btn) {
  const ok = await konfirmasi('Reset sandi ' + u.nama + '?', 'Sandi lamanya langsung tidak berlaku dan dia keluar dari semua perangkat. Kamu akan mendapat sandi sementara baru.', 'Reset sandi', true);
  if (!ok) return;
  const res = await sibuk(btn, '…', () => api('userResetSandi', { id: u.id }));
  if (!res.success) { toast(res.message, 'error'); return; }
  tampilkanSandiSementara('Sandi sementara baru', u.email, res.data.sandiSementara);
}

function formTambahUser(el) {
  bukaDialog(`
    <form class="p-6" novalidate>
      <div class="flex items-center justify-between"><h2 class="text-base font-semibold">Tambah pengguna</h2>
        <button type="button" data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">${icon('x', 'w-4 h-4')}</button></div>
      <div class="mt-5 space-y-4">
        <div><label class="label" for="u-nama">Nama</label><input id="u-nama" name="nama" class="field" autocomplete="off" required></div>
        <div><label class="label" for="u-email">Email</label><input id="u-email" name="email" type="email" class="field" autocomplete="off" inputmode="email" required></div>
        <div><label class="label" for="u-role">Peran</label>
          <select id="u-role" name="role" class="field"><option value="staff">staff — lihat CRM, kerjakan task</option><option value="admin">admin — approval, verifikasi bayar, katalog</option><option value="owner">owner — semua termasuk pengaturan</option></select></div>
        <p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>
      </div>
      <div class="mt-6 flex justify-end gap-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="btn-primary">Buat akun</button></div>
    </form>`, d => {
    const f = d.querySelector('form'), err = d.querySelector('[data-err]');
    $$('[data-tutup]', d).forEach(b => { b.onclick = () => d.close(); });
    setTimeout(() => f.nama.focus(), 30);
    f.onsubmit = async e => {
      e.preventDefault();
      err.classList.add('hidden');
      const data = { nama: f.nama.value.trim(), email: f.email.value.trim(), role: f.role.value };
      if (!data.nama || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { err.textContent = 'Isi nama dan email yang valid.'; err.classList.remove('hidden'); return; }
      const res = await sibuk(f.querySelector('button.btn-primary'), 'Membuat…', () => api('userTambah', data));
      if (!res.success) { err.textContent = res.message; err.classList.remove('hidden'); return; }
      el._users = (el._users || []).concat(res.data.user);
      gantiUserLokal(el, res.data.user);
      d.close();
      tampilkanSandiSementara('Akun dibuat', res.data.user.email, res.data.sandiSementara);
    };
  });
}

/* ---------- Akun ---------- */
registerPage('akun', {
  judul: 'Akun', menu: { label: 'Akun', icon: 'user', urut: 9 },
  template: () => `
    <h1 class="text-2xl font-semibold">Akun saya</h1>
    <div class="card mt-6 divide-y divide-line">
      <div class="p-5"><p class="text-xs text-ink-4">Nama</p><p data-nama class="mt-1 font-medium"></p></div>
      <div class="p-5"><p class="text-xs text-ink-4">Email</p><p data-email class="mt-1 font-medium break-all"></p></div>
      <div class="p-5"><p class="text-xs text-ink-4">Peran</p><p data-peran class="mt-1 font-medium capitalize"></p></div>
    </div>
    <div class="card mt-4 divide-y divide-line">
      <a href="#/ganti-sandi" data-ganti class="flex items-center justify-between p-5 hover:bg-card2"><span class="flex items-center gap-3">${icon('key', 'w-4 h-4 text-ink-3')}Ganti sandi</span><span class="text-ink-4">›</span></a>
      <button data-keluar class="flex w-full items-center gap-3 p-5 text-left hover:bg-card2">${icon('logout', 'w-4 h-4 text-ink-3')}Keluar dari perangkat ini</button>
      <button data-keluar-semua class="flex w-full items-center gap-3 p-5 text-left text-danger hover:bg-danger-bg">${icon('shield', 'w-4 h-4')}Keluar dari semua perangkat</button>
    </div>
    <div data-pwa class="mt-4 empty:hidden"></div>
    <p data-pwa-info class="mt-4 text-xs text-ink-4"></p>`,
  init(el) {
    $('[data-keluar]', el).onclick = async () => {
      if (Antrean.jumlah && !await konfirmasi('Ada ' + Antrean.jumlah + ' catatan belum terkirim', 'Catatan yang dibuat saat offline akan hilang kalau kamu keluar sekarang. Tunggu sampai online dulu?', 'Keluar saja', true)) return;
      Store.del(Antrean.kunci());                        // keluar sengaja: catatan tertunda ikut dihapus dari perangkat ini
      hapusSesi(); toast('Kamu sudah keluar.'); go('masuk');
    };
    const pwa = () => {
      $('[data-pwa]', el).innerHTML = PWA.kartu();
      $('[data-pwa-info]', el).textContent = PWA.terpasang ? 'Kamu sedang memakai panel sebagai aplikasi terpasang.' : '';
    };
    PWA.dengar.push(pwa); pwa();
    $('[data-keluar-semua]', el).onclick = async e => {
      const btn = e.currentTarget;
      const ok = await konfirmasi('Keluar dari semua perangkat?', 'Semua sesi akunmu (HP, laptop lain) langsung berakhir, termasuk di perangkat ini.', 'Keluar semua', true);
      if (!ok) return;
      const res = await sibuk(btn, 'Memproses…', () => api('logoutAll', {}));
      if (!res.success) { toast(res.message, 'error'); return; }
      Store.del(Antrean.kunci()); hapusSesi(); toast(res.message); go('masuk');
    };
  },
  show(el) {
    const u = AppState.boot.user;
    $('[data-nama]', el).textContent = u.nama;
    $('[data-email]', el).textContent = u.email;
    $('[data-peran]', el).textContent = u.role + (u.darurat ? ' (akses darurat)' : '');
    $('[data-ganti]', el).hidden = !!u.darurat;
  }
});

/* ---------- Mulai ---------- */
function mulai() {
  warmUpServer();
  const s = Store.get('sesi', null);
  if (s && s.token && s.boot) {
    AppState.token = s.token; AppState.boot = s.boot; AppState.email = s.boot.user.email;
    // Tampil dulu dari data tersimpan, lalu cek ke server: token masih sah? peran berubah?
    api('me', { asal: location.href.split('#')[0] }).then(res => {
      if (res.success) {
        const berubah = JSON.stringify(res.data.user) !== JSON.stringify(AppState.boot.user);
        simpanSesi(AppState.token, res.data);
        if (berubah) route();
      }
    });
  }
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') mulai._t = Date.now();
    else if (mulai._t && Date.now() - mulai._t > 120000) warmUpServer();    // balik dari latar > 2 menit
  });
  route();
}
document.addEventListener('DOMContentLoaded', mulai);
