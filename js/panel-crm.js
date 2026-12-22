/**
 * js/panel-crm.js — Halaman Pelanggan (CRM Kontak, Stage 2).
 *
 * Satu layar untuk semua kontak: pelanggan (otomatis dari order) + prospek (ditambah manual / import CSV).
 * - KPI di atas bisa diklik untuk langsung memfilter (contoh: "Belum dicek WA").
 * - Data diambil per halaman (50) dari server, karena kontak bisa ribuan.
 * - Centang beberapa kontak → aksi massal: deteksi WA, beri tag, opt-out, kirim blast.
 * - Klik kontak → laci detail: ubah data, catatan, riwayat pesan & order, catat interaksi.
 */

const SEGMEN_OPSI = ['Pelanggan', 'Prospek', 'Mitra', 'Lainnya'];
const badgeWA = s => s === 'Terdaftar' ? '<span class="wa-ya">✓ WA</span>' : s === 'Tidak Terdaftar' ? '<span class="wa-tidak">✕ bukan WA</span>' : '<span class="wa-belum">? belum dicek</span>';
const inisial = n => esc(String(n || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase());

registerPage('pelanggan', {
  judul: 'Pelanggan', menu: { label: 'Pelanggan', icon: 'book', urut: 3 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Pelanggan & kontak</h1><p class="mt-1 text-sm text-ink-3" data-sync>Nama · email · WhatsApp dari semua pelanggan dan prospek.</p></div>
      <div class="flex flex-wrap gap-2" data-aksi-atas>
        <button data-a="sync" class="btn-ghost btn-sm" hidden>${icon('refresh', 'w-4 h-4')}Sinkron</button>
        <button data-a="import" class="btn-ghost btn-sm" hidden>${icon('upload', 'w-4 h-4')}Import CSV</button>
        <button data-a="ekspor" class="btn-ghost btn-sm" hidden>${icon('download', 'w-4 h-4')}Ekspor</button>
        <button data-a="tambah" class="btn-primary btn-sm" hidden>${icon('plus', 'w-4 h-4')}Kontak</button>
      </div>
    </div>
    <div data-kpi class="mt-6 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6"></div>
    <div data-seg class="scroll-x mt-5"></div>
    <div class="mt-3 flex flex-wrap gap-2">
      <div class="relative min-w-[12rem] flex-1 sm:max-w-sm"><span class="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-ink-4">${icon('search', 'w-4 h-4')}</span>
        <input data-cari type="search" class="field h-10 pl-9" placeholder="Cari nama, email, nomor…" aria-label="Cari kontak"></div>
      <select data-f="statusWA" class="field h-10 w-auto" aria-label="Status WhatsApp"><option value="">Semua status WA</option><option value="Terdaftar">Terdaftar WA</option><option value="Tidak Terdaftar">Bukan WA</option><option value="belum">Belum dicek</option></select>
      <select data-f="tag" class="field h-10 w-auto" aria-label="Tag"><option value="">Semua tag</option></select>
    </div>
    <div data-massal class="sticky top-14 z-20 mt-3 hidden flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-card px-3 py-2 lg:top-2">
      <span data-jml class="text-sm"></span>
      <button data-m="deteksi" class="btn-ghost btn-sm">${icon('phone', 'w-4 h-4')}Deteksi WA</button>
      <button data-m="tag" class="btn-ghost btn-sm">${icon('tag', 'w-4 h-4')}Beri tag</button>
      <button data-m="blast" class="btn-ghost btn-sm">${icon('send', 'w-4 h-4')}Blast</button>
      <button data-m="optout" class="btn-ghost btn-sm">Opt-out</button>
      <button data-m="optin" class="btn-ghost btn-sm">Opt-in</button>
      <button data-m="hapus" class="btn-ghost btn-sm text-danger">${icon('trash', 'w-4 h-4')}Hapus manual</button>
      <button data-m="batal" class="ml-auto btn-ghost btn-sm" aria-label="Batalkan pilihan">${icon('x', 'w-4 h-4')}</button>
    </div>
    <div class="card mt-3 overflow-hidden">
      <div class="hidden md:block"><table class="tbl"><thead><tr><th class="w-10"><input type="checkbox" data-semua class="accent-white" aria-label="Pilih semua"></th><th>Nama</th><th>Email</th><th>WhatsApp</th><th>Tag</th><th class="text-right">Pesan</th></tr></thead><tbody data-tbody></tbody></table></div>
      <div data-kartu class="divide-y divide-line md:hidden"></div>
    </div>
    <div class="mt-4 flex items-center justify-between text-sm text-ink-3"><span data-info></span><div class="flex gap-2"><button data-hal="-1" class="btn-ghost btn-sm">Sebelumnya</button><button data-hal="1" class="btn-ghost btn-sm">Berikutnya</button></div></div>`,
  init(el) {
    el._f = { segmen: '', cari: '', statusWA: '', tag: '', halaman: 1 };
    el._pilih = new Set();
    el._rows = [];
    const admin = () => bolehAdmin();

    const kpi = [['total', 'Total kontak', {}], ['terdaftarWA', 'WA terverifikasi', { statusWA: 'Terdaftar' }], ['emailValid', 'Email valid', { emailValid: true }],
      ['belumCekWA', 'Belum dicek WA', { statusWA: 'belum' }], ['optOut', 'Opt-out', { optOut: true }], ['duplikat', 'Duplikat', { duplikat: true }]];
    const renderKpi = s => {
      $('[data-kpi]', el).innerHTML = kpi.map(([k, l, f], i) => {
        const aktif = i && Object.keys(f).every(x => el._f[x] === f[x]) || (!i && !el._f.statusWA && !el._f.emailValid && !el._f.optOut && !el._f.duplikat);
        return '<button data-kpi-i="' + i + '" class="kpi' + (aktif ? ' aktif' : '') + '"><p class="text-[11px] leading-tight text-ink-4 sm:text-xs">' + l + '</p><p class="mt-1 font-mono text-lg sm:text-xl">' + (s ? (s[k] ?? 0).toLocaleString('id-ID') : '—') + '</p></button>';
      }).join('');
    };
    const muatStats = force => swr('crmStats', 'crmStats', {}, s => { el._stats = s; renderKpi(s); }, { force, fresh: 30000 });

    const masalah = k => !k.waValid || (k.email && !k.emailValid) || k.duplikat;
    const tagHtml = k => k.tag.map(t => '<span class="chip">' + esc(t) + '</span>').join(' ') + (k.optOut ? ' <span class="chip border-danger/40 text-danger">opt-out</span>' : '');
    const render = d => {
      el._rows = d.rows;
      const seg = d.facet.segmen, totalSeg = Object.values(seg).reduce((a, b) => a + b, 0);
      $('[data-seg]', el).innerHTML = [['', 'Semua', totalSeg]].concat(Object.entries(seg)).map(([k, l, n]) => {
        const label = n === undefined ? k : l, jml = n === undefined ? l : n;
        return '<button data-segmen="' + esc(k) + '" class="chip h-9 shrink-0 px-3 text-xs ' + (el._f.segmen === k ? 'border-accent/60 text-ink' : 'text-ink-3') + '">' + esc(label) + ' <span class="font-mono text-ink-4">' + jml + '</span></button>';
      }).join('');
      const selTag = $('[data-f="tag"]', el), nilaiTag = el._f.tag;
      selTag.innerHTML = '<option value="">Semua tag</option>' + d.tags.map(t => '<option' + (t === nilaiTag ? ' selected' : '') + '>' + esc(t) + '</option>').join('');
      $('[data-tbody]', el).innerHTML = d.rows.length ? d.rows.map(k =>
        '<tr data-id="' + esc(k.id) + '" class="cursor-pointer hover:bg-surface/60' + (masalah(k) ? ' shadow-[inset_3px_0_0_#E9C46A]' : '') + '">' +
        '<td><input type="checkbox" data-c class="accent-white" aria-label="Pilih ' + esc(k.nama) + '"' + (el._pilih.has(k.id) ? ' checked' : '') + '></td>' +
        '<td><div class="flex items-center gap-3"><span class="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line-2 text-[11px]">' + inisial(k.nama) + '</span><div class="min-w-0"><p class="truncate font-medium">' + esc(k.nama) + '</p><p class="text-xs text-ink-4">' + esc(k.segmen) + (k.duplikat ? ' · <span class="text-warn">duplikat</span>' : '') + '</p></div></div></td>' +
        '<td class="max-w-[14rem] truncate text-ink-2">' + (k.email ? esc(k.email) + (k.emailValid ? '' : ' <span class="text-warn" title="Email tidak valid">⚠</span>') : '<span class="text-ink-4">—</span>') + '</td>' +
        '<td><span class="font-mono text-xs">' + esc(k.wa || '—') + '</span> ' + (k.wa ? badgeWA(k.statusWA) : '') + '</td>' +
        '<td class="max-w-[12rem]">' + tagHtml(k) + '</td>' +
        '<td class="text-right"><p class="font-mono">' + k.jumlahPesan + '</p><p class="text-[11px] text-ink-4">' + (k.terakhir ? tgl(k.terakhir, false) : '') + '</p></td></tr>').join('')
        : '<tr><td colspan="6" class="py-10 text-center text-ink-3">' + (el._f.cari || el._f.segmen || el._f.statusWA || el._f.tag ? 'Tidak ada kontak yang cocok.' : 'Belum ada kontak. Kontak pelanggan muncul otomatis saat order dibuat.') + '</td></tr>';
      $('[data-kartu]', el).innerHTML = d.rows.length ? d.rows.map(k =>
        '<div data-id="' + esc(k.id) + '" class="flex items-start gap-3 p-4' + (masalah(k) ? ' shadow-[inset_3px_0_0_#E9C46A]' : '') + '">' +
        '<input type="checkbox" data-c class="mt-1 accent-white" aria-label="Pilih ' + esc(k.nama) + '"' + (el._pilih.has(k.id) ? ' checked' : '') + '>' +
        '<div class="min-w-0 flex-1"><p class="truncate font-medium">' + esc(k.nama) + ' <span class="text-xs font-normal text-ink-4">· ' + esc(k.segmen) + '</span></p>' +
        '<p class="mt-1 font-mono text-xs text-ink-2">' + esc(k.wa || '—') + ' ' + (k.wa ? badgeWA(k.statusWA) : '') + '</p>' +
        (k.email ? '<p class="mt-0.5 truncate text-xs text-ink-3">' + esc(k.email) + '</p>' : '') +
        (k.tag.length || k.optOut ? '<div class="mt-2 flex flex-wrap gap-1">' + tagHtml(k) + '</div>' : '') + '</div>' +
        '<span class="text-right text-[11px] text-ink-4">' + k.jumlahPesan + ' pesan</span></div>').join('')
        : '<p class="p-8 text-center text-sm text-ink-3">Tidak ada kontak.</p>';
      const awal = (d.halaman - 1) * d.per;
      $('[data-info]', el).textContent = d.total ? (awal + 1) + '–' + Math.min(awal + d.per, d.total) + ' dari ' + d.total.toLocaleString('id-ID') : '';
      $('[data-hal="-1"]', el).disabled = d.halaman <= 1;
      $('[data-hal="1"]', el).disabled = awal + d.per >= d.total;
      $('[data-sync]', el).textContent = 'Nama · email · WhatsApp dari semua pelanggan dan prospek.' + (d.syncTerakhir ? ' Sinkron terakhir ' + tgl(new Date(d.syncTerakhir).toISOString()) + '.' : '');
      renderMassal();
    };
    el._muat = async force => {
      const f = el._f, umum = !f.cari && !f.statusWA && !f.tag && !f.emailValid && !f.optOut && !f.duplikat && f.halaman === 1;
      if (umum) return swr('crm:' + f.segmen, 'crmList', { segmen: f.segmen }, render, { force, fresh: 20000, onError: r => toast(r.message, 'error') });
      const res = await api('crmList', f);
      if (res.success) render(res.data); else toast(res.message, 'error');
    };
    el._segarkanSemua = () => { Store.del(userKey('crm:' + el._f.segmen)); el._muat(true); muatStats(true); };

    const renderMassal = () => {
      const n = el._pilih.size, bar = $('[data-massal]', el);
      bar.classList.toggle('hidden', !n || !admin()); bar.classList.toggle('flex', !!n && admin());
      $('[data-jml]', el).textContent = n + ' dipilih';
    };
    const toggle = (id, on) => { if (on) el._pilih.add(id); else el._pilih.delete(id); renderMassal(); };
    ['[data-tbody]', '[data-kartu]'].forEach(sel => $(sel, el).addEventListener('click', e => {
      const row = e.target.closest('[data-id]'); if (!row) return;
      if (e.target.matches('[data-c]')) { toggle(row.dataset.id, e.target.checked); return; }
      bukaKontak(row.dataset.id, el);
    }));
    $('[data-semua]', el).onchange = e => { el._rows.forEach(k => toggle(k.id, e.target.checked)); $$('[data-c]', el).forEach(c => { c.checked = e.target.checked; }); };
    $('[data-kpi]', el).onclick = e => {
      const b = e.target.closest('[data-kpi-i]'); if (!b) return;
      const f = kpi[+b.dataset.kpiI][2];
      Object.assign(el._f, { statusWA: '', emailValid: '', optOut: '', duplikat: '', halaman: 1 }, f);
      $('[data-f="statusWA"]', el).value = el._f.statusWA;
      renderKpi(el._stats); el._muat();
    };
    $('[data-seg]', el).onclick = e => { const b = e.target.closest('[data-segmen]'); if (!b) return; el._f.segmen = b.dataset.segmen; el._f.halaman = 1; el._muat(); };
    $$('[data-f]', el).forEach(s => s.onchange = () => { el._f[s.dataset.f] = s.value; el._f.halaman = 1; renderKpi(el._stats); el._muat(); });
    let t; $('[data-cari]', el).oninput = e => { clearTimeout(t); t = setTimeout(() => { el._f.cari = e.target.value.trim(); el._f.halaman = 1; el._muat(); }, 350); };
    $$('[data-hal]', el).forEach(b => b.onclick = () => { el._f.halaman += +b.dataset.hal; el._muat(); window.scrollTo(0, 0); });

    // Aksi massal
    $('[data-massal]', el).onclick = async e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const ids = Array.from(el._pilih), m = b.dataset.m;
      if (m === 'batal') { el._pilih.clear(); $$('[data-c],[data-semua]', el).forEach(c => { c.checked = false; }); renderMassal(); return; }
      if (m === 'blast') { sessionStorage.setItem('blastIds', JSON.stringify(ids)); go('whatsapp'); return; }
      if (m === 'deteksi') return deteksiWA(el._rows.filter(k => el._pilih.has(k.id) && k.waValid).map(k => k.wa), b, () => el._segarkanSemua());
      let nilai = '';
      if (m === 'tag') { nilai = await mintaTeks('Beri tag ke ' + ids.length + ' kontak', 'Nama tag', 'contoh: Seminar Des, VIP'); if (!nilai) return; }
      if (m === 'hapus' && !await konfirmasi('Hapus kontak manual?', 'Hanya kontak yang ditambah manual/import yang dihapus. Kontak pelanggan tetap ada.', 'Hapus', true)) return;
      const res = await sibuk(b, '…', () => api('crmBulk', { ids, aksi: m === 'hapus' ? 'hapusManual' : m, nilai }));
      toast(res.message, res.success ? 'ok' : 'error');
      if (res.success) { el._pilih.clear(); el._segarkanSemua(); }
    };
    // Aksi atas
    $('[data-aksi-atas]', el).onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'sync') { const r = await sibuk(b, 'Sinkron…', () => api('crmSync', {})); toast(r.message, r.success ? 'ok' : 'error'); if (r.success) el._segarkanSemua(); }
      if (b.dataset.a === 'tambah') formKontak(null, el);
      if (b.dataset.a === 'import') importCsv(el);
      if (b.dataset.a === 'ekspor') {
        const r = await sibuk(b, '…', () => api('crmEkspor', { segmen: el._f.segmen }));
        if (!r.success) return toast(r.message, 'error');
        unduhCsv('kontak-andromeda.csv', ['nama', 'email', 'wa', 'segmen', 'tag', 'statusWA', 'optOut', 'jumlahPesan'], r.data);
      }
    };
    el._muatStats = muatStats;
    renderKpi(null);
  },
  show(el) {
    const admin = bolehAdmin();
    ['sync', 'import', 'tambah'].forEach(a => { $('[data-a="' + a + '"]', el).hidden = !admin; });
    $('[data-a="ekspor"]', el).hidden = peran() !== 'owner';
    el._muatStats();
    el._muat();
  }
});

/** Cek nomor terdaftar WhatsApp, 50 per panggilan, dengan progres di tombol. */
async function deteksiWA(nomor, btn, selesai) {
  const unik = Array.from(new Set(nomor.filter(Boolean)));
  if (!unik.length) return toast('Tidak ada nomor valid untuk dicek.', 'warn');
  const asli = btn.innerHTML; btn.disabled = true;
  let ya = 0, tidak = 0;
  try {
    for (let i = 0; i < unik.length; i += 50) {
      btn.innerHTML = '<span class="spinner"></span>Mengecek ' + Math.min(i + 50, unik.length) + '/' + unik.length;
      const r = await api('waValidasi', { nomor: unik.slice(i, i + 50) });
      if (!r.success) { toast(r.message, 'error'); break; }
      Object.values(r.data.hasil).forEach(s => { if (s === 'Terdaftar') ya++; else tidak++; });
    }
    if (ya + tidak) toast('Selesai: ' + ya + ' terdaftar WA, ' + tidak + ' bukan WA.');
  } finally { btn.disabled = false; btn.innerHTML = asli; }
  selesai && selesai();
}

function unduhCsv(nama, kolom, rows) {
  const sel = v => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const isi = '\ufeff' + kolom.join(',') + '\n' + rows.map(r => kolom.map(k => sel(r[k])).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([isi], { type: 'text/csv;charset=utf-8' }));
  a.download = nama; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** Pembaca CSV kecil: mendukung koma atau titik koma (Excel Indonesia) dan tanda kutip. */
function bacaCsv(teks) {
  const baris = [], sep = (teks.split('\n')[0].match(/;/g) || []).length > (teks.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  let sel = '', row = [], kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) { if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; } else if (c === '"') kutip = false; else sel += c; continue; }
    if (c === '"') kutip = true; else if (c === sep) { row.push(sel); sel = ''; } else if (c === '\n') { row.push(sel); baris.push(row); row = []; sel = ''; } else if (c !== '\r') sel += c;
  }
  if (sel || row.length) { row.push(sel); baris.push(row); }
  const h = (baris.shift() || []).map(x => x.trim().toLowerCase().replace(/^\ufeff/, ''));
  return baris.filter(r => r.some(x => x.trim())).map(r => { const o = {}; h.forEach((k, i) => { o[k] = (r[i] || '').trim(); }); return o; });
}

function importCsv(el) {
  const d = bukaDialog('<div class="p-6"><h2 class="text-base font-semibold">Import kontak dari CSV</h2>' +
    '<p class="mt-2 text-sm text-ink-3">Kolom: <span class="font-mono text-ink-2">nama, wa, email, segmen, tag</span>. Nomor yang sudah ada dilewati otomatis. Maksimal 2.000 baris sekali import.</p>' +
    '<div class="mt-4 flex flex-wrap gap-2"><button data-tpl class="btn-ghost btn-sm">' + icon('download', 'w-4 h-4') + 'Unduh template</button><button data-pilih class="btn-primary btn-sm">' + icon('upload', 'w-4 h-4') + 'Pilih file CSV</button></div>' +
    '<p data-hasil class="mt-4 text-sm text-ink-2"></p><div class="mt-6 flex justify-end"><button data-tutup class="btn-ghost">Tutup</button></div></div>');
  $('[data-tutup]', d).onclick = () => d.close();
  $('[data-tpl]', d).onclick = () => unduhCsv('template-kontak.csv', ['nama', 'wa', 'email', 'segmen', 'tag'], [{ nama: 'Contoh Nama', wa: '081234567890', email: 'contoh@email.com', segmen: 'Prospek', tag: 'Seminar' }]);
  $('[data-pilih]', d).onclick = async () => {
    const file = await pilihFile('.csv,text/csv'); if (!file) return;
    const rows = bacaCsv(await file.text());
    if (!rows.length) return toast('File kosong atau format tidak dikenali.', 'error');
    const res = await sibuk($('[data-pilih]', d), 'Mengimport ' + rows.length + '…', () => api('crmImport', { rows }));
    $('[data-hasil]', d).textContent = res.message;
    if (res.success) el._segarkanSemua(); else toast(res.message, 'error');
  };
}

/* ---------- Laci detail kontak ---------- */
async function bukaKontak(id, halaman) {
  // Stage 4: detail kontak yang pernah dibuka disimpan di HP → tetap bisa dibuka & dicatat saat offline
  const simpanan = Store.get(userKey('kontak:' + id), null);
  if (simpanan) tampilKontak(simpanan.data, halaman); else bukaLaci('<div class="p-6 text-sm text-ink-4">Memuat kontak…</div>');
  const res = await api('crmDetail', { id }, { tries: navigator.onLine === false ? 1 : 3 });
  if (!res.success) {
    if (!simpanan) $('#laci').innerHTML = '<div class="p-6"><p class="text-sm text-danger">' + esc(res.network ? 'Tidak ada sinyal dan kontak ini belum pernah dibuka di perangkat ini.' : res.message) + '</p><button class="btn-ghost btn-sm mt-3" onclick="this.closest(\'dialog\').close()">Tutup</button></div>';
    return;
  }
  Store.set(userKey('kontak:' + id), { t: Date.now(), data: res.data });
  if ($('#laci').open) tampilKontak(res.data, halaman);
}
function tampilKontak(d, halaman) {
  const k = d.kontak, admin = bolehAdmin(), L = $('#laci');
  if (!L.open) bukaLaci('');
  const tertunda = Antrean.daftar().filter(x => x.action === 'crmInteraksi' && x.data.id === k.id);
  L.innerHTML = '<div class="flex h-full flex-col">' +
    '<div class="flex items-start justify-between gap-3 border-b border-line px-5 py-4"><div class="flex items-center gap-3"><span class="grid h-11 w-11 place-items-center rounded-full border border-line-2 text-sm">' + inisial(k.nama) + '</span>' +
    '<div><p class="font-medium">' + esc(k.nama) + '</p><p class="text-xs text-ink-4">' + esc(k.segmen) + ' · sumber ' + esc(k.sumber) + (k.optOut ? ' · <span class="text-danger">opt-out</span>' : '') + '</p></div></div>' +
    '<button data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="flex-1 space-y-5 overflow-y-auto px-5 py-5">' +
      '<div class="flex flex-wrap gap-2">' + (k.wa ? '<a class="btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/' + wa62(k.wa) + '">' + icon('chat', 'w-4 h-4') + 'WhatsApp</a><button data-salin="' + esc(k.wa) + '" class="btn-ghost btn-sm">' + icon('copy', 'w-4 h-4') + esc(k.wa) + '</button>' : '') +
      (k.email ? '<a class="btn-ghost btn-sm" href="mailto:' + esc(k.email) + '">' + icon('mail', 'w-4 h-4') + 'Email</a>' : '') + '</div>' +
      '<dl class="grid grid-cols-[7rem_1fr] gap-y-2 text-sm"><dt class="text-ink-4">Status WA</dt><dd>' + (k.wa ? badgeWA(k.statusWA) : '—') + '</dd>' +
      '<dt class="text-ink-4">Email</dt><dd class="break-all">' + esc(k.email || '—') + '</dd><dt class="text-ink-4">Pesan terkirim</dt><dd>' + k.jumlahPesan + (k.terakhir ? ' · terakhir ' + tgl(k.terakhir) : '') + '</dd>' +
      (k.info.perusahaan ? '<dt class="text-ink-4">Usaha</dt><dd>' + esc(k.info.perusahaan) + '</dd>' : '') + '</dl>' +
      (admin ? '<form data-edit class="space-y-3 rounded-xl border border-line p-4" novalidate><h3 class="text-sm font-medium">Ubah kontak</h3>' +
        '<div class="grid gap-3 sm:grid-cols-2"><input name="nama" class="field" value="' + esc(k.nama) + '" aria-label="Nama"><input name="wa" class="field font-mono" value="' + esc(k.wa) + '" placeholder="WhatsApp" aria-label="WhatsApp">' +
        '<input name="email" class="field" value="' + esc(k.email) + '" placeholder="Email" aria-label="Email"><select name="segmen" class="field" aria-label="Segmen">' + SEGMEN_OPSI.map(s => '<option' + (s === k.segmen ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
        '<input name="tag" class="field sm:col-span-2" value="' + esc(k.tag.join(', ')) + '" placeholder="Tag, pisahkan dengan koma" aria-label="Tag">' +
        '<textarea name="catatan" rows="2" class="field h-auto py-2.5 sm:col-span-2" placeholder="Catatan" aria-label="Catatan">' + esc(k.catatan) + '</textarea></div>' +
        '<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="optOut" class="switch"' + (k.optOut ? ' checked' : '') + '>Opt-out (tidak menerima blast; tagihan tetap terkirim)</label>' +
        (k.sumber === 'pelanggan' ? '<p class="text-[11px] text-ink-4">Nama, WA, dan email ikut diperbarui di data pelanggan.</p>' : '') +
        '<div class="flex justify-end"><button class="btn-primary btn-sm">Simpan</button></div></form>' : '') +
      (d.order.length ? '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Order</h3><div class="mt-2 space-y-2">' + d.order.map(o => '<button data-order="' + esc(o.id) + '" class="flex w-full items-center justify-between rounded-xl border border-line px-3 py-2.5 text-left text-sm hover:border-line-2"><span><span class="font-mono">' + esc(o.kode) + '</span> ' + chipStatus(o.status) + '</span><span class="font-mono">' + rupiah(o.total) + '</span></button>').join('') + '</div></section>' : '') +
      '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Catat interaksi</h3><form data-int class="mt-2 flex flex-col gap-2 sm:flex-row" novalidate>' +
        '<select name="kanal" class="field sm:w-36" aria-label="Jenis"><option>Telepon</option><option>WA Manual</option><option>Kunjungan</option><option>Email</option><option>Catatan</option></select>' +
        '<input name="ringkasan" class="field flex-1" placeholder="contoh: Tanya upgrade ke paket Advance" aria-label="Ringkasan"><button class="btn-ghost shrink-0">Catat</button></form></section>' +
      '<section><h3 class="text-xs uppercase tracking-[.15em] text-ink-4">Riwayat</h3><ol data-tl class="mt-3 space-y-3 border-l border-line pl-4">' +
        tertunda.map(t => '<li class="relative text-sm"><span class="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-warn"></span><p class="text-ink-2">' + esc(t.data.ringkasan) + '</p>' +
          '<p class="text-[11px] text-warn">' + esc(t.data.kanal) + ' · menunggu sinyal · ' + tgl(t.data.waktu) + '</p></li>').join('') +
        (d.timeline.length ? d.timeline.map(t => '<li class="relative text-sm"><span class="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full ' + (t.jenis === 'pesan' ? (t.status === 'Terkirim' ? 'bg-ok' : t.status === 'Gagal' ? 'bg-danger' : 'bg-warn') : 'bg-accent') + '"></span>' +
          '<p class="text-ink-2">' + esc(t.ringkasan) + '</p><p class="text-[11px] text-ink-4">' + esc(t.kanal) + (t.status ? ' · ' + esc(t.status) : '') + (t.oleh ? ' · ' + esc(t.oleh) : '') + ' · ' + tgl(t.waktu) + '</p></li>').join('')
          : '<li class="text-sm text-ink-4">Belum ada riwayat.</li>') + '</ol></section>' +
    '</div></div>';
  $$('[data-tutup]', L).forEach(b => b.onclick = () => L.close());
  $$('[data-salin]', L).forEach(b => b.onclick = () => salin(b.dataset.salin));
  $$('[data-order]', L).forEach(b => b.onclick = () => bukaDetailOrder(b.dataset.order, $('.page[data-page="order"]')));
  const fe = $('[data-edit]', L);
  if (fe) fe.onsubmit = async e => {
    e.preventDefault();
    const res = await sibuk(fe.querySelector('button'), 'Menyimpan…', () => api('crmSimpan', { id: k.id, nama: fe.elements.nama.value, wa: fe.elements.wa.value, email: fe.elements.email.value,
      segmen: fe.elements.segmen.value, tag: fe.elements.tag.value.split(','), catatan: fe.elements.catatan.value, optOut: fe.elements.optOut.checked }));
    toast(res.message, res.success ? 'ok' : 'error');
    if (res.success) { tampilKontak(Object.assign({}, d, { kontak: res.data }), halaman); halaman && halaman._segarkanSemua(); }
  };
  const fi = $('[data-int]', L);
  fi.onsubmit = async e => {
    e.preventDefault();
    if (!fi.elements.ringkasan.value.trim()) return toast('Isi ringkasan interaksi.', 'warn');
    // lewat Antrean: kalau sinyal hilang, catatan disimpan di HP dan dikirim otomatis saat online
    const res = await sibuk(fi.querySelector('button'), '…', () => Antrean.kirim('crmInteraksi', { id: k.id, kanal: fi.elements.kanal.value, ringkasan: fi.elements.ringkasan.value }, 'Interaksi ' + k.nama));
    if (!res.success) return toast(res.message, 'error');
    if (res.antre) { tampilKontak(d, halaman); toast(res.message, 'warn'); return; }
    d.timeline.unshift(res.data);
    Store.set(userKey('kontak:' + k.id), { t: Date.now(), data: d });
    tampilKontak(d, halaman); toast('Interaksi dicatat.');
  };
}

function formKontak(_, halaman) {
  const d = bukaDialog('<form class="p-6" novalidate><h2 class="text-base font-semibold">Tambah kontak</h2><p class="mt-1 text-xs text-ink-3">Untuk prospek yang belum pernah order (peserta seminar, calon klien). Pelanggan yang order masuk otomatis.</p>' +
    '<div class="mt-4 grid gap-3"><input name="nama" class="field" placeholder="Nama *" aria-label="Nama"><input name="wa" class="field font-mono" inputmode="tel" placeholder="WhatsApp (0812…)" aria-label="WhatsApp">' +
    '<input name="email" type="email" class="field" placeholder="Email" aria-label="Email"><select name="segmen" class="field" aria-label="Segmen">' + SEGMEN_OPSI.map(s => '<option' + (s === 'Prospek' ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
    '<input name="tag" class="field" placeholder="Tag (pisahkan koma)" aria-label="Tag"></div>' +
    '<p data-err class="mt-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="mt-6 flex justify-end gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>');
  const f = d.querySelector('form');
  $('[data-batal]', d).onclick = () => d.close();
  f.onsubmit = async e => {
    e.preventDefault();
    const res = await sibuk(f.querySelector('.btn-primary'), 'Menyimpan…', () => api('crmSimpan', { nama: f.elements.nama.value, wa: f.elements.wa.value, email: f.elements.email.value, segmen: f.elements.segmen.value, tag: f.elements.tag.value.split(',') }));
    if (!res.success) { const er = $('[data-err]', d); er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close(); toast(res.message); halaman._segarkanSemua();
  };
}
