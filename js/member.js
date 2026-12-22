/**
 * js/member.js — Member Area pelanggan (Stage 5).
 *
 * Kenapa ditulis begini:
 * - Masuk pakai nomor WhatsApp + kode 6 digit (OTP). Tidak ada sandi yang perlu diingat pelanggan.
 * - Setelah masuk, SEMUA data dashboard datang dalam 1 panggilan (memberBoot) lalu disimpan di HP.
 *   Pindah menu = baca dari memori, tanpa menunggu server (instan). Data disegarkan di belakang (swr).
 * - Server mengambil identitas pelanggan dari token, jadi halaman ini tidak pernah bisa melihat data pelanggan lain.
 * - Unggah bukti bayar: foto dikecilkan dulu di HP (maks 1600 px, ±300 KB) supaya cepat terkirim lewat sinyal lemah.
 * - Invoice & kwitansi PDF memakai halaman lacak.html yang sudah ada (tombol "Detail & invoice").
 */
const M = { boot: null, pilihTagihan: new Set(), filterKupon: 'aktif' };
const SESI_KEY = 'member:sesi';
const MENU = [
  { id: 'beranda', label: 'Beranda', icon: 'home', hp: true },
  { id: 'pesanan', label: 'Pesanan Saya', pendek: 'Pesanan', icon: 'box', hp: true },
  { id: 'tagihan', label: 'Tagihan Langganan', pendek: 'Tagihan', icon: 'card', hp: true },
  { id: 'proyek', label: 'Proyek Saya', icon: 'activity' },
  { id: 'website', label: 'Website Saya', icon: 'ext' },
  { id: 'kupon', label: 'Kupon Saya', pendek: 'Kupon', icon: 'gift', hp: true },
  { id: 'belanja', label: 'Beli Add-on & Perangkat', icon: 'cart' },
  { id: 'akun', label: 'Profil & Bantuan', icon: 'user' }
];
const ST_ORDER = { draft: 'st-draft', pending_payment: 'st-pending_payment', paid: 'st-paid', in_progress: 'st-in_progress', delivered: 'st-delivered', cancelled: 'st-cancelled' };
const ST_TG = { 'Belum Bayar': 'border-warn/40 text-warn', 'Terlambat': 'border-danger/40 text-danger', 'Menunggu Verifikasi': 'border-line-3 text-ink', 'Lunas': 'border-ok/40 text-ok' };
const ST_TUGAS = { todo: ['Antre', 'bg-line-2'], in_progress: ['Dikerjakan', 'bg-accent'], review: ['Review', 'bg-warn'], done: ['Selesai', 'bg-ok'] };
const app = () => $('#m-app');

/* ================= Sesi ================= */
function sesi() { return Store.get(SESI_KEY, null); }
function pasangSesi(s) {
  AppState.token = s ? s.token : '';
  AppState.email = s ? 'member:' + s.id : '';
}
function keluar(pesan) {
  Store.clearUser(); Store.del(SESI_KEY); pasangSesi(null); M.boot = null;
  tampilMasuk(pesan);
}
function onSessionExpired() { keluar('Sesi berakhir, silakan masuk lagi.'); }   // dipanggil core.js bila server menjawab AUTH

