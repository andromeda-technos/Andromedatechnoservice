/**
 * js/panel-laporan.js — Menu Laporan (Stage 6).
 *
 * Isi halaman:
 *   1. Pilih rentang (Bulan ini · 30 hari · 6 bulan · Tahun ini · Pilih tanggal).
 *   2. Angka utama, grafik batang per hari/bulan (pemasukan & pesanan), status pesanan, produk teratas,
 *      metode bayar, sumber pesanan, status proyek.
 *   3. Tabel detail (Order · Pemasukan · Tagihan langganan) + unduh CSV / Excel / PDF.
 *
 * Batas peran mengikuti server: staff hanya menerima jumlah (tanpa angka uang) dan tidak melihat tabel
 * detail/ekspor. Admin & owner melihat semuanya. Server yang menyaring, bukan tampilan ini.
 *
 * Grafik digambar sendiri dengan SVG (tanpa pustaka grafik): satu warna aksen, sumbu & garis bantu tipis,
 * tooltip saat disentuh/diarahkan, dan tombol "Lihat sebagai tabel" supaya angkanya tetap bisa dibaca
 * tanpa warna. Pustaka Excel (SheetJS) dan PDF (jsPDF) baru dimuat saat tombol unduh ditekan.
 */

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const JENIS_DETAIL = { order: 'Order', pemasukan: 'Pemasukan', tagihan: 'Tagihan langganan' };
const LABEL_PROYEK = { todo: 'Antre', in_progress: 'Dikerjakan', review: 'Review', done: 'Selesai', hold: 'Ditunda', batal: 'Batal' };

const ymdLokal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function rentangPreset(p) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  if (p === 'bulan') return { dari: ymdLokal(new Date(y, m, 1)), sampai: ymdLokal(now) };
  if (p === '30') return { dari: ymdLokal(new Date(y, m, now.getDate() - 29)), sampai: ymdLokal(now) };
  if (p === 'tahun') return { dari: y + '-01-01', sampai: ymdLokal(now) };
  return { dari: ymdLokal(new Date(y, m - 5, 1)), sampai: ymdLokal(now) };          // 6 bulan
}
/** Label sumbu: "2026-12" → "Des 26", "2026-12-05" → "5 Des" */
function labelEmber(k, panjang) {
  const p = k.split('-'), b = BULAN_PENDEK[Number(p[1]) - 1];
  if (p.length === 2) return panjang ? b + ' ' + p[0] : b + (p[1] === '01' ? ' ' + p[0].slice(2) : '');
  return Number(p[2]) + ' ' + b + (panjang ? ' ' + p[0] : '');
}
const ringkasRp = n => n >= 1e9 ? (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' M' : n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n);

/** Skala "rapi" untuk sumbu Y: 0, langkah, 2×langkah … ≥ maks */
function skalaRapi(maks, n = 4) {
  if (maks <= 0) return { atas: n, langkah: 1 };
  const kasar = maks / n, pangkat = Math.pow(10, Math.floor(Math.log10(kasar)));
  const langkah = [1, 2, 2.5, 5, 10].map(x => x * pangkat).find(x => x >= kasar);
  return { atas: langkah * n, langkah };
}

/**
 * Grafik batang SVG satu seri. data = [{k, v, tip:[[label, nilai]]}], fmt = format angka sumbu.
 * Batang tipis berujung bulat 4px di atas, menempel ke garis dasar, jarak antar batang ≥ 2px.
 */
