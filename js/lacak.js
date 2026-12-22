/**
 * js/lacak.js — Halaman lacak order untuk pelanggan (publik, tanpa login).
 *
 * Dua cara masuk:
 *   1. Link dari WhatsApp: lacak.html?t=TOKEN (token acak 24 karakter, tidak bisa ditebak).
 *   2. Ketik no. order + kode lacak 6 huruf (dikunci 15 menit setelah 5x salah, mencegah tebak-tebakan).
 * Server hanya mengirim yang perlu dilihat pelanggan: tanpa nomor WA, email, atau catatan internal.
 *
 * Stage 3 menambah:
 *   ?baru=1     → spanduk "pesanan berhasil dibuat" setelah checkout di katalog
 *   ?tg=TOKEN   → halaman tagihan langganan (dari WA tagihan bulanan)
 *   ?kw=NO.KODE → cek keaslian kwitansi (dari QR di PDF kwitansi)
 *   tombol unduh invoice & kwitansi PDF (js/dokumen.js)
 */
const LANGKAH = [['pending_payment', 'Tagihan terbit'], ['paid', 'Lunas'], ['in_progress', 'Dikerjakan'], ['delivered', 'Selesai']];
const app = () => $('#l-app');

function formLacak(pesan) {
  app().innerHTML = '<div class="card p-6"><h1 class="text-xl font-semibold">Lacak order</h1><p class="mt-1 text-sm text-ink-3">Masukkan nomor order dan kode lacak dari pesan WhatsApp kami.</p>' +
    '<form class="mt-5 space-y-4" novalidate><div><label class="label" for="l-kode">Nomor order</label><input id="l-kode" class="field font-mono uppercase" placeholder="ATS-261221-001" autocomplete="off" required></div>' +
    '<div><label class="label" for="l-kl">Kode lacak</label><input id="l-kl" class="field font-mono uppercase tracking-[.3em]" maxlength="6" placeholder="6 karakter" autocomplete="off" required></div>' +
    '<p data-err class="' + (pesan ? '' : 'hidden ') + 'rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert">' + esc(pesan || '') + '</p>' +
    '<button class="btn-primary w-full">Lacak</button></form></div>';
  const f = $('form', app());
  f.onsubmit = async e => {
    e.preventDefault();
    const res = await sibuk($('button', f), 'Mencari…', () => api('lacak', { kode: $('#l-kode').value.trim(), kl: $('#l-kl').value.trim() }));
    if (!res.success) { const er = $('[data-err]', f); er.textContent = res.message; er.classList.remove('hidden'); return; }
    tampil(res.data);
  };
}

function sisaWaktu(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return 'lewat batas';
  const j = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60000);
  return (j ? j + ' jam ' : '') + m + ' menit lagi';
}

