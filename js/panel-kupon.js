/**
 * js/panel-kupon.js — Halaman Kupon (Stage 3): kampanye diskon + kupon unik per pelanggan.
 *
 * Alur kerja admin:
 *   1. Buat kampanye (mis. "UMKM Level Up", diskon 50% atau Rp 100.000, periode berlaku).
 *   2. "Bagikan kupon" → centang pelanggan → server membuat 1 kode unik per pelanggan (anti dijual ulang).
 *   3. Salin teks DM / buka WhatsApp → kirim kode ke pelanggan secara pribadi.
 *   4. Pelanggan memasukkan kode di checkout katalog (atau admin memasukkannya di draft order).
 * Diskon persen dibagi rata ke jumlah produk di order (50% untuk 2 produk = 25% per produk), dihitung di server.
 * Kupon yang sedang dipakai order tidak bisa dicabut; kupon yang dicabut bisa diaktifkan lagi.
 */

const Kupon = {
  data: null,
  async muat(force) {
    return swr('kuponList', 'kuponList', {}, d => { this.data = d; }, { force, fresh: 20000 });
  }
};
const CHIP_KUPON = { aktif: 'border-ok/40 text-ok', dipakai: 'border-accent/40 text-accent', batal: 'text-ink-4', umum: 'border-warn/40 text-warn' };