function grafikBatang(data, fmt, lebarLayar) {
  // viewBox = lebar layar sebenarnya, supaya teks sumbu tetap 11px (tidak ikut mengecil di HP)
  const W = Math.max(280, Math.round(lebarLayar || 640)), H = 220, kiri = 66, kanan = 8, atas = 12, bawah = 26;
  const pw = W - kiri - kanan, ph = H - atas - bawah, n = data.length || 1;
  const maks = Math.max(0, ...data.map(d => d.v)), sk = skalaRapi(maks);
  const slot = pw / n, lebar = Math.max(2, Math.min(28, slot * 0.6)), r = Math.min(4, lebar / 2);
  const y = v => atas + ph - (v / sk.atas) * ph;
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="h-auto w-full" role="img" aria-label="Grafik batang">';
  for (let v = 0; v <= sk.atas + 1e-9; v += sk.langkah) {
    const yy = y(v).toFixed(1);
    s += '<line x1="' + kiri + '" x2="' + (W - kanan) + '" y1="' + yy + '" y2="' + yy + '" stroke="#2A2A31" stroke-width="1"' + (v ? ' stroke-dasharray="2 4"' : '') + '/>';
    s += '<text x="' + (kiri - 8) + '" y="' + (Number(yy) + 4) + '" text-anchor="end" font-size="11" fill="#8A8F98" font-family="ui-monospace,monospace">' + esc(fmt(v)) + '</text>';
  }
  const tiap = Math.ceil(n / Math.max(3, Math.floor(pw / 56)));                                       // maksimal ±8 label sumbu X supaya tidak bertumpuk
  data.forEach((d, i) => {
    const cx = kiri + slot * i + slot / 2, x = cx - lebar / 2, y0 = y(0), y1 = y(d.v), h = y0 - y1;
    if (d.v > 0) {
      const rr = Math.min(r, h);
      s += '<path d="M' + x.toFixed(1) + ' ' + y0.toFixed(1) + 'V' + (y1 + rr).toFixed(1) + 'Q' + x.toFixed(1) + ' ' + y1.toFixed(1) + ' ' + (x + rr).toFixed(1) + ' ' + y1.toFixed(1) +
        'H' + (x + lebar - rr).toFixed(1) + 'Q' + (x + lebar).toFixed(1) + ' ' + y1.toFixed(1) + ' ' + (x + lebar).toFixed(1) + ' ' + (y1 + rr).toFixed(1) + 'V' + y0.toFixed(1) + 'Z" fill="#8BD3FF" data-batang="' + i + '"/>';
    }
    if (i % tiap === 0) s += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="#8A8F98">' + esc(labelEmber(d.k)) + '</text>';
    // area sentuh selebar slot penuh (lebih besar dari batangnya) untuk tooltip
    s += '<rect x="' + (kiri + slot * i).toFixed(1) + '" y="' + atas + '" width="' + slot.toFixed(1) + '" height="' + ph + '" fill="transparent" data-i="' + i + '"/>';
  });
  return s + '</svg>';
}

/** Pasang tooltip + sorotan pada wadah grafik. */
function pasangTooltip(wadah, data) {
  const tip = $('[data-tip]', wadah), svg = $('svg', wadah);
  if (!svg) return;
  const sembunyi = () => { tip.classList.add('hidden'); $$('[data-batang]', svg).forEach(b => b.setAttribute('fill', '#8BD3FF')); };
  const tampil = e => {
    const t = e.target.closest('[data-i]'); if (!t) return sembunyi();
    const i = Number(t.dataset.i), d = data[i];
    $$('[data-batang]', svg).forEach(b => b.setAttribute('fill', Number(b.dataset.batang) === i ? '#C7EAFF' : '#8BD3FF'));
    tip.innerHTML = '<p class="font-medium text-ink">' + esc(labelEmber(d.k, true)) + '</p>' + d.tip.map(([l, v]) => '<p class="flex justify-between gap-4"><span class="text-ink-3">' + esc(l) + '</span><span class="font-mono text-ink">' + esc(v) + '</span></p>').join('');
    tip.classList.remove('hidden');
    const kotak = wadah.getBoundingClientRect(), rr = t.getBoundingClientRect();
    const x = Math.min(Math.max(rr.left - kotak.left + rr.width / 2 - tip.offsetWidth / 2, 0), kotak.width - tip.offsetWidth);
    tip.style.left = x + 'px'; tip.style.top = '0px';
  };
  svg.addEventListener('pointermove', tampil);
  svg.addEventListener('pointerdown', tampil);
  svg.addEventListener('pointerleave', sembunyi);
}

