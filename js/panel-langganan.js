/**
 * js/panel-langganan.js — Halaman Langganan (Stage 3): langganan pelanggan + tagihan langganan.
 *
 * Dari mana langganan lahir? Order yang berisi produk berperiode (bulanan/6 bulanan/tahunan) dan sudah lunas
 * membuat langganan berstatus "menunggu". Saat order ditandai selesai, langganan aktif: bulan pertama gratis,
 * tagihan pertama jatuh tempo 1 bulan setelah selesai. Trigger harian menerbitkan tagihan H-7 (bisa diatur),
 * mengirim WA pengingat H-3 & H-0, dan menandai "Terlambat" bila lewat jatuh tempo.
 *
 * Tab:
 *   Langganan       → daftar langganan, ubah harga / tanggal tagihan berikut / hentikan.
 *   Tagihan         → centang beberapa tagihan 1 pelanggan → "Catat pembayaran" (1 bukti untuk banyak tagihan).
 *   Bukti menunggu  → terima / tolak per bukti (semua tagihan dalam 1 bukti ikut).
 * Staf bisa melihat; tombol aksi hanya untuk admin/owner (server tetap memeriksa).
 */

const Langganan = {
  data: null,
  async muat(force) { return swr('langgananList', 'langgananList', {}, d => { this.data = d; }, { force, fresh: 20000 }); }
};
const CHIP_TG = { 'Belum Bayar': 'border-warn/40 text-warn', 'Menunggu Verifikasi': 'border-accent/40 text-accent', 'Lunas': 'border-ok/40 text-ok', 'Terlambat': 'border-danger/40 text-danger', 'Dibatalkan': 'text-ink-4' };
const CHIP_SUB = { aktif: 'border-ok/40 text-ok', menunggu: 'border-warn/40 text-warn', berhenti: 'text-ink-4' };
const TG_BELUM_UI = { 'Belum Bayar': 1, 'Terlambat': 1 };