registerPage('kupon', {
  auth: 'admin', judul: 'Kupon', menu: { label: 'Kupon', icon: 'gift', urut: 3.5 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Kupon & kampanye</h1><p class="mt-1 text-sm text-ink-3">Kode unik per pelanggan, dikirim lewat DM. Bisa persen atau nominal, boleh digabung.</p></div>
      <div class="flex gap-2"><button data-umum class="btn-ghost">${icon('plus', 'w-4 h-4')}<span>Kode umum</span></button>
      <button data-kamp-baru class="btn-ghost">${icon('plus', 'w-4 h-4')}<span>Kampanye</span></button>
      <button data-bagi class="btn-primary">${icon('gift', 'w-4 h-4')}<span>Bagikan kupon</span></button></div>
    </div>
    <section class="mt-6"><h2 class="text-xs uppercase tracking-[.15em] text-ink-4">Kampanye</h2><div data-kamp class="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"></div></section>
    <section class="mt-8">
      <div class="flex flex-wrap items-center justify-between gap-3"><h2 class="text-xs uppercase tracking-[.15em] text-ink-4">Kupon</h2>
        <div class="flex flex-wrap gap-2">
          <select data-f-kamp class="field h-9 w-auto text-xs" aria-label="Filter kampanye"><option value="">Semua kampanye</option></select>
          <select data-f-status class="field h-9 w-auto text-xs" aria-label="Filter status"><option value="">Semua status</option><option value="aktif">Aktif</option><option value="dipakai">Dipakai</option><option value="umum">Kode umum</option><option value="batal">Dicabut</option></select>
          <input data-f-cari type="search" class="field h-9 w-44 text-xs" placeholder="Kode, nama, WA…" aria-label="Cari kupon">
        </div></div>
      <div data-kupon class="mt-3 space-y-2"></div>
    </section>`,
  init(el) {
    const f = { kamp: '', status: '', cari: '' };
    const kartuKamp = k => '<div class="card p-4" data-k="' + esc(k.id) + '"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><p class="truncate font-medium">' + esc(k.nama) + '</p>' +
      '<p class="mt-0.5 font-mono text-sm text-ink-2">' + esc(k.label) + '</p></div>' +
      '<span class="chip shrink-0 text-[11px] ' + (k.berjalan ? 'border-ok/40 text-ok' : 'text-ink-4') + '">' + (k.berjalan ? 'berjalan' : k.aktif ? 'di luar periode' : 'nonaktif') + '</span></div>' +
      '<p class="mt-2 text-xs text-ink-4">' + (k.mulai || k.selesai ? esc((k.mulai || '…') + ' s.d. ' + (k.selesai || '…')) : 'Tanpa batas tanggal') + ' · ' + k.jumlah + ' kupon · ' + k.dipakai + ' dipakai</p>' +
      (k.keterangan ? '<p class="mt-1 line-clamp-2 text-xs text-ink-3">' + esc(k.keterangan) + '</p>' : '') +
      '<div class="mt-3 flex gap-2"><button data-a="ubah" class="btn-ghost btn-sm">' + icon('edit', 'w-3.5 h-3.5') + 'Ubah</button><button data-a="bagi" class="btn-ghost btn-sm">' + icon('gift', 'w-3.5 h-3.5') + 'Bagikan</button></div></div>';
    const baris = c => '<div class="card flex flex-wrap items-center gap-3 p-3" data-kode="' + esc(c.kode) + '">' +
      '<div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-2"><span class="font-mono text-sm">' + esc(c.kode) + '</span>' +
      '<span class="chip text-[11px] ' + (CHIP_KUPON[c.status] || '') + '">' + esc(c.statusLabel) + '</span><span class="text-xs text-ink-3">' + esc(c.diskon) + '</span></div>' +
      (c.umum ? '<p class="mt-1 text-sm text-ink-2">Kode umum · ditukar <span class="font-mono">' + (c.jumlahKlaim || 0) + '</span>' + (c.kuota ? ' / ' + c.kuota : '') + ' pelanggan</p>'
        : '<p class="mt-1 truncate text-sm text-ink-2">' + esc(c.pelanggan.nama) + ' <span class="font-mono text-xs text-ink-4">' + esc(c.pelanggan.wa) + '</span>' + (c.sumber_kode ? ' <span class="text-xs text-ink-4">· dari ' + esc(c.sumber_kode) + '</span>' : '') + '</p>') +
      '<p class="text-xs text-ink-4">' + esc(c.kampanye) + (c.berlaku_sampai ? ' · berlaku s.d. ' + esc(c.berlaku_sampai) : '') + (c.order ? ' · dipakai di ' + esc(c.order) : '') + '</p></div>' +
      '<div class="flex gap-1.5">' + (c.umum && c.status === 'umum' ? '<button data-a="salin" class="btn-ghost btn-sm">' + icon('copy', 'w-4 h-4') + '<span class="hidden sm:inline">Salin teks</span></button><button data-a="cabut" class="btn-ghost btn-sm text-danger">Cabut</button>' : '') + (c.status === 'aktif' ? '<button data-a="dm" class="btn-ghost btn-sm" aria-label="Kirim DM">' + icon('chat', 'w-4 h-4') + '<span class="hidden sm:inline">DM</span></button>' : '') +
      (c.status === 'aktif' ? '<button data-a="cabut" class="btn-ghost btn-sm text-danger">Cabut</button>' : c.status === 'batal' ? '<button data-a="aktifkan" class="btn-ghost btn-sm">Aktifkan</button>' : '') + '</div></div>';
    el._render = () => {
      const d = Kupon.data;
      if (!d) { $('[data-kamp]', el).innerHTML = '<p class="text-sm text-ink-4">Memuat…</p>'; return; }
      $('[data-kamp]', el).innerHTML = d.kampanye.length ? d.kampanye.map(kartuKamp).join('') :
        '<div class="card p-6 text-sm text-ink-3 sm:col-span-2 xl:col-span-3">Belum ada kampanye. Klik <b class="text-ink">Kampanye</b> untuk membuat yang pertama, misalnya "UMKM Level Up".</div>';
      const sel = $('[data-f-kamp]', el);
      sel.innerHTML = '<option value="">Semua kampanye</option>' + d.kampanye.map(k => '<option value="' + esc(k.id) + '">' + esc(k.nama) + '</option>').join('');
      sel.value = f.kamp;
      const q = f.cari.toLowerCase();
      const rows = d.kupon.filter(c => (!f.kamp || c.campaign_id === f.kamp) && (!f.status || c.status === f.status) &&
        (!q || (c.kode + ' ' + c.pelanggan.nama + ' ' + c.pelanggan.wa).toLowerCase().includes(q)));
      $('[data-kupon]', el).innerHTML = rows.length ? rows.map(baris).join('') : '<div class="card p-6 text-center text-sm text-ink-3">' + (d.kupon.length ? 'Tidak ada kupon yang cocok.' : 'Belum ada kupon dibagikan.') + '</div>';
    };
    el._muat = force => Kupon.muat(force).then(() => el._render());
    $('[data-kamp-baru]', el).onclick = () => formKampanye(null, el);
    $('[data-umum]', el).onclick = () => formKodeUmum(el);
    $('[data-bagi]', el).onclick = () => formBagiKupon(null, el);
    $('[data-kamp]', el).onclick = e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const k = Kupon.data.kampanye.find(x => x.id === b.closest('[data-k]').dataset.k); if (!k) return;
      if (b.dataset.a === 'ubah') formKampanye(k, el); else formBagiKupon(k.id, el);
    };
    $('[data-f-kamp]', el).onchange = e => { f.kamp = e.target.value; el._render(); };
    $('[data-f-status]', el).onchange = e => { f.status = e.target.value; el._render(); };
    let t; $('[data-f-cari]', el).oninput = e => { clearTimeout(t); t = setTimeout(() => { f.cari = e.target.value.trim(); el._render(); }, 250); };
    $('[data-kupon]', el).onclick = async e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const c = Kupon.data.kupon.find(x => x.kode === b.closest('[data-kode]').dataset.kode); if (!c) return;
      if (b.dataset.a === 'dm') return dialogDM([c]);
      if (b.dataset.a === 'salin') return salin(teksUmum(c));
      const aktifkan = b.dataset.a === 'aktifkan';
      if (!aktifkan && !await konfirmasi('Cabut kupon ' + c.kode + '?', 'Kupon tidak bisa dipakai lagi sampai diaktifkan kembali.', 'Cabut', true)) return;
      const res = await sibuk(b, '…', () => api('kuponBatal', { kode: c.kode, aktifkan }));
      if (!res.success) return toast(res.message, 'error');
      c.status = res.data.status; c.statusLabel = !aktifkan ? 'Dicabut' : c.umum ? 'Kode umum' : 'Aktif';
      Store.del(userKey('kuponList'));
      toast(res.message); el._render();
    };
  },
  show(el) { el._render(); el._muat(); }
});

/** Teks DM untuk 1 kupon. Link katalog dihitung dari alamat panel (app.html → katalog.html di folder yang sama). */
function teksDM(c) {
  const katalog = new URL('katalog.html', location.href).href;
  return 'Halo ' + c.pelanggan.nama + ', terima kasih sudah ikut ' + c.kampanye + '.\n' +
    'Ini kode kupon khusus untuk kamu: *' + c.kode + '* (' + c.diskon + ').\n' +
    (c.berlaku_sampai ? 'Berlaku sampai ' + c.berlaku_sampai + '. ' : '') + 'Kode ini terikat ke nomor WhatsApp kamu, jadi tidak bisa dipakai orang lain.\n' +
    'Pakai di halaman checkout: ' + katalog;
}
function dialogDM(list) {
  const d = bukaDialog('<div class="flex max-h-[90dvh] flex-col"><div class="flex items-center justify-between border-b border-line px-6 py-4"><h2 class="text-base font-semibold">Kirim kode lewat DM</h2>' +
    '<button type="button" data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="space-y-3 overflow-y-auto px-6 py-5"><p class="text-xs text-ink-3">Tombol WhatsApp membuka chat dengan pesan terisi. Kirim satu per satu dari nomor admin agar tidak dianggap spam.</p>' +
    list.map((c, i) => '<div class="rounded-xl border border-line p-3"><div class="flex items-center justify-between gap-2"><p class="truncate text-sm font-medium">' + esc(c.pelanggan.nama) + ' <span class="font-mono text-xs text-ink-4">' + esc(c.kode) + '</span></p>' +
      '<div class="flex shrink-0 gap-1.5"><button data-salin-i="' + i + '" class="btn-ghost btn-sm">' + icon('copy', 'w-4 h-4') + '</button>' +
      (c.pelanggan.wa ? '<a target="_blank" rel="noopener" class="btn-ghost btn-sm" href="https://wa.me/' + wa62(c.pelanggan.wa) + '?text=' + encodeURIComponent(teksDM(c)) + '">' + icon('chat', 'w-4 h-4') + 'WA</a>' : '') + '</div></div>' +
      '<pre class="mt-2 whitespace-pre-wrap font-sans text-xs text-ink-3">' + esc(teksDM(c)) + '</pre></div>').join('') +
    '</div><div class="flex justify-end border-t border-line px-6 py-4"><button type="button" data-tutup class="btn-primary">Selesai</button></div></div>', null, true);
  $$('[data-tutup]', d).forEach(b => b.onclick = () => d.close());
  $$('[data-salin-i]', d).forEach(b => b.onclick = () => salin(teksDM(list[+b.dataset.salinI])));
}

async function formKampanye(k, halaman) {
  const v = k || { tipe_diskon: 'persen', aktif: true };
  const d = bukaDialog('<form class="p-6" novalidate><h2 class="text-base font-semibold">' + (k ? 'Ubah kampanye' : 'Kampanye baru') + '</h2>' +
    '<div class="mt-4 grid gap-4 sm:grid-cols-2">' +
      '<div class="sm:col-span-2"><label class="label" for="k-nama">Nama kampanye *</label><input id="k-nama" name="nama" class="field" maxlength="60" placeholder="contoh: UMKM Level Up" value="' + esc(v.nama || '') + '"></div>' +
      '<div><label class="label" for="k-tipe">Tipe diskon</label><select id="k-tipe" name="tipe_diskon" class="field"><option value="persen"' + (v.tipe_diskon === 'persen' ? ' selected' : '') + '>Persen (%)</option><option value="nominal"' + (v.tipe_diskon === 'nominal' ? ' selected' : '') + '>Nominal (Rp)</option></select></div>' +
      '<div><label class="label" for="k-nilai">Nilai</label><input id="k-nilai" name="nilai" inputmode="numeric" class="field font-mono" value="' + (v.nilai ? Number(v.nilai).toLocaleString('id-ID') : '') + '"></div>' +
      '<div><label class="label" for="k-mulai">Mulai (opsional)</label><input id="k-mulai" name="mulai" type="date" class="field" value="' + esc(v.mulai || '') + '"></div>' +
      '<div><label class="label" for="k-sel">Selesai (opsional)</label><input id="k-sel" name="selesai" type="date" class="field" value="' + esc(v.selesai || '') + '"></div>' +
      '<div class="sm:col-span-2"><label class="label" for="k-ket">Keterangan / syarat</label><textarea id="k-ket" name="keterangan" rows="2" class="field h-auto py-2.5" placeholder="contoh: Syarat: story Instagram + testimoni">' + esc(v.keterangan || '') + '</textarea></div>' +
      '<label class="flex items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" name="aktif" class="h-4 w-4 accent-white"' + (v.aktif ? ' checked' : '') + '>Kampanye aktif</label>' +
    '</div><p class="mt-3 text-[11px] text-ink-4">Diskon persen dibagi rata ke jumlah produk dalam satu order, dan tidak memotong biaya langganan.</p>' +
    '<p data-err class="mt-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="mt-6 flex justify-end gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>', null, true);
  const f = d.querySelector('form');
  $('[data-batal]', d).onclick = () => d.close();
  f.elements.nilai.oninput = e => { const n = e.target.value.replace(/\D/g, ''); e.target.value = n ? Number(n).toLocaleString('id-ID') : ''; };
  f.onsubmit = async e => {
    e.preventDefault();
    const el = f.elements, data = { nama: el.nama.value, tipe_diskon: el.tipe_diskon.value, nilai: el.nilai.value.replace(/\D/g, ''),
      mulai: el.mulai.value, selesai: el.selesai.value, keterangan: el.keterangan.value, aktif: el.aktif.checked };
    if (k) data.id = k.id;
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('kampanyeSimpan', data));
    if (!res.success) { const er = $('[data-err]', d); er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close(); toast(res.message);
    Store.del(userKey('kuponList')); halaman._muat(true);
  };
}

async function formBagiKupon(campaignId, halaman) {
  if (!Kupon.data) await Kupon.muat();
  const kamp = (Kupon.data && Kupon.data.kampanye) || [];
  if (!kamp.length) { toast('Buat kampanye dulu.', 'warn'); return formKampanye(null, halaman); }
  bukaDialog('<div class="p-6 text-sm text-ink-3">Memuat pelanggan…</div>');
  await Order.muatPelanggan();
  const pel = Order.pelanggan || [];
  const pilih = new Set();
  const d = bukaDialog('<form class="flex max-h-[90dvh] flex-col" novalidate>' +
    '<div class="flex items-center justify-between border-b border-line px-6 py-4"><h2 class="text-base font-semibold">Bagikan kupon</h2>' +
    '<button type="button" data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="space-y-4 overflow-y-auto px-6 py-5">' +
      '<div class="grid gap-4 sm:grid-cols-2"><div><label class="label" for="b-kamp">Kampanye</label><select id="b-kamp" name="kamp" class="field">' +
        kamp.map(k => '<option value="' + esc(k.id) + '"' + (k.id === campaignId ? ' selected' : '') + '>' + esc(k.nama + ' · ' + k.label) + '</option>').join('') + '</select></div>' +
      '<div><label class="label" for="b-berlaku">Berlaku sampai (opsional)</label><input id="b-berlaku" name="berlaku" type="date" class="field"></div>' +
      '<div class="sm:col-span-2"><label class="label" for="b-cat">Catatan (opsional)</label><input id="b-cat" name="catatan" class="field" maxlength="200" placeholder="contoh: sudah upload story 20 Des"></div></div>' +
      '<div><div class="flex items-center justify-between gap-2"><p class="label mb-0">Pelanggan <span data-n class="font-mono text-ink-4">0 dipilih</span></p>' +
        '<input data-cari type="search" class="field h-9 w-48 text-xs" placeholder="Cari nama / WA…" aria-label="Cari pelanggan"></div>' +
      '<div data-pel class="mt-2 max-h-72 space-y-1 overflow-y-auto rounded-xl border border-line p-2"></div>' +
      (pel.length ? '' : '<p class="mt-2 text-xs text-warn">Belum ada pelanggan. Tambahkan di menu Pelanggan atau lewat order.</p>') + '</div>' +
    '</div>' +
    '<div class="border-t border-line px-6 py-4"><p data-err class="mb-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="flex justify-end gap-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="btn-primary">Buat kupon</button></div>' +
    '<p class="mt-2 text-[11px] text-ink-4">Satu pelanggan hanya dapat satu kupon per kampanye. Yang sudah punya akan dilewati.</p></div></form>', null, true);
  const f = d.querySelector('form'), box = $('[data-pel]', d);
  $$('[data-tutup]', d).forEach(b => b.onclick = () => d.close());
  const render = q => {
    q = (q || '').toLowerCase();
    const rows = pel.filter(c => !q || (c.nama + ' ' + c.wa + ' ' + (c.perusahaan || '')).toLowerCase().includes(q)).slice(0, 200);
    box.innerHTML = rows.map(c => '<label class="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-white/5"><input type="checkbox" value="' + esc(c.id) + '" class="h-4 w-4 accent-white"' + (pilih.has(c.id) ? ' checked' : '') + '>' +
      '<span class="min-w-0 flex-1 truncate">' + esc(c.nama) + (c.perusahaan ? ' <span class="text-ink-4">· ' + esc(c.perusahaan) + '</span>' : '') + '</span><span class="font-mono text-xs text-ink-4">' + esc(c.wa) + '</span></label>').join('') ||
      '<p class="p-3 text-xs text-ink-4">Tidak ada yang cocok.</p>';
  };
  render('');
  box.onchange = e => { if (e.target.type !== 'checkbox') return; e.target.checked ? pilih.add(e.target.value) : pilih.delete(e.target.value); $('[data-n]', d).textContent = pilih.size + ' dipilih'; };
  let t; $('[data-cari]', d).oninput = e => { clearTimeout(t); t = setTimeout(() => render(e.target.value.trim()), 200); };
  f.onsubmit = async e => {
    e.preventDefault();
    const er = $('[data-err]', d); er.classList.add('hidden');
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Membuat…', () => api('kuponBuat', {
      campaign_id: f.elements.kamp.value, customer_ids: [...pilih], berlaku_sampai: f.elements.berlaku.value, catatan: f.elements.catatan.value }));
    if (!res.success) { er.textContent = res.message; er.classList.remove('hidden'); return; }
    toast(res.message, res.data.dibuat.length ? 'ok' : 'warn');
    Store.del(userKey('kuponList')); halaman._muat(true);
    if (res.data.dibuat.length) dialogDM(res.data.dibuat); else d.close();
  };
}

/** Teks promo untuk kode umum: pelanggan menukar kode di Member Area → dapat kupon pribadi. */
function teksUmum(c) {
  const member = new URL('member.html#/kupon', location.href).href;
  return 'Promo ' + c.kampanye + ': ' + c.diskon + '\nKode: ' + c.kode + (c.berlaku_sampai ? ' (berlaku s.d. ' + c.berlaku_sampai + ')' : '') +
    '\n\nCara pakai: masuk Member Area pakai nomor WhatsApp kamu, buka menu Kupon Saya, lalu tukar kode di atas.\n' + member;
}

async function formKodeUmum(halaman) {
  if (!Kupon.data) await Kupon.muat();
  const kamp = (Kupon.data && Kupon.data.kampanye) || [];
  if (!kamp.length) { toast('Buat kampanye dulu.', 'warn'); return formKampanye(null, halaman); }
  const d = bukaDialog('<form class="space-y-4 p-6" novalidate><h2 class="text-base font-semibold">Kode umum (untuk dibagikan di story / grup)</h2>' +
    '<p class="text-xs text-ink-3">Kode ini tidak bisa langsung dipakai di checkout. Pelanggan menukarnya di Member Area, lalu sistem membuatkan kupon pribadi 1 orang 1 kali, jadi tetap anti dijual ulang.</p>' +
    '<div><label class="label" for="u-kamp">Kampanye</label><select id="u-kamp" name="kamp" class="field">' + kamp.map(k => '<option value="' + esc(k.id) + '">' + esc(k.nama + ' · ' + k.label) + '</option>').join('') + '</select></div>' +
    '<div class="grid gap-4 sm:grid-cols-3"><div class="sm:col-span-3"><label class="label" for="u-kode">Kode (kosongkan = dibuat otomatis)</label><input id="u-kode" name="kode" class="field font-mono uppercase" maxlength="20" placeholder="LEVELUP2026"></div>' +
    '<div><label class="label" for="u-kuota">Kuota (opsional)</label><input id="u-kuota" name="kuota" type="number" min="1" class="field" placeholder="tanpa batas"></div>' +
    '<div class="sm:col-span-2"><label class="label" for="u-berlaku">Berlaku sampai (opsional)</label><input id="u-berlaku" name="berlaku" type="date" class="field"></div></div>' +
    '<p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="flex justify-end gap-2 pt-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="btn-primary">Buat kode</button></div></form>');
  const f = d.querySelector('form');
  $('[data-tutup]', d).onclick = () => d.close();
  f.onsubmit = async e => {
    e.preventDefault();
    const er = $('[data-err]', d); er.classList.add('hidden');
    const res = await sibuk(f.querySelector('button.btn-primary'), 'Membuat…', () => api('kuponBuat', { umum: true, campaign_id: f.elements.kamp.value,
      kode: f.elements.kode.value.trim(), kuota: f.elements.kuota.value, berlaku_sampai: f.elements.berlaku.value }));
    if (!res.success) { er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close(); toast(res.message);
    Store.del(userKey('kuponList')); halaman._muat(true);
    const c = res.data.dibuat[0]; if (c) salin(teksUmum(c));
  };
}