function tampil(o) {
  document.title = o.kode + ' · ' + o.brand;
  if (o.logo_url) $('#l-logo').innerHTML = '<img src="' + esc(o.logo_url) + '" alt="' + esc(o.brand) + '" class="h-9 w-9 rounded-full object-contain">';
  const idx = LANGKAH.findIndex(l => l[0] === o.status);
  const batal = o.status === 'cancelled';
  const sisa = Math.max(0, o.total - o.dibayar);
  const waTeks = encodeURIComponent('Halo, saya sudah membayar order ' + o.kode + ' sebesar ' + rupiah(sisa || o.total) + '. Berikut bukti transfernya:');
  const baru = new URLSearchParams(location.search).get('baru') === '1';
  const dok = o.dokumen;
  app().innerHTML =
    (baru && !batal ? '<div class="mb-6 rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm"><p class="font-medium text-ok">' + icon('check', 'mr-1 inline w-4 h-4') + 'Pesanan berhasil dibuat</p><p class="mt-1 text-ink-2">' +
      (o.status === 'draft' ? 'Admin sedang menghitung ongkir. Tagihan akan dikirim lewat WhatsApp.' : 'Invoice juga sudah dikirim ke WhatsApp kamu. Simpan halaman ini untuk memantau pesanan.') + '</p></div>' : '') +
    '<p class="text-xs uppercase tracking-[.2em] text-ink-4">Order</p><h1 class="mt-1 font-mono text-2xl">' + esc(o.kode) + '</h1>' +
    '<p class="mt-1 text-sm text-ink-3">Halo ' + esc(o.nama || 'Kak') + ', berikut status pesanan kamu.</p>' +
    (o.status === 'draft' ? '<div class="card mt-6 p-5 text-sm text-ink-2">' + icon('clock', 'mr-1 inline w-4 h-4') + 'Pesanan diterima. Admin akan menghitung ongkir lalu mengirim tagihan lewat WhatsApp.</div>' :
     batal ? '<div class="mt-6 rounded-xl border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">Order ini dibatalkan' + (o.alasan_batal ? ': ' + esc(o.alasan_batal) : '') + '. Hubungi kami bila ingin memesan ulang.</div>' :
      '<ol class="mt-6 grid grid-cols-4 gap-2" aria-label="Status order">' + LANGKAH.map(([k, l], i) =>
        '<li class="text-center"><div class="h-1.5 rounded-full ' + (i <= idx ? 'bg-ok' : 'bg-line') + '"></div><p class="mt-2 text-[11px] ' + (i === idx ? 'font-medium text-ink' : i < idx ? 'text-ink-3' : 'text-ink-4') + '">' + l + '</p></li>').join('') + '</ol>') +
    (o.status === 'pending_payment' ? '<div class="card mt-6 border-warn/30 p-5">' +
      '<p class="text-sm text-ink-3">' + (o.menungguVerifikasi ? 'Bukti pembayaran sudah kami terima dan sedang diverifikasi.' : 'Selesaikan pembayaran sebelum') + '</p>' +
      (o.menungguVerifikasi ? '' : '<p class="mt-1 text-lg font-semibold">' + tgl(o.batas_bayar) + '</p><p class="text-xs text-warn">' + sisaWaktu(o.batas_bayar) + '</p>') +
      '<p class="mt-4 text-sm text-ink-3">' + (o.dibayar ? 'Sisa tagihan' : 'Total tagihan') + '</p><p class="font-mono text-2xl">' + rupiah(sisa) + '</p>' +
      kartuMetode(o.metode, sisa) +
      (o.wa_admin ? '<a class="btn-primary mt-5 w-full" target="_blank" rel="noopener" href="https://wa.me/' + esc(o.wa_admin) + '?text=' + waTeks + '">' + icon('chat', 'w-4 h-4') + 'Kirim bukti bayar via WhatsApp</a>' : '') +
      (!o.menungguVerifikasi ? '<a class="btn-ghost mt-2 w-full" href="member.html#/pesanan">' + icon('upload', 'w-4 h-4') + 'Atau unggah bukti di Member Area</a>' : '') +
      '</div>' : '') +
    (o.status === 'delivered' && o.resi ? '<div class="card mt-6 p-5"><p class="text-sm text-ink-3">' + icon('truck', 'mr-1 inline w-4 h-4') + 'Dikirim' + (o.kurir ? ' via ' + esc(o.kurir) : '') + '</p><p class="mt-1 font-mono text-lg">' + esc(o.resi) + '</p><button data-salin="' + esc(o.resi) + '" class="btn-ghost btn-sm mt-3">' + icon('copy', 'w-4 h-4') + 'Salin resi</button></div>' : '') +
    '<div class="card mt-6 overflow-hidden"><div class="divide-y divide-line/60">' +
      o.items.map(i => '<div class="flex items-start justify-between gap-3 px-4 py-3 text-sm"><div><p class="' + (i.tipe === 'addon' ? 'pl-3 text-ink-2' : '') + '">' + (i.tipe === 'addon' ? '+ ' : '') + esc(i.nama) + '</p><p class="text-xs text-ink-4">' + i.qty + ' × ' + rupiah(i.harga) + (i.periode ? ' · langganan ' + esc(i.periode) + ', bulan pertama gratis' : '') + '</p></div><p class="whitespace-nowrap font-mono">' + rupiah(i.qty * i.harga) + '</p></div>').join('') +
      (o.diskon ? '<div class="flex justify-between px-4 py-3 text-sm"><span class="text-ink-3">Potongan kupon' + (dok && dok.kupon.length ? ' <span class="font-mono text-xs">' + esc(dok.kupon.join(', ')) + '</span>' : '') + '</span><span class="font-mono">−' + rupiah(o.diskon) + '</span></div>' : '') +
      (o.ongkir ? '<div class="flex justify-between px-4 py-3 text-sm"><span class="text-ink-3">Ongkir</span><span class="font-mono">' + rupiah(o.ongkir) + '</span></div>' : '') +
      '<div class="flex justify-between px-4 py-3 font-medium"><span>Total</span><span class="font-mono">' + rupiah(o.total) + '</span></div>' +
      (o.dibayar ? '<div class="flex justify-between px-4 py-3 text-sm"><span class="text-ink-3">Sudah dibayar</span><span class="font-mono text-ok">' + rupiah(o.dibayar) + '</span></div>' : '') +
    '</div></div>' +
    (dok && dok.langganan.length ? '<p class="mt-3 text-xs text-ink-3">' + icon('repeat', 'mr-1 inline w-3.5 h-3.5') + 'Langganan: ' + dok.langganan.map(l => esc(l.nama) + ' ' + rupiah(l.harga) + ' ' + esc(l.label)).join(', ') + '. Bulan pertama gratis, tagihan mulai bulan ke-2.</p>' : '') +
    (dok && (dok.no_invoice || dok.kwitansi) ? '<div class="mt-4 grid gap-2 sm:grid-cols-2">' +
      (dok.no_invoice ? '<button data-pdf="invoice" class="btn-ghost">' + icon('file', 'w-4 h-4') + 'Unduh invoice</button>' : '') +
      (dok.kwitansi ? '<button data-pdf="kwitansi" class="btn-ghost">' + icon('download', 'w-4 h-4') + 'Unduh kwitansi</button>' : '') + '</div>' : '') +
    '<p class="mt-4 text-xs text-ink-4">' + (dok && dok.no_invoice ? esc(dok.no_invoice) + ' · ' : '') + 'Dibuat ' + tgl(o.dibuat) + (o.paid_at ? ' · lunas ' + tgl(o.paid_at) : '') + (o.selesai_at ? ' · selesai ' + tgl(o.selesai_at) : '') + '</p>' +
    (o.wa_admin && o.status !== 'pending_payment' ? '<a class="btn-ghost mt-6 w-full" target="_blank" rel="noopener" href="https://wa.me/' + esc(o.wa_admin) + '?text=' + encodeURIComponent('Halo, saya mau tanya order ' + o.kode) + '">' + icon('chat', 'w-4 h-4') + 'Tanya admin</a>' : '');
  $$('[data-salin]', app()).forEach(b => b.onclick = () => salin(b.dataset.salin));
  if (dok) pasangTombolPdf(app(), dok);
}

