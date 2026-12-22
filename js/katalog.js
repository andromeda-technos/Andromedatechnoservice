/**
 * js/katalog.js — Halaman publik katalog: semua produk, detail produk, etalase add-on & perangkat keras.
 *
 * Datanya SAMA dengan landing (API "landing", cache perangkat "landing"), jadi pengunjung yang
 * datang dari landing langsung melihat isi tanpa menunggu server. Rute:
 *   #/                 semua produk utama (filter tipe + cari)
 *   #/produk/<slug>    detail produk / perangkat
 *   #/addon            etalase add-on
 *   #/perangkat        etalase perangkat keras (filter kategori, stok, laci spesifikasi)
 *   #/checkout/<slug>  checkout bertahap (Stage 3): 1 pesanan → 2 langganan (bila ada) → 3 metode bayar
 * Tanpa keranjang: 1 checkout = 1 produk. Harga di layar dihitung lokal supaya instan, lalu dipastikan
 * server (checkoutHitung); total yang ditagih SELALU dari server.
 * Produk "harga mulai dari" (Super/Mega) tetap lewat WhatsApp karena butuh penawaran.
 */

const K = { d: null, h: '' };
const NAMA_TIPE = { basic: 'Basic App (MVP)', advance: 'Advance', super: 'Super Webapp', mega: 'Mega Webapp', hardware: 'Perangkat keras' };
const PERIODE_TEKS = { bulanan: 'Langganan bulanan', '6bulan': 'Langganan 6 bulanan', tahunan: 'Langganan tahunan' };

function hargaTeks(v, mulai) {
  if (v === null || v === undefined || v === '') return 'Harga via penawaran';
  return (mulai ? 'Mulai dari ' : '') + rupiah(v);
}
function waPesan(teks) { const w = K.d?.settings?.wa_kontak; return w ? 'https://wa.me/' + w + '?text=' + encodeURIComponent(teks) : ''; }
function gambarAtauIkon(url, alt, ikon, cls) {
  return url ? '<img src="' + esc(url) + '" alt="' + esc(alt) + '" loading="lazy" class="h-full w-full object-cover ' + (cls || '') + '">'
    : '<span class="grid h-full w-full place-items-center text-ink-4">' + icon(ikon, 'w-7 h-7') + '</span>';
}
function stokChip(p) {
  const s = Number(p.stok);
  return s <= 0 ? '<span class="chip border-danger/40 text-danger">Habis</span>'
    : s <= 5 ? '<span class="chip border-warn/40 text-warn">Sisa ' + s + '</span>' : '<span class="chip border-ok/40 text-ok">Tersedia</span>';
}
const urlProduk = p => '#/produk/' + encodeURIComponent(p.slug);

/* ---------- Kartu ---------- */
function kartuProduk(p) {
  return '<a href="' + urlProduk(p) + '" class="card group flex flex-col overflow-hidden transition-colors hover:border-line-3' + (p.label ? ' border-line-3' : '') + '">' +
    '<div class="aspect-[16/10] overflow-hidden border-b border-line bg-surface">' + gambarAtauIkon(p.galeri[0], p.nama, p.tipe === 'hardware' ? 'box' : 'image', 'transition-transform duration-300 group-hover:scale-[1.03]') + '</div>' +
    '<div class="flex flex-1 flex-col p-5"><div class="flex flex-wrap items-center gap-2"><span class="chip">' + esc(p.tipe === 'hardware' ? (p.kategori || 'Perangkat') : NAMA_TIPE[p.tipe]) + '</span>' +
    (p.label ? '<span class="chip border-accent/50 text-accent">' + esc(p.label) + '</span>' : '') + (p.tipe === 'hardware' ? stokChip(p) : '') + '</div>' +
    '<h3 class="mt-3 font-semibold">' + esc(p.nama) + '</h3><p class="mt-1 line-clamp-2 text-sm text-ink-3">' + esc(p.ringkasan) + '</p>' +
    '<p class="mt-auto pt-4 font-mono text-sm">' + esc(hargaTeks(p.harga, p.harga_mulai_dari)) + '</p></div></a>';
}
function kosong(teks) {
  const wa = waPesan('Halo, saya mau tanya katalog.');
  return '<div class="card col-span-full p-10 text-center text-sm text-ink-3">' + esc(teks) + (wa ? ' <a class="text-ink underline" target="_blank" rel="noopener" href="' + esc(wa) + '">Tanya lewat WhatsApp</a>' : '') + '</div>';
}