/* ================= Masuk (WhatsApp + OTP) ================= */
function tampilMasuk(pesan) {
  $('#m-panel').hidden = true;
  const el = $('#m-tamu'); el.hidden = false;
  history.replaceState(null, '', location.pathname + location.search);
  el.innerHTML =
    '<div class="bintang relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">' +
      '<div class="pointer-events-none absolute inset-0 grid place-items-center opacity-90" aria-hidden="true"><div class="bh" id="bh"><span class="flare"></span></div></div>' +
      '<div class="relative w-full max-w-sm">' +
        '<div class="mb-8 text-center"><span data-logo class="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full border border-line-2 font-display text-[10px] tracking-widest text-ink-3">LOGO</span>' +
          '<h1 class="font-display text-xl tracking-[.25em]">MEMBER AREA</h1>' +
          '<p class="mt-2 text-sm text-ink-3">Pantau pesanan, proyek, tagihan, dan kuponmu di satu tempat.</p></div>' +
        '<div class="card bg-card/85 p-6 backdrop-blur">' +
          '<form id="f-wa" class="space-y-4" novalidate>' +
            '<div><label class="label" for="m-wa">Nomor WhatsApp</label><input id="m-wa" class="field font-mono" type="tel" inputmode="tel" autocomplete="tel" placeholder="0812 3456 7890" required>' +
            '<p class="mt-1.5 text-[11px] text-ink-4">Pakai nomor yang sama dengan saat memesan. Kode masuk dikirim lewat WhatsApp.</p></div>' +
            '<p data-err class="' + (pesan ? '' : 'hidden ') + 'rounded-lg border border-warn/30 bg-warn-bg px-3 py-2 text-xs text-warn" role="alert">' + esc(pesan || '') + '</p>' +
            '<button class="btn-primary w-full">Kirim kode</button></form>' +
          '<form id="f-otp" class="space-y-4" novalidate hidden>' +
            '<p class="text-sm text-ink-2">Kode 6 angka dikirim ke <span data-ke class="font-mono text-ink"></span>.</p>' +
            '<div><label class="label" for="m-kode">Kode masuk</label><input id="m-kode" class="field text-center font-mono text-xl tracking-[.5em]" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" placeholder="••••••" required></div>' +
            '<label class="flex items-start gap-3 text-sm text-ink-2"><input type="checkbox" id="m-ingat" class="mt-0.5 h-4 w-4 accent-white" checked>' +
              '<span>Ingat perangkat ini (30 hari)<span class="block text-[11px] text-ink-4">Matikan kalau memakai HP/komputer orang lain.</span></span></label>' +
            '<p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
            '<button class="btn-primary w-full">Masuk</button>' +
            '<div class="flex items-center justify-between text-xs"><button type="button" data-ganti class="text-ink-4 hover:text-ink-2">Ganti nomor</button><button type="button" data-ulang class="text-ink-4 hover:text-ink-2 disabled:opacity-50" disabled>Kirim ulang</button></div>' +
          '</form>' +
        '</div>' +
        '<p class="mt-6 text-center text-xs text-ink-4">Belum pernah memesan? <a href="katalog.html" class="text-ink-2 hover:text-ink">Lihat katalog</a> · <a href="index.html" class="hover:text-ink-2">Beranda</a></p>' +
      '</div></div>';
  pasangLogo();
  const fW = $('#f-wa', el), fO = $('#f-otp', el), inWa = $('#m-wa', el), inKode = $('#m-kode', el), ulang = $('[data-ulang]', el);
  inWa.value = Store.get('member:wa', '');
  let timer = 0;
  const salah = (f, m) => { const e = $('[data-err]', f); e.textContent = m; e.classList.remove('hidden'); };
  function hitungMundur(detik) {
    clearInterval(timer); ulang.disabled = true; ulang.textContent = 'Kirim ulang (' + detik + ')';
    timer = setInterval(() => { detik--; ulang.textContent = detik > 0 ? 'Kirim ulang (' + detik + ')' : 'Kirim ulang'; if (detik <= 0) { clearInterval(timer); ulang.disabled = false; } }, 1000);
  }
  async function minta(btn) {
    const wa = inWa.value.replace(/\D/g, '');
    if (!/^(0?8\d{8,12}|628\d{8,12})$/.test(wa)) return salah(fW, 'Nomor WhatsApp tidak valid. Contoh: 081234567890.');
    const res = await sibuk(btn, 'Mengirim…', () => api('memberMintaOtp', { wa }, { tries: 1 }));
    if (!res.success) { if (fO.hidden) salah(fW, res.message); else salah(fO, res.message); return; }
    Store.set('member:wa', inWa.value.trim());
    $('[data-ke]', fO).textContent = inWa.value.trim();
    fW.hidden = true; fO.hidden = false; $('[data-err]', fO).classList.add('hidden');
    inKode.value = ''; inKode.focus();
    toast(res.message);
    hitungMundur((res.data && res.data.jedaDetik) || 60);
  }
  fW.onsubmit = e => { e.preventDefault(); minta($('button', fW)); };
  ulang.onclick = () => minta(ulang);
  $('[data-ganti]', fO).onclick = () => { fO.hidden = true; fW.hidden = false; clearInterval(timer); inWa.focus(); };
  inKode.oninput = () => { inKode.value = inKode.value.replace(/\D/g, '').slice(0, 6); if (inKode.value.length === 6) fO.requestSubmit(); };
  fO.onsubmit = async e => {
    e.preventDefault();
    if (inKode.value.length !== 6) return salah(fO, 'Kode berisi 6 angka.');
    const btn = $('button:not([type])', fO);
    if (btn.disabled) return;
    const res = await sibuk(btn, 'Memeriksa…', () => api('memberMasuk', { wa: inWa.value.replace(/\D/g, ''), kode: inKode.value, ingat: $('#m-ingat').checked }, { tries: 1 }));
    if (!res.success) { salah(fO, res.message); inKode.select(); return; }
    clearInterval(timer);
    $('#bh').classList.add('cepat');
    const s = { token: res.data.token, id: res.data.boot.profil.id };
    Store.set(SESI_KEY, s); pasangSesi(s);
    simpanBoot(res.data.boot);
    setTimeout(() => { location.hash = '#/beranda'; mulaiPanel(); toast(res.message); }, 450);
  };
  setTimeout(() => inWa.focus(), 50);
}

/* ================= Data ================= */
function simpanBoot(b) { M.boot = b; Store.set(userKey('mboot'), { t: Date.now(), h: hashStr(JSON.stringify(b)), data: b }); }
async function segarkan(paksa) {
  const res = await swr('mboot', 'memberBoot', {}, (d, dariCache) => { M.boot = d; if (!dariCache || !app().childElementCount) route(); }, { force: paksa, fresh: 30000 });
  if (!res.success && !M.boot) {
    app().innerHTML = '<div class="card p-6 text-center"><p class="text-sm text-ink-2">' + esc(res.message || 'Gagal memuat data.') + '</p><button class="btn-ghost mt-4" data-coba>' + icon('refresh', 'w-4 h-4') + 'Coba lagi</button></div>';
    $('[data-coba]', app()).onclick = () => segarkan(true);
  }
  return res;
}
/** Setelah simpan: ambil data terbaru dan gambar ulang halaman yang sedang dibuka. */
async function setelahSimpan() { const r = await api('memberBoot', {}); if (r.success) { simpanBoot(r.data); route(); } }