const GRAFIK = {};
function gambarGrafik(g) {
  const x = GRAFIK[g.dataset.grafik], wadah = $('[data-svg]', g); if (!x || !wadah) return;
  wadah.innerHTML = grafikBatang(x.data, x.fmt, wadah.clientWidth);
  pasangTooltip($('[data-wadah]', g), x.data);
}
function kartuGrafik(judul, ket, data, fmt, kolomTabel) {
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  GRAFIK[id] = { data, fmt };
  const kosong = !data.some(d => d.v > 0);
  return '<section class="card p-4 sm:p-5" data-grafik="' + id + '">' +
    '<div class="flex flex-wrap items-start justify-between gap-2"><div><h3 class="text-sm font-medium">' + esc(judul) + '</h3><p class="text-xs text-ink-4">' + esc(ket) + '</p></div>' +
    '<button type="button" data-tabel-grafik class="btn-ghost btn-sm">Lihat sebagai tabel</button></div>' +
    '<div class="relative mt-3" data-wadah>' + (kosong ? '<p class="py-12 text-center text-sm text-ink-4">Belum ada data di rentang ini.</p>' : '<div data-svg class="min-h-[220px]"></div>') +
    '<div data-tip class="pointer-events-none absolute z-10 hidden min-w-[10rem] rounded-xl border border-line-2 bg-surface/95 p-3 text-xs shadow-xl"></div></div>' +
    '<div data-tabel class="mt-3 hidden max-h-72 overflow-auto"><table class="tbl"><thead><tr><th>Periode</th>' + kolomTabel.map(k => '<th class="text-right">' + esc(k) + '</th>').join('') + '</tr></thead><tbody>' +
    data.map(d => '<tr><td>' + esc(labelEmber(d.k, true)) + '</td>' + d.tip.map(t => '<td class="text-right font-mono">' + esc(t[1]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></section>';
}

/** Daftar batang horizontal (status, metode, produk): label + angka selalu tertulis, batang hanya pelengkap. */
function daftarBatang(items, fmt) {
  const maks = Math.max(1, ...items.map(x => x.v));
  return items.map(x => '<div class="py-1.5"><div class="flex items-baseline justify-between gap-3 text-sm"><span class="min-w-0 truncate text-ink-2">' + esc(x.l) + '</span><span class="font-mono text-ink">' + esc(fmt(x.v)) + '</span></div>' +
    '<div class="mt-1 h-1.5 rounded-full bg-surface"><div class="h-1.5 rounded-full bg-accent" style="width:' + (x.v ? Math.max(2, x.v / maks * 100) : 0) + '%"></div></div></div>').join('');
}

registerPage('laporan', {
  judul: 'Laporan', menu: { label: 'Laporan', icon: 'chart', urut: 6 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Laporan</h1><p class="mt-1 text-sm text-ink-3" data-ket>Pesanan, pemasukan, dan langganan dalam satu layar.</p></div>
      <button data-segar class="btn-ghost h-10 px-3" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button>
    </div>
    <div class="mt-5 flex flex-wrap items-center gap-2">
      <div class="seg max-w-full overflow-x-auto [&>button]:whitespace-nowrap" data-preset>
        <button data-p="bulan">Bulan ini</button><button data-p="30">30 hari</button><button data-p="6">6 bulan</button><button data-p="tahun">Tahun ini</button><button data-p="kustom">Pilih tanggal</button>
      </div>
      <div data-kustom class="hidden flex-wrap items-center gap-2">
        <input type="date" data-dari class="field h-10 w-auto" aria-label="Dari tanggal"><span class="text-ink-4">s.d.</span>
        <input type="date" data-sampai class="field h-10 w-auto" aria-label="Sampai tanggal">
        <button data-terap class="btn-primary btn-sm h-10">Terapkan</button>
      </div>
    </div>
    <p data-info class="mt-3 text-xs text-ink-4"></p>
    <div data-isi class="mt-4"><div class="card p-6 text-sm text-ink-4">Memuat…</div></div>
    <section data-detail class="mt-8 hidden">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="seg max-w-full overflow-x-auto [&>button]:whitespace-nowrap" data-jenis><button data-j="order">Order</button><button data-j="pemasukan">Pemasukan</button><button data-j="tagihan">Tagihan langganan</button></div>
        <div class="flex flex-wrap gap-2">
          <button data-unduh="csv" class="btn-ghost btn-sm">${icon('download', 'w-4 h-4')}CSV</button>
          <button data-unduh="xlsx" class="btn-ghost btn-sm">${icon('download', 'w-4 h-4')}Excel</button>
          <button data-unduh="pdf" class="btn-ghost btn-sm">${icon('download', 'w-4 h-4')}PDF</button>
        </div>
      </div>
      <input data-cari type="search" class="field mt-3 h-10" placeholder="Cari di tabel (nama, kode, produk…)" aria-label="Cari di tabel">
      <div data-tabel-detail class="card mt-3 overflow-x-auto"></div>
    </section>`,
  init(el) {
    el._f = Object.assign({ preset: '6' }, rentangPreset('6'));
    el._jenis = 'order'; el._cari = ''; el._semua = false;
    const fmtRp = v => 'Rp ' + ringkasRp(v), angka = v => Number(v).toLocaleString('id-ID');

    const renderRingkas = d => {
      el._data = d;
      const k = d.kpi, r = d.rentang;
      $('[data-info]', el).textContent = 'Periode ' + tgl(r.dari, false) + ' s.d. ' + tgl(r.sampai, false) + ' · per ' + (r.kelompok === 'hari' ? 'hari' : 'bulan') + (d.uang ? '' : ' · tampilan staff (tanpa angka uang)');
      const kpi = (l, v, ket) => '<div class="card p-4"><p class="text-xs text-ink-4">' + esc(l) + '</p><p class="mt-1 font-mono text-lg">' + esc(v) + '</p>' + (ket ? '<p class="mt-0.5 text-[11px] text-ink-4">' + esc(ket) + '</p>' : '') + '</div>';
      const kpis = d.uang ? [
        kpi('Pemasukan', rupiah(k.pemasukan), 'Order ' + ringkasRp(k.pemasukanOrder) + ' · langganan ' + ringkasRp(k.pemasukanLangganan)),
        kpi('Order lunas', angka(k.orderLunas), 'dari ' + angka(k.orderMasuk) + ' order masuk'),
        kpi('Rata-rata per order', rupiah(k.rataOrder)),
        kpi('Belum dibayar', rupiah(k.piutang), 'order menunggu bayar (saat ini)'),
        kpi('Langganan per bulan', rupiah(k.langgananPerBulan), angka(k.langgananAktif) + ' langganan aktif'),
        kpi('Konversi', k.konversi + '%', 'order jadi lunas (draft tidak dihitung)')
      ] : [
        kpi('Order masuk', angka(k.orderMasuk)), kpi('Order lunas', angka(k.orderLunas)), kpi('Konversi', k.konversi + '%'),
        kpi('Pelanggan baru', angka(k.pelangganBaru)), kpi('Langganan aktif', angka(k.langgananAktif)), kpi('Tagihan terlambat', angka(k.tagihanTelat))
      ];
      const grafik = [];
      if (d.uang) grafik.push(kartuGrafik('Pemasukan', 'Uang masuk per ' + (r.kelompok === 'hari' ? 'hari' : 'bulan') + ' (order lunas + tagihan langganan lunas)',
        d.seri.map(s => ({ k: s.label, v: s.pemasukanOrder + s.pemasukanLangganan, tip: [['Total', rupiah(s.pemasukanOrder + s.pemasukanLangganan)], ['Order', rupiah(s.pemasukanOrder)], ['Langganan', rupiah(s.pemasukanLangganan)]] })),
        fmtRp, ['Total', 'Order', 'Langganan']));
      grafik.push(kartuGrafik('Pesanan masuk', 'Order dibuat per ' + (r.kelompok === 'hari' ? 'hari' : 'bulan') + ', semua status',
        d.seri.map(s => ({ k: s.label, v: s.order, tip: [['Order masuk', angka(s.order)], ['Lunas di periode ini', angka(s.lunas)]] })),
        v => angka(v), ['Order masuk', 'Lunas']));

      const status = ['pending_payment', 'paid', 'in_progress', 'delivered', 'draft', 'cancelled'].map(s => ({ l: STATUS_LABEL[s] || s, v: d.status[s] || 0 }));
      const produk = d.produk.length ? '<table class="tbl"><thead><tr><th>Produk</th><th class="text-right">Unit</th>' + (d.uang ? '<th class="text-right">Omzet lunas</th>' : '') + '</tr></thead><tbody>' +
        d.produk.map(p => '<tr><td class="max-w-[14rem] truncate">' + esc(p.nama) + '</td><td class="text-right font-mono">' + angka(p.unit) + '</td>' + (d.uang ? '<td class="text-right font-mono">' + rupiah(p.omzet) + '</td>' : '') + '</tr>').join('') + '</tbody></table>'
        : '<p class="py-6 text-center text-sm text-ink-4">Belum ada produk terjual di rentang ini.</p>';
      const proyekKeys = Object.keys(d.proyek);
      const proyek = proyekKeys.length ? daftarBatang(proyekKeys.map(s => ({ l: LABEL_PROYEK[s] || s, v: d.proyek[s] })), angka)
        : '<p class="text-sm text-ink-4">Belum ada proyek. Proyek dibuat otomatis di Workspace saat order lunas.</p>';
      const total = d.sumber.checkout + d.sumber.admin;

      $('[data-isi]', el).innerHTML =
        '<div class="grid grid-cols-2 gap-3 lg:grid-cols-3">' + kpis.join('') + '</div>' +
        '<div class="mt-4 grid gap-4 xl:grid-cols-2">' + grafik.join('') + '</div>' +
        '<div class="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">' +
          '<section class="card p-4 sm:p-5"><h3 class="text-sm font-medium">Status pesanan</h3><p class="text-xs text-ink-4">Order yang dibuat di rentang ini</p><div class="mt-3">' + daftarBatang(status, angka) + '</div></section>' +
          '<section class="card p-4 sm:p-5 xl:col-span-2"><h3 class="text-sm font-medium">Produk teratas</h3><p class="text-xs text-ink-4">' + (d.uang ? 'Urut omzet dari order lunas' : 'Urut jumlah unit') + ', maksimal 10</p><div class="mt-2 overflow-x-auto">' + produk + '</div></section>' +
          (d.uang ? '<section class="card p-4 sm:p-5"><h3 class="text-sm font-medium">Metode bayar</h3><p class="text-xs text-ink-4">Uang masuk per metode</p><div class="mt-3">' +
            (d.metode.length ? daftarBatang(d.metode.map(m => ({ l: m.nama, v: m.jumlah })), v => rupiah(v)) : '<p class="text-sm text-ink-4">Belum ada pembayaran.</p>') + '</div></section>' : '') +
          '<section class="card p-4 sm:p-5"><h3 class="text-sm font-medium">Sumber pesanan</h3><div class="mt-3">' +
            daftarBatang([{ l: 'Checkout katalog', v: d.sumber.checkout }, { l: 'Dibuat admin', v: d.sumber.admin }], v => angka(v) + (total ? ' · ' + Math.round(v / total * 100) + '%' : '')) + '</div>' +
            (d.uang ? '<dl class="mt-4 grid grid-cols-2 gap-y-2 text-sm"><dt class="text-ink-4">Diskon kupon</dt><dd class="text-right font-mono">' + rupiah(k.diskonKupon) + '</dd><dt class="text-ink-4">Kupon terpakai</dt><dd class="text-right font-mono">' + angka(k.kuponTerpakai) + '</dd><dt class="text-ink-4">Ongkir ditagihkan</dt><dd class="text-right font-mono">' + rupiah(k.ongkir) + '</dd></dl>' : '') + '</section>' +
          '<section class="card p-4 sm:p-5"><h3 class="text-sm font-medium">Langganan & proyek</h3><dl class="mt-3 grid grid-cols-2 gap-y-2 text-sm">' +
            '<dt class="text-ink-4">Langganan baru</dt><dd class="text-right font-mono">' + angka(k.langgananBaru) + '</dd><dt class="text-ink-4">Berhenti</dt><dd class="text-right font-mono">' + angka(k.langgananBerhenti) + '</dd>' +
            '<dt class="text-ink-4">Tagihan terlambat</dt><dd class="text-right font-mono">' + angka(k.tagihanTelat) + (d.uang ? ' · ' + ringkasRp(k.nilaiTelat) : '') + '</dd><dt class="text-ink-4">Pelanggan baru</dt><dd class="text-right font-mono">' + angka(k.pelangganBaru) + '</dd></dl>' +
            '<h4 class="mt-4 text-xs uppercase tracking-[.15em] text-ink-4">Status proyek</h4><div class="mt-2">' + proyek + '</div></section>' +
        '</div>';
      $$('[data-grafik]', el).forEach(g => {
        gambarGrafik(g);
        $('[data-tabel-grafik]', g).onclick = e => { const t = $('[data-tabel]', g), buka = t.classList.toggle('hidden'); e.target.textContent = buka ? 'Lihat sebagai tabel' : 'Tutup tabel'; };
      });
    };

    el._muat = force => {
      const f = el._f;
      return swr('laporan:' + f.dari + ':' + f.sampai, 'laporan', { dari: f.dari, sampai: f.sampai }, renderRingkas, { force, fresh: 60000, onError: r => {
        $('[data-isi]', el).innerHTML = '<div class="card p-6 text-sm"><p class="text-danger">' + esc(r.message) + '</p><button data-ulang class="btn-ghost btn-sm mt-3">Coba lagi</button></div>';
        $('[data-ulang]', el).onclick = () => el._muat(true);
      } }).then(() => { if (RANK[peran()] >= RANK.admin) el._muatDetail(force); });
    };

    /* ---------- Tabel detail + ekspor (admin/owner) ---------- */
    const sel = (x, k) => k.rp ? rupiah(x[k.key]) : k.key === 'status' ? (STATUS_LABEL[x.status] || x.status) : x[k.key];
    const cocok = x => !el._cari || Object.values(x).join(' ').toLowerCase().includes(el._cari);
    el._renderDetail = () => {
      const d = el._detail, wadah = $('[data-tabel-detail]', el);
      if (!d) { wadah.innerHTML = '<p class="p-6 text-sm text-ink-4">Memuat…</p>'; return; }
      const rows = d.rows.filter(cocok), tampil = el._semua ? rows : rows.slice(0, 50);
      wadah.innerHTML = rows.length ? '<table class="tbl min-w-[56rem]"><thead><tr>' + d.kolom.map(k => '<th' + (k.rp ? ' class="text-right"' : '') + '>' + esc(k.label) + '</th>').join('') + '</tr></thead><tbody>' +
        tampil.map(x => '<tr>' + d.kolom.map(k => '<td class="' + (k.rp ? 'whitespace-nowrap text-right font-mono' : k.key === 'produk' || k.key === 'keterangan' || k.key === 'nama' ? 'max-w-[16rem] truncate' : 'whitespace-nowrap') + '">' + esc(sel(x, k)) + '</td>').join('') + '</tr>').join('') +
        '</tbody><tfoot><tr>' + d.kolom.map((k, i) => '<td class="whitespace-nowrap border-t border-line-2 py-3 font-medium ' + (k.rp ? 'text-right font-mono' : '') + '">' + (k.rp ? esc(rupiah(rows.reduce((a, x) => a + (Number(x[k.key]) || 0), 0))) : i === 0 ? 'Total ' + rows.length + ' baris' : '') + '</td>').join('') + '</tr></tfoot></table>' +
        (rows.length > tampil.length ? '<div class="p-3 text-center"><button data-semua class="btn-ghost btn-sm">Tampilkan semua ' + rows.length + ' baris</button></div>' : '')
        : '<p class="p-8 text-center text-sm text-ink-4">' + (d.rows.length ? 'Tidak ada baris yang cocok.' : 'Tidak ada data ' + JENIS_DETAIL[d.jenis].toLowerCase() + ' di rentang ini.') + '</p>';
      const b = $('[data-semua]', wadah); if (b) b.onclick = () => { el._semua = true; el._renderDetail(); };
    };
    el._muatDetail = async force => {
      $('[data-detail]', el).classList.remove('hidden');
      $$('[data-j]', el).forEach(b => b.classList.toggle('aktif', b.dataset.j === el._jenis));
      const f = el._f;
      await swr('lapdetail:' + el._jenis + ':' + f.dari + ':' + f.sampai, 'laporanDetail', { jenis: el._jenis, dari: f.dari, sampai: f.sampai },
        d => { el._detail = d; el._renderDetail(); }, { force, fresh: 60000, onError: r => { $('[data-tabel-detail]', el).innerHTML = '<p class="p-6 text-sm text-danger">' + esc(r.message) + '</p>'; } });
    };
    $('[data-jenis]', el).onclick = e => {
      const b = e.target.closest('[data-j]'); if (!b || b.dataset.j === el._jenis) return;
      el._jenis = b.dataset.j; el._semua = false; el._detail = null; el._renderDetail(); el._muatDetail();
    };
    let tc; $('[data-cari]', el).oninput = e => { clearTimeout(tc); tc = setTimeout(() => { el._cari = e.target.value.trim().toLowerCase(); el._semua = false; el._renderDetail(); }, 250); };

    $('[data-detail]', el).addEventListener('click', async e => {
      const b = e.target.closest('[data-unduh]'); if (!b) return;
      const format = b.dataset.unduh, f = el._f;
      await sibuk(b, 'Menyiapkan…', async () => { try {
        // Ambil ulang dengan tanda ekspor → server mencatat siapa mengunduh apa (data pribadi pelanggan)
        const res = await api('laporanDetail', { jenis: el._jenis, dari: f.dari, sampai: f.sampai, ekspor: true, format });
        if (!res.success) return toast(res.message, 'error');
        const d = res.data, rows = d.rows.filter(cocok);
        const nama = 'laporan-' + d.jenis + '-' + d.rentang.dari + '_' + d.rentang.sampai;
        if (format === 'csv') unduhCsvLaporan(d, rows, nama);
        else if (format === 'xlsx') await unduhXlsx(d, rows, nama, el._data);
        else await unduhPdfLaporan(d, rows, nama, el._data);
        toast('File ' + format.toUpperCase() + ' diunduh (' + rows.length + ' baris).');
      } catch (err) { toast(err.message || 'Gagal membuat file.', 'error'); } });
    });

    /* ---------- Filter rentang ---------- */
    const tandai = () => $$('[data-p]', el).forEach(b => b.classList.toggle('aktif', b.dataset.p === el._f.preset));
    $('[data-preset]', el).onclick = e => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      const kustom = b.dataset.p === 'kustom';
      $('[data-kustom]', el).classList.toggle('hidden', !kustom); $('[data-kustom]', el).classList.toggle('flex', kustom);
      if (kustom) { el._f.preset = 'kustom'; tandai(); $('[data-dari]', el).value = el._f.dari; $('[data-sampai]', el).value = el._f.sampai; return; }
      el._f = Object.assign({ preset: b.dataset.p }, rentangPreset(b.dataset.p)); tandai(); el._detail = null; el._muat();
    };
    $('[data-terap]', el).onclick = () => {
      const dari = $('[data-dari]', el).value, sampai = $('[data-sampai]', el).value;
      if (!dari || !sampai) return toast('Isi kedua tanggal dulu.', 'warn');
      el._f = { preset: 'kustom', dari, sampai }; el._detail = null; el._muat();
    };
    $('[data-segar]', el).onclick = () => el._muat(true);
    let tr; addEventListener('resize', () => { clearTimeout(tr); tr = setTimeout(() => { if (!el.hidden) $$('[data-grafik]', el).forEach(gambarGrafik); }, 200); });
    tandai();
  },
  show(el) { el._muat(); }
});

/* ---------- Ekspor ---------- */
function simpanBlob(blob, nama) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const nilaiEkspor = (x, k) => k.key === 'status' ? (STATUS_LABEL[x.status] || x.status) : x[k.key] ?? '';

/** CSV dengan pemisah titik koma + BOM: langsung rapi saat dibuka Excel berbahasa Indonesia. */
function unduhCsvLaporan(d, rows, nama) {
  const sel = v => { const s = String(v ?? ''); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const isi = [d.kolom.map(k => sel(k.label)).join(';')].concat(rows.map(x => d.kolom.map(k => sel(nilaiEkspor(x, k))).join(';')));
  simpanBlob(new Blob(['\ufeff' + isi.join('\r\n')], { type: 'text/csv;charset=utf-8' }), nama + '.csv');
}

/** Excel (.xlsx) dibuat di browser dengan SheetJS (hanya menulis file, tidak membaca file dari luar). */
async function unduhXlsx(d, rows, nama, ringkas) {
  await muatSkrip('js/vendor/xlsx.mini.min.js', () => window.XLSX);
  const wb = XLSX.utils.book_new();
  const aoa = [d.kolom.map(k => k.label)].concat(rows.map(x => d.kolom.map(k => nilaiEkspor(x, k))));
  aoa.push(d.kolom.map((k, i) => k.rp ? rows.reduce((a, x) => a + (Number(x[k.key]) || 0), 0) : i === 0 ? 'TOTAL (' + rows.length + ' baris)' : ''));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = d.kolom.map(k => ({ wch: Math.min(40, Math.max(k.label.length, ...rows.slice(0, 200).map(x => String(nilaiEkspor(x, k)).length)) + 2) }));
  d.kolom.forEach((k, c) => { if (!k.rp) return; for (let r = 1; r < aoa.length; r++) { const a = ws[XLSX.utils.encode_cell({ r, c })]; if (a && a.t === 'n') a.z = '#,##0'; } });
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 2, c: d.kolom.length - 1 } }) };
  XLSX.utils.book_append_sheet(wb, ws, JENIS_DETAIL[d.jenis].slice(0, 31));
  if (ringkas && ringkas.uang) {
    const k = ringkas.kpi;
    const rs = XLSX.utils.aoa_to_sheet([['Ringkasan', d.rentang.dari + ' s.d. ' + d.rentang.sampai], [], ['Pemasukan', k.pemasukan], ['  dari order', k.pemasukanOrder], ['  dari langganan', k.pemasukanLangganan],
      ['Order masuk', k.orderMasuk], ['Order lunas', k.orderLunas], ['Order batal', k.orderBatal], ['Konversi (%)', k.konversi], ['Rata-rata per order', k.rataOrder], ['Belum dibayar (saat ini)', k.piutang],
      ['Diskon kupon', k.diskonKupon], ['Langganan aktif', k.langgananAktif], ['Langganan per bulan', k.langgananPerBulan], ['Pelanggan baru', k.pelangganBaru], [],
      ['Periode', 'Pemasukan order', 'Pemasukan langganan', 'Order masuk', 'Order lunas']].concat(ringkas.seri.map(s => [s.label, s.pemasukanOrder, s.pemasukanLangganan, s.order, s.lunas])));
    rs['!cols'] = [{ wch: 26 }, { wch: 18 }, { wch: 20 }, { wch: 12 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, rs, 'Ringkasan');
  }
  XLSX.writeFile(wb, nama + '.xlsx');
}

/** PDF A4 mendatar: kop (nama merek teks), periode, angka utama, tabel bersambung antar halaman + nomor halaman. */
async function unduhPdfLaporan(d, rows, nama, ringkas) {
  await muatSkrip('js/vendor/jspdf.umd.min.js', () => window.jspdf);
  const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' }), W = 297, H = 210, M = 12;
  const judul = 'Laporan ' + JENIS_DETAIL[d.jenis];
  pdf.setFillColor(10, 10, 12); pdf.rect(0, 0, W, 5, 'F'); pdf.setFillColor(139, 211, 255); pdf.rect(0, 5, W, 0.7, 'F');
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(10); pdf.text(latin_(d.usaha.nama).toUpperCase(), M, 15);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(110); if (d.usaha.alamat) pdf.text(latin_(d.usaha.alamat), M, 19.5, { maxWidth: 150 });
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.setTextColor(10); pdf.text(latin_(judul.toUpperCase()), W - M, 15, { align: 'right' });
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(90);
  pdf.text('Periode ' + tglPdf(d.rentang.dari) + ' s.d. ' + tglPdf(d.rentang.sampai) + '  -  dicetak ' + tglPdf(new Date().toISOString()), W - M, 20, { align: 'right' });
  let y = 27;
  if (ringkas && ringkas.uang) {
    const k = ringkas.kpi, kotak = [['Pemasukan', rpPdf(k.pemasukan)], ['Order lunas', k.orderLunas + ' dari ' + k.orderMasuk], ['Rata-rata order', rpPdf(k.rataOrder)], ['Belum dibayar', rpPdf(k.piutang)], ['Langganan / bulan', rpPdf(k.langgananPerBulan)]];
    const lw = (W - 2 * M - 4 * 3) / 5;
    kotak.forEach(([l, v], i) => {
      const x = M + i * (lw + 3); pdf.setDrawColor(225); pdf.roundedRect(x, y, lw, 13, 1.5, 1.5);
      pdf.setFontSize(7.5); pdf.setTextColor(120); pdf.text(l, x + 3, y + 4.8); pdf.setFontSize(10.5); pdf.setTextColor(10); pdf.setFont('helvetica', 'bold'); pdf.text(latin_(v), x + 3, y + 10.2); pdf.setFont('helvetica', 'normal');
    });
    y += 19;
  }
  // Lebar kolom sebanding panjang isi, dijepit supaya muat di halaman
  const lebarAsli = d.kolom.map(k => Math.min(46, Math.max(k.label.length * 1.9, ...rows.slice(0, 300).map(x => String(k.rp ? rpPdf(x[k.key]) : nilaiEkspor(x, k)).length * 1.55)) + 4));
  const skala = (W - 2 * M) / lebarAsli.reduce((a, b) => a + b, 0), lebar = lebarAsli.map(w => w * skala);
  const kepala = () => {
    pdf.setFillColor(242, 243, 245); pdf.rect(M, y, W - 2 * M, 7, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7.5); pdf.setTextColor(60);
    let x = M; d.kolom.forEach((k, i) => { pdf.text(latin_(k.label), k.rp ? x + lebar[i] - 2 : x + 2, y + 4.7, { align: k.rp ? 'right' : 'left' }); x += lebar[i]; });
    pdf.setFont('helvetica', 'normal'); y += 7;
  };
  const potong = (s, w) => { s = latin_(s); if (pdf.getTextWidth(s) <= w) return s; while (s.length > 1 && pdf.getTextWidth(s + '...') > w) s = s.slice(0, -1); return s + '...'; };
  kepala();
  pdf.setFontSize(7.5);
  rows.forEach((x, n) => {
    if (y > H - 16) { pdf.addPage(); y = 14; kepala(); pdf.setFontSize(7.5); }
    if (n % 2) { pdf.setFillColor(250, 250, 251); pdf.rect(M, y, W - 2 * M, 6, 'F'); }
    pdf.setTextColor(25);
    let cx = M; d.kolom.forEach((k, i) => { const v = k.rp ? rpPdf(x[k.key]) : String(nilaiEkspor(x, k)); pdf.text(potong(v, lebar[i] - 4), k.rp ? cx + lebar[i] - 2 : cx + 2, y + 4.1, { align: k.rp ? 'right' : 'left' }); cx += lebar[i]; });
    y += 6;
  });
  if (y > H - 20) { pdf.addPage(); y = 14; }
  pdf.setDrawColor(180); pdf.line(M, y + 1, W - M, y + 1); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(10);
  let cx = M; d.kolom.forEach((k, i) => { if (k.rp) pdf.text(rpPdf(rows.reduce((a, r) => a + (Number(r[k.key]) || 0), 0)), cx + lebar[i] - 2, y + 6, { align: 'right' }); else if (i === 0) pdf.text('Total ' + rows.length + ' baris', cx + 2, y + 6); cx += lebar[i]; });
  const hal = pdf.getNumberOfPages();
  for (let i = 1; i <= hal; i++) { pdf.setPage(i); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(140); pdf.text(latin_(judul) + '  -  halaman ' + i + ' dari ' + hal, W - M, H - 6, { align: 'right' }); }
  pdf.save(nama + '.pdf');
}