function kartuMetode(metode, nominal) {
  return metode.length ? '<div class="mt-5 space-y-3">' + metode.map(m => m.jenis === 'qris'
    ? '<div class="rounded-xl border border-line p-4 text-center"><p class="text-sm font-medium">' + esc(m.nama) + '</p>' + (m.qris_image_url ? '<img src="' + esc(m.qris_image_url) + '" alt="Kode QRIS ' + esc(m.nama) + '" class="mx-auto mt-3 w-full max-w-[16rem] rounded-lg bg-white p-2" loading="lazy">' : '') + '<p class="mt-2 text-xs text-ink-4">Scan, masukkan nominal ' + rupiah(nominal) + '</p></div>'
    : '<div class="flex items-center justify-between gap-3 rounded-xl border border-line p-4"><div class="min-w-0"><p class="text-xs text-ink-4">' + esc(m.jenis === 'bank' ? 'Transfer ' + m.nama : m.nama) + '</p><p class="font-mono text-base">' + esc(m.nomor) + '</p>' + (m.atas_nama ? '<p class="text-xs text-ink-3">a.n. ' + esc(m.atas_nama) + '</p>' : '') + '</div>' +
      '<button data-salin="' + esc(m.nomor.replace(/\D/g, '')) + '" class="btn-ghost btn-sm shrink-0">' + icon('copy', 'w-4 h-4') + 'Salin</button></div>').join('') + '</div>' : '';
}