/* ---------- Halaman ---------- */
const Hal = {
  semua(el) {
    const tipe = [['', 'Semua'], ['basic', 'Basic'], ['advance', 'Advance'], ['super', 'Super'], ['mega', 'Mega']].filter(([t]) => !t || K.d.produk.some(p => p.tipe === t));
    el.innerHTML = '<p class="text-xs uppercase tracking-[.2em] text-ink-4">Katalog</p><h1 class="mt-2 text-3xl font-semibold">Pilih produk untuk bisnis Anda</h1>' +
      '<div class="mt-6 flex flex-wrap items-center gap-3"><div class="flex flex-wrap gap-2" role="tablist">' + tipe.map(([t, l], i) => '<button data-t="' + t + '" class="chip h-9 px-4 text-xs ' + (i ? '' : 'border-ink text-ink') + '">' + l + '</button>').join('') + '</div>' +
      '<input data-cari type="search" class="field h-10 max-w-xs" placeholder="Cari produk…" aria-label="Cari produk"></div>' +
      '<div data-grid class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"></div>';
    let aktif = '';
    const isi = () => {
      const q = $('[data-cari]', el).value.trim().toLowerCase();
      const list = K.d.produk.filter(p => (!aktif || p.tipe === aktif) && (!q || (p.nama + ' ' + p.kategori + ' ' + p.ringkasan).toLowerCase().includes(q)));
      $('[data-grid]', el).innerHTML = list.length ? list.map(kartuProduk).join('') : kosong(K.d.produk.length ? 'Tidak ada produk yang cocok.' : 'Katalog sedang kami siapkan.');
    };
    $$('[data-t]', el).forEach(b => b.onclick = () => { aktif = b.dataset.t; $$('[data-t]', el).forEach(x => { x.classList.toggle('border-ink', x === b); x.classList.toggle('text-ink', x === b); }); isi(); });
    let t; $('[data-cari]', el).oninput = () => { clearTimeout(t); t = setTimeout(isi, 250); };
    isi();
  },

  produk(el, slug) {
    const p = K.d.produk.concat(K.d.perangkat).find(x => x.slug === slug);
    if (!p) { el.innerHTML = kosong('Produk tidak ditemukan atau sudah tidak dijual.') + '<p class="mt-4 text-center"><a href="#/" class="text-sm text-ink-3 hover:text-ink">← Kembali ke katalog</a></p>'; return; }
    document.title = p.nama + ' · Katalog';
    const hw = p.tipe === 'hardware';
    const addon = hw ? [] : K.d.addon.filter(a => !a.product_ids.length || a.product_ids.includes(p.id));
    const wa = waPesan('Halo, saya mau pesan ' + p.nama + (hw ? '' : ' (' + NAMA_TIPE[p.tipe] + ')') + '. Mohon infonya.');
    const habis = hw && Number(p.stok) <= 0;
    const spek = Object.entries(p.spesifikasi || {});
    el.innerHTML =
      '<a href="' + (hw ? '#/perangkat' : '#/') + '" class="inline-flex items-center gap-2 text-sm text-ink-3 hover:text-ink">' + icon('back', 'w-4 h-4') + (hw ? 'Perangkat keras' : 'Semua produk') + '</a>' +
      '<div class="mt-6 grid gap-8 lg:grid-cols-[1.25fr_1fr]">' +
      '<div><div data-utama class="aspect-[16/10] overflow-hidden rounded-2xl border border-line bg-surface">' + gambarAtauIkon(p.galeri[0], p.nama, hw ? 'box' : 'image') + '</div>' +
      (p.galeri.length > 1 ? '<div class="mt-3 flex gap-2 overflow-x-auto pb-1">' + p.galeri.map((g, i) => '<button data-g="' + i + '" class="h-16 w-24 shrink-0 overflow-hidden rounded-lg border ' + (i ? 'border-line' : 'border-ink-3') + '" aria-label="Gambar ' + (i + 1) + '"><img src="' + esc(g) + '" alt="" loading="lazy" class="h-full w-full object-cover"></button>').join('') + '</div>' : '') +
      (p.video_url ? '<video class="mt-4 aspect-video w-full rounded-2xl border border-line bg-surface" src="' + esc(p.video_url) + '" controls playsinline preload="metadata"></video>' : '') + '</div>' +
      '<div><div class="flex flex-wrap gap-2"><span class="chip">' + esc(hw ? (p.kategori || 'Perangkat keras') : NAMA_TIPE[p.tipe]) + '</span>' + (p.label ? '<span class="chip border-accent/50 text-accent">' + esc(p.label) + '</span>' : '') + (hw ? stokChip(p) : '') + '</div>' +
      '<h1 class="mt-3 text-3xl font-semibold">' + esc(p.nama) + '</h1>' +
      (p.ringkasan ? '<p class="mt-2 text-ink-2">' + esc(p.ringkasan) + '</p>' : '') +
      '<div class="card mt-6 p-5"><p class="font-mono text-xl">' + esc(hargaTeks(p.harga, p.harga_mulai_dari)) + '</p>' +
      (PERIODE_TEKS[p.periode_langganan] ? '<p class="mt-2 text-sm text-ink-3">' + PERIODE_TEKS[p.periode_langganan] + (p.harga_langganan ? ' <span class="font-mono text-ink-2">' + rupiah(p.harga_langganan) + '</span>' : '') + '. Bulan pertama gratis, penagihan mulai bulan ke-2. Biaya langganan tidak mendapat kupon.</p>' : '') +
      (hw ? '<p class="mt-2 text-sm text-ink-3">Ongkir dikonfirmasi admin lewat WhatsApp. Pembayaran diverifikasi manual oleh admin.</p>' : '') +
      (bisaCheckout(p) ? '<a href="#/checkout/' + encodeURIComponent(p.slug) + '" class="btn-primary mt-5 w-full">' + icon('cart', 'w-4 h-4') + 'Beli sekarang</a>' +
        (wa ? '<a href="' + esc(wa) + '" target="_blank" rel="noopener" class="btn-ghost mt-2 w-full">' + icon('chat', 'w-4 h-4') + 'Tanya dulu via WhatsApp</a>' : '') :
      wa ? '<a href="' + esc(wa) + '" target="_blank" rel="noopener" class="btn-primary mt-5 w-full' + (habis ? ' pointer-events-none opacity-50' : '') + '"' + (habis ? ' aria-disabled="true"' : '') + '>' + (habis ? 'Stok habis' : p.harga_mulai_dari || p.harga === null ? 'Minta penawaran via WhatsApp' : 'Pesan via WhatsApp') + '</a>' : '') +
      (hw && p.sku ? '<p class="mt-3 font-mono text-xs text-ink-4">SKU ' + esc(p.sku) + (p.berat_gram ? ' · ' + p.berat_gram + ' g' : '') + '</p>' : '') + '</div>' +
      (p.demo_url ? '<div class="card mt-4 p-5"><h2 class="font-medium">Coba demo</h2><p class="mt-1 text-xs text-ink-4">Data demo direset berkala.</p>' +
        '<div class="mt-4 space-y-2 text-sm">' + [['Username', p.demo_user], ['Password', p.demo_pass]].filter(x => x[1]).map(([l, v]) =>
          '<div class="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2"><span class="text-ink-4">' + l + '</span><code class="flex-1 text-right font-mono">' + esc(v) + '</code><button data-salin="' + esc(v) + '" class="btn-ghost btn-sm" aria-label="Salin ' + l + '">' + icon('copy', 'w-4 h-4') + '</button></div>').join('') + '</div>' +
        '<a href="' + esc(p.demo_url) + '" target="_blank" rel="noopener" class="btn-ghost mt-4 w-full">' + icon('ext', 'w-4 h-4') + 'Buka demo</a></div>' : '') +
      '</div></div>' +
      (p.deskripsi ? '<section class="mt-12 max-w-3xl"><h2 class="text-lg font-semibold">Deskripsi</h2><p class="mt-3 whitespace-pre-line leading-relaxed text-ink-2">' + esc(p.deskripsi) + '</p></section>' : '') +
      (spek.length ? '<section class="mt-10 max-w-3xl"><h2 class="text-lg font-semibold">Spesifikasi</h2><dl class="card mt-3 divide-y divide-line">' + spek.map(([k, v]) => '<div class="grid grid-cols-2 gap-4 px-5 py-3 text-sm"><dt class="text-ink-4">' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></section>' : '') +
      (addon.length ? '<section class="mt-10"><h2 class="text-lg font-semibold">Add-on yang cocok</h2><p class="mt-1 text-sm text-ink-3">Jumlah add-on mengikuti jumlah produk utama. Bisa ditambah juga setelah proyek selesai.</p><div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">' +
        addon.map(a => '<div class="card p-4"><p class="font-medium">' + esc(a.nama) + '</p><p class="mt-1 text-sm text-ink-3">' + esc(a.deskripsi) + '</p><p class="mt-3 font-mono text-sm">' + esc(hargaTeks(a.harga_mulai, true)) + '</p></div>').join('') + '</div></section>' : '');
    $$('[data-g]', el).forEach(b => b.onclick = () => {
      $('[data-utama]', el).innerHTML = gambarAtauIkon(p.galeri[+b.dataset.g], p.nama, 'image');
      $$('[data-g]', el).forEach(x => { x.classList.toggle('border-ink-3', x === b); x.classList.toggle('border-line', x !== b); });
    });
    $$('[data-salin]', el).forEach(b => b.onclick = () => salin(b.dataset.salin));
  },

  addon(el) {
    const namaProduk = id => (K.d.produk.find(p => p.id === id) || {}).nama;
    el.innerHTML = '<p class="text-xs uppercase tracking-[.2em] text-ink-4">Etalase</p><h1 class="mt-2 text-3xl font-semibold">Add-on fitur</h1>' +
      '<p class="mt-2 max-w-2xl text-ink-3">Tambahkan fitur ke produk utama kapan saja, termasuk setelah proyek selesai. Jumlah add-on mengikuti jumlah produk utama.</p>' +
      '<div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">' + (K.d.addon.length ? K.d.addon.map(a => {
        const cocok = a.product_ids.map(namaProduk).filter(Boolean);
        const wa = waPesan('Halo, saya mau tambah add-on ' + a.nama + '. Mohon infonya.');
        return '<div class="card flex flex-col p-5"><span class="grid h-10 w-10 place-items-center rounded-xl border border-line-2 text-ink-3">' + icon('box', 'w-5 h-5') + '</span>' +
          '<h3 class="mt-4 font-semibold">' + esc(a.nama) + '</h3><p class="mt-1 text-sm text-ink-3">' + esc(a.deskripsi) + '</p>' +
          '<p class="mt-3 text-xs text-ink-4">Cocok untuk: ' + esc(cocok.length ? cocok.join(', ') : 'semua produk utama') + '</p>' +
          '<p class="mt-auto pt-4 font-mono text-sm">' + esc(hargaTeks(a.harga_mulai, true)) + '</p>' +
          (wa ? '<a href="' + esc(wa) + '" target="_blank" rel="noopener" class="btn-ghost btn-sm mt-4">Tanya / tambahkan</a>' : '') + '</div>';
      }).join('') : kosong('Add-on sedang kami siapkan.')) + '</div>';
  },

  perangkat(el) {
    const kat = [...new Set(K.d.perangkat.map(p => p.kategori).filter(Boolean))];
    el.innerHTML = '<p class="text-xs uppercase tracking-[.2em] text-ink-4">Etalase</p><h1 class="mt-2 text-3xl font-semibold">Perangkat keras</h1>' +
      '<p class="mt-2 max-w-2xl text-ink-3">Perangkat pendukung sistem Anda. Ongkir dikonfirmasi admin lewat WhatsApp.</p>' +
      (kat.length > 1 ? '<div class="mt-6 flex flex-wrap gap-2">' + ['Semua'].concat(kat).map((k, i) => '<button data-k="' + (i ? esc(k) : '') + '" class="chip h-9 px-4 text-xs ' + (i ? '' : 'border-ink text-ink') + '">' + esc(k) + '</button>').join('') + '</div>' : '') +
      '<div data-grid class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"></div>';
    let aktif = '';
    const isi = () => {
      const list = K.d.perangkat.filter(p => !aktif || p.kategori === aktif);
      $('[data-grid]', el).innerHTML = list.length ? list.map(p => kartuProduk(p).replace('<a href="' + urlProduk(p) + '"', '<a href="' + urlProduk(p) + '" data-laci="' + esc(p.slug) + '"')).join('') : kosong('Perangkat keras sedang kami siapkan.');
    };
    $$('[data-k]', el).forEach(b => b.onclick = () => { aktif = b.dataset.k; $$('[data-k]', el).forEach(x => { x.classList.toggle('border-ink', x === b); x.classList.toggle('text-ink', x === b); }); isi(); });
    // Klik kartu: buka laci spesifikasi (cepat), tautan detail tetap ada di dalam laci
    el.onclick = e => {
      const a = e.target.closest('[data-laci]'); if (!a || e.metaKey || e.ctrlKey) return;
      e.preventDefault(); bukaLaci(K.d.perangkat.find(p => p.slug === a.dataset.laci));
    };
    isi();
  }
};

function bukaLaci(p) {
  const d = $('#laci'), spek = Object.entries(p.spesifikasi || {});
  const wa = waPesan('Halo, saya mau pesan ' + p.nama + '. Mohon infonya.'), habis = Number(p.stok) <= 0;
  d.innerHTML = '<div class="flex h-full flex-col"><div class="flex items-center justify-between border-b border-line px-5 py-4"><h2 class="font-semibold">' + esc(p.nama) + '</h2>' +
    '<button data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="flex-1 overflow-y-auto p-5"><div class="aspect-[16/10] overflow-hidden rounded-xl border border-line bg-surface">' + gambarAtauIkon(p.galeri[0], p.nama, 'box') + '</div>' +
    '<div class="mt-4 flex flex-wrap gap-2">' + (p.kategori ? '<span class="chip">' + esc(p.kategori) + '</span>' : '') + stokChip(p) + '</div>' +
    '<p class="mt-3 font-mono text-lg">' + esc(hargaTeks(p.harga, false)) + '</p>' + (p.ringkasan ? '<p class="mt-2 text-sm text-ink-3">' + esc(p.ringkasan) + '</p>' : '') +
    (spek.length ? '<dl class="mt-5 divide-y divide-line rounded-xl border border-line">' + spek.map(([k, v]) => '<div class="grid grid-cols-2 gap-3 px-4 py-2.5 text-sm"><dt class="text-ink-4">' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>' : '<p class="mt-5 text-sm text-ink-4">Spesifikasi belum diisi.</p>') + '</div>' +
    '<div class="flex gap-2 border-t border-line p-5"><a href="' + urlProduk(p) + '" data-tutup class="btn-ghost flex-1">Detail</a>' +
    (bisaCheckout(p) ? '<a href="#/checkout/' + encodeURIComponent(p.slug) + '" data-tutup class="btn-primary flex-1">Beli</a>' :
      wa ? '<a href="' + esc(wa) + '" target="_blank" rel="noopener" class="btn-primary flex-1' + (habis ? ' pointer-events-none opacity-50' : '') + '">' + (habis ? 'Stok habis' : 'Pesan') + '</a>' : '') + '</div></div>';
  $$('[data-tutup]', d).forEach(b => b.addEventListener('click', () => d.close()));
  d.onclick = e => { if (e.target === d) d.close(); };          // klik di luar panel = tutup
  d.showModal();
}

/* ---------- Router & data ---------- */
function route() {
  if (!K.d) return;
  const [nama, param] = location.hash.replace(/^#\/?/, '').split('/');
  const hal = nama === 'produk' ? 'produk' : nama === 'checkout' ? 'checkout' : nama === 'addon' ? 'addon' : nama === 'perangkat' ? 'perangkat' : 'semua';
  $$('[data-nav]').forEach(a => { const on = a.dataset.nav === (hal === 'produk' || hal === 'checkout' ? '' : hal); a.classList.toggle('text-ink', on); a.classList.toggle('bg-card', on); });
  document.title = { semua: 'Katalog', addon: 'Add-on', perangkat: 'Perangkat keras', produk: 'Produk', checkout: 'Checkout' }[hal] + ' · ' + (K.d.settings.brand_name || 'Andromeda');
  const el = $('#k-app');
  el.classList.remove('page'); void el.offsetWidth; el.classList.add('page');
  Hal[hal](el, param && decodeURIComponent(param));
  window.scrollTo(0, 0);
}

function pasangMerek(s) {
  $$('[data-brand]').forEach(e => { e.textContent = s.brand_name; });
  $('#k-tahun').textContent = new Date().getFullYear();
  if (s.logo_url) $('#k-logo').outerHTML = '<img id="k-logo" src="' + esc(s.logo_url) + '" alt="' + esc(s.brand_name) + '" class="h-9 w-auto">';
  const wa = waPesan('Halo, saya mau tanya.');
  $$('[data-wa]').forEach(a => { a.hidden = !wa; if (wa) a.href = wa; });
}

function terima(d) {
  const diCheckout = K.d && location.hash.indexOf('#/checkout/') === 0;
  K.d = d; pasangMerek(d.settings);
  if (!diCheckout) route();                // data segar datang saat mengisi checkout → jangan hapus isian
}

document.addEventListener('DOMContentLoaded', () => {
  addEventListener('hashchange', route);
  if (new URLSearchParams(location.search).get('kupon')) setTimeout(() => toast('Kupon ' + kuponDariUrl() + ' akan terpasang otomatis saat checkout. Pilih produknya dulu ya.'), 600);
  const c = Store.get('landing', null);
  if (c && c.data) { K.h = c.h; terima(c.data); }
  else $('#k-app').innerHTML = '<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">' + '<div class="card h-72 animate-pulse bg-card2"></div>'.repeat(3) + '</div>';
  api('landing', {}).then(res => {
    if (res.success) {
      const h = hashStr(JSON.stringify(res.data));
      Store.set('landing', { t: Date.now(), h, data: res.data });
      if (h !== K.h) { K.h = h; terima(res.data); }
    } else if (!K.d) {
      $('#k-app').innerHTML = '<div class="card p-10 text-center"><p class="text-ink-2">' + esc(res.message) + '</p><button class="btn-ghost mt-4" onclick="location.reload()">Coba lagi</button></div>';
    }
  });
});

/* =====================================================================
 * CHECKOUT BERTAHAP (Stage 3)
 * ===================================================================== */
const LABEL_PER = { bulanan: 'per bulan', '6bulan': 'per 6 bulan', tahunan: 'per tahun' };
function bisaCheckout(p) {
  return K.d.settings.checkout_aktif !== 'false' && (K.d.metode || []).length > 0 && p.harga !== null && p.harga !== undefined &&
    !p.harga_mulai_dari && !(p.tipe === 'hardware' && Number(p.stok) <= 0);
}
const CO = { p: null, langkah: 1, kupon: [], hasil: null, setuju: false, metode: '', t: 0, seq: 0 };
/** Kode kupon dari alamat (?kupon=KODE), disimpan per tab supaya tetap ada saat pindah halaman katalog. */
function kuponDariUrl() {
  const q = new URLSearchParams(location.search).get('kupon');
  try {
    if (q) sessionStorage.setItem('co:kupon', q);
    return String(q || sessionStorage.getItem('co:kupon') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
  } catch (e) { return String(q || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24); }
}
function simpanIsian() {
  try { sessionStorage.setItem('co:isian', JSON.stringify({ nama: $('#co-nama')?.value, wa: $('#co-wa')?.value, email: $('#co-email')?.value, perusahaan: $('#co-pt')?.value, alamat: $('#co-alamat')?.value })); } catch (e) {}
}
function isianLama() { try { return JSON.parse(sessionStorage.getItem('co:isian') || '{}'); } catch (e) { return {}; } }

Hal.checkout = function (el, slug) {
  const p = K.d.produk.concat(K.d.perangkat).find(x => x.slug === slug);
  if (!p || !bisaCheckout(p)) { el.innerHTML = kosong('Produk ini belum bisa dibeli online.') + '<p class="mt-4 text-center"><a href="#/" class="text-sm text-ink-3 hover:text-ink">← Kembali ke katalog</a></p>'; return; }
  Object.assign(CO, { p, langkah: 1, kupon: [], hasil: null, setuju: false, metode: (K.d.metode[0] || {}).id || '' });   // mulai bersih tiap kali halaman dibuka
  const hw = p.tipe === 'hardware';
  const addon = hw ? [] : K.d.addon.filter(a => (!a.product_ids.length || a.product_ids.includes(p.id)) && a.harga_mulai !== null);
  const adaLangganan = !!(p.periode_langganan && p.harga_langganan);
  const langkah = [['Pesanan', 1]].concat(adaLangganan ? [['Langganan', 2]] : []).concat([['Pembayaran', 3]]);
  const lama = isianLama();
  el.innerHTML =
    '<a href="' + urlProduk(p) + '" class="inline-flex items-center gap-2 text-sm text-ink-3 hover:text-ink">' + icon('back', 'w-4 h-4') + esc(p.nama) + '</a>' +
    '<h1 class="mt-4 text-2xl font-semibold">Checkout</h1>' +
    '<ol data-step class="mt-5 flex gap-2" aria-label="Langkah checkout">' + langkah.map(([l, n], i) => '<li data-n="' + n + '" class="flex-1"><div class="h-1 rounded-full bg-line"></div><p class="mt-2 text-xs text-ink-4">' + (i + 1) + '. ' + l + '</p></li>').join('') + '</ol>' +
    '<div class="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem] lg:items-start">' +
    '<form data-form novalidate class="space-y-4">' +
      // ---- langkah 1
      '<section data-l="1" class="space-y-4"><div class="card p-5"><div class="flex gap-4"><div class="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-line bg-surface">' + gambarAtauIkon(p.galeri[0], p.nama, hw ? 'box' : 'image') + '</div>' +
        '<div class="min-w-0 flex-1"><p class="font-medium">' + esc(p.nama) + '</p><p class="text-sm text-ink-3">' + esc(hw ? (p.kategori || 'Perangkat keras') : NAMA_TIPE[p.tipe]) + '</p><p class="mt-1 font-mono text-sm">' + rupiah(p.harga) + '</p></div></div>' +
        '<div class="mt-4 flex items-center justify-between gap-3"><label class="text-sm text-ink-3" for="co-qty">Jumlah</label><div class="flex items-center gap-2"><button type="button" data-qty="-1" class="btn-ghost btn-sm w-9 px-0" aria-label="Kurangi">−</button>' +
        '<input id="co-qty" type="number" min="1" max="' + (hw ? Math.min(50, Number(p.stok)) : 50) + '" value="1" class="field h-9 w-16 text-center font-mono"><button type="button" data-qty="1" class="btn-ghost btn-sm w-9 px-0" aria-label="Tambah">+</button></div></div>' +
        (addon.length ? '<fieldset class="mt-5"><legend class="text-sm font-medium">Add-on</legend><p class="text-xs text-ink-4">Jumlah add-on mengikuti jumlah produk. Harga "mulai dari", admin mengonfirmasi bila ada penyesuaian.</p><div class="mt-3 space-y-2">' +
          addon.map(a => '<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 hover:border-line-3"><input type="checkbox" data-addon="' + esc(a.id) + '" class="mt-1 h-4 w-4 accent-white"><span class="min-w-0 flex-1"><span class="block text-sm">' + esc(a.nama) + '</span><span class="block text-xs text-ink-4">' + esc(a.deskripsi) + '</span></span><span class="whitespace-nowrap font-mono text-sm">' + rupiah(a.harga_mulai) + '</span></label>').join('') + '</div></fieldset>' : '') +
      '</div>' +
      '<div class="card space-y-4 p-5"><h2 class="font-medium">Data pemesan</h2>' +
        '<div class="grid gap-4 sm:grid-cols-2"><div><label class="label" for="co-nama">Nama lengkap</label><input id="co-nama" class="field" autocomplete="name" maxlength="80" required value="' + esc(lama.nama || '') + '"></div>' +
        '<div><label class="label" for="co-wa">Nomor WhatsApp</label><input id="co-wa" class="field font-mono" inputmode="tel" autocomplete="tel" placeholder="0812xxxxxxxx" required value="' + esc(lama.wa || '') + '"><p class="mt-1 text-[11px] text-ink-4">Invoice & status pesanan dikirim ke nomor ini.</p></div>' +
        '<div><label class="label" for="co-email">Email <span class="text-ink-4">(opsional)</span></label><input id="co-email" type="email" class="field" autocomplete="email" value="' + esc(lama.email || '') + '"></div>' +
        '<div><label class="label" for="co-pt">Nama usaha <span class="text-ink-4">(opsional)</span></label><input id="co-pt" class="field" autocomplete="organization" maxlength="80" value="' + esc(lama.perusahaan || '') + '"></div></div>' +
        (hw ? '<div><label class="label" for="co-alamat">Alamat pengiriman</label><textarea id="co-alamat" rows="3" class="field h-auto py-2.5" required maxlength="300">' + esc(lama.alamat || '') + '</textarea><p class="mt-1 text-[11px] text-ink-4">Ongkir dihitung admin, tagihan dikirim lewat WhatsApp setelahnya.</p></div>' : '') +
        '<div><label class="label" for="co-catatan">Catatan <span class="text-ink-4">(opsional)</span></label><input id="co-catatan" class="field" maxlength="500" placeholder="Contoh: nama usaha untuk aplikasi"></div>' +
        '<div class="hidden" aria-hidden="true"><label>Website<input name="web" id="co-web" tabindex="-1" autocomplete="off"></label></div>' +
      '</div>' +
      '<div class="card p-5"><h2 class="font-medium">Kupon</h2><p class="text-xs text-ink-4">Kupon terikat ke nomor WhatsApp penerimanya. Boleh lebih dari satu.</p>' +
        '<div class="mt-3 flex gap-2"><input id="co-kupon" class="field font-mono uppercase" placeholder="KODE-KUPON" autocomplete="off" maxlength="20"><button type="button" data-pakai class="btn-ghost shrink-0">Pakai</button></div>' +
        '<div data-kupon class="mt-3 flex flex-wrap gap-2"></div><p data-kupon-err class="mt-2 hidden text-xs text-danger" role="alert"></p></div></section>' +
      // ---- langkah 2
      (adaLangganan ? '<section data-l="2" class="card hidden space-y-4 p-5"><h2 class="font-medium">Konfirmasi langganan</h2>' +
        '<p class="text-sm text-ink-2">' + esc(p.nama) + ' memakai biaya langganan untuk server, domain, dan pemeliharaan.</p>' +
        '<dl class="divide-y divide-line rounded-xl border border-line text-sm">' +
          '<div class="flex justify-between gap-3 px-4 py-3"><dt class="text-ink-3">Biaya langganan</dt><dd class="text-right font-mono" data-biaya-langganan></dd></div>' +
          '<div class="flex justify-between gap-3 px-4 py-3"><dt class="text-ink-3">Bulan pertama</dt><dd class="text-ok">Gratis</dd></div>' +
          '<div class="flex justify-between gap-3 px-4 py-3"><dt class="text-ink-3">Tagihan pertama</dt><dd class="text-right">1 bulan setelah proyek selesai</dd></div>' +
          '<div class="flex justify-between gap-3 px-4 py-3"><dt class="text-ink-3">Pengiriman tagihan</dt><dd class="text-right">WhatsApp, 7 hari sebelum jatuh tempo</dd></div></dl>' +
        '<p class="text-xs text-ink-4">Biaya langganan tidak termasuk total hari ini dan tidak mendapat potongan kupon.</p>' +
        '<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3"><input id="co-setuju" type="checkbox" class="mt-0.5 h-4 w-4 accent-white"' + (CO.setuju ? ' checked' : '') + '><span class="text-sm">Saya setuju dengan biaya langganan di atas.</span></label>' +
        '<p data-setuju-err class="hidden text-xs text-danger" role="alert">Centang persetujuan biaya langganan dulu untuk lanjut.</p></section>' : '') +
      // ---- langkah 3
      '<section data-l="3" class="card hidden space-y-4 p-5"><h2 class="font-medium">Metode pembayaran</h2><div class="space-y-2" role="radiogroup">' +
        K.d.metode.map(m => '<label class="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 hover:border-line-3"><input type="radio" name="metode" value="' + esc(m.id) + '" class="h-4 w-4 accent-white"' + (CO.metode === m.id ? ' checked' : '') + '>' +
          '<span class="grid h-9 w-9 place-items-center rounded-lg border border-line-2 text-ink-3">' + icon(m.jenis === 'qris' ? 'image' : 'card', 'w-4 h-4') + '</span><span class="min-w-0 flex-1"><span class="block text-sm">' + esc(m.jenis === 'bank' ? 'Transfer ' + m.nama : m.jenis === 'qris' ? 'QRIS ' + m.nama : m.nama) + '</span>' +
          '<span class="block text-xs text-ink-4">' + esc(m.jenis === 'qris' ? 'Scan dari aplikasi bank / e-wallet' : m.nomor + (m.atas_nama ? ' a.n. ' + m.atas_nama : '')) + '</span></span></label>').join('') + '</div>' +
        '<ul class="space-y-1.5 text-xs text-ink-3"><li>• ' + (hw ? 'Admin menghitung ongkir dulu, lalu tagihan dikirim lewat WhatsApp.' : 'Invoice dikirim otomatis ke WhatsApp. Bayar dalam 24 jam.') + '</li><li>• Kirim bukti transfer ke WhatsApp admin, pembayaran diverifikasi manual.</li><li>• Pekerjaan dimulai setelah pembayaran terverifikasi.</li></ul>' +
        '<p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p></section>' +
      '<div class="flex gap-2"><button type="button" data-kembali class="btn-ghost hidden">Kembali</button><button type="submit" data-lanjut class="btn-primary flex-1">Lanjut</button></div>' +
    '</form>' +
    // ringkasan
    '<aside class="card p-5 lg:sticky lg:top-24" aria-label="Ringkasan pesanan"><h2 class="font-medium">Ringkasan</h2><div data-ringkas class="mt-3 space-y-2 text-sm"></div></aside></div>';

  const f = $('[data-form]', el), q = $('#co-qty');
  const kuponBox = $('[data-kupon]', el), kuponErr = $('[data-kupon-err]', el);
  const dipilih = () => $$('[data-addon]', el).filter(c => c.checked).map(c => c.dataset.addon);
  const qty = () => Math.max(1, Math.min(Number(q.max) || 50, Math.round(Number(q.value) || 1)));

  // ringkasan lokal (instan) — angka server menggantikannya begitu datang
  function ringkas() {
    const n = qty(), ad = K.d.addon.filter(a => dipilih().includes(a.id));
    const lokal = p.harga * n + ad.reduce((a, x) => a + x.harga_mulai * n, 0);
    const h = CO.hasil && CO.hasil.kunci === kunciHitung() ? CO.hasil : null;
    const baris = (k, v, cls) => '<div class="flex justify-between gap-3 ' + (cls || '') + '"><span class="text-ink-3">' + k + '</span><span class="whitespace-nowrap font-mono">' + v + '</span></div>';
    $('[data-ringkas]', el).innerHTML =
      baris(esc(p.nama) + ' × ' + n, rupiah(p.harga * n)) + ad.map(a => baris('+ ' + esc(a.nama) + ' × ' + n, rupiah(a.harga_mulai * n), 'pl-2')).join('') +
      (h && h.diskon ? h.kupon.map(k => baris('Kupon ' + esc(k.kode) + ' <span class="text-ink-4">(' + esc(k.label) + ')</span>', '−' + rupiah(k.potongan), 'text-ok')).join('') : '') +
      '<div class="border-t border-line pt-2">' + baris('<span class="font-medium text-ink">Total hari ini</span>', '<span class="text-base text-ink" data-total>' + rupiah(h ? h.total : lokal) + '</span>') + '</div>' +
      (hw ? '<p class="text-xs text-ink-4">Belum termasuk ongkir.</p>' : '') +
      (adaLangganan ? '<p class="rounded-lg bg-surface px-3 py-2 text-xs text-ink-3">' + icon('repeat', 'mr-1 inline w-3.5 h-3.5') + 'Langganan ' + rupiah(p.harga_langganan * n) + ' ' + LABEL_PER[p.periode_langganan] + ', mulai bulan ke-2.</p>' : '') +
      (!h && CO.kupon.length ? '<p class="text-xs text-ink-4"><span class="spinner mr-1"></span>Menghitung kupon…</p>' : '');
    const bl = $('[data-biaya-langganan]', el); if (bl) bl.textContent = rupiah(p.harga_langganan * n) + ' ' + LABEL_PER[p.periode_langganan];
    kuponBox.innerHTML = CO.kupon.map(k => '<span class="chip border-ok/40 text-ok">' + esc(k) + '<button type="button" data-hapus-kupon="' + esc(k) + '" class="ml-1 text-ink-4 hover:text-ink" aria-label="Hapus kupon ' + esc(k) + '">×</button></span>').join('');
    $$('[data-hapus-kupon]', el).forEach(b => b.onclick = () => { CO.kupon = CO.kupon.filter(x => x !== b.dataset.hapusKupon); hitung(); });
  }
  const kunciHitung = () => JSON.stringify([qty(), dipilih(), CO.kupon, CO.kupon.length ? $('#co-wa').value.replace(/\D/g, '') : '']);
  // hitung di server (debounce), jawaban lama diabaikan
  function hitung(segera) {
    ringkas();
    clearTimeout(CO.t);
    CO.t = setTimeout(async () => {
      const kunci = kunciHitung(), seq = ++CO.seq;
      const res = await api('checkoutHitung', { items: [{ product_id: p.id, qty: qty(), addons: dipilih() }], kupon: CO.kupon, wa: $('#co-wa').value });
      if (seq !== CO.seq) return;
      if (res.success) { CO.hasil = Object.assign(res.data, { kunci }); kuponErr.classList.add('hidden'); }
      else {
        CO.hasil = null;
        if (CO.kupon.length && /kupon|nomor|dikunci/i.test(res.message)) { CO.kupon.pop(); kuponErr.textContent = res.message; kuponErr.classList.remove('hidden'); return hitung(true); }
        toast(res.message, 'error');
      }
      ringkas();
    }, segera ? 0 : 350);
  }
  $$('[data-qty]', el).forEach(b => b.onclick = () => { q.value = qty() + Number(b.dataset.qty); q.value = qty(); hitung(); });
  q.oninput = () => hitung();
  $$('[data-addon]', el).forEach(c => c.onchange = () => hitung());
  $('[data-pakai]', el).onclick = () => {
    const k = $('#co-kupon').value.trim().toUpperCase();
    if (!k) return;
    if (!/^0?8\d{8,12}$|^62\d{8,13}$/.test($('#co-wa').value.replace(/\D/g, ''))) { kuponErr.textContent = 'Isi nomor WhatsApp penerima kupon dulu.'; kuponErr.classList.remove('hidden'); $('#co-wa').focus(); return; }
    if (!CO.kupon.includes(k)) CO.kupon.push(k);
    $('#co-kupon').value = ''; kuponErr.classList.add('hidden'); hitung(true);
  };
  $('#co-kupon').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-pakai]', el).click(); } };
  // Stage 5: tombol "Pakai" di Member Area → katalog.html?kupon=KODE. Kode diisi otomatis; langsung dipasang bila nomor WA sudah terisi.
  const kuponUrl = kuponDariUrl();
  if (kuponUrl && !CO.kupon.includes(kuponUrl)) {
    $('#co-kupon').value = kuponUrl;
    if (/^0?8\d{8,12}$|^62\d{8,13}$/.test($('#co-wa').value.replace(/\D/g, ''))) $('[data-pakai]', el).click();
  }
  $('#co-wa').onchange = () => { simpanIsian(); if (CO.kupon.length) hitung(true); };
  $$('#co-nama,#co-email,#co-pt,#co-alamat', el).forEach(i => i.onchange = simpanIsian);

  // langkah
  function ke(n) {
    CO.langkah = n;
    $$('[data-l]', el).forEach(s => s.classList.toggle('hidden', Number(s.dataset.l) !== n));
    $$('[data-step] li', el).forEach(li => { const on = Number(li.dataset.n) <= n; li.firstChild.className = 'h-1 rounded-full ' + (on ? 'bg-ink' : 'bg-line'); li.lastChild.className = 'mt-2 text-xs ' + (Number(li.dataset.n) === n ? 'font-medium text-ink' : on ? 'text-ink-3' : 'text-ink-4'); });
    $('[data-kembali]', el).classList.toggle('hidden', n === 1);
    $('[data-lanjut]', el).textContent = n === 3 ? (hw ? 'Kirim pesanan' : 'Buat pesanan & kirim invoice') : 'Lanjut';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function cekLangkah1() {
    const salah = [];
    if (!$('#co-nama').value.trim()) salah.push(['#co-nama', 'Nama wajib diisi.']);
    if (!/^0?8\d{8,12}$|^62\d{8,13}$/.test($('#co-wa').value.replace(/\D/g, ''))) salah.push(['#co-wa', 'Nomor WhatsApp tidak valid.']);
    const em = $('#co-email').value.trim(); if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) salah.push(['#co-email', 'Email tidak valid.']);
    if (hw && !$('#co-alamat').value.trim()) salah.push(['#co-alamat', 'Alamat pengiriman wajib diisi.']);
    $$('.field', el).forEach(i => i.classList.remove('border-danger'));
    salah.forEach(([s]) => $(s).classList.add('border-danger'));
    if (salah.length) { toast(salah[0][1], 'error'); $(salah[0][0]).focus(); return false; }
    simpanIsian(); return true;
  }
  $('[data-kembali]', el).onclick = () => ke(CO.langkah === 3 && adaLangganan ? 2 : 1);
  f.onsubmit = async e => {
    e.preventDefault();
    if (CO.langkah === 1) { if (cekLangkah1()) ke(adaLangganan ? 2 : 3); return; }
    if (CO.langkah === 2) {
      CO.setuju = $('#co-setuju').checked;
      // pesan di bawah kotak centang (bukan toast) supaya tidak menutupi kotak yang harus dicentang di layar HP
      $('[data-setuju-err]', el).classList.toggle('hidden', CO.setuju);
      if (!CO.setuju) { $('#co-setuju').focus(); $('#co-setuju').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      ke(3); return;
    }
    const m = $('input[name=metode]:checked', el);
    if (!m) { toast('Pilih metode pembayaran.', 'error'); return; }
    CO.metode = m.value;
    const er = $('[data-err]', el); er.classList.add('hidden');
    const res = await sibuk($('[data-lanjut]', el), 'Membuat pesanan…', () => api('checkout', {
      items: [{ product_id: p.id, qty: qty(), addons: dipilih() }], kupon: CO.kupon, metode_id: CO.metode, setuju_langganan: CO.setuju,
      catatan: $('#co-catatan').value, web: $('#co-web').value,
      pelanggan: { nama: $('#co-nama').value, wa: $('#co-wa').value, email: $('#co-email').value, perusahaan: $('#co-pt').value, alamat: hw ? $('#co-alamat').value : '' }
    }));
    if (!res.success) { er.textContent = res.message; er.classList.remove('hidden'); return; }
    CO.p = null;
    location.href = 'lacak.html?t=' + encodeURIComponent(res.data.token) + '&baru=1';
  };
  const cs = $('#co-setuju', el);
  if (cs) cs.onchange = () => { if (cs.checked) $('[data-setuju-err]', el).classList.add('hidden'); };
  ke(CO.langkah);
  hitung(true);
};