/* ================= Kerangka & router ================= */
function pasangLogo() {
  const b = M.boot || Store.get('member:merek', null);
  if (b && b.logo_url) $$('[data-logo]').forEach(e => { e.innerHTML = '<img src="' + esc(b.logo_url) + '" alt="' + esc(b.brand || '') + '" class="h-full w-full rounded-full object-contain">'; });
}
function mulaiPanel() {
  $('#m-tamu').hidden = true; $('#m-panel').hidden = false;
  const c = Store.get(userKey('mboot'), null);
  if (c) M.boot = c.data;
  const hpMenu = MENU.filter(m => m.hp).concat([{ id: 'lainnya', label: 'Lainnya', icon: 'more' }]);
  $('#m-nav-desktop').innerHTML = MENU.map(m => '<a href="#/' + m.id + '" data-menu="' + m.id + '" class="nav-item">' + icon(m.icon, 'w-4 h-4') + esc(m.label) + '</a>').join('');
  $('#m-nav-mobile').innerHTML = hpMenu.map(m => '<a href="#/' + m.id + '" data-menu="' + m.id + '" class="tab-m">' + icon(m.icon, 'w-5 h-5') + esc(m.pendek || m.label) + '</a>').join('');
  if (!location.hash) location.hash = '#/beranda';
  route();
  segarkan();
}
function route() {
  if ($('#m-panel').hidden) return;
  const id = location.hash.replace(/^#\/?/, '').split('/')[0] || 'beranda';
  const hal = HAL[id] ? id : 'beranda';
  const diLainnya = !MENU.find(m => m.id === hal && m.hp) && hal !== 'beranda';
  $$('[data-menu]').forEach(a => a.classList.toggle('aktif', a.dataset.menu === hal || (a.dataset.menu === 'lainnya' && diLainnya && a.closest('#m-nav-mobile'))));
  const b = M.boot;
  if (b) {
    Store.set('member:merek', { logo_url: b.logo_url, brand: b.brand });
    $$('[data-nama]').forEach(e => { e.textContent = b.profil.nama; });
    $$('[data-wa]').forEach(e => { e.textContent = b.profil.wa; });
    pasangLogo();
  }
  document.title = ((MENU.find(m => m.id === hal) || { label: 'Lainnya' }).label) + ' · Member Area';
  const el = app();
  el.classList.remove('page'); void el.offsetWidth; el.classList.add('page');
  if (!b) { el.innerHTML = kerangka(); return; }
  el.innerHTML = HAL[hal](b);
  (INIT[hal] || (() => {}))(el, b);
}
function kerangka() { return '<div class="animate-pulse space-y-4"><div class="h-8 w-48 rounded-lg bg-card"></div><div class="grid grid-cols-2 gap-3 lg:grid-cols-4">' + '<div class="h-24 rounded-2xl bg-card"></div>'.repeat(4) + '</div><div class="h-48 rounded-2xl bg-card"></div></div>'; }
function judul(t, sub, aksi) {
  return '<div class="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 class="text-xl font-semibold sm:text-2xl">' + esc(t) + '</h1>' + (sub ? '<p class="mt-1 text-sm text-ink-3">' + sub + '</p>' : '') + '</div>' + (aksi || '') + '</div>';
}
function kosong(ikon, teks, aksi) { return '<div class="card grid place-items-center px-6 py-12 text-center">' + icon(ikon, 'w-8 h-8 text-ink-4') + '<p class="mt-3 max-w-xs text-sm text-ink-3">' + teks + '</p>' + (aksi || '') + '</div>'; }
function waAdmin(teks) { const b = M.boot; return b && b.wa_admin ? 'https://wa.me/' + wa62(b.wa_admin) + '?text=' + encodeURIComponent(teks) : ''; }
function sisaBayar(o) { return Math.max(0, o.total - o.dibayar); }

/* ================= Halaman ================= */
const HAL = {}, INIT = {};

HAL.beranda = b => {
  const r = b.ringkas, nama = String(b.profil.nama || '').split(' ')[0];
  const tindakan = b.orders.filter(o => o.status === 'pending_payment' && !o.menungguVerifikasi).map(o =>
      baris(icon('card', 'w-4 h-4 text-warn'), 'Bayar order <span class="font-mono">' + esc(o.kode) + '</span>', rupiah(sisaBayar(o)) + ' · sebelum ' + tgl(o.batas_bayar), '#/pesanan'))
    .concat(b.tagihan.filter(t => t.bisaBayar).map(t => baris(icon('repeat', 'w-4 h-4 ' + (t.status === 'Terlambat' ? 'text-danger' : 'text-warn')), esc(t.nama), rupiah(t.jumlah) + ' · jatuh tempo ' + tgl(t.jatuh_tempo, false), '#/tagihan')))
    .concat(b.websites.filter(w => w.status === 'suspend').map(w => baris(icon('alert', 'w-4 h-4 text-danger'), 'Website ' + esc(w.nama) + ' nonaktif', esc(w.alasan), '#/website')));
  const proyek = b.proyek.filter(p => p.status !== 'done').slice(0, 2);
  return judul('Halo, ' + (nama || 'Kak'), 'Ringkasan akunmu di ' + esc(b.brand) + '.') +
    '<div class="grid grid-cols-2 gap-3 lg:grid-cols-4">' +
      kpi('Perlu dibayar', r.perluBayar, r.tunggakan ? rupiah(r.tunggakan) + ' tagihan langganan' : 'pesanan & tagihan', '#/tagihan', r.perluBayar ? 'text-warn' : '') +
      kpi('Pesanan aktif', r.orderAktif, 'belum selesai', '#/pesanan') +
      kpi('Proyek berjalan', r.proyekJalan, 'pantau progresnya', '#/proyek') +
      kpi('Kupon aktif', r.kuponAktif, 'siap dipakai', '#/kupon', r.kuponAktif ? 'text-accent' : '') +
    '</div>' +
    '<div class="mt-6 grid gap-4 lg:grid-cols-5">' +
      '<section class="card p-4 sm:p-5 lg:col-span-3"><h2 class="text-sm font-medium">Perlu tindakan</h2>' +
        (tindakan.length ? '<div class="mt-3 divide-y divide-line/60">' + tindakan.join('') + '</div>' : '<p class="mt-3 flex items-center gap-2 text-sm text-ink-3">' + icon('check', 'w-4 h-4 text-ok') + 'Semua beres. Tidak ada yang perlu dibayar.</p>') + '</section>' +
      '<section class="card p-4 sm:p-5 lg:col-span-2"><div class="flex items-center justify-between"><h2 class="text-sm font-medium">Proyek</h2><a href="#/proyek" class="text-xs text-ink-4 hover:text-ink-2">Semua</a></div>' +
        (proyek.length ? proyek.map(p => '<a href="#/proyek" class="mt-3 block rounded-xl border border-line p-3 hover:border-line-2"><div class="flex items-center justify-between gap-2"><p class="truncate text-sm">' + esc(p.nama) + '</p><span class="text-xs text-ink-3">' + p.progress + '%</span></div>' + bar(p.progress) + '<p class="mt-2 text-xs text-ink-4">' + esc(p.statusLabel) + (p.target_selesai ? ' · target ' + tgl(p.target_selesai, false) : '') + '</p></a>').join('')
          : '<p class="mt-3 text-sm text-ink-3">Belum ada proyek berjalan. Proyek dibuat otomatis setelah pesanan software lunas.</p>') + '</section>' +
    '</div>';
};
function kpi(label, angka, sub, href, warna) {
  return '<a href="' + href + '" class="kpi"><p class="text-xs text-ink-4">' + esc(label) + '</p><p class="mt-1 font-mono text-2xl ' + (warna || '') + '">' + angka + '</p><p class="mt-0.5 truncate text-[11px] text-ink-4">' + sub + '</p></a>';
}
function baris(ik, teks, sub, href) {
  return '<a href="' + href + '" class="flex items-center gap-3 py-3 first:pt-0 last:pb-0"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line">' + ik + '</span><span class="min-w-0 flex-1"><span class="block truncate text-sm">' + teks + '</span><span class="block truncate text-xs text-ink-4">' + sub + '</span></span>' + icon('back', 'w-4 h-4 rotate-180 text-ink-4') + '</a>';
}
function bar(p) { return '<div class="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow="' + p + '" aria-valuemin="0" aria-valuemax="100"><div class="h-full rounded-full ' + (p >= 100 ? 'bg-ok' : 'bg-accent') + '" style="width:' + p + '%"></div></div>'; }

HAL.pesanan = b => judul('Pesanan Saya', 'Bayar, unggah bukti, dan unduh invoice/kwitansi.', '<a href="katalog.html" class="btn-ghost btn-sm">' + icon('plus', 'w-4 h-4') + 'Pesan lagi</a>') +
  (b.orders.length ? '<div class="space-y-3">' + b.orders.map(o => {
    const bayar = o.status === 'pending_payment';
    return '<article class="card p-4 sm:p-5"><div class="flex flex-wrap items-start justify-between gap-2"><div class="min-w-0"><p class="font-mono text-sm">' + esc(o.kode) + '</p><p class="mt-0.5 text-xs text-ink-4">' + tgl(o.dibuat) + '</p></div><span class="st ' + (ST_ORDER[o.status] || '') + '">' + esc(o.statusLabel) + '</span></div>' +
      '<p class="mt-3 text-sm text-ink-2">' + esc(o.items.join(', ') || '-') + '</p>' +
      '<div class="mt-3 flex flex-wrap items-end justify-between gap-3"><div><p class="text-xs text-ink-4">' + (bayar && o.dibayar ? 'Sisa tagihan' : 'Total') + '</p><p class="font-mono text-lg">' + rupiah(bayar ? sisaBayar(o) : o.total) + '</p></div>' +
        '<div class="flex flex-wrap gap-2">' +
          (o.t ? '<a href="lacak.html?t=' + encodeURIComponent(o.t) + '" class="btn-ghost btn-sm">' + icon('file', 'w-4 h-4') + 'Detail & invoice</a>' : '') +
          (bayar && !o.menungguVerifikasi ? '<button data-bayar-order="' + esc(o.id) + '" class="btn-primary btn-sm">' + icon('upload', 'w-4 h-4') + 'Unggah bukti bayar</button>' : '') +
        '</div></div>' +
      (bayar && o.menungguVerifikasi ? '<p class="mt-3 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs text-ink-2">' + icon('clock', 'w-4 h-4') + 'Bukti bayar sedang diverifikasi admin. Kabar dikirim lewat WhatsApp.</p>' : '') +
      (bayar && !o.menungguVerifikasi ? '<p class="mt-3 text-xs text-warn">Bayar sebelum ' + tgl(o.batas_bayar) + '. Lewat dari itu order batal otomatis.</p>' : '') +
      (o.ditolak ? '<p class="mt-2 rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger">Bukti sebelumnya ditolak: ' + esc(o.ditolak) + '</p>' : '') +
      (o.resi ? '<p class="mt-3 text-xs text-ink-3">' + icon('truck', 'mr-1 inline w-3.5 h-3.5') + 'Resi ' + esc(o.kurir) + ' <span class="font-mono text-ink-2">' + esc(o.resi) + '</span></p>' : '') +
      '</article>';
  }).join('') + '</div>' : kosong('box', 'Belum ada pesanan atas nomor ini.', '<a href="katalog.html" class="btn-primary btn-sm mt-4">Lihat katalog</a>'));
INIT.pesanan = (el, b) => $$('[data-bayar-order]', el).forEach(btn => btn.onclick = () => {
  const o = b.orders.find(x => x.id === btn.dataset.bayarOrder);
  dialogBayar({ jenis: 'order', order_id: o.id }, 'Order ' + o.kode, sisaBayar(o));
});

HAL.tagihan = b => {
  const bisa = b.tagihan.filter(t => t.bisaBayar);
  return judul('Tagihan Langganan', 'Bulan pertama gratis, tagihan mulai bulan ke-2. Beberapa tagihan bisa dibayar dengan 1 transfer.') +
    (b.langganan.length ? '<section class="card overflow-hidden"><h2 class="border-b border-line px-4 py-3 text-sm font-medium">Langganan</h2><div class="divide-y divide-line/60">' +
      b.langganan.map(s => '<div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><div class="min-w-0"><p class="text-sm">' + esc(s.nama) + '</p><p class="text-xs text-ink-4">' + rupiah(s.harga) + ' ' + esc(s.periodeLabel) +
        (s.status === 'aktif' && s.tagihan_berikut ? ' · tagihan berikut ' + tgl(s.tagihan_berikut, false) : s.status === 'menunggu' ? ' · aktif setelah proyek selesai' : '') + '</p></div><span class="chip capitalize ' + (s.status === 'aktif' ? 'border-ok/40 text-ok' : '') + '">' + esc(s.status) + '</span></div>').join('') + '</div></section>' : '') +
    '<section class="mt-4">' +
      (b.tagihan.length ? '<div class="space-y-2">' + b.tagihan.map(t => '<label class="card flex items-start gap-3 p-4 ' + (t.bisaBayar ? 'cursor-pointer hover:border-line-2' : '') + '">' +
        (t.bisaBayar ? '<input type="checkbox" data-pilih-tg="' + esc(t.id) + '" class="mt-1 h-4 w-4 accent-white"' + (M.pilihTagihan.has(t.id) ? ' checked' : '') + '>' : '<span class="mt-1 h-4 w-4"></span>') +
        '<span class="min-w-0 flex-1"><span class="flex flex-wrap items-center justify-between gap-2"><span class="text-sm">' + esc(t.nama) + '</span><span class="st ' + (ST_TG[t.status] || '') + '">' + esc(t.status) + '</span></span>' +
        '<span class="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-4"><span>' + (t.status === 'Lunas' ? 'Lunas ' + tgl(t.lunas_at, false) + (t.no_kwitansi ? ' · ' + esc(t.no_kwitansi) : '') : 'Jatuh tempo ' + tgl(t.jatuh_tempo, false)) + '</span><span class="font-mono text-sm text-ink">' + rupiah(t.jumlah) + '</span></span>' +
        (t.tg ? '<a href="lacak.html?tg=' + encodeURIComponent(t.tg) + '" class="mt-2 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink" data-stop>' + icon('file', 'w-3.5 h-3.5') + (t.status === 'Lunas' ? 'Invoice & kwitansi' : 'Invoice & cara bayar') + '</a>' : '') +
        '</span></label>').join('') + '</div>' : kosong('repeat', 'Belum ada tagihan langganan.')) +
    '</section>' +
    (bisa.length ? '<div class="sticky bottom-20 z-20 mt-4 lg:bottom-4"><div class="card flex items-center justify-between gap-3 border-line-2 bg-card/95 p-3 backdrop-blur"><p class="text-sm"><span data-n-pilih>0</span> dipilih · <span data-total-pilih class="font-mono">Rp 0</span></p><button data-bayar-tg class="btn-primary btn-sm" disabled>' + icon('upload', 'w-4 h-4') + 'Unggah bukti</button></div></div>' : '');
};
INIT.tagihan = (el, b) => {
  const hitung = () => {
    const dipilih = b.tagihan.filter(t => M.pilihTagihan.has(t.id) && t.bisaBayar);
    const n = $('[data-n-pilih]', el); if (!n) return;
    n.textContent = dipilih.length; $('[data-total-pilih]', el).textContent = rupiah(dipilih.reduce((a, t) => a + t.jumlah, 0));
    $('[data-bayar-tg]', el).disabled = !dipilih.length;
  };
  $$('[data-pilih-tg]', el).forEach(c => c.onchange = () => { c.checked ? M.pilihTagihan.add(c.dataset.pilihTg) : M.pilihTagihan.delete(c.dataset.pilihTg); hitung(); });
  $$('[data-stop]', el).forEach(a => a.onclick = e => e.stopPropagation());
  const tombol = $('[data-bayar-tg]', el);
  if (tombol) tombol.onclick = () => {
    const dipilih = b.tagihan.filter(t => M.pilihTagihan.has(t.id) && t.bisaBayar);
    dialogBayar({ jenis: 'tagihan', tagihan_ids: dipilih.map(t => t.id) }, dipilih.length + ' tagihan langganan', dipilih.reduce((a, t) => a + t.jumlah, 0), () => M.pilihTagihan.clear());
  };
  hitung();
};

HAL.proyek = b => judul('Proyek Saya', 'Progres pengerjaan dari tim kami. Halaman ini hanya untuk dilihat.') +
  (b.proyek.length ? '<div class="grid gap-4 lg:grid-cols-2">' + b.proyek.map(p => '<article class="card p-4 sm:p-5"><div class="flex items-start justify-between gap-3"><div class="min-w-0"><h2 class="text-base font-medium">' + esc(p.nama) + '</h2><p class="mt-0.5 text-xs text-ink-4">' + (p.order ? 'Order <span class="font-mono">' + esc(p.order) + '</span> · ' : '') + 'diperbarui ' + tgl(p.diperbarui) + '</p></div><span class="chip ' + (p.status === 'done' ? 'border-ok/40 text-ok' : p.status === 'hold' ? 'border-warn/40 text-warn' : '') + '">' + esc(p.statusLabel) + '</span></div>' +
    '<div class="mt-4 flex items-center justify-between text-xs text-ink-3"><span>Progres</span><span class="font-mono text-ink">' + p.progress + '%</span></div>' + bar(p.progress) +
    (p.target_selesai ? '<p class="mt-2 text-xs text-ink-4">Target selesai ' + tgl(p.target_selesai, false) + '</p>' : '') +
    (p.tahap.length ? '<ol class="mt-4 space-y-2">' + p.tahap.map(t => { const s = ST_TUGAS[t.status] || ST_TUGAS.todo; return '<li class="flex items-center gap-3 text-sm"><span class="h-2 w-2 shrink-0 rounded-full ' + s[1] + '"></span><span class="min-w-0 flex-1 truncate ' + (t.status === 'done' ? 'text-ink-3 line-through decoration-line-3' : '') + '">' + esc(t.judul) + '</span><span class="text-[11px] text-ink-4">' + s[0] + '</span></li>'; }).join('') + '</ol>' : '') +
    (p.catatan ? '<p class="mt-4 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-2">' + icon('chat', 'mr-1 inline w-3.5 h-3.5') + esc(p.catatan) + '</p>' : '') +
    (p.dokumen.length ? '<div class="mt-4 flex flex-wrap gap-2">' + p.dokumen.map(d => '<a href="' + esc(d.url) + '" target="_blank" rel="noopener" class="btn-ghost btn-sm">' + icon('file', 'w-4 h-4') + esc(d.nama) + '</a>').join('') + '</div>' : '') +
    '</article>').join('') + '</div>' : kosong('activity', 'Belum ada proyek. Proyek dibuat otomatis setelah pesanan software lunas.'));

HAL.website = b => judul('Website Saya', 'Website/aplikasi yang kami kelola untukmu.') +
  (b.websites.length ? '<div class="grid gap-3 sm:grid-cols-2">' + b.websites.map(w => '<article class="card p-4 sm:p-5"><div class="flex items-start justify-between gap-3"><div class="min-w-0"><h2 class="truncate text-base font-medium">' + esc(w.nama) + '</h2><a href="' + esc(w.url) + '" target="_blank" rel="noopener" class="mt-0.5 block truncate text-xs text-ink-3 hover:text-ink">' + esc(w.url.replace(/^https:\/\//, '')) + '</a></div>' +
    '<span class="st ' + (w.status === 'aktif' ? 'border-ok/40 text-ok' : 'border-danger/40 text-danger') + '">' + (w.status === 'aktif' ? 'Aktif' : 'Nonaktif') + '</span></div>' +
    (w.status === 'suspend' ? '<p class="mt-3 rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger">' + esc(w.alasan) + '. ' + (/Tagihan/.test(w.alasan) ? 'Website aktif kembali otomatis setelah tagihan lunas diverifikasi.' : 'Hubungi admin untuk mengaktifkan.') + '</p>' : '') +
    (w.tagihan_berikut ? '<p class="mt-3 text-xs text-ink-4">Tagihan berikut ' + tgl(w.tagihan_berikut, false) + '</p>' : '') +
    '<div class="mt-4 flex flex-wrap gap-2"><a href="' + esc(w.url) + '" target="_blank" rel="noopener" class="btn-ghost btn-sm">' + icon('ext', 'w-4 h-4') + 'Buka</a>' + (w.status === 'suspend' ? '<a href="#/tagihan" class="btn-primary btn-sm">Lihat tagihan</a>' : '') + '</div></article>').join('') + '</div>'
    : kosong('ext', 'Belum ada website yang terdaftar atas akunmu.'));

HAL.kupon = b => {
  const n = { aktif: 0, terpakai: 0, hangus: 0 }; b.kupon.forEach(k => { n[k.dompet]++; });
  const daftar = b.kupon.filter(k => k.dompet === M.filterKupon);
  return judul('Kupon Saya', 'Kupon pribadi atas nomormu. Bisa digabung dalam 1 pesanan (maks 5).') +
    '<form id="f-tukar" class="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:p-5" novalidate><div class="flex-1"><label class="label" for="m-tukar">Tukar kode</label><input id="m-tukar" class="field font-mono uppercase" placeholder="Kode dari admin atau promo" maxlength="24" autocomplete="off" required></div><button class="btn-primary sm:w-40">' + icon('gift', 'w-4 h-4') + 'Tukar</button></form>' +
    '<div class="seg mt-5" role="tablist">' + [['aktif', 'Aktif'], ['terpakai', 'Terpakai'], ['hangus', 'Hangus']].map(([k, l]) => '<button type="button" role="tab" data-fk="' + k + '" class="' + (M.filterKupon === k ? 'aktif' : '') + '" aria-selected="' + (M.filterKupon === k) + '">' + l + ' <span class="ml-1 text-ink-4">' + n[k] + '</span></button>').join('') + '</div>' +
    (daftar.length ? '<div class="mt-4 grid gap-3 sm:grid-cols-2">' + daftar.map(kartuKupon).join('') + '</div>' : '<div class="mt-4">' + kosong('gift', M.filterKupon === 'aktif' ? 'Belum ada kupon aktif. Punya kode dari admin atau promo? Tukar di atas.' : 'Tidak ada kupon di sini.') + '</div>');
};
function kartuKupon(k) {
  const aktif = k.dompet === 'aktif';
  return '<article class="card relative overflow-hidden ' + (aktif ? '' : 'opacity-70') + '"><div class="flex"><div class="grid w-24 shrink-0 place-items-center border-r border-dashed border-line-2 p-3 text-center"><p class="font-display text-lg ' + (aktif ? 'text-accent' : 'text-ink-3') + '">' + esc(k.diskon) + '</p><p class="text-[10px] uppercase tracking-widest text-ink-4">diskon</p></div>' +
    '<div class="min-w-0 flex-1 p-4"><p class="truncate text-sm font-medium">' + esc(k.kampanye) + '</p><button type="button" data-salin="' + esc(k.kode) + '" class="mt-1 inline-flex items-center gap-1 font-mono text-sm text-ink-2 hover:text-ink" aria-label="Salin kode ' + esc(k.kode) + '">' + esc(k.kode) + icon('copy', 'w-3.5 h-3.5') + '</button>' +
    '<p class="mt-1 text-[11px] text-ink-4">' + (k.info ? esc(k.info) : k.berlaku_sampai ? 'Berlaku s.d. ' + tgl(k.berlaku_sampai, false) : 'Tanpa batas waktu') + '</p>' +
    (aktif ? '<button type="button" data-pakai="' + esc(k.kode) + '" class="btn-primary btn-sm mt-3">Pakai</button>' : '') + '</div></div></article>';
}
INIT.kupon = (el, b) => {
  $$('[data-fk]', el).forEach(t => t.onclick = () => { M.filterKupon = t.dataset.fk; route(); });
  $$('[data-salin]', el).forEach(t => t.onclick = () => salin(t.dataset.salin));
  $$('[data-pakai]', el).forEach(t => t.onclick = () => {
    // isi data pemesan di checkout katalog (per tab) supaya kupon langsung terpasang
    try { sessionStorage.setItem('co:isian', JSON.stringify({ nama: b.profil.nama, wa: b.profil.wa, email: b.profil.email, perusahaan: b.profil.perusahaan, alamat: b.profil.alamat })); } catch (e) {}
    location.href = 'katalog.html?kupon=' + encodeURIComponent(t.dataset.pakai);
  });
  const f = $('#f-tukar', el);
  f.onsubmit = async e => {
    e.preventDefault();
    const kode = $('#m-tukar', f).value.trim();
    if (!kode) return;
    const res = await sibuk($('button', f), 'Menukar…', () => api('memberKuponKlaim', { kode }));
    if (!res.success) return toast(res.message, 'error');
    toast(res.message); M.filterKupon = res.data.dompet || 'aktif';
    await setelahSimpan();
  };
};

HAL.belanja = b => judul('Beli Add-on & Perangkat', 'Tambah fitur untuk aplikasimu atau beli perangkat pendukung.') +
  '<div class="grid gap-3 sm:grid-cols-3">' +
    [['katalog.html#/addon', 'sliders', 'Add-on fitur', 'RFID, broadcast WhatsApp, barcode, dan fitur lain untuk aplikasi yang sudah jalan.'],
     ['katalog.html#/perangkat', 'box', 'Perangkat keras', 'Printer struk, scanner, dan perangkat pendukung. Ongkir dihitung admin.'],
     ['katalog.html', 'cart', 'Semua produk', 'Lihat semua paket aplikasi.']].map(([h, i, t, s]) =>
      '<a href="' + h + '" class="card block p-5 hover:border-line-2">' + icon(i, 'w-6 h-6 text-accent') + '<p class="mt-3 font-medium">' + t + '</p><p class="mt-1 text-sm text-ink-3">' + s + '</p></a>').join('') + '</div>' +
  (b.ringkas.kuponAktif ? '<p class="mt-4 text-sm text-ink-3">' + icon('gift', 'mr-1 inline w-4 h-4 text-accent') + 'Kamu punya ' + b.ringkas.kuponAktif + ' kupon aktif. <a href="#/kupon" class="text-ink hover:underline">Pakai kupon</a></p>' : '') +
  '<p class="mt-4 text-xs text-ink-4">Data pemesan di checkout terisi otomatis dari profilmu.</p>';
INIT.belanja = (el, b) => $$('a[href^="katalog"]', el).forEach(a => a.addEventListener('click', () => {
  try { sessionStorage.setItem('co:isian', JSON.stringify({ nama: b.profil.nama, wa: b.profil.wa, email: b.profil.email, perusahaan: b.profil.perusahaan, alamat: b.profil.alamat })); } catch (e) {}
}));

HAL.akun = b => {
  const p = b.profil, wa = waAdmin('Halo, saya ' + p.nama + ' (' + p.wa + '), butuh bantuan.');
  return judul('Profil & Bantuan') + '<div class="grid gap-4 lg:grid-cols-5">' +
    '<form id="f-profil" class="card space-y-4 p-4 sm:p-5 lg:col-span-3" novalidate><h2 class="text-sm font-medium">Profil</h2>' +
      '<div class="grid gap-4 sm:grid-cols-2"><div><label class="label" for="p-nama">Nama</label><input id="p-nama" class="field" maxlength="80" value="' + esc(p.nama) + '" required></div>' +
      '<div><label class="label" for="p-wa">WhatsApp</label><input id="p-wa" class="field font-mono" value="' + esc(p.wa) + '" disabled><p class="mt-1 text-[11px] text-ink-4">Nomor dipakai untuk masuk. Ganti lewat admin.</p></div>' +
      '<div><label class="label" for="p-email">Email</label><input id="p-email" type="email" class="field" maxlength="120" value="' + esc(p.email) + '"></div>' +
      '<div><label class="label" for="p-pt">Usaha / instansi</label><input id="p-pt" class="field" maxlength="80" value="' + esc(p.perusahaan) + '"></div></div>' +
      '<div><label class="label" for="p-alamat">Alamat pengiriman</label><textarea id="p-alamat" class="field h-auto min-h-[80px] py-2.5" maxlength="300">' + esc(p.alamat) + '</textarea></div>' +
      '<button class="btn-primary">Simpan profil</button></form>' +
    '<div class="space-y-4 lg:col-span-2">' +
      '<section class="card p-4 sm:p-5"><h2 class="text-sm font-medium">Bantuan</h2><p class="mt-1 text-sm text-ink-3">Ada kendala pesanan, tagihan, atau website? Tim kami siap bantu.</p>' +
        '<div class="mt-4 flex flex-col gap-2">' + (wa ? '<a href="' + wa + '" target="_blank" rel="noopener" class="btn-primary">' + icon('chat', 'w-4 h-4') + 'Chat admin via WhatsApp</a>' : '') +
        (b.email_admin ? '<a href="mailto:' + esc(b.email_admin) + '" class="btn-ghost">' + icon('mail', 'w-4 h-4') + esc(b.email_admin) + '</a>' : '') + '</div></section>' +
      '<section class="card p-4 sm:p-5"><h2 class="text-sm font-medium">Keamanan</h2><div class="mt-3 flex flex-col gap-2"><button data-keluar class="btn-ghost">' + icon('logout', 'w-4 h-4') + 'Keluar dari perangkat ini</button>' +
        '<button data-keluar-semua class="btn-danger">' + icon('shield', 'w-4 h-4') + 'Keluar dari semua perangkat</button></div></section>' +
    '</div></div>';
};
INIT.akun = (el) => {
  const f = $('#f-profil', el);
  f.onsubmit = async e => {
    e.preventDefault();
    const res = await sibuk($('button', f), 'Menyimpan…', () => api('memberProfilSimpan', { nama: $('#p-nama').value, email: $('#p-email').value, perusahaan: $('#p-pt').value, alamat: $('#p-alamat').value }));
    if (!res.success) return toast(res.message, 'error');
    toast(res.message); setelahSimpan();
  };
  $('[data-keluar]', el).onclick = () => keluar();
  $('[data-keluar-semua]', el).onclick = async e => {
    const res = await sibuk(e.currentTarget, 'Memproses…', () => api('memberKeluarSemua', {}));
    if (!res.success) return toast(res.message, 'error');
    keluar('Semua perangkat sudah keluar. Masuk lagi dengan kode baru.');
  };
};

HAL.lainnya = () => judul('Lainnya') + '<div class="card divide-y divide-line/60 overflow-hidden">' +
  MENU.filter(m => !m.hp && m.id !== 'beranda').map(m => '<a href="#/' + m.id + '" class="flex items-center gap-3 px-4 py-4 hover:bg-surface">' + icon(m.icon, 'w-5 h-5 text-ink-3') + '<span class="flex-1 text-sm">' + esc(m.label) + '</span>' + icon('back', 'w-4 h-4 rotate-180 text-ink-4') + '</a>').join('') + '</div>';

/* ================= Unggah bukti bayar ================= */
/** Kecilkan foto di HP: sisi terpanjang 1600 px, JPEG. Turunkan kualitas sampai < 1,8 MB. */
async function kompresFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, gagal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => gagal(new Error('Foto tidak bisa dibaca. Pilih file JPG/PNG.')); i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    let q = 0.85, hasil = c.toDataURL('image/jpeg', q);
    while (hasil.length * 0.75 > 1.8e6 && q > 0.4) { q -= 0.15; hasil = c.toDataURL('image/jpeg', q); }
    return { mime: 'image/jpeg', data: hasil.split(',')[1], preview: hasil };
  } finally { URL.revokeObjectURL(url); }
}
function kartuMetodeMember(m) {
  return '<div class="rounded-xl border border-line p-3"><div class="flex items-center justify-between gap-2"><p class="text-sm font-medium">' + esc(m.nama) + '</p><span class="text-[11px] uppercase text-ink-4">' + esc(m.jenis) + '</span></div>' +
    (m.nomor ? '<button type="button" data-salin="' + esc(m.nomor) + '" class="mt-1 inline-flex items-center gap-1 font-mono text-sm text-ink-2 hover:text-ink">' + esc(m.nomor) + icon('copy', 'w-3.5 h-3.5') + '</button>' : '') +
    (m.atas_nama ? '<p class="text-xs text-ink-4">a.n. ' + esc(m.atas_nama) + '</p>' : '') +
    (m.qris_image_url ? '<img src="' + esc(m.qris_image_url) + '" alt="QRIS ' + esc(m.nama) + '" class="mx-auto mt-3 w-full max-w-[220px] rounded-lg bg-white p-2" loading="lazy">' : '') + '</div>';
}
function dialogBayar(target, label, jumlah, sesudah) {
  const b = M.boot, d = $('#dlg');
  d.innerHTML = '<form class="max-h-[90dvh] overflow-y-auto p-5 sm:p-6" novalidate><div class="flex items-start justify-between gap-3"><div><h2 class="text-base font-semibold">Unggah bukti bayar</h2><p class="mt-0.5 text-sm text-ink-3">' + esc(label) + '</p></div><button type="button" data-tutup class="text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x') + '</button></div>' +
    '<div class="mt-4 rounded-xl border border-line bg-surface px-4 py-3"><p class="text-xs text-ink-4">Total transfer</p><p class="font-mono text-2xl">' + rupiah(jumlah) + '</p></div>' +
    (b.metode.length ? '<p class="mt-4 text-xs font-medium text-ink-3">Transfer ke salah satu:</p><div class="mt-2 grid gap-2">' + b.metode.map(kartuMetodeMember).join('') + '</div>' : '') +
    '<div class="mt-4"><label class="label" for="b-metode">Dibayar lewat</label><select id="b-metode" class="field">' + b.metode.map(m => '<option>' + esc(m.nama) + '</option>').join('') + '<option>Lainnya</option></select></div>' +
    '<div class="mt-4"><span class="label">Foto bukti transfer</span><label class="grid cursor-pointer place-items-center rounded-xl border border-dashed border-line-2 px-4 py-6 text-center hover:border-line-3"><input id="b-file" type="file" accept="image/*" class="sr-only"><span data-pratinjau class="text-sm text-ink-3">' + icon('image', 'mx-auto mb-2 w-6 h-6') + 'Pilih foto / screenshot</span></label></div>' +
    '<div class="mt-4"><label class="label" for="b-catatan">Catatan (opsional)</label><input id="b-catatan" class="field" maxlength="200" placeholder="Contoh: transfer dari rekening a.n. istri"></div>' +
    '<p data-err class="mt-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<button class="btn-primary mt-5 w-full">' + icon('send', 'w-4 h-4') + 'Kirim bukti</button><p class="mt-2 text-center text-[11px] text-ink-4">Foto hanya bisa dilihat admin.</p></form>';
  d.showModal();
  let foto = null;
  const err = m => { const e = $('[data-err]', d); e.textContent = m; e.classList.remove('hidden'); };
  $('[data-tutup]', d).onclick = () => d.close();
  $$('[data-salin]', d).forEach(t => t.onclick = () => salin(t.dataset.salin));
  $('#b-file', d).onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('[data-pratinjau]', d).innerHTML = '<span class="spinner mr-1"></span>Menyiapkan foto…';
    try { foto = await kompresFoto(f); $('[data-pratinjau]', d).innerHTML = '<img src="' + foto.preview + '" alt="Pratinjau bukti" class="mx-auto max-h-48 rounded-lg"><span class="mt-2 block text-xs text-ink-4">Ketuk untuk ganti foto</span>'; $('[data-err]', d).classList.add('hidden'); }
    catch (x) { foto = null; $('[data-pratinjau]', d).textContent = 'Pilih foto / screenshot'; err(x.message); }
  };
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    if (!foto) return err('Pilih foto bukti transfer dulu.');
    const res = await sibuk($('button:not([type])', d), 'Mengirim…', () => api('memberBuktiBayar', Object.assign({ metode: $('#b-metode', d).value, catatan: $('#b-catatan', d).value, gambar: { mime: foto.mime, data: foto.data } }, target)));
    if (!res.success) return err(res.message);
    d.close(); toast(res.message); sesudah && sesudah();
    setelahSimpan();
  };
}

/* ================= Mulai ================= */
function statusJaringan() {
  const el = $('#m-offline');
  el.classList.toggle('hidden', navigator.onLine !== false);
  el.innerHTML = icon('wifioff', 'mr-2 inline w-4 h-4') + 'Sedang offline. Data yang tampil adalah salinan terakhir di perangkat ini.';
}
document.addEventListener('DOMContentLoaded', () => {
  warmUpServer();
  addEventListener('hashchange', route);
  addEventListener('online', () => { statusJaringan(); if (sesi()) segarkan(); });
  addEventListener('offline', statusJaringan);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sesi() && !$('#m-panel').hidden) segarkan(); });
  statusJaringan();
  const s = sesi();
  if (s && s.token) { pasangSesi(s); mulaiPanel(); } else tampilMasuk();
});
