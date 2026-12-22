/**
 * js/panel-order.js — Halaman Order (Stage 2): daftar order, buat/ubah draft, detail, pembayaran manual.
 *
 * Alur kerja admin:
 *   1. "Order baru" → pilih pelanggan (atau isi pelanggan baru) → pilih produk + add-on → simpan jadi DRAFT.
 *   2. Cek lagi, lalu "Setujui & kirim tagihan" → pelanggan menerima tagihan WA (batas bayar 24 jam).
 *   3. Pelanggan kirim bukti ke WA → admin "Catat pembayaran" → "Terima" / "Tolak".
 *   4. Lunas → "Mulai dikerjakan" → "Tandai selesai" (isi resi bila perangkat keras).
 * Stage 3: kupon bisa dipasang di draft, order dari checkout katalog ditandai "Checkout katalog",
 * detail menampilkan langganan yang lahir dari order + tombol unduh invoice/kwitansi PDF (dibuat di browser).
 * Semua aksi menunggu jawaban server (bukan optimistic) karena menyangkut uang & pesan ke pelanggan.
 * Staf bisa melihat semuanya, tapi tombol aksi hanya muncul untuk admin/owner (server tetap memeriksa).
 */

const STATUS_LABEL = { draft: 'Draft', pending_payment: 'Menunggu bayar', paid: 'Lunas', in_progress: 'Dikerjakan', delivered: 'Selesai', cancelled: 'Dibatalkan' };
const bolehAdmin = () => RANK[peran()] >= RANK.admin;
const chipStatus = s => '<span class="st st-' + esc(s) + '">' + esc(STATUS_LABEL[s] || s) + '</span>';

const Order = {
  // pelanggan untuk pilihan di form order (dimuat sekali, disegarkan saat form dibuka)
  pelanggan: [],
  async muatPelanggan() {
    await swr('pelangganList', 'pelangganList', {}, d => { this.pelanggan = d; }, { fresh: 20000 });
  }
};