registerPage('langganan', {
  judul: 'Langganan', menu: { label: 'Langganan', icon: 'repeat', urut: 2.5 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Langganan</h1><p class="mt-1 text-sm text-ink-3">Bulan pertama gratis. Tagihan terbit otomatis, pengingat WA H-3 & hari H.</p></div>
      <div class="flex gap-2"><button data-segar class="btn-ghost" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button>
      <button data-terbit class="btn-primary" hidden>${icon('send', 'w-4 h-4')}<span>Terbitkan sekarang</span></button></div>
    </div>
    <div data-kpi class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"></div>
    <div data-tabs class="scroll-x mt-6" role="tablist"></div>
    <div class="mt-3 flex flex-wrap gap-2">
      <input data-cari type="search" class="field h-10 max-w-xs flex-1" placeholder="Cari nama, WA, produk…" aria-label="Cari">
      <select data-f-status class="field h-10 w-auto text-sm" aria-label="Filter status"></select>
    </div>
    <div data-aksi-massal class="sticky top-2 z-10 mt-3 hidden items-center justify-between gap-3 rounded-xl border border-line-2 bg-surface px-4 py-3 text-sm shadow-lg">
      <span data-pilih-info></span><div class="flex gap-2"><button data-a-batal class="btn-ghost btn-sm text-danger">Batalkan</button><button data-a-bayar class="btn-primary btn-sm">Catat pembayaran</button></div>
    </div>
    <div data-list class="mt-3 space-y-2"></div>`,
  init(el) {
    const st = { tab: 'tagihan', cari: '', status: '', pilih: new Set() };
    const admin = () => RANK[peran()] >= RANK.admin;
    const opsiStatus = {
      langganan: [['', 'Semua status'], ['aktif', 'Aktif'], ['menunggu', 'Menunggu'], ['berhenti', 'Berhenti']],
      tagihan: [['', 'Semua status'], ['belum', 'Belum dibayar'], ['Menunggu Verifikasi', 'Menunggu verifikasi'], ['Terlambat', 'Terlambat'], ['Lunas', 'Lunas'], ['Dibatalkan', 'Dibatalkan']],
      bukti: [['', 'Semua']]
    };
    const kpi = (label, nilai, sub, warna) => '<div class="card p-4"><p class="text-xs text-ink-4">' + label + '</p><p class="mt-1 font-mono text-lg ' + (warna || '') + '">' + nilai + '</p>' + (sub ? '<p class="mt-0.5 text-[11px] text-ink-4">' + sub + '</p>' : '') + '</div>';
    const renderTabs = () => {
      const r = Langganan.data ? Langganan.data.ringkas : {};
      const tabs = [['tagihan', 'Tagihan'], ['langganan', 'Langganan'], ['bukti', 'Bukti menunggu' + (r.buktiMenunggu ? ' <span class="font-mono text-warn">' + r.buktiMenunggu + '</span>' : '')]];
      $('[data-tabs]', el).innerHTML = tabs.map(([k, l]) => '<button role="tab" data-t="' + k + '" aria-selected="' + (st.tab === k) + '" class="chip h-9 shrink-0 px-3 text-xs ' + (st.tab === k ? 'border-accent/60 text-ink' : 'text-ink-3') + '">' + l + '</button>').join('');
      const sel = $('[data-f-status]', el);
      sel.innerHTML = opsiStatus[st.tab].map(([v, l]) => '<option value="' + esc(v) + '">' + esc(l) + '</option>').join('');
      sel.value = st.status; sel.hidden = st.tab === 'bukti';
    };
    const cocok = (teks) => !st.cari || teks.toLowerCase().includes(st.cari.toLowerCase());
    const barisSub = s => '<div class="card flex flex-wrap items-center gap-3 p-4" data-sid="' + esc(s.id) + '"><div class="min-w-0 flex-1">' +
      '<div class="flex flex-wrap items-center gap-2"><span class="font-medium">' + esc(s.nama) + '</span><span class="chip text-[11px] ' + (CHIP_SUB[s.status] || '') + '">' + esc(s.status) + '</span>' +
      (s.nTunggak ? '<span class="chip border-danger/40 text-[11px] text-danger">' + s.nTunggak + ' tagihan · ' + rupiah(s.tunggakan) + '</span>' : '') + '</div>' +
      '<p class="mt-1 truncate text-sm text-ink-2">' + esc(s.pelanggan ? s.pelanggan.nama : '—') + ' <span class="font-mono text-xs text-ink-4">' + esc(s.pelanggan ? s.pelanggan.wa : '') + '</span></p>' +
      '<p class="text-xs text-ink-4">' + rupiah(s.harga) + ' / ' + esc(s.periodeLabel) + (s.mulai ? ' · mulai ' + esc(s.mulai) : '') +
      (s.status === 'aktif' && s.tagihan_berikut ? ' · tagihan berikut ' + esc(s.tagihan_berikut) : s.status === 'menunggu' ? ' · aktif saat order selesai' : '') + '</p></div>' +
      (admin() ? '<button data-a="ubah" class="btn-ghost btn-sm">' + icon('edit', 'w-3.5 h-3.5') + 'Kelola</button>' : '') + '</div>';
    const barisTg = t => {
      const bisa = admin() && TG_BELUM_UI[t.status];
      return '<div class="card flex items-start gap-3 p-4" data-tid="' + esc(t.id) + '">' +
        (bisa ? '<input type="checkbox" data-pilih class="mt-1 h-4 w-4 shrink-0 accent-white" aria-label="Pilih ' + esc(t.nama) + '"' + (st.pilih.has(t.id) ? ' checked' : '') + '>' : '<span class="w-4 shrink-0"></span>') +
        '<div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-2"><span class="text-sm font-medium">' + esc(t.nama) + '</span><span class="chip text-[11px] ' + (CHIP_TG[t.status] || '') + '">' + esc(t.status) + '</span></div>' +
        '<p class="mt-1 truncate text-sm text-ink-2">' + esc(t.pelanggan ? t.pelanggan.nama : '—') + ' <span class="font-mono text-xs text-ink-4">' + esc(t.pelanggan ? t.pelanggan.wa : '') + '</span></p>' +
        '<p class="text-xs text-ink-4">Jatuh tempo ' + esc(t.jatuh_tempo) + ' · ' + esc(t.no_invoice) + (t.no_kwitansi ? ' · ' + esc(t.no_kwitansi) : '') + (t.keterangan ? ' · ' + esc(t.keterangan) : '') + '</p>' +
        '<div class="mt-2 flex flex-wrap gap-1.5">' + (t.link ? '<button data-a="salin" class="btn-ghost btn-sm">' + icon('copy', 'w-3.5 h-3.5') + 'Link tagihan</button>' : '') +
        (bisa ? '<button data-a="ulang" class="btn-ghost btn-sm">' + icon('send', 'w-3.5 h-3.5') + 'Kirim ulang</button>' : '') + '</div></div>' +
        '<p class="whitespace-nowrap font-mono text-sm">' + rupiah(t.jumlah) + '</p></div>';
    };
    const barisBukti = b => '<div class="card p-4" data-bid="' + esc(b.id) + '"><div class="flex flex-wrap items-center justify-between gap-2"><p class="font-medium">' + esc(b.pelanggan ? b.pelanggan.nama : '—') + '</p><p class="font-mono">' + rupiah(b.jumlah) + '</p></div>' +
      '<p class="mt-1 text-xs text-ink-3">' + b.tagihan.map(esc).join(', ') + '</p>' +
      '<p class="mt-1 text-xs text-ink-4">' + esc(b.metode) + ' · ' + tgl(b.dibuat) + ' · dicatat ' + esc(b.oleh || '—') + (b.catatan ? ' · ' + esc(b.catatan) : '') + '</p>' +
      (b.bukti_url ? '<a href="' + esc(b.bukti_url) + '" target="_blank" rel="noopener" class="mt-1 inline-flex items-center gap-1 text-xs text-accent">' + icon('ext', 'w-3.5 h-3.5') + 'Lihat bukti</a>' : '') +
      (admin() ? '<div class="mt-3 flex gap-2"><button data-a="terima" class="btn-primary btn-sm">' + icon('check', 'w-4 h-4') + 'Terima</button><button data-a="tolak" class="btn-danger btn-sm">Tolak</button></div>' : '') + '</div>';

    el._render = () => {
      const d = Langganan.data;
      renderTabs();
      $('[data-terbit]', el).hidden = !admin();
      if (!d) { $('[data-list]', el).innerHTML = '<div class="card p-6 text-sm text-ink-4">Memuat…</div>'; return; }
      const r = d.ringkas;
      $('[data-kpi]', el).innerHTML = kpi('Langganan aktif', r.aktif, r.menunggu ? r.menunggu + ' menunggu order selesai' : '') +
        kpi('Pendapatan rutin / bulan', rupiah(Math.round(r.mrr)), 'rata-rata semua periode') +
        kpi('Tunggakan', rupiah(r.tunggakan), r.terlambat ? r.terlambat + ' tagihan terlambat' : 'tidak ada yang terlambat', r.tunggakan ? 'text-warn' : '') +
        kpi('Lunas bulan ini', rupiah(r.lunasBulanIni), r.buktiMenunggu ? r.buktiMenunggu + ' bukti menunggu verifikasi' : '', 'text-ok');
      let html = '', kosong = '';
      if (st.tab === 'langganan') {
        const rows = d.langganan.filter(s => (!st.status || s.status === st.status) && cocok(s.nama + ' ' + (s.pelanggan ? s.pelanggan.nama + ' ' + s.pelanggan.wa : '')));
        html = rows.map(barisSub).join('');
        kosong = d.langganan.length ? 'Tidak ada yang cocok.' : 'Belum ada langganan. Langganan muncul otomatis saat order berisi produk berperiode lunas.';
      } else if (st.tab === 'tagihan') {
        const rows = d.tagihan.filter(t => (!st.status || (st.status === 'belum' ? TG_BELUM_UI[t.status] : t.status === st.status)) && cocok(t.nama + ' ' + (t.pelanggan ? t.pelanggan.nama + ' ' + t.pelanggan.wa : '') + ' ' + t.no_invoice));
        html = rows.map(barisTg).join('');
        kosong = d.tagihan.length ? 'Tidak ada yang cocok.' : 'Belum ada tagihan langganan.';
      } else {
        const rows = d.bukti.filter(b => cocok((b.pelanggan ? b.pelanggan.nama : '') + ' ' + b.tagihan.join(' ')));
        html = rows.map(barisBukti).join('');
        kosong = 'Tidak ada bukti yang menunggu verifikasi.';
      }
      $('[data-list]', el).innerHTML = html || '<div class="card p-8 text-center text-sm text-ink-3">' + kosong + '</div>';
      renderPilih();
    };
    const renderPilih = () => {
      const bar = $('[data-aksi-massal]', el), d = Langganan.data;
      const ada = st.tab === 'tagihan' && st.pilih.size > 0;
      bar.classList.toggle('hidden', !ada); bar.classList.toggle('flex', ada);
      if (!ada) return;
      const tg = d.tagihan.filter(t => st.pilih.has(t.id));
      $('[data-pilih-info]', el).innerHTML = '<b>' + tg.length + '</b> tagihan · <span class="font-mono">' + rupiah(tg.reduce((a, t) => a + t.jumlah, 0)) + '</span>';
    };
    el._muat = force => Langganan.muat(force).then(r => { el._render(); if (r && !r.success && !Langganan.data) $('[data-list]', el).innerHTML = '<div class="card p-6 text-sm text-danger">' + esc(r.message) + '</div>'; });
    const segarkan = () => { Store.del(userKey('langgananList')); st.pilih.clear(); return el._muat(true); };

    $('[data-tabs]', el).onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.tab = b.dataset.t; st.status = ''; st.pilih.clear(); el._render(); };
    $('[data-f-status]', el).onchange = e => { st.status = e.target.value; el._render(); };
    let t; $('[data-cari]', el).oninput = e => { clearTimeout(t); t = setTimeout(() => { st.cari = e.target.value.trim(); el._render(); }, 250); };
    $('[data-segar]', el).onclick = () => segarkan();
    $('[data-terbit]', el).onclick = async e => {
      const res = await sibuk(e.currentTarget, 'Memproses…', () => api('tagihanTerbitkan', {}));
      toast(res.message, res.success ? (res.data.dibuat ? 'ok' : 'warn') : 'error');
      if (res.success && res.data.dibuat) segarkan();
    };
    $('[data-list]', el).addEventListener('change', e => {
      if (!e.target.matches('[data-pilih]')) return;
      const id = e.target.closest('[data-tid]').dataset.tid, tg = Langganan.data.tagihan;
      if (e.target.checked) {
        const satu = tg.find(x => x.id === id), lain = tg.find(x => st.pilih.has(x.id));
        if (lain && satu && lain.pelanggan && satu.pelanggan && lain.pelanggan.id !== satu.pelanggan.id) {
          e.target.checked = false; toast('Satu bukti hanya untuk tagihan satu pelanggan.', 'warn'); return;
        }
        st.pilih.add(id);
      } else st.pilih.delete(id);
      renderPilih();
    });
    $('[data-list]', el).addEventListener('click', async e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const d = Langganan.data, a = b.dataset.a;
      if (a === 'ubah') { const s = d.langganan.find(x => x.id === b.closest('[data-sid]').dataset.sid); if (s) formLangganan(s, segarkan); return; }
      if (a === 'salin' || a === 'ulang') {
        const tg = d.tagihan.find(x => x.id === b.closest('[data-tid]').dataset.tid); if (!tg) return;
        if (a === 'salin') return salin(tg.link);
        const res = await sibuk(b, '…', () => api('tagihanKirimUlang', { id: tg.id })); toast(res.message, res.success ? 'ok' : 'error'); return;
      }
      const bid = b.closest('[data-bid]').dataset.bid;
      if (a === 'terima') {
        if (!await konfirmasi('Terima pembayaran ini?', 'Pastikan dana sudah masuk. Semua tagihan dalam bukti ini menjadi lunas dan pelanggan menerima kwitansi lewat WhatsApp.', 'Terima')) return;
        const res = await sibuk(b, '…', () => api('tagihanVerifikasi', { bayar_id: bid, terima: true }));
        toast(res.message, res.success ? 'ok' : 'error'); if (res.success) segarkan();
      } else {
        const alasan = await mintaTeks('Tolak bukti pembayaran', 'Alasan (dikirim ke pelanggan)', 'contoh: Dana belum masuk ke rekening');
        if (!alasan) return;
        const res = await api('tagihanVerifikasi', { bayar_id: bid, terima: false, alasan });
        toast(res.message, res.success ? 'ok' : 'error'); if (res.success) segarkan();
      }
    });
    $('[data-a-bayar]', el).onclick = () => formBayarTagihan(Langganan.data.tagihan.filter(x => st.pilih.has(x.id)), segarkan);
    $('[data-a-batal]', el).onclick = async () => {
      const ids = [...st.pilih];
      const alasan = await mintaTeks('Batalkan ' + ids.length + ' tagihan', 'Alasan pembatalan', 'contoh: Langganan dihentikan pelanggan');
      if (!alasan) return;
      const res = await api('tagihanBatal', { tagihan_ids: ids, alasan });
      toast(res.message, res.success ? 'ok' : 'error'); if (res.success) segarkan();
    };
  },
  show(el) { el._render(); el._muat(); }
});

/** Catat 1 bukti transfer untuk 1 atau beberapa tagihan milik satu pelanggan. */
async function formBayarTagihan(tagihan, selesai) {
  if (!tagihan.length) return;
  await Katalog.muat();
  const metode = ((Katalog.data && Katalog.data.metode) || []).filter(m => m.aktif);
  const total = tagihan.reduce((a, t) => a + t.jumlah, 0);
  const d = bukaDialog('<form class="p-6" novalidate><h2 class="text-base font-semibold">Catat pembayaran langganan</h2>' +
    '<p class="mt-1 text-xs text-ink-3">' + esc(tagihan[0].pelanggan ? tagihan[0].pelanggan.nama : '') + ' · ' + tagihan.length + ' tagihan · total ' + rupiah(total) + '</p>' +
    '<ul class="mt-3 space-y-1 rounded-xl border border-line p-3 text-xs text-ink-2">' + tagihan.map(t => '<li class="flex justify-between gap-2"><span class="truncate">' + esc(t.nama) + '</span><span class="font-mono">' + rupiah(t.jumlah) + '</span></li>').join('') + '</ul>' +
    '<div class="mt-4 grid gap-4">' +
      '<div><label class="label" for="bt-met">Metode</label><select id="bt-met" name="metode" class="field">' + metode.map(m => '<option>' + esc(m.nama) + '</option>').join('') + '<option>Tunai</option><option>Lainnya</option></select></div>' +
      '<div><label class="label" for="bt-jml">Jumlah diterima</label><input id="bt-jml" name="jumlah" inputmode="numeric" class="field font-mono" value="' + total.toLocaleString('id-ID') + '">' +
      '<p class="mt-1 text-[11px] text-ink-4">Kelebihan transfer dicatat di tagihan terakhir.</p></div>' +
      htmlField('bukti_url', 'image', 'Bukti transfer (opsional)', { tujuan: 'bukti' }) +
      '<div><label class="label" for="bt-cat">Catatan</label><input id="bt-cat" name="catatan" class="field"></div>' +
      '<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="langsung" class="h-4 w-4 accent-white" checked>Dana sudah saya cek masuk, langsung terima</label>' +
    '</div><p data-err class="mt-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="mt-6 flex justify-end gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>');
  const f = d.querySelector('form');
  pasangUnggah(d);
  $('[data-batal]', d).onclick = () => d.close();
  f.elements.jumlah.oninput = e => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? Number(n).toLocaleString('id-ID') : ''; };
  f.onsubmit = async e => {
    e.preventDefault();
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('tagihanBayar', {
      tagihan_ids: tagihan.map(t => t.id), metode: f.elements.metode.value, jumlah: f.elements.jumlah.value.replace(/\D/g, ''),
      bukti_url: f.elements.bukti_url.value, catatan: f.elements.catatan.value, langsungTerima: f.elements.langsung.checked }));
    if (!res.success) { const er = $('[data-err]', d); er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close(); toast(res.message); selesai();
  };
}

/** Kelola 1 langganan: aktif/berhenti, biaya per periode, tanggal tagihan berikut, catatan. */
function formLangganan(s, selesai) {
  const d = bukaDialog('<form class="p-6" novalidate><h2 class="text-base font-semibold">' + esc(s.nama) + '</h2>' +
    '<p class="mt-1 text-xs text-ink-3">' + esc(s.pelanggan ? s.pelanggan.nama : '') + ' · ' + esc(s.periodeLabel) + '</p>' +
    '<div class="mt-4 grid gap-4 sm:grid-cols-2">' +
      '<div><label class="label" for="s-st">Status</label><select id="s-st" name="status" class="field">' +
        (s.status === 'menunggu' ? '<option value="">Menunggu (biarkan)</option>' : '') +
        '<option value="aktif"' + (s.status === 'aktif' ? ' selected' : '') + '>Aktif</option><option value="berhenti"' + (s.status === 'berhenti' ? ' selected' : '') + '>Berhenti</option></select></div>' +
      '<div><label class="label" for="s-h">Biaya per periode</label><input id="s-h" name="harga" inputmode="numeric" class="field font-mono" value="' + s.harga.toLocaleString('id-ID') + '"></div>' +
      '<div><label class="label" for="s-tb">Tagihan berikut</label><input id="s-tb" name="tagihan_berikut" type="date" class="field" value="' + esc(s.tagihan_berikut || '') + '"></div>' +
      '<div class="sm:col-span-2"><label class="label" for="s-cat">Catatan</label><input id="s-cat" name="catatan" class="field" maxlength="300" value="' + esc(s.catatan || '') + '"></div>' +
    '</div><p class="mt-3 text-[11px] text-ink-4">Biaya baru berlaku untuk tagihan berikutnya. Tagihan yang sudah terbit tidak berubah (batalkan dari tab Tagihan bila perlu).</p>' +
    '<p data-err class="mt-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="mt-6 flex justify-end gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>');
  const f = d.querySelector('form');
  $('[data-batal]', d).onclick = () => d.close();
  f.elements.harga.oninput = e => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? Number(n).toLocaleString('id-ID') : ''; };
  f.onsubmit = async e => {
    e.preventDefault();
    const el = f.elements, data = { id: s.id, harga: el.harga.value.replace(/\D/g, ''), catatan: el.catatan.value };
    if (el.status.value) data.status = el.status.value;
    if (el.tagihan_berikut.value && el.tagihan_berikut.value !== s.tagihan_berikut) data.tagihan_berikut = el.tagihan_berikut.value;
    if (data.status === 'berhenti' && s.status !== 'berhenti' && !await konfirmasi('Hentikan langganan?', 'Tagihan baru tidak akan terbit lagi. Tagihan yang sudah terbit tetap ada.', 'Hentikan', true)) return;
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('langgananSimpan', data));
    if (!res.success) { const er = $('[data-err]', d); er.textContent = res.message; er.classList.remove('hidden'); return; }
    if ($('#dlg').open) $('#dlg').close();
    toast(res.message); selesai();
  };
}