/* ---------- Tagihan langganan (?tg=) ---------- */
function tampilTagihan(t) {
  document.title = 'Tagihan langganan · ' + t.brand;
  if (t.logo_url) $('#l-logo').innerHTML = '<img src="' + esc(t.logo_url) + '" alt="' + esc(t.brand) + '" class="h-9 w-9 rounded-full object-contain">';
  const belum = t.status === 'Belum Bayar' || t.status === 'Terlambat';
  const totalSemua = t.jumlah + t.lain.reduce((a, x) => a + x.jumlah, 0);
  const waTeks = encodeURIComponent('Halo, saya sudah membayar tagihan ' + t.nama + (t.lain.length ? ' dan ' + t.lain.length + ' tagihan lain' : '') + '. Berikut bukti transfernya:');
  const warna = { Lunas: 'text-ok border-ok/40', Terlambat: 'text-danger border-danger/40', 'Menunggu Verifikasi': 'text-warn border-warn/40' }[t.status] || 'text-ink-2 border-line-2';
  app().innerHTML = '<p class="text-xs uppercase tracking-[.2em] text-ink-4">Tagihan langganan</p><h1 class="mt-1 text-xl font-semibold">' + esc(t.nama) + '</h1>' +
    '<p class="mt-1 text-sm text-ink-3">Untuk ' + esc(t.pelanggan.nama) + (t.pelanggan.perusahaan ? ' · ' + esc(t.pelanggan.perusahaan) : '') + '</p>' +
    '<div class="card mt-6 p-5"><div class="flex items-start justify-between gap-3"><div><p class="text-sm text-ink-3">Jumlah</p><p class="font-mono text-2xl">' + rupiah(t.jumlah) + '</p></div><span class="chip ' + warna + '">' + esc(t.status) + '</span></div>' +
    '<p class="mt-3 text-sm text-ink-3">' + (t.status === 'Lunas' ? 'Lunas ' + tgl(t.lunas_at) : 'Jatuh tempo ' + tgl(t.jatuh_tempo, false)) + '</p>' +
    (t.menungguVerifikasi ? '<p class="mt-3 text-sm text-warn">Bukti pembayaran sudah kami terima dan sedang diverifikasi.</p>' : '') +
    (belum && t.lain.length ? '<div class="mt-5 rounded-xl border border-line p-4 text-sm"><p class="font-medium">Tagihan lain yang belum dibayar</p>' +
      t.lain.map(x => '<a href="?tg=' + esc(x.token) + '" class="mt-2 flex justify-between gap-3 text-ink-2 hover:text-ink"><span>' + esc(x.nama) + (x.status === 'Terlambat' ? ' <span class="text-danger">(terlambat)</span>' : '') + '</span><span class="whitespace-nowrap font-mono">' + rupiah(x.jumlah) + '</span></a>').join('') +
      '<p class="mt-3 border-t border-line pt-3 text-ink-3">Boleh dibayar sekaligus dengan 1 transfer: <span class="font-mono text-ink">' + rupiah(totalSemua) + '</span></p></div>' : '') +
    (belum ? kartuMetode(t.metode, t.jumlah) + (t.wa_admin ? '<a class="btn-primary mt-5 w-full" target="_blank" rel="noopener" href="https://wa.me/' + esc(t.wa_admin) + '?text=' + waTeks + '">' + icon('chat', 'w-4 h-4') + 'Kirim bukti bayar via WhatsApp</a>' : '') + '<a class="btn-ghost mt-2 w-full" href="member.html#/tagihan">' + icon('upload', 'w-4 h-4') + 'Atau unggah bukti di Member Area</a>' : '') + '</div>' +
    '<div class="mt-4 grid gap-2 sm:grid-cols-2"><button data-pdf="invoice" class="btn-ghost">' + icon('file', 'w-4 h-4') + 'Unduh invoice</button>' +
    (t.dokumen.kwitansi ? '<button data-pdf="kwitansi" class="btn-ghost">' + icon('download', 'w-4 h-4') + 'Unduh kwitansi</button>' : '') + '</div>' +
    '<p class="mt-4 text-xs text-ink-4">' + esc(t.dokumen.no_invoice) + ' · biaya langganan tidak mendapat potongan kupon.</p>';
  $$('[data-salin]', app()).forEach(b => b.onclick = () => salin(b.dataset.salin));
  pasangTombolPdf(app(), t.dokumen);
}