/* ================= Halaman daftar ================= */
registerPage('order', {
  judul: 'Order', menu: { label: 'Order', icon: 'cart', urut: 2 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Order</h1><p class="mt-1 text-sm text-ink-3">Susun order, kirim tagihan WhatsApp, catat & verifikasi pembayaran.</p></div>
      <button data-baru class="btn-primary" hidden>${icon('plus', 'w-4 h-4')}<span>Order baru</span></button>
    </div>
    <div data-tabs class="scroll-x mt-6" role="tablist"></div>
    <div class="mt-3 flex gap-2">
      <div class="relative max-w-sm flex-1"><span class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-ink-4">${icon('search', 'w-4 h-4')}</span>
        <input data-cari type="search" class="field h-10 pl-9" placeholder="Cari no. order, nama, WA…" aria-label="Cari order"></div>
      <button data-segar class="btn-ghost h-10 px-3" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button>
    </div>
    <div data-list class="mt-4 space-y-2"></div>
    <div class="mt-4 flex justify-center"><button data-lagi class="btn-ghost btn-sm" hidden>Muat lagi</button></div>`,
  init(el) {
    el._f = { status: '', cari: '', halaman: 1 };
    el._rows = [];
    const tabs = [['', 'Semua'], ['draft', 'Draft'], ['pending_payment', 'Menunggu bayar'], ['paid', 'Lunas'], ['in_progress', 'Dikerjakan'], ['delivered', 'Selesai'], ['cancelled', 'Batal']];
    const renderTabs = hitung => {
      const total = hitung ? Object.values(hitung).reduce((a, b) => a + b, 0) : null;
      $('[data-tabs]', el).innerHTML = tabs.map(([k, l]) => {
        const n = !hitung ? '' : k ? hitung[k] || 0 : total;
        return '<button role="tab" data-s="' + k + '" aria-selected="' + (el._f.status === k) + '" class="chip h-9 shrink-0 px-3 text-xs ' + (el._f.status === k ? 'border-accent/60 text-ink' : 'text-ink-3') + '">' + l + (n !== '' ? ' <span class="font-mono text-ink-4">' + n + '</span>' : '') + '</button>';
      }).join('');
    };
    const baris = o => '<button data-id="' + esc(o.id) + '" class="card flex w-full items-center gap-3 p-4 text-left hover:border-line-2">' +
      '<div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-2"><span class="font-mono text-sm">' + esc(o.kode) + '</span>' + chipStatus(o.status) +
      (o.sumber === 'checkout' ? '<span class="chip text-[10px] text-ink-3">Katalog</span>' : '') +
      (o.kupon && o.kupon.length ? '<span class="chip text-[10px] text-ink-3">' + icon('gift', 'w-3 h-3') + 'Kupon</span>' : '') + '</div>' +
      '<p class="mt-1 truncate text-sm text-ink-2">' + esc(o.pelanggan ? o.pelanggan.nama + (o.pelanggan.perusahaan ? ' · ' + o.pelanggan.perusahaan : '') : '—') + '</p>' +
      '<p class="mt-0.5 text-xs text-ink-4">' + tgl(o.dibuat) + (o.status === 'pending_payment' && o.batas_bayar ? ' · bayar sebelum ' + tgl(o.batas_bayar) : '') + '</p></div>' +
      '<div class="text-right"><p class="font-mono text-sm">' + rupiah(o.total) + '</p></div></button>';
    const render = (d, tambah) => {
      el._hitung = d.hitung; renderTabs(d.hitung);
      el._rows = tambah ? el._rows.concat(d.rows) : d.rows;
      const list = $('[data-list]', el);
      list.innerHTML = el._rows.length ? el._rows.map(baris).join('') :
        '<div class="card p-8 text-center text-sm text-ink-3">' + (el._f.cari || el._f.status ? 'Tidak ada order yang cocok.' : 'Belum ada order.' + (bolehAdmin() ? ' Klik <b class="text-ink">Order baru</b> untuk mulai.' : '')) + '</div>';
      $('[data-lagi]', el).hidden = el._rows.length >= d.total;
    };
    el._muat = async (force, tambah) => {
      if (!tambah) el._f.halaman = 1;
      const f = el._f, kunci = 'order:' + f.status;
      if (!el._rows.length && !tambah) $('[data-list]', el).innerHTML = '<div class="card p-6 text-sm text-ink-4">Memuat…</div>';
      if (!f.cari && f.halaman === 1) {                       // tampilan umum: cache dulu, server belakangan
        return swr(kunci, 'orderList', { status: f.status }, d => render(d), { force, fresh: 15000, onError: r => galat(r) });
      }
      const res = await api('orderList', f);
      if (res.success) render(res.data, tambah); else galat(res);
    };
    const galat = r => {
      $('[data-list]', el).innerHTML = '<div class="card p-6 text-sm"><p class="text-danger">' + esc(r.message) + '</p><button data-ulang class="btn-ghost btn-sm mt-3">Coba lagi</button></div>';
      $('[data-ulang]', el).onclick = () => el._muat(true);
    };
    renderTabs(null);
    $('[data-tabs]', el).onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; el._f.status = b.dataset.s; el._rows = []; renderTabs(el._hitung); el._muat(); };
    let t; $('[data-cari]', el).oninput = e => { clearTimeout(t); t = setTimeout(() => { el._f.cari = e.target.value.trim(); el._muat(); }, 350); };
    $('[data-segar]', el).onclick = () => el._muat(true);
    $('[data-lagi]', el).onclick = () => { el._f.halaman++; el._muat(false, true); };
    $('[data-list]', el).onclick = e => { const b = e.target.closest('[data-id]'); if (b) bukaDetailOrder(b.dataset.id, el); };
    $('[data-baru]', el).onclick = () => formOrder(null, el);
  },
  show(el) { $('[data-baru]', el).hidden = !bolehAdmin(); el._muat(); }
});

/** Segarkan daftar order (dipanggil setelah aksi apa pun pada order). */
function segarkanOrder(halaman) { if (halaman && halaman._muat) halaman._muat(true); }

/* ================= Form order (buat / ubah draft) ================= */
async function formOrder(order, halaman) {
  bukaDialog('<div class="p-6 text-sm text-ink-3">Menyiapkan form…</div>');
  await Promise.all([Katalog.muat(), Order.muatPelanggan()]);
  if (!Katalog.data) { $('#dlg').close(); toast('Katalog gagal dimuat, coba lagi.', 'error'); return; }
  const produk = (Katalog.data.produk || []).slice().sort((a, b) => (b.aktif - a.aktif) || a.nama.localeCompare(b.nama));
  const addon = Katalog.data.addon || [];
  if (!produk.length) { $('#dlg').close(); toast('Tambahkan produk dulu di menu Katalog.', 'warn'); return; }
  // susun item awal dari order yang diubah
  let items = [];
  if (order) {
    order.items.filter(i => !i.addon_id).forEach(i => items.push({ product_id: i.product_id, qty: i.qty, harga: i.harga,
      addons: order.items.filter(a => a.addon_id && a.product_id === i.product_id).map(a => ({ addon_id: a.addon_id, harga: a.harga })) }));
  } else items = [{ product_id: produk.find(p => p.aktif)?.id || produk[0].id, qty: 1, harga: null, addons: [] }];
  const P = id => produk.find(p => p.id === id);
  const addonUntuk = pid => addon.filter(a => !a.product_ids.length || a.product_ids.includes(pid));

  const opsiPelanggan = '<option value="">+ Pelanggan baru</option>' + Order.pelanggan.map(c => '<option value="' + esc(c.id) + '">' + esc(c.nama + ' · ' + c.wa + (c.perusahaan ? ' · ' + c.perusahaan : '')) + '</option>').join('');
  const d = bukaDialog(
    '<form class="flex max-h-[90dvh] flex-col" novalidate>' +
    '<div class="flex items-center justify-between border-b border-line px-6 py-4"><h2 class="text-base font-semibold">' + (order ? 'Ubah draft ' + esc(order.kode) : 'Order baru') + '</h2>' +
    '<button type="button" data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="space-y-5 overflow-y-auto px-6 py-5">' +
      '<fieldset><legend class="label">Pelanggan</legend><select name="cid" class="field">' + opsiPelanggan + '</select>' +
      '<div data-baru class="mt-3 grid gap-3 sm:grid-cols-2">' +
        '<input name="nama" class="field" placeholder="Nama pelanggan *" autocomplete="off">' +
        '<input name="wa" class="field font-mono" inputmode="tel" placeholder="WhatsApp * (0812…)" autocomplete="off">' +
        '<input name="email" type="email" class="field" placeholder="Email (opsional)" autocomplete="off">' +
        '<input name="perusahaan" class="field" placeholder="Usaha / instansi (opsional)" autocomplete="off"></div></fieldset>' +
      '<fieldset><legend class="label">Produk</legend><div data-items class="space-y-3"></div>' +
      '<button type="button" data-tambah-item class="btn-ghost btn-sm mt-3">' + icon('plus', 'w-4 h-4') + 'Tambah produk</button></fieldset>' +
      '<fieldset data-kirim class="hidden rounded-xl border border-line p-4"><legend class="px-1 text-xs font-medium text-ink-3">Pengiriman perangkat keras</legend>' +
        '<div class="grid gap-3 sm:grid-cols-2"><textarea name="alamat" rows="2" class="field h-auto py-2.5 sm:col-span-2" placeholder="Alamat lengkap *"></textarea>' +
        '<input name="kurir" class="field" placeholder="Kurir (JNE, J&T…)"><input name="ongkir" inputmode="numeric" class="field font-mono" placeholder="Ongkir"></div></fieldset>' +
      '<div><label class="label" for="o-kupon">Kode kupon (opsional)</label><input id="o-kupon" name="kupon" class="field font-mono uppercase" placeholder="contoh: UMKM5-AB12C, pisahkan koma bila lebih dari satu" autocomplete="off">' +
        '<p class="mt-1 text-[11px] text-ink-4">Kupon harus milik pelanggan ini. Diskon dihitung server saat disimpan (tidak berlaku untuk biaya langganan).</p></div>' +
      '<div><label class="label" for="o-cat">Catatan internal</label><textarea id="o-cat" name="catatan" rows="2" class="field h-auto py-2.5" placeholder="Hasil diskusi, kebutuhan khusus…"></textarea></div>' +
    '</div>' +
    '<div class="border-t border-line px-6 py-4"><p data-err class="mb-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="flex flex-wrap items-center justify-between gap-3"><p class="text-sm text-ink-3">Total <b data-total class="ml-1 font-mono text-base text-ink">Rp 0</b></p>' +
    '<div class="flex gap-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="btn-primary">Simpan draft</button></div></div>' +
    '<p class="mt-2 text-[11px] text-ink-4">Draft belum dikirim ke pelanggan. Tagihan WhatsApp keluar setelah kamu menekan "Setujui & kirim tagihan".</p></div></form>',
    null, true);
  const f = d.querySelector('form'), boxItems = $('[data-items]', d);
  $$('[data-tutup]', d).forEach(b => b.onclick = () => d.close());
  const angka = v => Number(String(v || '').replace(/\D/g, '')) || 0;
  const fmt = n => n ? Number(n).toLocaleString('id-ID') : '';

  function renderItems() {
    boxItems.innerHTML = items.map((it, i) => {
      const p = P(it.product_id) || produk[0];
      const ads = addonUntuk(p.id);
      return '<div class="rounded-xl border border-line p-3" data-i="' + i + '">' +
        '<div class="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_5rem_9rem_auto]">' +
          '<select data-k="product_id" class="field col-span-2 sm:col-span-1" aria-label="Produk">' + produk.map(x => '<option value="' + esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + esc(x.nama + (x.tipe === 'hardware' ? ' (perangkat)' : '') + (x.aktif ? '' : ' — nonaktif')) + '</option>').join('') + '</select>' +
          '<input data-k="qty" type="number" min="1" max="999" class="field" value="' + it.qty + '" aria-label="Jumlah">' +
          '<input data-k="harga" inputmode="numeric" class="field font-mono" placeholder="' + esc(p.harga != null ? fmt(p.harga) : 'harga') + '" value="' + (it.harga != null ? fmt(it.harga) : '') + '" aria-label="Harga satuan">' +
          '<button type="button" data-hapus class="btn-ghost h-11 px-3 text-danger" aria-label="Hapus produk"' + (items.length < 2 ? ' disabled' : '') + '>' + icon('trash', 'w-4 h-4') + '</button>' +
        '</div>' +
        (p.tipe === 'hardware' ? '<p class="mt-2 text-[11px] text-ink-4">Stok saat ini: ' + (p.stok ?? 0) + '</p>' : '') +
        (p.periode_langganan ? '<p class="mt-2 text-[11px] text-ink-4">Langganan ' + esc(p.periode_langganan) + ' · ' + (p.harga_langganan ? rupiah(p.harga_langganan) + '/periode, ' : '') + 'bulan pertama gratis. Tagihan langganan terbit otomatis setelah order selesai.</p>' : '') +
        (ads.length ? '<div class="mt-3 space-y-2"><p class="text-[11px] text-ink-4">Add-on (jumlah mengikuti produk)</p>' + ads.map(a => {
          const pilih = it.addons.find(x => x.addon_id === a.id);
          return '<label class="flex items-center gap-2 text-sm"><input type="checkbox" data-addon="' + esc(a.id) + '" class="accent-white"' + (pilih ? ' checked' : '') + '>' +
            '<span class="flex-1 truncate">' + esc(a.nama) + '</span><input data-addon-harga="' + esc(a.id) + '" inputmode="numeric" class="field h-9 w-32 font-mono text-xs" placeholder="' + esc(a.harga_mulai != null ? fmt(a.harga_mulai) : 'harga') + '" value="' + (pilih && pilih.harga != null ? fmt(pilih.harga) : '') + '" aria-label="Harga ' + esc(a.nama) + '"></label>';
        }).join('') + '</div>' : '') + '</div>';
    }).join('');
    hitung();
  }
  function hitung() {
    let total = 0, hw = false;
    items.forEach(it => {
      const p = P(it.product_id); if (!p) return;
      if (p.tipe === 'hardware') hw = true;
      total += (it.harga != null ? it.harga : p.harga || 0) * it.qty;
      it.addons.forEach(x => { const a = addon.find(y => y.id === x.addon_id); total += (x.harga != null ? x.harga : (a && a.harga_mulai) || 0) * it.qty; });
    });
    $('[data-kirim]', d).classList.toggle('hidden', !hw);
    if (hw) total += angka(f.elements.ongkir.value);
    $('[data-total]', d).textContent = rupiah(total);
  }
  boxItems.addEventListener('input', e => {
    const box = e.target.closest('[data-i]'); if (!box) return;
    const it = items[+box.dataset.i], k = e.target.dataset.k;
    if (k === 'qty') it.qty = Math.max(1, Math.min(999, +e.target.value || 1));
    if (k === 'harga') { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? fmt(n) : ''; it.harga = n ? +n : null; }
    if (e.target.dataset.addonHarga) {
      const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? fmt(n) : '';
      const x = it.addons.find(y => y.addon_id === e.target.dataset.addonHarga); if (x) x.harga = n ? +n : null;
    }
    hitung();
  });
  boxItems.addEventListener('change', e => {
    const box = e.target.closest('[data-i]'); if (!box) return;
    const it = items[+box.dataset.i];
    if (e.target.dataset.k === 'product_id') { it.product_id = e.target.value; it.harga = null; it.addons = []; renderItems(); }
    if (e.target.dataset.addon) {
      const id = e.target.dataset.addon, inp = box.querySelector('[data-addon-harga="' + id + '"]');
      if (e.target.checked) it.addons.push({ addon_id: id, harga: inp.value ? angka(inp.value) : null });
      else it.addons = it.addons.filter(x => x.addon_id !== id);
      hitung();
    }
  });
  boxItems.addEventListener('click', e => {
    const b = e.target.closest('[data-hapus]'); if (!b) return;
    items.splice(+b.closest('[data-i]').dataset.i, 1); renderItems();
  });
  $('[data-tambah-item]', d).onclick = () => { items.push({ product_id: produk.find(p => p.aktif)?.id || produk[0].id, qty: 1, harga: null, addons: [] }); renderItems(); };
  f.elements.ongkir.addEventListener('input', e => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? fmt(n) : ''; hitung(); });
  const togglePel = () => $('[data-baru]', d).classList.toggle('hidden', !!f.elements.cid.value);
  f.elements.cid.onchange = togglePel;
  if (order) {
    f.elements.cid.value = order.pelanggan ? order.pelanggan.id : '';
    f.elements.alamat.value = order.alamat; f.elements.kurir.value = order.kurir; f.elements.ongkir.value = fmt(order.ongkir); f.elements.catatan.value = order.catatan;
    f.elements.kupon.value = (order.kupon || []).join(', ');
  }
  togglePel(); renderItems();

  f.onsubmit = async e => {
    e.preventDefault();
    const err = $('[data-err]', d); err.classList.add('hidden');
    const cid = f.elements.cid.value;
    const data = {
      pelanggan: cid ? { id: cid } : { nama: f.elements.nama.value, wa: f.elements.wa.value, email: f.elements.email.value, perusahaan: f.elements.perusahaan.value },
      items: items.map(it => ({ product_id: it.product_id, qty: it.qty, harga: it.harga, addons: it.addons.map(a => ({ addon_id: a.addon_id, harga: a.harga })) })),
      alamat_pengiriman: f.elements.alamat.value, kurir: f.elements.kurir.value, ongkir: angka(f.elements.ongkir.value), catatan: f.elements.catatan.value,
      kupon: f.elements.kupon.value.split(/[\s,]+/).map(x => x.trim().toUpperCase()).filter(Boolean)
    };
    if (order) data.id = order.id;
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('orderSimpan', data));
    if (!res.success) { err.textContent = res.message; err.classList.remove('hidden'); return; }
    d.close();
    toast(order ? 'Draft diperbarui.' : 'Draft order ' + res.data.kode + ' dibuat.');
    Store.del(userKey('pelangganList'));
    segarkanOrder(halaman);
    tampilDetailOrder(res.data, halaman);
  };
}

/* ================= Detail order (laci) ================= */
async function bukaDetailOrder(id, halaman) {
  bukaLaci('<div class="p-6 text-sm text-ink-4">Memuat order…</div>');
  const res = await api('orderDetail', { id });
  if (!res.success) { $('#laci').innerHTML = '<div class="p-6"><p class="text-sm text-danger">' + esc(res.message) + '</p><button class="btn-ghost btn-sm mt-3" onclick="this.closest(\'dialog\').close()">Tutup</button></div>'; return; }
  tampilDetailOrder(res.data, halaman);
}

function tampilDetailOrder(o, halaman) {
  const admin = bolehAdmin(), owner = peran() === 'owner';
  const sisa = Math.max(0, o.total - o.dibayar);
  const aksi = [];
  if (admin) {
    if (o.status === 'draft') aksi.push(['ubah', 'Ubah draft', 'btn-ghost'], ['setujui', 'Setujui & kirim tagihan', 'btn-primary']);
    if (o.status === 'pending_payment') aksi.push(['bayar', 'Catat pembayaran', 'btn-primary'], ['ulang', 'Kirim ulang tagihan', 'btn-ghost']);
    if (o.status === 'paid') aksi.push(['proses', 'Mulai dikerjakan', 'btn-primary'], ['selesai', 'Tandai selesai', 'btn-ghost']);
    if (o.status === 'in_progress') aksi.push(['selesai', 'Tandai selesai', 'btn-primary']);
    if (['draft', 'pending_payment'].includes(o.status) || (owner && ['paid', 'in_progress'].includes(o.status))) aksi.push(['batal', 'Batalkan', 'btn-danger']);
  }
  const p = o.pelanggan || {};
  const html =
    '<div class="flex h-full flex-col">' +
    '<div class="flex items-start justify-between gap-3 border-b border-line px-5 py-4"><div><p class="font-mono text-lg">' + esc(o.kode) + '</p><div class="mt-1 flex flex-wrap items-center gap-2">' + chipStatus(o.status) + (o.sumber === 'checkout' ? '<span class="chip text-[10px] text-ink-3">Checkout katalog</span>' : '') + '<span class="text-xs text-ink-4">' + tgl(o.dibuat) + '</span></div>' +
      (o.no_invoice || o.no_kwitansi ? '<p class="mt-1 font-mono text-[11px] text-ink-4">' + esc([o.no_invoice, o.no_kwitansi].filter(Boolean).join(' · ')) + '</p>' : '') + '</div>' +
    '<button data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="flex-1 space-y-5 overflow-y-auto px-5 py-5">' +
      (o.status === 'pending_payment' ? '<div class="rounded-xl border border-warn/30 bg-warn-bg px-4 py-3 text-sm text-warn">' + icon('clock', 'mr-1 inline w-4 h-4') + 'Bayar sebelum <b>' + tgl(o.batas_bayar) + '</b>. Lewat dari itu order batal otomatis (kecuali bukti sudah dicatat).</div>' : '') +
      (o.status === 'cancelled' && o.alasan_batal ? '<div class="rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">Dibatalkan: ' + esc(o.alasan_batal) + '</div>' : '') +
      '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Pelanggan</h3><p class="mt-2 font-medium">' + esc(p.nama || '—') + '</p>' +
        (p.perusahaan ? '<p class="text-sm text-ink-3">' + esc(p.perusahaan) + '</p>' : '') +
        '<div class="mt-2 flex flex-wrap gap-2">' + (p.wa ? '<a class="btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/' + wa62(p.wa) + '">' + icon('chat', 'w-4 h-4') + esc(p.wa) + '</a>' : '') +
        (p.email ? '<a class="btn-ghost btn-sm" href="mailto:' + esc(p.email) + '">' + icon('mail', 'w-4 h-4') + 'Email</a>' : '') + '</div></section>' +
      '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Rincian</h3><div class="mt-2 divide-y divide-line/60 rounded-xl border border-line">' +
        o.items.map(i => '<div class="flex items-start justify-between gap-3 px-3 py-2.5 text-sm"><div class="min-w-0"><p class="' + (i.addon_id ? 'pl-3 text-ink-2' : '') + '">' + (i.addon_id ? '+ ' : '') + esc(i.nama) + '</p>' +
          '<p class="text-xs text-ink-4">' + i.qty + ' × ' + rupiah(i.harga) + (i.periode ? ' · langganan ' + esc(i.periode) : '') + '</p></div><p class="whitespace-nowrap font-mono">' + rupiah(i.qty * i.harga) + '</p></div>').join('') +
        (o.diskon ? '<div class="flex justify-between px-3 py-2.5 text-sm"><span class="text-ink-3">Diskon kupon' + (o.kupon.length ? ' <span class="font-mono text-[11px]">' + esc(o.kupon.join(', ')) + '</span>' : '') + '</span><span class="font-mono text-ok">−' + rupiah(o.diskon) + '</span></div>' : '') +
        (o.ongkir ? '<div class="flex justify-between px-3 py-2.5 text-sm"><span class="text-ink-3">Ongkir' + (o.kurir ? ' (' + esc(o.kurir) + ')' : '') + '</span><span class="font-mono">' + rupiah(o.ongkir) + '</span></div>' : '') +
        '<div class="flex justify-between px-3 py-3 font-medium"><span>Total</span><span class="font-mono">' + rupiah(o.total) + '</span></div>' +
        (o.dibayar ? '<div class="flex justify-between px-3 py-2.5 text-sm"><span class="text-ink-3">Sudah dibayar</span><span class="font-mono text-ok">' + rupiah(o.dibayar) + '</span></div>' : '') +
        (o.status === 'pending_payment' && o.dibayar ? '<div class="flex justify-between px-3 py-2.5 text-sm"><span class="text-ink-3">Sisa</span><span class="font-mono text-warn">' + rupiah(sisa) + '</span></div>' : '') +
      '</div>' + (o.alamat ? '<p class="mt-2 text-xs text-ink-3">' + icon('truck', 'mr-1 inline w-3.5 h-3.5') + esc(o.alamat) + (o.resi ? ' · resi <span class="font-mono">' + esc(o.resi) + '</span>' : '') + '</p>' : '') + '</section>' +
      (o.pembayaran.length ? '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Pembayaran</h3><div class="mt-2 space-y-2">' + o.pembayaran.map(b =>
        '<div class="rounded-xl border border-line p-3 text-sm" data-pay="' + esc(b.id) + '"><div class="flex items-center justify-between gap-2"><span class="font-mono">' + rupiah(b.jumlah) + '</span>' +
        '<span class="chip ' + (b.status === 'diterima' ? 'border-ok/40 text-ok' : b.status === 'ditolak' ? 'border-danger/40 text-danger' : 'border-warn/40 text-warn') + '">' + esc(b.status) + '</span></div>' +
        '<p class="mt-1 text-xs text-ink-4">' + esc(b.metode) + ' · ' + tgl(b.dibuat) + (b.catatan ? ' · ' + esc(b.catatan) : '') + '</p>' +
        (b.bukti_url ? '<a href="' + esc(b.bukti_url) + '" target="_blank" rel="noopener" class="mt-1 inline-flex items-center gap-1 text-xs text-accent">' + icon('ext', 'w-3.5 h-3.5') + 'Lihat bukti</a>' : '') +
        (admin && b.status === 'menunggu' && o.status === 'pending_payment' ? '<div class="mt-3 flex gap-2"><button data-a="terima" class="btn-primary btn-sm">' + icon('check', 'w-4 h-4') + 'Terima</button><button data-a="tolak" class="btn-danger btn-sm">Tolak</button></div>' : '') +
        '</div>').join('') + '</div></section>' : '') +
      (o.status !== 'draft' ? '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Link lacak pelanggan</h3><div class="mt-2 space-y-2 text-sm">' +
        (o.link ? '<div class="flex gap-2"><input readonly class="field h-9 font-mono text-xs" value="' + esc(o.link) + '" aria-label="Link lacak"><button data-salin="' + esc(o.link) + '" class="btn-ghost btn-sm shrink-0">' + icon('copy', 'w-4 h-4') + '</button></div>'
          : '<p class="text-xs text-warn">Alamat website belum terisi (terisi otomatis setelah panel dibuka dari GitHub Pages, atau isi di menu WhatsApp → Konfigurasi).</p>') +
        '<p class="text-xs text-ink-4">Kode lacak: <span class="font-mono text-ink-2">' + esc(o.kodeLacak) + '</span> (dipakai bersama no. order di halaman lacak)</p></div></section>' : '') +
      (o.langganan && o.langganan.length ? '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Langganan dari order ini</h3><div class="mt-2 space-y-2">' + o.langganan.map(x =>
        '<div class="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-sm"><div class="min-w-0"><p class="truncate">' + esc(x.nama) + '</p><p class="text-xs text-ink-4">' + rupiah(x.harga) + ' / ' + esc(x.periode) +
        (x.tagihan_berikut && x.status === 'aktif' ? ' · tagihan berikut ' + esc(x.tagihan_berikut) : x.status === 'menunggu' ? ' · aktif setelah order selesai' : '') + '</p></div>' +
        '<span class="chip text-[11px] ' + (x.status === 'aktif' ? 'border-ok/40 text-ok' : x.status === 'berhenti' ? 'text-ink-4' : 'border-warn/40 text-warn') + '">' + esc(x.status) + '</span></div>').join('') +
        '<a href="#/langganan" class="inline-flex items-center gap-1 text-xs text-accent">' + icon('repeat', 'w-3.5 h-3.5') + 'Kelola di menu Langganan</a></div></section>' : '') +
      (o.dokumen && o.no_invoice ? '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Dokumen</h3><div class="mt-2 flex flex-wrap gap-2">' +
        '<button data-pdf="invoice" class="btn-ghost btn-sm">' + icon('file', 'w-4 h-4') + 'Invoice PDF</button>' +
        (o.dokumen.kwitansi ? '<button data-pdf="kwitansi" class="btn-ghost btn-sm">' + icon('file', 'w-4 h-4') + 'Kwitansi PDF</button>' : '') + '</div></section>' : '') +
      (o.catatan ? '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Catatan internal</h3><p class="mt-2 whitespace-pre-wrap text-sm text-ink-2">' + esc(o.catatan) + '</p></section>' : '') +
      '<p class="text-[11px] text-ink-4">Dibuat oleh ' + esc(o.dibuat_oleh || '—') + (o.disetujui_oleh ? ' · disetujui ' + esc(o.disetujui_oleh) : '') + '</p>' +
    '</div>' +
    (aksi.length ? '<div class="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4 pb-safe">' + aksi.map(([k, l, c]) => '<button data-aksi="' + k + '" class="' + c + ' btn-sm">' + esc(l) + '</button>').join('') + '</div>' : '') +
    '</div>';
  const L = $('#laci');
  if (!L.open) bukaLaci(html); else L.innerHTML = html;
  const perbarui = res => {
    if (!res.success) { toast(res.message, 'error'); return false; }
    toast(res.message || 'Tersimpan.');
    tampilDetailOrder(res.data, halaman); segarkanOrder(halaman); return true;
  };
  $$('[data-tutup]', L).forEach(b => b.onclick = () => L.close());
  $$('[data-salin]', L).forEach(b => b.onclick = () => salin(b.dataset.salin));
  if (o.dokumen && typeof pasangTombolPdf === 'function') pasangTombolPdf(L, o.dokumen);
  $$('[data-pay] [data-a]', L).forEach(b => b.onclick = async () => {
    const pid = b.closest('[data-pay]').dataset.pay;
    if (b.dataset.a === 'terima') {
      if (!await konfirmasi('Terima pembayaran ini?', 'Pastikan dana sudah masuk ke rekening. Pelanggan akan menerima konfirmasi lunas bila totalnya cukup.', 'Terima')) return;
      perbarui(await sibuk(b, '…', () => api('bayarVerifikasi', { payment_id: pid, terima: true })));
    } else {
      const alasan = await mintaTeks('Tolak bukti pembayaran', 'Alasan (dikirim ke pelanggan)', 'contoh: Nominal di bukti tidak sesuai');
      if (alasan) perbarui(await api('bayarVerifikasi', { payment_id: pid, terima: false, alasan }));
    }
  });
  $$('[data-aksi]', L).forEach(b => b.onclick = async () => {
    const k = b.dataset.aksi;
    if (k === 'ubah') return formOrder(o, halaman);
    if (k === 'setujui') {
      if (!await konfirmasi('Setujui & kirim tagihan?', 'Pelanggan menerima tagihan ' + rupiah(o.total) + ' lewat WhatsApp/email dengan batas bayar 24 jam. Order tidak bisa diubah lagi setelah ini.', 'Setujui & kirim')) return;
      return perbarui(await sibuk(b, 'Mengirim…', () => api('orderSetujui', { id: o.id })));
    }
    if (k === 'ulang') { const r = await sibuk(b, '…', () => api('orderKirimUlang', { id: o.id })); toast(r.message, r.success ? 'ok' : 'error'); return; }
    if (k === 'bayar') return formBayar(o, halaman);
    if (k === 'proses') return perbarui(await sibuk(b, '…', () => api('orderStatus', { id: o.id, status: 'in_progress' })));
    if (k === 'selesai') {
      const adaHw = o.items.some(i => i.tipe === 'hardware');
      const resi = adaHw ? await mintaTeks('Tandai selesai', 'No. resi pengiriman (boleh kosong)', 'contoh: JNE123456789', true) : '';
      if (resi === null) return;
      if (!adaHw && !await konfirmasi('Tandai order selesai?', 'Pelanggan menerima pesan bahwa order sudah selesai.', 'Selesai')) return;
      return perbarui(await api('orderStatus', { id: o.id, status: 'delivered', no_resi: resi }));
    }
    if (k === 'batal') {
      const alasan = await mintaTeks('Batalkan order ' + o.kode, 'Alasan pembatalan' + (o.status === 'draft' ? '' : ' (dikirim ke pelanggan)'), 'contoh: Pelanggan menunda proyek');
      if (alasan) perbarui(await api('orderStatus', { id: o.id, status: 'cancelled', alasan }));
    }
  });
}

/** Dialog satu isian teks. kosongBoleh = boleh kirim kosong (hasil ''), Batal = null. */
function mintaTeks(judul, label, ph, kosongBoleh) {
  return new Promise(res => {
    let hasil = null;
    const d = bukaDialog('<form class="p-6" novalidate><h2 class="text-base font-semibold">' + esc(judul) + '</h2>' +
      '<label class="label mt-4" for="mt-isi">' + esc(label) + '</label><input id="mt-isi" class="field" placeholder="' + esc(ph || '') + '" autocomplete="off">' +
      '<p data-err class="mt-2 hidden text-xs text-danger">Wajib diisi.</p>' +
      '<div class="mt-6 flex justify-end gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Lanjut</button></div></form>');
    const f = d.querySelector('form'), inp = $('#mt-isi', d);
    setTimeout(() => inp.focus(), 50);
    $('[data-batal]', d).onclick = () => d.close();
    f.onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v && !kosongBoleh) { $('[data-err]', d).classList.remove('hidden'); return; } hasil = v; d.close(); };
    d.addEventListener('close', () => res(hasil), { once: true });
  });
}

/** Form catat pembayaran dari bukti yang dikirim pelanggan ke WA. */
async function formBayar(o, halaman) {
  await Katalog.muat();
  const metode = ((Katalog.data && Katalog.data.metode) || []).filter(m => m.aktif);
  const sisa = Math.max(0, o.total - o.dibayar);
  const d = bukaDialog('<form class="p-6" novalidate><h2 class="text-base font-semibold">Catat pembayaran ' + esc(o.kode) + '</h2>' +
    '<p class="mt-1 text-xs text-ink-3">Sisa tagihan ' + rupiah(sisa) + '. Unggah atau tempel link bukti transfer dari WhatsApp pelanggan.</p>' +
    '<div class="mt-4 grid gap-4">' +
      '<div><label class="label" for="b-met">Metode</label><select id="b-met" name="metode" class="field">' + metode.map(m => '<option>' + esc(m.nama) + '</option>').join('') + '<option>Tunai</option><option>Lainnya</option></select></div>' +
      '<div><label class="label" for="b-jml">Jumlah diterima</label><input id="b-jml" name="jumlah" inputmode="numeric" class="field font-mono" value="' + (sisa ? sisa.toLocaleString('id-ID') : '') + '"></div>' +
      htmlField('bukti_url', 'image', 'Bukti transfer (opsional)', { tujuan: 'bukti' }) +
      '<div><label class="label" for="b-cat">Catatan</label><input id="b-cat" name="catatan" class="field" placeholder="contoh: DP 50%"></div>' +
      '<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="langsung" class="h-4 w-4 accent-white" checked>Dana sudah saya cek masuk, langsung terima</label>' +
    '</div><p data-err class="mt-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="mt-6 flex justify-end gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>');
  const f = d.querySelector('form');
  pasangUnggah(d);
  $('[data-batal]', d).onclick = () => d.close();
  f.elements.jumlah.oninput = e => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? Number(n).toLocaleString('id-ID') : ''; };
  f.onsubmit = async e => {
    e.preventDefault();
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('bayarCatat', {
      order_id: o.id, metode: f.elements.metode.value, jumlah: f.elements.jumlah.value, bukti_url: f.elements.bukti_url.value,
      catatan: f.elements.catatan.value, langsungTerima: f.elements.langsung.checked }));
    if (!res.success) { const er = $('[data-err]', d); er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close();
    toast(res.message || 'Pembayaran dicatat.');
    tampilDetailOrder(res.data, halaman); segarkanOrder(halaman);
  };
}
