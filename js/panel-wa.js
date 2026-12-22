/**
 * js/panel-wa.js — Halaman WhatsApp & Notifikasi (Stage 2), 3 tab:
 *   1. Blast      : pilih penerima (CRM / manual / dari centang di Pelanggan) → tulis pesan → kirim per batch.
 *   2. Antrean    : semua pesan otomatis & blast beserta statusnya, tombol proses sekarang & ulangi yang gagal.
 *   3. Konfigurasi: (owner) token Fonnte, saklar WA/email, matriks notifikasi per kejadian + template pesan.
 *
 * Pesan tidak dikirim langsung dari browser. Server menaruhnya di antrean, lalu trigger tiap 1 menit
 * yang mengirim ke Fonnte. Jadi halaman boleh ditutup; blast tetap jalan 1 batch per menit.
 * Tombol "Kirim batch berikutnya" hanya mempercepat.
 */

const VAR_BLAST = ['{nama}', '{brand}'];

registerPage('whatsapp', {
  auth: 'admin', judul: 'WhatsApp', menu: { label: 'WhatsApp', icon: 'chat', urut: 4 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">WhatsApp & notifikasi</h1><p class="mt-1 text-sm text-ink-3">Blast per batch, pantau antrean, atur pesan otomatis.</p></div>
      <div class="seg" role="tablist" data-tabs>
        <button role="tab" data-tab="blast" class="aktif">Blast</button>
        <button role="tab" data-tab="antrean">Antrean</button>
        <button role="tab" data-tab="konfig" data-owner>Konfigurasi</button>
      </div>
    </div>
    <div data-status-wa class="mt-4"></div>

    <section data-p="blast" class="mt-6">
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="card p-5">
          <h2 class="font-medium">1. Pilih sasaran</h2>
          <div class="mt-4 grid gap-3 sm:grid-cols-2">
            <div><label class="label" for="b-sumber">Sumber</label><select id="b-sumber" class="field"><option value="crm">Kontak CRM</option><option value="terpilih" hidden>Kontak yang dicentang</option><option value="manual">Tempel manual</option></select></div>
            <div data-crm-f><label class="label" for="b-seg">Segmen</label><select id="b-seg" class="field"><option value="">Semua segmen</option><option>Pelanggan</option><option>Prospek</option><option>Mitra</option><option>Lainnya</option></select></div>
            <div data-crm-f><label class="label" for="b-tag">Tag</label><input id="b-tag" class="field" placeholder="kosong = semua"></div>
            <div data-crm-f><label class="label" for="b-swa">Status WA</label><select id="b-swa" class="field"><option value="">Semua</option><option value="Terdaftar">Terdaftar WA</option><option value="belum">Belum dicek</option></select></div>
            <div data-manual-f class="hidden sm:col-span-2"><label class="label" for="b-manual">Satu baris satu nomor: <span class="font-mono">0812xxxx|Nama</span></label><textarea id="b-manual" rows="5" class="field h-auto py-2.5 font-mono text-xs" placeholder="081234567890|Budi&#10;085700001111|Sari"></textarea></div>
          </div>
          <div class="mt-4 flex flex-wrap gap-2"><button data-muat class="btn-ghost btn-sm">${icon('users', 'w-4 h-4')}Muat penerima</button><button data-deteksi class="btn-ghost btn-sm" disabled>${icon('phone', 'w-4 h-4')}Deteksi nomor WA</button></div>
          <div data-ringkas class="mt-4 flex flex-wrap gap-2"></div>
          <label class="mt-3 flex items-center gap-3 text-sm"><input type="checkbox" data-hanyawa class="h-4 w-4 accent-white">Kirim hanya ke nomor yang terdeteksi WhatsApp</label>
          <div class="mt-3 max-h-72 overflow-auto rounded-xl border border-line"><table class="tbl"><thead class="sticky top-0 bg-card"><tr><th class="w-10"><input type="checkbox" data-semua class="accent-white" checked aria-label="Pilih semua"></th><th>Nama</th><th>Nomor</th><th>WA</th></tr></thead><tbody data-penerima><tr><td colspan="4" class="py-6 text-center text-ink-4">Klik "Muat penerima".</td></tr></tbody></table></div>
        </div>
        <div class="card p-5">
          <h2 class="font-medium">2. Tulis pesan</h2>
          <div class="mt-4 space-y-3">
            <div><label class="label" for="b-judul">Judul internal</label><input id="b-judul" class="field" placeholder="contoh: Promo UMKM Level Up Desember"></div>
            <div><div class="mb-1.5 flex items-center justify-between"><label class="label mb-0" for="b-pesan">Isi pesan</label><div class="flex gap-1">${VAR_BLAST.map(v => `<button type="button" data-var="${v}" class="chip font-mono">${v}</button>`).join('')}</div></div>
              <textarea id="b-pesan" rows="6" class="field h-auto py-2.5" placeholder="Halo {nama}, ..."></textarea>
              <p class="mt-1 text-[11px] text-ink-4">*tebal* dan baris baru didukung WhatsApp. Saran: tutup dengan "Balas STOP untuk berhenti."</p></div>
            <div><p class="label">Pratinjau</p><div class="rounded-xl bg-[#0A1410] p-4"><div data-preview class="wa-preview">…</div></div></div>
          </div>
          <h2 class="mt-6 font-medium">3. Ukuran batch & jeda</h2>
          <div class="mt-3 flex flex-wrap items-end gap-4">
            <div><p class="label">Pesan per batch</p><div class="seg" data-batch><button data-n="10">10</button><button data-n="20" class="aktif">20</button><button data-n="50">50</button></div></div>
            <div><label class="label" for="b-jeda">Jeda antarpesan (detik)</label><input id="b-jeda" class="field w-28 font-mono" value="5" placeholder="5 atau 3-8"></div>
          </div>
          <p data-estimasi class="mt-3 text-sm text-ink-3"></p>
          <button data-mulai class="btn-primary mt-4 w-full" disabled>${icon('send', 'w-4 h-4')}<span>Mulai blast</span></button>
          <p class="mt-2 text-[11px] text-ink-4">Tips anti-banned: pakai nomor yang sudah "hangat", mulai dari batch 10, jeda acak ≥ 5 detik, jangan kirim link yang sama ke ratusan orang dalam satu jam.</p>
        </div>
      </div>
      <div data-aktif class="mt-4"></div>
      <div class="card mt-4 p-5"><div class="flex items-center justify-between"><h2 class="font-medium">Riwayat blast</h2><button data-segar-blast class="btn-ghost btn-sm" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button></div><div data-riwayat class="mt-3 space-y-2"></div></div>
    </section>

    <section data-p="antrean" class="mt-6 hidden">
      <div data-akpi class="grid grid-cols-2 gap-3 sm:grid-cols-4"></div>
      <div class="mt-4 flex flex-wrap items-center gap-2">
        <select data-af="status" class="field h-10 w-auto" aria-label="Status"><option value="">Semua status</option><option>Antri</option><option>Terkirim</option><option>Gagal</option><option>Batal</option></select>
        <select data-af="kanal" class="field h-10 w-auto" aria-label="Kanal"><option value="">WA & email</option><option value="WA">WhatsApp</option><option value="EMAIL">Email</option></select>
        <button data-proses class="btn-ghost btn-sm">${icon('play', 'w-4 h-4')}Proses sekarang</button>
        <button data-ulangi class="btn-ghost btn-sm" data-owner>${icon('refresh', 'w-4 h-4')}Ulangi yang gagal</button>
      </div>
      <div class="card mt-3 overflow-x-auto"><table class="tbl min-w-[40rem]"><thead><tr><th>Waktu</th><th>Kanal</th><th>Tujuan</th><th>Jenis</th><th>Pesan</th><th>Status</th></tr></thead><tbody data-antrean></tbody></table></div>
    </section>

    <section data-p="konfig" class="mt-6 hidden"></section>`,
  init(el) {
    el._pen = [];            // penerima hasil "Muat penerima"
    el._batch = 20;
    const admin = bolehAdmin();

    /* ---------- Tab ---------- */
    el._tab = 'blast';
    const bukaTab = t => {
      el._tab = t;
      $$('[data-tab]', el).forEach(b => b.classList.toggle('aktif', b.dataset.tab === t));
      $$('[data-p]', el).forEach(p => p.classList.toggle('hidden', p.dataset.p !== t));
      if (t === 'antrean') muatAntrean();
      if (t === 'konfig') muatKonfig();
    };
    $('[data-tabs]', el).onclick = e => { const b = e.target.closest('[data-tab]'); if (b) bukaTab(b.dataset.tab); };

    /* ---------- Blast: sasaran ---------- */
    const sumber = $('#b-sumber', el);
    const aturSumber = () => {
      $$('[data-crm-f]', el).forEach(x => x.classList.toggle('hidden', sumber.value !== 'crm'));
      $('[data-manual-f]', el).classList.toggle('hidden', sumber.value !== 'manual');
    };
    sumber.onchange = aturSumber;
    const ringkas = () => {
      const pilih = penerimaTerpilih();
      const r = el._ringkas;
      $('[data-ringkas]', el).innerHTML = r ? [['Total', r.total], ['Valid', r.valid, 'border-ok/40 text-ok'], ['Tidak valid', r.tidakValid, 'text-danger'], ['Ganda', r.ganda], ['Opt-out', r.optOut], ['Terdaftar WA', r.terdaftarWA, 'border-ok/40 text-ok']]
        .map(([l, n, c]) => '<span class="chip ' + (c || '') + '">' + l + ' <b class="font-mono">' + n + '</b></span>').join('') : '';
      const n = pilih.length, batch = Math.ceil(n / el._batch);
      const jeda = String($('#b-jeda', el).value).split('-').map(Number), rata = jeda.length > 1 ? (jeda[0] + jeda[1]) / 2 : jeda[0] || 5;
      $('[data-estimasi]', el).textContent = n ? n + ' penerima → ' + batch + ' batch · otomatis ±' + Math.max(1, batch) + ' menit (1 batch/menit), tiap batch ±' + Math.round(el._batch * rata / 60 * 10) / 10 + ' menit di sisi Fonnte' : 'Muat penerima dulu.';
      $('[data-mulai] span', el).textContent = 'Mulai blast (' + n + ' nomor)';
      $('[data-mulai]', el).disabled = !n;
    };
    function penerimaTerpilih() {
      const hanya = $('[data-hanyawa]', el).checked;
      return el._pen.filter(p => p.dipilih && p.valid && !p.ganda && !p.optOut && (!hanya || p.statusWA === 'Terdaftar'));
    }
    const renderPenerima = () => {
      const tb = $('[data-penerima]', el);
      tb.innerHTML = el._pen.length ? el._pen.slice(0, 300).map((p, i) =>
        '<tr class="' + (!p.valid || p.ganda || p.optOut ? 'opacity-50' : '') + '"><td><input type="checkbox" data-i="' + i + '" class="accent-white"' + (p.dipilih ? ' checked' : '') + (!p.valid || p.ganda || p.optOut ? ' disabled' : '') + ' aria-label="Pilih ' + esc(p.nama || p.hp) + '"></td>' +
        '<td class="max-w-[10rem] truncate">' + esc(p.nama || '—') + (p.optOut ? ' <span class="chip text-danger">opt-out</span>' : p.ganda ? ' <span class="chip">ganda</span>' : !p.valid ? ' <span class="chip text-danger">tidak valid</span>' : '') + '</td>' +
        '<td class="font-mono text-xs">' + esc(p.hp) + '</td><td>' + (p.valid ? badgeWA(p.statusWA) : '') + '</td></tr>').join('') +
        (el._pen.length > 300 ? '<tr><td colspan="4" class="py-3 text-center text-xs text-ink-4">+' + (el._pen.length - 300) + ' penerima lain (ikut terkirim)</td></tr>' : '')
        : '<tr><td colspan="4" class="py-6 text-center text-ink-4">Tidak ada penerima.</td></tr>';
      $('[data-deteksi]', el).disabled = !el._pen.some(p => p.valid);
      ringkas(); preview();
    };
    $('[data-penerima]', el).onchange = e => { if (e.target.dataset.i) { el._pen[+e.target.dataset.i].dipilih = e.target.checked; ringkas(); } };
    $('[data-semua]', el).onchange = e => { el._pen.forEach(p => { p.dipilih = e.target.checked; }); renderPenerima(); };
    $('[data-hanyawa]', el).onchange = ringkas;
    $('#b-jeda', el).oninput = ringkas;
    const muatPenerima = async btn => {
      const data = sumber.value === 'manual' ? { sumber: 'manual', manual: $('#b-manual', el).value }
        : sumber.value === 'terpilih' ? { ids: el._ids || [] } : { segmen: $('#b-seg', el).value, tag: $('#b-tag', el).value.trim(), statusWA: $('#b-swa', el).value };
      const res = await sibuk(btn, 'Memuat…', () => api('waAudiens', data));
      if (!res.success) return toast(res.message, 'error');
      el._pen = res.data.rows.map(p => Object.assign(p, { dipilih: true }));
      el._ringkas = res.data.ringkas;
      renderPenerima();
    };
    $('[data-muat]', el).onclick = e => muatPenerima(e.currentTarget);
    $('[data-deteksi]', el).onclick = e => deteksiWA(el._pen.filter(p => p.valid && !p.ganda).map(p => p.hp), e.currentTarget, () => {
      if (sumber.value !== 'manual') muatPenerima($('[data-muat]', el)); });

    /* ---------- Blast: pesan ---------- */
    const pesan = $('#b-pesan', el);
    function preview() {
      const contoh = penerimaTerpilih()[0] || { nama: 'Budi' };
      const brand = AppState.boot?.settings?.brand_name || 'Andromeda Techno Service';
      const t = (pesan.value || 'Tulis pesan di samping…').replace(/\{nama\}/g, contoh.nama || 'Bapak/Ibu').replace(/\{brand\}/g, brand);
      $('[data-preview]', el).innerHTML = esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
    }
    pesan.oninput = preview;
    $$('[data-var]', el).forEach(b => b.onclick = () => {
      const s = pesan.selectionStart ?? pesan.value.length;
      pesan.value = pesan.value.slice(0, s) + b.dataset.var + pesan.value.slice(pesan.selectionEnd ?? s);
      pesan.focus(); preview();
    });
    $('[data-batch]', el).onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; el._batch = +b.dataset.n; $$('[data-n]', el).forEach(x => x.classList.toggle('aktif', x === b)); ringkas(); };
    $('[data-mulai]', el).onclick = async e => {
      const btn = e.currentTarget, pen = penerimaTerpilih();   // simpan tombol sebelum await (currentTarget jadi null setelahnya)
      if (!$('#b-judul', el).value.trim() || !pesan.value.trim()) return toast('Isi judul dan pesan dulu.', 'warn');
      if (!await konfirmasi('Mulai blast ke ' + pen.length + ' nomor?', 'Dikirim ' + el._batch + ' pesan per batch. Server mengirim 1 batch tiap menit walau halaman ditutup. Bisa dihentikan kapan saja.', 'Mulai blast')) return;
      const sasaran = sumber.value === 'manual' ? 'Manual' : sumber.value === 'terpilih' ? 'Kontak terpilih' : ['CRM', $('#b-seg', el).value, $('#b-tag', el).value].filter(Boolean).join(' · ');
      const res = await sibuk(btn, 'Membuat…', () => api('blastBuat', { judul: $('#b-judul', el).value, pesan: pesan.value, ukuranBatch: el._batch, jeda: $('#b-jeda', el).value.trim() || '5',
        sasaran, penerima: pen.map(p => ({ hp: p.hp, nama: p.nama, id: p.id })) }));
      if (!res.success) return toast(res.message, 'error');
      toast(res.message);
      el._blastAktif = res.data.blastId;
      muatRiwayat(true);
    };

    /* ---------- Blast: progres & riwayat ---------- */
    const kartuAktif = b => {
      if (!b || b.status !== 'Berjalan') { $('[data-aktif]', el).innerHTML = ''; hentikanOtomatis(); return; }
      $('[data-aktif]', el).innerHTML = '<div class="card border-accent/40 p-5"><div class="flex flex-wrap items-center justify-between gap-3"><div><p class="text-xs text-ink-4">Blast berjalan</p><p class="font-medium">' + esc(b.judul) + '</p></div>' +
        '<label class="flex items-center gap-2 text-sm"><input type="checkbox" data-oto class="switch"' + (el._oto ? ' checked' : '') + '>Otomatis <span data-hitung class="font-mono text-ink-4"></span></label></div>' +
        '<div class="mt-4 h-2 overflow-hidden rounded-full bg-surface"><div class="h-full bg-ok transition-all" style="width:' + b.persen + '%"></div></div>' +
        '<p class="mt-2 text-sm text-ink-3"><b class="text-ink">' + b.terkirim + '</b> terkirim · <span class="text-danger">' + b.gagal + ' gagal</span> · ' + b.sisa + ' sisa dari ' + b.total + ' (' + b.persen + '%)</p>' +
        '<div class="mt-4 flex flex-wrap gap-2"><button data-lanjut class="btn-primary btn-sm">' + icon('play', 'w-4 h-4') + 'Kirim batch berikutnya sekarang</button><button data-stop class="btn-danger btn-sm">' + icon('stop', 'w-4 h-4') + 'Hentikan</button></div>' +
        '<p class="mt-2 text-[11px] text-ink-4">Server tetap mengirim 1 batch per menit walau halaman ini ditutup.</p></div>';
      $('[data-lanjut]', el).onclick = e => kirimBatch(b.id, e.currentTarget);
      $('[data-stop]', el).onclick = async e => {
        const btn = e.currentTarget;
        if (!await konfirmasi('Hentikan blast?', 'Pesan yang belum terkirim dibatalkan.', 'Hentikan', true)) return;
        const r = await sibuk(btn, '…', () => api('blastStop', { blastId: b.id }));
        toast(r.message, r.success ? 'ok' : 'error'); muatRiwayat(true);
      };
      $('[data-oto]', el).onchange = e => { el._oto = e.target.checked; if (el._oto) mulaiOtomatis(b); else hentikanOtomatis(); };
      if (el._oto && !el._otoT) mulaiOtomatis(b);
    };
    const kirimBatch = async (id, btn) => {
      const r = btn ? await sibuk(btn, 'Mengirim…', () => api('blastProses', { blastId: id })) : await api('blastProses', { blastId: id });
      if (!r.success) { toast(r.message, 'error'); return; }
      const i = (el._riwayat || []).findIndex(x => x.id === id); if (i > -1) el._riwayat[i] = r.data;
      renderRiwayat(); kartuAktif(r.data);
      if (r.data.status === 'Selesai') toast('Blast selesai: ' + r.data.terkirim + ' terkirim.');
    };
    // Mode otomatis: kirim batch berikutnya tiap max(30, ukuran × jeda) detik, hanya saat tab terlihat
    function mulaiOtomatis(b) {
      hentikanOtomatis();
      const jeda = String(b.jeda).split('-').map(Number), rata = jeda.length > 1 ? (jeda[0] + jeda[1]) / 2 : jeda[0] || 5;
      let sisa = Math.max(30, Math.round(b.ukuranBatch * rata));
      el._otoT = setInterval(async () => {
        if (document.visibilityState !== 'visible' || el.hidden) return;
        sisa--; const h = $('[data-hitung]', el); if (h) h.textContent = sisa + ' dtk';
        if (sisa <= 0) { hentikanOtomatis(); await kirimBatch(b.id); }
      }, 1000);
    }
    function hentikanOtomatis() { clearInterval(el._otoT); el._otoT = null; }
    el._hentikan = hentikanOtomatis;
    const renderRiwayat = () => {
      const r = el._riwayat || [];
      $('[data-riwayat]', el).innerHTML = r.length ? r.map(b => '<div class="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-sm">' +
        '<div class="min-w-0 flex-1"><p class="truncate font-medium">' + esc(b.judul) + '</p><p class="text-xs text-ink-4">' + esc(b.sasaran || '—') + ' · batch ' + b.ukuranBatch + ' · jeda ' + esc(b.jeda) + ' dtk · ' + tgl(b.tanggal) + '</p></div>' +
        '<div class="w-28"><div class="h-1.5 overflow-hidden rounded-full bg-surface"><div class="h-full bg-ok" style="width:' + b.persen + '%"></div></div><p class="mt-1 text-right font-mono text-[11px] text-ink-4">' + b.terkirim + '/' + b.total + '</p></div>' +
        '<span class="chip ' + (b.status === 'Selesai' ? 'border-ok/40 text-ok' : b.status === 'Berjalan' ? 'border-accent/50 text-accent' : 'text-ink-4') + '">' + esc(b.status) + '</span>' +
        (b.status === 'Berjalan' ? '<button data-pantau="' + esc(b.id) + '" class="btn-ghost btn-sm">Pantau</button>' : '') + '</div>').join('')
        : '<p class="text-sm text-ink-4">Belum ada blast.</p>';
    };
    $('[data-riwayat]', el).onclick = e => { const b = e.target.closest('[data-pantau]'); if (!b) return; el._blastAktif = b.dataset.pantau; kartuAktif(el._riwayat.find(x => x.id === el._blastAktif)); window.scrollTo({ top: $('[data-aktif]', el).offsetTop - 80, behavior: 'smooth' }); };
    const muatRiwayat = force => swr('blastDaftar', 'blastDaftar', {}, d => {
      el._riwayat = d; renderRiwayat();
      kartuAktif(d.find(b => b.id === el._blastAktif) || d.find(b => b.status === 'Berjalan'));
    }, { force, fresh: 10000 });
    el._muatRiwayat = muatRiwayat;
    $('[data-segar-blast]', el).onclick = () => muatRiwayat(true);

    /* ---------- Antrean ---------- */
    async function muatAntrean() {
      const f = { status: $('[data-af="status"]', el).value, kanal: $('[data-af="kanal"]', el).value };
      $('[data-antrean]', el).innerHTML = '<tr><td colspan="6" class="py-6 text-center text-ink-4">Memuat…</td></tr>';
      const res = await api('notifAntrean', f);
      if (!res.success) { $('[data-antrean]', el).innerHTML = '<tr><td colspan="6" class="py-6 text-center text-danger">' + esc(res.message) + '</td></tr>'; return; }
      const k = res.data.ringkas;
      $('[data-akpi]', el).innerHTML = [['Menunggu', k.Antri, 'text-warn'], ['Terkirim', k.Terkirim, 'text-ok'], ['Gagal', k.Gagal, 'text-danger'], ['Dibatalkan', k.Batal, 'text-ink-3']]
        .map(([l, n, c]) => '<div class="card p-4"><p class="text-xs text-ink-4">' + l + '</p><p class="mt-1 font-mono text-xl ' + c + '">' + (n || 0) + '</p></div>').join('');
      $('[data-antrean]', el).innerHTML = res.data.rows.length ? res.data.rows.map(r => '<tr><td class="whitespace-nowrap text-xs text-ink-3">' + tgl(r.dibuat) + '</td>' +
        '<td><span class="chip">' + (r.kanal === 'WA' ? 'WA' : 'Email') + '</span></td><td class="max-w-[10rem] truncate font-mono text-xs" title="' + esc(r.nama) + '">' + esc(r.tujuan) + '</td>' +
        '<td class="text-xs text-ink-3">' + esc(r.event) + '</td><td class="max-w-[16rem] truncate text-xs text-ink-2" title="' + esc(r.pesan) + '">' + esc(r.pesan) + '</td>' +
        '<td><span class="chip ' + (r.status === 'Terkirim' ? 'border-ok/40 text-ok' : r.status === 'Gagal' ? 'border-danger/40 text-danger' : r.status === 'Antri' ? 'border-warn/40 text-warn' : 'text-ink-4') + '">' + esc(r.status) + '</span>' +
        (r.respon && r.status !== 'Terkirim' ? '<p class="mt-1 max-w-[12rem] truncate text-[11px] text-ink-4" title="' + esc(r.respon) + '">' + esc(r.respon) + '</p>' : '') + '</td></tr>').join('')
        : '<tr><td colspan="6" class="py-8 text-center text-ink-4">Antrean kosong.</td></tr>';
    }
    $$('[data-af]', el).forEach(s => s.onchange = muatAntrean);
    $('[data-proses]', el).onclick = async e => { const r = await sibuk(e.currentTarget, 'Memproses…', () => api('notifProses', {})); toast(r.message, r.success ? 'ok' : 'error'); muatAntrean(); };
    $('[data-ulangi]', el).onclick = async e => { const r = await sibuk(e.currentTarget, '…', () => api('notifUlang', {})); toast(r.message, r.success ? 'ok' : 'error'); muatAntrean(); };

    /* ---------- Konfigurasi (owner) ---------- */
    async function muatKonfig(force) {
      const box = $('[data-p="konfig"]', el);
      if (!el._cfg) box.innerHTML = '<div class="card p-6 text-sm text-ink-4">Memuat konfigurasi…</div>';
      await swr('notifConfig', 'notifConfig', {}, c => { el._cfg = c; renderKonfig(); }, { force, fresh: 15000, onError: r => { box.innerHTML = '<div class="card p-6 text-sm text-danger">' + esc(r.message) + '</div>'; } });
    }
    el._muatKonfig = muatKonfig;
    function renderKonfig() {
      const c = el._cfg, box = $('[data-p="konfig"]', el);
      box.innerHTML = '<form data-cfg novalidate><div class="grid gap-4 lg:grid-cols-2">' +
        '<div class="card p-5"><div class="flex items-center justify-between gap-3"><h2 class="font-medium">WhatsApp (Fonnte)</h2><label class="flex items-center gap-2 text-sm"><input type="checkbox" name="waAktif" class="switch"' + (c.waAktif ? ' checked' : '') + '><span data-wa-label>' + (c.waAktif ? 'AKTIF' : 'NONAKTIF') + '</span></label></div>' +
          '<div class="mt-4 space-y-3"><div><label class="label" for="c-token">Token Fonnte</label><input id="c-token" name="token" type="password" class="field font-mono" autocomplete="off" placeholder="' + esc(c.adaToken ? c.tokenMask + ' (kosongkan = tetap)' : 'Tempel token dari fonnte.com → Device') + '">' +
          '<p class="mt-1 text-[11px] text-ink-4">Disimpan di Script Properties server, tidak pernah ditampilkan utuh lagi.' + (c.adaToken ? ' <button type="button" data-hapus-token class="text-danger underline">Hapus token</button>' : '') + '</p></div>' +
          '<div class="flex flex-wrap gap-2"><button type="button" data-device class="btn-ghost btn-sm"' + (c.adaToken ? '' : ' disabled') + '>' + icon('phone', 'w-4 h-4') + 'Cek perangkat</button>' +
          '<input data-tesno class="field h-9 w-40 font-mono text-xs" placeholder="0812… untuk tes" aria-label="Nomor tes"><button type="button" data-tes-wa class="btn-ghost btn-sm"' + (c.adaToken ? '' : ' disabled') + '>Kirim tes</button></div>' +
          '<p data-device-info class="text-xs text-ink-3"></p>' +
          '<div class="grid gap-3 sm:grid-cols-2"><div><p class="label">Batch default</p><select name="batchDefault" class="field">' + [10, 20, 50].map(n => '<option' + (n === c.batchDefault ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>' +
          '<div><label class="label" for="c-jeda">Jeda default (detik)</label><input id="c-jeda" name="jeda" class="field font-mono" value="' + esc(c.jeda) + '"></div></div>' +
          '<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="deteksiOtomatis" class="switch"' + (c.deteksiOtomatis ? ' checked' : '') + '>Cek otomatis nomor kontak baru terdaftar WA (tiap ±10 menit)</label></div></div>' +
        '<div class="card p-5"><div class="flex items-center justify-between gap-3"><h2 class="font-medium">Email</h2><label class="flex items-center gap-2 text-sm"><input type="checkbox" name="emailAktif" class="switch"' + (c.emailAktif ? ' checked' : '') + '><span data-em-label>' + (c.emailAktif ? 'AKTIF' : 'NONAKTIF') + '</span></label></div>' +
          '<div class="mt-4 space-y-3"><p class="text-sm text-ink-3">Sisa kuota hari ini: <b class="font-mono text-ink">' + (c.kuotaEmail ?? '—') + '</b> email (Gmail biasa ±100/hari, Workspace ±1.500/hari).</p>' +
          '<div><label class="label" for="c-nama">Nama pengirim</label><input id="c-nama" name="namaPengirim" class="field" value="' + esc(c.namaPengirim) + '"></div>' +
          '<div class="flex gap-2"><input data-tesemail type="email" class="field h-9 text-xs" placeholder="email untuk tes" aria-label="Email tes"><button type="button" data-tes-email class="btn-ghost btn-sm shrink-0">Kirim tes</button></div>' +
          '<div><label class="label" for="c-site">Alamat website (untuk link lacak)</label><input id="c-site" name="siteUrl" type="url" class="field" value="' + esc(c.siteUrl) + '" placeholder="https://username.github.io/repo/"><p class="mt-1 text-[11px] text-ink-4">Terisi otomatis saat panel pertama kali dibuka dari GitHub Pages.</p></div>' +
          '<p class="text-xs ' + (c.trigger ? 'text-ok' : 'text-warn') + '">' + (c.trigger ? '✓ Trigger antrean aktif (tiap 1 menit)' : '⚠ Trigger antrean belum terpasang. Simpan konfigurasi ini, atau jalankan pasangTriggerNotif() di editor Apps Script.') + '</p></div></div></div>' +
        '<div class="card mt-4 overflow-hidden"><div class="px-5 pt-5"><h2 class="font-medium">Matriks notifikasi otomatis</h2><p class="mt-1 text-xs text-ink-3">Pilih kejadian apa yang dikirim lewat WA dan/atau email. Klik Ubah untuk mengganti isi pesan. Saklar utama di atas harus aktif.</p></div>' +
          '<div class="mt-3 overflow-x-auto"><table class="tbl min-w-[34rem]"><thead><tr><th>Kejadian</th><th class="w-20 text-center">WA</th><th class="w-20 text-center">Email</th><th class="w-20"></th></tr></thead><tbody>' +
          Object.values(c.matriks).map(m => '<tr data-ev="' + esc(m.kode) + '"><td><p class="text-sm">' + esc(m.label) + '</p><p class="font-mono text-[11px] text-ink-4">' + esc(m.kode) + '</p></td>' +
            '<td class="text-center"><input type="checkbox" data-mx="wa" class="switch"' + (m.wa ? ' checked' : '') + ' aria-label="WA ' + esc(m.label) + '"></td>' +
            '<td class="text-center"><input type="checkbox" data-mx="email" class="switch"' + (m.email ? ' checked' : '') + ' aria-label="Email ' + esc(m.label) + '"></td>' +
            '<td><button type="button" data-ubah class="btn-ghost btn-sm">' + icon('edit', 'w-3.5 h-3.5') + 'Ubah</button></td></tr>' +
            '<tr data-ev-edit="' + esc(m.kode) + '" class="hidden"><td colspan="4" class="bg-surface/50"><div class="grid gap-3 lg:grid-cols-2"><div class="space-y-2">' +
            '<input data-subjek class="field h-9 text-sm" value="' + esc(m.subjek) + '" aria-label="Subjek email"><textarea data-pesan rows="7" class="field h-auto py-2 text-sm">' + esc(m.pesan) + '</textarea>' +
            '<p class="text-[11px] text-ink-4">Variabel: {nama} {brand} {kode} {total} {batas} {link} {metode} {jumlah} {alasan} {resi} {pelanggan}</p>' +
            '<button type="button" data-reset class="btn-ghost btn-sm">↺ Kembalikan bawaan</button></div>' +
            '<div><p class="label">Pratinjau</p><div class="rounded-xl bg-[#0A1410] p-4"><div data-prev class="wa-preview"></div></div></div></div></td></tr>').join('') +
          '</tbody></table></div></div>' +
        '<div class="sticky bottom-20 mt-4 flex justify-end lg:bottom-4"><button class="btn-primary shadow-xl">' + icon('check', 'w-4 h-4') + 'Simpan konfigurasi</button></div></form>';
      const f = $('[data-cfg]', box);
      const contoh = { nama: 'Budi', brand: AppState.boot?.settings?.brand_name || 'Andromeda Techno Service', kode: 'ATS-261221-001', total: 'Rp 1.500.000', batas: '22 Des 2026, 14:00 WIB', link: 'https://…/lacak.html?t=…', metode: 'Pilihan pembayaran:\n• BCA 1234567890 a.n. Andromeda', jumlah: 'Rp 1.500.000', alasan: 'contoh alasan', resi: '\nPengiriman: JNE 123', pelanggan: 'Budi' };
      const isiPrev = row => { const t = row.querySelector('[data-pesan]').value.replace(/\{(\w+)\}/g, (m, k) => contoh[k] ?? m); row.querySelector('[data-prev]').innerHTML = esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>'); };
      const kunciKanal = () => {
        $$('[data-mx="wa"]', f).forEach(x => { x.disabled = !f.elements.waAktif.checked; });
        $$('[data-mx="email"]', f).forEach(x => { x.disabled = !f.elements.emailAktif.checked; });
        $('[data-wa-label]', f).textContent = f.elements.waAktif.checked ? 'AKTIF' : 'NONAKTIF';
        $('[data-em-label]', f).textContent = f.elements.emailAktif.checked ? 'AKTIF' : 'NONAKTIF';
      };
      f.elements.waAktif.onchange = kunciKanal; f.elements.emailAktif.onchange = kunciKanal; kunciKanal();
      f.addEventListener('click', e => {
        const u = e.target.closest('[data-ubah]');
        if (u) { const kode = u.closest('[data-ev]').dataset.ev, row = $('[data-ev-edit="' + kode + '"]', f); row.classList.toggle('hidden'); isiPrev(row); }
        const r = e.target.closest('[data-reset]');
        if (r) { const row = r.closest('[data-ev-edit]'), m = c.matriks[row.dataset.evEdit]; row.querySelector('[data-pesan]').value = m.pesanDefault; row.querySelector('[data-subjek]').value = m.subjekDefault; isiPrev(row); }
      });
      f.addEventListener('input', e => { if (e.target.matches('[data-pesan]')) isiPrev(e.target.closest('[data-ev-edit]')); });
      const hapusTok = $('[data-hapus-token]', f);
      if (hapusTok) hapusTok.onclick = async () => {
        if (!await konfirmasi('Hapus token Fonnte?', 'WhatsApp otomatis berhenti sampai token baru diisi.', 'Hapus', true)) return;
        const r = await api('notifConfigSimpan', { token: '__HAPUS__', waAktif: false });
        toast(r.success ? 'Token dihapus.' : r.message, r.success ? 'ok' : 'error'); if (r.success) { el._cfg = r.data; Store.del(userKey('notifConfig')); renderKonfig(); }
      };
      $('[data-device]', f).onclick = async e => {
        const r = await sibuk(e.currentTarget, 'Mengecek…', () => api('waDevice', {}));
        $('[data-device-info]', f).innerHTML = r.success ? 'Nomor <b class="font-mono text-ink">' + esc(r.data.device) + '</b> · status <b class="' + (r.data.status === 'connect' ? 'text-ok' : 'text-danger') + '">' + esc(r.data.status) + '</b> · paket ' + esc(r.data.paket) + ' · kuota ' + esc(r.data.kuota) : '<span class="text-danger">' + esc(r.message) + '</span>';
      };
      $('[data-tes-wa]', f).onclick = async e => { const r = await sibuk(e.currentTarget, '…', () => api('waTest', { nomor: $('[data-tesno]', f).value })); toast(r.message, r.success ? 'ok' : 'error'); };
      $('[data-tes-email]', f).onclick = async e => { const r = await sibuk(e.currentTarget, '…', () => api('emailTest', { email: $('[data-tesemail]', f).value })); toast(r.message, r.success ? 'ok' : 'error'); };
      f.onsubmit = async e => {
        e.preventDefault();
        const matriks = {};
        $$('[data-ev]', f).forEach(row => {
          const kode = row.dataset.ev, ed = $('[data-ev-edit="' + kode + '"]', f);
          matriks[kode] = { wa: row.querySelector('[data-mx="wa"]').checked, email: row.querySelector('[data-mx="email"]').checked, pesan: ed.querySelector('[data-pesan]').value, subjek: ed.querySelector('[data-subjek]').value };
        });
        const data = { waAktif: f.elements.waAktif.checked, emailAktif: f.elements.emailAktif.checked, batchDefault: +f.elements.batchDefault.value, jeda: f.elements.jeda.value.trim(),
          deteksiOtomatis: f.elements.deteksiOtomatis.checked, namaPengirim: f.elements.namaPengirim.value, siteUrl: f.elements.siteUrl.value.trim(), matriks };
        if (f.elements.token.value.trim()) data.token = f.elements.token.value.trim();
        const r = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('notifConfigSimpan', data));
        if (!r.success) return toast(r.message, 'error');
        el._cfg = r.data; Store.set(userKey('notifConfig'), { t: Date.now(), h: hashStr(JSON.stringify(r.data)), data: r.data });
        renderKonfig(); renderStatus(); toast('Konfigurasi notifikasi disimpan.');
      };
    }
    // Banner status saklar (tampil di semua tab, info untuk admin)
    function renderStatus() {
      const c = el._cfg, box = $('[data-status-wa]', el);
      if (!c) { box.innerHTML = ''; return; }
      box.innerHTML = !c.waAktif ? '<div class="rounded-xl border border-warn/30 bg-warn-bg px-4 py-3 text-sm text-warn">WhatsApp masih NONAKTIF' + (c.adaToken ? '' : ' dan token Fonnte belum diisi') + '. ' + (peran() === 'owner' ? 'Atur di tab Konfigurasi.' : 'Minta owner mengaktifkan.') + '</div>' : '';
    }
    el._renderStatus = renderStatus;
    aturSumber(); preview(); ringkas();
  },
  show(el) {
    const owner = peran() === 'owner';
    $$('[data-owner]', el).forEach(x => { x.hidden = !owner; });
    // Dari halaman Pelanggan: kontak yang dicentang → langsung jadi sasaran blast
    const ids = JSON.parse(sessionStorage.getItem('blastIds') || 'null');
    if (ids && ids.length) {
      sessionStorage.removeItem('blastIds');
      el._ids = ids;
      const opt = $('#b-sumber option[value="terpilih"]', el); opt.hidden = false; opt.textContent = 'Kontak yang dicentang (' + ids.length + ')';
      $('#b-sumber', el).value = 'terpilih'; $('#b-sumber', el).dispatchEvent(new Event('change'));
      $('[data-muat]', el).click();
    }
    el._muatRiwayat();
    if (owner) el._muatKonfig().then(el._renderStatus);
  }
});