/* ---------- Cek keaslian kwitansi (?kw=) ---------- */
async function cekKwitansi(kode) {
  document.title = 'Cek keaslian kwitansi';
  app().innerHTML = '<div class="card p-6 text-sm text-ink-4"><span class="spinner mr-2"></span>Memeriksa kwitansi…</div>';
  const res = await api('kwitansiCek', { kode });
  const d = res.data || {};
  app().innerHTML = '<p class="text-xs uppercase tracking-[.2em] text-ink-4">Cek keaslian kwitansi</p>' + (res.success && d.valid
    ? '<div class="card mt-4 border-ok/40 p-6"><p class="flex items-center gap-2 text-lg font-semibold text-ok">' + icon('check', 'w-5 h-5') + 'Kwitansi asli</p>' +
      '<dl class="mt-4 space-y-2 text-sm">' + [['Nomor', d.nomor], ['Diterima dari', d.nama], ['Jumlah', rupiah(d.jumlah)], ['Tanggal', tgl(d.tanggal, false)], ['Untuk', d.untuk]].map(([k, v]) =>
        '<div class="flex justify-between gap-4"><dt class="text-ink-4">' + k + '</dt><dd class="text-right">' + esc(v) + '</dd></div>').join('') + '</dl></div>'
    : '<div class="card mt-4 border-danger/40 p-6"><p class="flex items-center gap-2 text-lg font-semibold text-danger">' + icon('alert', 'w-5 h-5') + 'Tidak dikenal</p><p class="mt-2 text-sm text-ink-2">' + esc(res.message || 'Kwitansi tidak ditemukan.') + ' Pastikan kamu memindai QR dari kwitansi asli.</p></div>');
}

async function mulaiLacak() {
  warmUpServer();
  const q = new URLSearchParams(location.search), t = q.get('t');
  if (q.get('kw')) return cekKwitansi(q.get('kw'));
  if (q.get('tg')) {
    app().innerHTML = '<div class="card p-6 text-sm text-ink-4"><span class="spinner mr-2"></span>Memuat tagihan…</div>';
    const res = await api('tagihanLacak', { tg: q.get('tg') });
    if (!res.success) { app().innerHTML = '<div class="card p-6 text-sm text-ink-2">' + esc(res.message) + '</div>'; return; }
    return tampilTagihan(res.data);
  }
  if (!t) return formLacak();
  app().innerHTML = '<div class="card p-6 text-sm text-ink-4"><span class="spinner mr-2"></span>Memuat order…</div>';
  const res = await api('lacak', { t });
  if (!res.success) return formLacak(res.message);
  tampil(res.data);
}
document.addEventListener('DOMContentLoaded', mulaiLacak);
