/**
 * js/panel-katalog.js — Halaman panel Stage 1: Katalog, Karya klien, Pengaturan landing.
 *
 * Satu "mesin form" (FORM_DEF + bukaForm) dipakai untuk semua jenis data, supaya
 * tambah kolom baru cukup menambah satu baris definisi, bukan menulis form baru.
 * Semua aksi tunggu jawaban server (bukan optimistic) karena mengubah apa yang dilihat pelanggan.
 */

/* ---------- Unggah file ke Drive lewat API (dipotong 2 MB) ---------- */
function keBase64(buf) {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
async function unggahFile(file, tujuan, progres) {
  const m = await api('uploadMulai', { nama: file.name, mime: file.type, ukuran: file.size, tujuan });
  if (!m.success) throw new Error(m.message);
  const { uploadId, ukuranPotong, potongan } = m.data;
  for (let i = 0; i < potongan; i++) {
    const buf = await file.slice(i * ukuranPotong, (i + 1) * ukuranPotong).arrayBuffer();
    const r = await api('uploadPotong', { uploadId, index: i, data: keBase64(buf) }, { tries: 3 });
    if (!r.success) throw new Error(r.message);
    progres && progres(Math.round(((i + 1) / potongan) * 95));
  }
  const s = await api('uploadSelesai', { uploadId }, { tries: 3 });
  if (!s.success) throw new Error(s.message);
  progres && progres(100);
  if (s.data.pesan) toast(s.data.pesan, 'warn');
  return s.data;
}
function pilihFile(accept) {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}

/* ---------- Data katalog bersama (dipakai halaman Katalog & Karya) ---------- */
const Katalog = {
  data: null,
  dengar: [],
  muat(force) {
    return swr('katalogAdmin', 'katalogAdmin', {}, d => { this.data = d; this.dengar.forEach(fn => fn()); }, {
      force, fresh: 30000, onError: res => this.dengar.forEach(fn => fn(res))
    });
  },
  ganti(entitas, item, hapus) {
    const kunci = entitas === 'perangkat' ? 'produk' : entitas;
    const arr = this.data[kunci] || [];
    const i = arr.findIndex(x => x.id === item.id);
    if (hapus) { if (i > -1) arr.splice(i, 1); }
    else if (i > -1) arr[i] = item; else arr.push(item);
    this.data[kunci] = arr;
    Store.set(userKey('katalogAdmin'), { t: Date.now(), h: hashStr(JSON.stringify(this.data)), data: this.data });
    this.dengar.forEach(fn => fn());
  }
};

/* ---------- Definisi form ---------- */
const TIPE_UTAMA = [['basic', 'Basic App (MVP)'], ['advance', 'Advance'], ['super', 'Super Webapp'], ['mega', 'Mega Webapp']];
const PERIODE_OPSI = [['', 'Tanpa langganan'], ['bulanan', 'Bulanan'], ['6bulan', '6 bulanan'], ['tahunan', 'Tahunan']];
const FORM_DEF = {
  produk: { judul: 'Produk', entitas: 'produk', kolom: [
    ['nama', 'text', 'Nama produk', { wajib: 1 }], ['tipe', 'select', 'Tipe', { opsi: TIPE_UTAMA }], ['kategori', 'text', 'Kategori', { ph: 'contoh: Kasir, Laundry' }],
    ['label', 'text', 'Label kartu (opsional)', { ph: 'contoh: Paling Populer' }], ['ringkasan', 'textarea', 'Ringkasan kartu (maks 160)', { baris: 2 }],
    ['deskripsi', 'textarea', 'Deskripsi lengkap', { baris: 6 }], ['harga', 'rupiah', 'Harga'], ['harga_mulai_dari', 'check', 'Tampilkan sebagai "Mulai dari"'],
    ['periode_langganan', 'select', 'Periode langganan', { opsi: PERIODE_OPSI }], ['harga_langganan', 'rupiah', 'Biaya langganan per periode (bulan pertama gratis)'], ['galeri', 'images', 'Galeri gambar', { tujuan: 'produk' }],
    ['video_url', 'video', 'Video produk', { tujuan: 'produk' }], ['demo_url', 'url', 'Link demo'], ['demo_user', 'text', 'Username demo'], ['demo_pass', 'text', 'Password demo'],
    ['urutan', 'number', 'Urutan tampil'], ['aktif', 'check', 'Tampil di website']] },
  perangkat: { judul: 'Perangkat keras', entitas: 'produk', tetap: { tipe: 'hardware' }, kolom: [
    ['nama', 'text', 'Nama perangkat', { wajib: 1 }], ['kategori', 'text', 'Kategori', { ph: 'contoh: Akses & Kartu' }], ['sku', 'text', 'SKU'],
    ['harga', 'rupiah', 'Harga'], ['stok', 'number', 'Stok'], ['berat_gram', 'number', 'Berat (gram)'],
    ['spesifikasi', 'spek', 'Spesifikasi (satu baris: Nama: isi)'], ['ringkasan', 'textarea', 'Ringkasan kartu', { baris: 2 }], ['deskripsi', 'textarea', 'Deskripsi', { baris: 4 }],
    ['galeri', 'images', 'Foto', { tujuan: 'produk' }], ['urutan', 'number', 'Urutan tampil'], ['aktif', 'check', 'Tampil di website']] },
  addon: { judul: 'Add-on', entitas: 'addon', kolom: [
    ['nama', 'text', 'Nama add-on', { wajib: 1 }], ['deskripsi', 'textarea', 'Deskripsi', { baris: 3 }], ['harga_mulai', 'rupiah', 'Harga mulai dari'],
    ['product_ids', 'produkPilih', 'Cocok untuk produk (kosongkan = semua)'], ['urutan', 'number', 'Urutan tampil'], ['aktif', 'check', 'Tampil di website']] },
  karya: { judul: 'Karya klien', entitas: 'karya', kolom: [
    ['klien', 'text', 'Nama klien', { wajib: 1 }], ['judul', 'text', 'Judul proyek'], ['industri', 'text', 'Industri'],
    ['deskripsi', 'textarea', 'Deskripsi singkat (maks 300)', { baris: 3 }], ['gambar_url', 'image', 'Tangkapan layar', { tujuan: 'karya' }],
    ['link', 'url', 'Link situs klien'], ['urutan', 'number', 'Urutan tampil'], ['aktif', 'check', 'Tampil di website']] },
  logo: { judul: 'Logo klien', entitas: 'logo', kolom: [
    ['nama', 'text', 'Nama klien', { wajib: 1 }], ['logo_url', 'image', 'Logo (PNG transparan disarankan)', { tujuan: 'karya' }],
    ['link', 'url', 'Link (opsional)'], ['urutan', 'number', 'Urutan tampil'], ['aktif', 'check', 'Tampil di website']] },
  metode: { judul: 'Metode pembayaran', entitas: 'metode', kolom: [
    ['jenis', 'select', 'Jenis', { opsi: [['bank', 'Transfer bank'], ['ewallet', 'E-wallet'], ['qris', 'QRIS statis']] }], ['nama', 'text', 'Nama bank / e-wallet', { wajib: 1, ph: 'contoh: BCA, DANA, QRIS Toko' }],
    ['nomor', 'text', 'Nomor rekening / akun', { ph: 'kosongkan untuk QRIS' }], ['atas_nama', 'text', 'Atas nama'],
    ['qris_image_url', 'image', 'Gambar QRIS (khusus QRIS)', { tujuan: 'merek' }], ['urutan', 'number', 'Urutan tampil'], ['aktif', 'check', 'Tampilkan di tagihan & halaman lacak']] }
};

function htmlField(k, tipe, label, o = {}, v) {
  const id = 'f-' + k;
  const L = '<label class="label" for="' + id + '">' + esc(label) + (o.wajib ? ' *' : '') + '</label>';
  if (tipe === 'check') return '<label class="flex items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" name="' + k + '" class="h-4 w-4 accent-white"' + (v ? ' checked' : '') + '>' + esc(label) + '</label>';
  if (tipe === 'textarea') return '<div class="sm:col-span-2">' + L + '<textarea id="' + id + '" name="' + k + '" rows="' + (o.baris || 3) + '" class="field h-auto py-2.5">' + esc(v || '') + '</textarea></div>';
  if (tipe === 'select') return '<div>' + L + '<select id="' + id + '" name="' + k + '" class="field">' + o.opsi.map(([a, b]) => '<option value="' + a + '"' + (a === (v || '') ? ' selected' : '') + '>' + esc(b) + '</option>').join('') + '</select></div>';
  if (tipe === 'rupiah') return '<div>' + L + '<input id="' + id + '" name="' + k + '" inputmode="numeric" class="field font-mono" placeholder="' + (k === 'harga_langganan' ? 'kosong = tanpa biaya langganan' : 'kosong = harga via penawaran') + '" value="' + (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('id-ID')) + '"></div>';
  if (tipe === 'number') return '<div>' + L + '<input id="' + id + '" name="' + k + '" type="number" min="0" class="field" value="' + esc(v ?? '') + '"></div>';
  if (tipe === 'url') return '<div class="sm:col-span-2">' + L + '<input id="' + id + '" name="' + k + '" type="url" class="field" placeholder="https://" value="' + esc(v || '') + '"></div>';
  if (tipe === 'spek') return '<div class="sm:col-span-2">' + L + '<textarea id="' + id + '" name="' + k + '" rows="4" class="field h-auto py-2.5 font-mono text-xs" placeholder="Frekuensi: 13.56 MHz">' + esc(Object.entries(v || {}).map(([a, b]) => a + ': ' + b).join('\n')) + '</textarea></div>';
  if (tipe === 'produkPilih') {
    const opsi = (Katalog.data.produk || []).filter(p => p.tipe !== 'hardware');
    return '<fieldset class="sm:col-span-2"><legend class="label">' + esc(label) + '</legend><div class="grid gap-2 sm:grid-cols-2">' +
      (opsi.length ? opsi.map(p => '<label class="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"><input type="checkbox" name="product_ids" value="' + esc(p.id) + '" class="accent-white"' + ((v || []).includes(p.id) ? ' checked' : '') + '>' + esc(p.nama) + '</label>').join('') : '<p class="text-xs text-ink-4">Belum ada produk utama.</p>') + '</div></fieldset>';
  }
  if (tipe === 'image' || tipe === 'video') {
    const acc = tipe === 'image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm';
    return '<div class="sm:col-span-2">' + L + '<div class="flex gap-2"><input id="' + id + '" name="' + k + '" type="url" class="field" placeholder="https:// atau unggah" value="' + esc(v || '') + '">' +
      '<button type="button" data-unggah="' + k + '" data-accept="' + acc + '" data-tujuan="' + o.tujuan + '" class="btn-ghost shrink-0">' + icon('upload', 'w-4 h-4') + '<span>Unggah</span></button></div>' +
      '<p class="mt-1 text-[11px] text-ink-4">' + (tipe === 'image' ? 'JPG/PNG/WebP maks 3 MB' : 'MP4/WebM maks 8 MB, 720p tanpa suara disarankan') + '</p></div>';
  }
  if (tipe === 'images') return '<div class="sm:col-span-2">' + L + '<textarea id="' + id + '" name="' + k + '" rows="3" class="field h-auto py-2.5 font-mono text-xs" placeholder="Satu URL per baris">' + esc((v || []).join('\n')) + '</textarea>' +
    '<button type="button" data-unggah="' + k + '" data-multi="1" data-accept="image/jpeg,image/png,image/webp" data-tujuan="' + o.tujuan + '" class="btn-ghost btn-sm mt-2">' + icon('upload', 'w-4 h-4') + '<span>Unggah gambar</span></button></div>';
  return '<div>' + L + '<input id="' + id + '" name="' + k + '" class="field" placeholder="' + esc(o.ph || '') + '" value="' + esc(v || '') + '"' + (o.wajib ? ' required' : '') + '></div>';
}

function pasangUnggah(root) {
  $$('[data-unggah]', root).forEach(b => {
    b.onclick = async () => {
      const file = await pilihFile(b.dataset.accept);
      if (!file) return;
      const target = root.querySelector('[name="' + b.dataset.unggah + '"]'), label = b.querySelector('span'), asli = label.textContent;
      b.disabled = true;
      try {
        const hasil = await unggahFile(file, b.dataset.tujuan, p => { label.textContent = p + '%'; });
        target.value = b.dataset.multi ? (target.value.trim() ? target.value.trim() + '\n' : '') + hasil.url : hasil.url;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        toast('Terunggah: ' + file.name);
      } catch (e) { toast(e.message, 'error'); }
      finally { b.disabled = false; label.textContent = asli; }
    };
  });
}

function bacaForm(f, def) {
  const d = Object.assign({}, def.tetap || {});
  def.kolom.forEach(([k, tipe]) => {
    if (tipe === 'check') d[k] = f.elements[k].checked;
    else if (tipe === 'produkPilih') d[k] = $$('input[name="product_ids"]:checked', f).map(x => x.value);
    else if (tipe === 'images') d[k] = f.elements[k].value.split('\n').map(x => x.trim()).filter(Boolean);
    else if (tipe === 'spek') {
      const o = {};
      f.elements[k].value.split('\n').forEach(l => { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
      d[k] = o;
    }
    else d[k] = f.elements[k].value;
  });
  return d;
}

function bukaForm(jenis, item) {
  const def = FORM_DEF[jenis], baru = !item;
  const v = item || { aktif: true, tipe: 'basic', urutan: 0 };
  bukaDialog(
    '<form class="flex max-h-[85dvh] flex-col" novalidate>' +
    '<div class="flex items-center justify-between border-b border-line px-6 py-4"><h2 class="text-base font-semibold">' + (baru ? 'Tambah ' : 'Ubah ') + esc(def.judul.toLowerCase()) + '</h2>' +
    '<button type="button" data-tutup class="grid h-9 w-9 place-items-center rounded-lg text-ink-4 hover:text-ink" aria-label="Tutup">' + icon('x', 'w-4 h-4') + '</button></div>' +
    '<div class="grid gap-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">' + def.kolom.map(([k, t, l, o]) => htmlField(k, t, l, o, v[k === 'galeri' ? 'galeri' : k])).join('') + '</div>' +
    '<div class="border-t border-line px-6 py-4"><p data-err class="mb-3 hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="flex justify-end gap-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></div></form>',
    d => {
      const f = d.querySelector('form'), err = d.querySelector('[data-err]');
      $$('[data-tutup]', d).forEach(b => { b.onclick = () => d.close(); });
      pasangUnggah(d);
      const rp = f.elements.harga || f.elements.harga_mulai;
      if (rp) rp.addEventListener('input', () => { const n = rp.value.replace(/\D/g, ''); rp.value = n ? Number(n).toLocaleString('id-ID') : ''; });
      f.onsubmit = async e => {
        e.preventDefault();
        err.classList.add('hidden');
        const data = bacaForm(f, def);
        if (item) data.id = item.id;
        const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('simpan', { entitas: def.entitas, data }));
        if (!res.success) { err.textContent = res.message; err.classList.remove('hidden'); return; }
        Katalog.ganti(def.entitas, res.data);
        d.close();
        toast(res.message);
      };
    }, true);
}

async function hapusItem(jenis, item) {
  const def = FORM_DEF[jenis];
  const ok = await konfirmasi('Hapus ' + (item.nama || item.klien) + '?', 'Data dihapus permanen dari spreadsheet. Kalau hanya ingin menyembunyikan, matikan "Tampil di website".', 'Hapus', true);
  if (!ok) return;
  const res = await api('hapus', { entitas: def.entitas, id: item.id });
  if (!res.success) { toast(res.message, 'error'); return; }
  Katalog.ganti(def.entitas, item, true);
  toast(res.message);
}

async function toggleAktif(jenis, item, btn) {
  const def = FORM_DEF[jenis];
  const data = Object.assign({}, item, { aktif: !item.aktif });
  const res = await sibuk(btn, '…', () => api('simpan', { entitas: def.entitas, data }));
  if (!res.success) { toast(res.message, 'error'); return; }
  Katalog.ganti(def.entitas, res.data);
  toast(res.data.aktif ? 'Sekarang tampil di website.' : 'Disembunyikan dari website.');
}

/* ---------- Daftar per tab ---------- */
function itemsTab(jenis) {
  const d = Katalog.data || {};
  if (jenis === 'produk') return (d.produk || []).filter(p => p.tipe !== 'hardware');
  if (jenis === 'perangkat') return (d.produk || []).filter(p => p.tipe === 'hardware');
  return d[jenis] || [];
}
function kartuItem(jenis, x) {
  const gambar = x.galeri?.[0] || x.gambar_url || x.logo_url || '';
  const nama = x.nama || x.klien;
  let sub = '';
  if (jenis === 'produk') sub = (TIPE_UTAMA.find(t => t[0] === x.tipe) || [, x.tipe])[1] + ' · ' + (x.harga != null ? (x.harga_mulai_dari ? 'mulai ' : '') + rupiah(x.harga) : 'via penawaran');
  if (jenis === 'perangkat') sub = (x.harga != null ? rupiah(x.harga) : 'via penawaran') + ' · stok ' + (x.stok ?? 0);
  if (jenis === 'addon') sub = (x.harga_mulai != null ? 'mulai ' + rupiah(x.harga_mulai) : 'via penawaran') + ' · ' + (x.product_ids.length ? x.product_ids.length + ' produk' : 'semua produk');
  if (jenis === 'karya') sub = [x.judul, x.industri].filter(Boolean).join(' · ') || 'Karya klien';
  if (jenis === 'logo') sub = x.link || 'Tanpa link';
  return '<div class="card flex gap-4 p-4" data-id="' + esc(x.id) + '">' +
    '<div class="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-surface text-ink-4">' +
    (gambar ? '<img src="' + esc(gambar) + '" alt="" loading="lazy" class="h-full w-full object-cover">' : icon(jenis === 'perangkat' ? 'box' : 'image', 'w-5 h-5')) + '</div>' +
    '<div class="min-w-0 flex-1"><div class="flex items-start justify-between gap-2"><p class="truncate font-medium">' + esc(nama) + '</p>' +
    (x.aktif ? '<span class="chip border-ok/40 text-ok shrink-0">tampil</span>' : '<span class="chip text-ink-4 shrink-0">disembunyikan</span>') + '</div>' +
    '<p class="mt-0.5 truncate text-xs text-ink-3">' + esc(sub) + '</p>' +
    (jenis === 'perangkat' && Number(x.stok) === 0 ? '<p class="mt-1 text-xs text-warn">Stok habis, tampil "Habis" di website</p>' : '') +
    '<div class="mt-3 flex flex-wrap gap-2"><button data-a="edit" class="btn-ghost btn-sm">' + icon('edit', 'w-3.5 h-3.5') + 'Ubah</button>' +
    '<button data-a="aktif" class="btn-ghost btn-sm">' + (x.aktif ? 'Sembunyikan' : 'Tampilkan') + '</button>' +
    '<button data-a="hapus" class="btn-ghost btn-sm text-danger hover:text-danger" aria-label="Hapus ' + esc(nama) + '">' + icon('trash', 'w-3.5 h-3.5') + '</button></div></div></div>';
}

function halamanDaftar(nama, judul, ket, tabs) {
  registerPage(nama, {
    auth: 'admin', judul, menu: { label: nama === 'katalog' ? 'Katalog' : 'Karya', icon: nama === 'katalog' ? 'box' : 'star', urut: nama === 'katalog' ? 5 : 6 },
    template: () => `
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div><h1 class="text-2xl font-semibold">${esc(judul)}</h1><p class="mt-1 text-sm text-ink-3">${esc(ket)}</p></div>
        <button data-tambah class="btn-primary">${icon('plus', 'w-4 h-4')}<span>Tambah</span></button>
      </div>
      <div class="mt-6 flex flex-wrap items-center gap-3">
        <div class="flex rounded-xl border border-line bg-surface p-1" role="tablist">${tabs.map(([k, l], i) => `<button role="tab" data-tab="${k}" class="rounded-lg px-3 h-9 text-sm ${i ? 'text-ink-3' : 'bg-card text-ink'}">${l}</button>`).join('')}</div>
        <input data-cari type="search" class="field h-10 max-w-xs" placeholder="Cari…" aria-label="Cari">
      </div>
      <div data-list class="mt-5 grid gap-3 md:grid-cols-2"></div>`,
    init(el) {
      el._tab = tabs[0][0];
      const render = res => {
        const list = $('[data-list]', el);
        if (res && res.success === false && !Katalog.data) {
          list.innerHTML = '<div class="card p-6 text-sm md:col-span-2"><p class="text-danger">' + esc(res.message) + '</p><button data-ulang class="btn-ghost btn-sm mt-3">Coba lagi</button></div>';
          $('[data-ulang]', list).onclick = () => Katalog.muat(true); return;
        }
        if (!Katalog.data) { list.innerHTML = '<div class="card p-6 text-sm text-ink-4 md:col-span-2">Memuat…</div>'; return; }
        const q = $('[data-cari]', el).value.trim().toLowerCase();
        const items = itemsTab(el._tab).filter(x => !q || JSON.stringify([x.nama, x.klien, x.kategori, x.industri]).toLowerCase().includes(q));
        list.innerHTML = items.length ? items.map(x => kartuItem(el._tab, x)).join('')
          : '<div class="card p-8 text-center text-sm text-ink-3 md:col-span-2">' + (q ? 'Tidak ada yang cocok.' : 'Belum ada data. Klik <b class="text-ink">Tambah</b> untuk mulai.') + '</div>';
      };
      el._render = render;
      Katalog.dengar.push(r => { if (!el.hidden) render(r); });
      $$('[data-tab]', el).forEach(b => b.onclick = () => {
        el._tab = b.dataset.tab;
        $$('[data-tab]', el).forEach(x => { const on = x === b; x.classList.toggle('bg-card', on); x.classList.toggle('text-ink', on); x.classList.toggle('text-ink-3', !on); });
        render();
      });
      let t; $('[data-cari]', el).oninput = () => { clearTimeout(t); t = setTimeout(render, 250); };
      $('[data-tambah]', el).onclick = () => { if (Katalog.data) bukaForm(el._tab); };
      $('[data-list]', el).addEventListener('click', e => {
        const b = e.target.closest('button[data-a]'); if (!b) return;
        const item = itemsTab(el._tab).find(x => x.id === b.closest('[data-id]').dataset.id); if (!item) return;
        if (b.dataset.a === 'edit') bukaForm(el._tab, item);
        if (b.dataset.a === 'hapus') hapusItem(el._tab, item);
        if (b.dataset.a === 'aktif') toggleAktif(el._tab, item, b);
      });
    },
    show(el) { el._render(); Katalog.muat(); }
  });
}
halamanDaftar('katalog', 'Katalog', 'Yang tampil di landing & halaman katalog. Perubahan langsung terlihat pengunjung (maks 10 menit di perangkat yang sudah membuka).',
  [['produk', 'Produk'], ['addon', 'Add-on'], ['perangkat', 'Perangkat keras']]);
halamanDaftar('karya', 'Karya & logo klien', 'Semua karya tampil berlabel "Karya Klien" lengkap dengan link situsnya.',
  [['karya', 'Karya'], ['logo', 'Logo klien']]);

/* ---------- Pengaturan ---------- */
const SLOT_LABEL = { hero: 'Hero (black hole) — juga dipakai di penutup', fitur: 'Fitur & katalog (terowongan grid)', carakerja: 'Cara kerja (partikel data)', teknologi: 'Otomatis (chip glowing)' };
registerPage('pengaturan', {
  auth: 'admin', judul: 'Pengaturan', menu: { label: 'Atur', icon: 'sliders', urut: 8 },
  template: () => `
    <h1 class="text-2xl font-semibold">Pengaturan</h1>
    <form data-merek class="card mt-6 p-5" novalidate>
      <div class="flex items-center justify-between gap-3"><h2 class="font-medium">Merek & kontak</h2><span data-kunci class="chip hidden">khusus owner</span></div>
      <div class="mt-4 grid gap-4 sm:grid-cols-2">
        ${htmlField('brand_name', 'text', 'Nama merek', { wajib: 1 })}${htmlField('tagline', 'text', 'Tagline')}
        ${htmlField('wa_kontak', 'text', 'WhatsApp admin', { ph: '0812xxxx' })}${htmlField('email_kontak', 'text', 'Email kontak')}
        ${htmlField('logo_url', 'image', 'Logo utama (file asli, jangan diubah)', { tujuan: 'merek' })}
        ${htmlField('logo_symbol_url', 'image', 'Logo simbol', { tujuan: 'merek' })}
        ${htmlField('favicon_url', 'image', 'Favicon', { tujuan: 'merek' })}
      </div>
      <div class="mt-5 flex justify-end"><button class="btn-primary">Simpan merek & kontak</button></div>
    </form>
    <form data-jual class="card mt-4 p-5" novalidate>
      <div class="flex items-center justify-between gap-3"><h2 class="font-medium">Penjualan, invoice & langganan</h2><span data-kunci2 class="chip hidden">khusus owner</span></div>
      <p class="mt-1 text-xs text-ink-3">Alamat & penandatangan tampil di kop invoice/kwitansi PDF. Tagihan langganan terbit otomatis beberapa hari sebelum jatuh tempo.</p>
      <div class="mt-4 grid gap-4 sm:grid-cols-2">
        ${htmlField('checkout_aktif', 'check', 'Tombol "Beli sekarang" aktif di katalog')}
        ${htmlField('tagihan_hari_sebelum', 'number', 'Terbitkan tagihan langganan H- berapa hari (1–28)')}
        ${htmlField('nama_penandatangan', 'text', 'Nama penandatangan kwitansi', { ph: 'contoh: Jake, Owner' })}
        ${htmlField('alamat_usaha', 'textarea', 'Alamat usaha (kop invoice)', { baris: 2 })}
      </div>
      <div class="mt-5 flex justify-end"><button class="btn-primary">Simpan penjualan & invoice</button></div>
    </form>
    <form data-landing class="card mt-4 p-5" novalidate>
      <h2 class="font-medium">Tampilan landing: video latar</h2>
      <p class="mt-1 text-xs text-ink-3">Video monokrom 720p, tanpa suara, 1–3 MB, loop mulus. Kalau trafik besar, tempel URL CDN di kolom video. Saat video mati atau gagal dimuat, latar CSS cadangan tetap tampil.</p>
      <div class="mt-4 space-y-4">
        ${Object.entries(SLOT_LABEL).map(([s, l]) => `
          <fieldset class="rounded-xl border border-line p-4"><legend class="px-1 text-sm font-medium">${l}</legend>
            <div class="grid gap-4 sm:grid-cols-2">
              ${htmlField('video_' + s + '_url', 'video', 'Video', { tujuan: 'landing' })}
              ${htmlField('poster_' + s + '_url', 'image', 'Poster (gambar diam)', { tujuan: 'landing' })}
              ${htmlField('video_' + s + '_aktif', 'check', 'Aktifkan video ini')}
            </div>
            <video data-pratinjau="${s}" class="mt-3 hidden aspect-video w-full max-w-sm rounded-lg border border-line bg-surface" muted loop playsinline controls preload="metadata"></video>
          </fieldset>`).join('')}
      </div>
      <div class="mt-5 flex justify-end"><button class="btn-primary">Simpan tampilan landing</button></div>
    </form>
    <section class="card mt-4 p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div><h2 class="font-medium">Metode pembayaran</h2><p class="mt-1 text-xs text-ink-3">Muncul di pesan tagihan WhatsApp dan halaman lacak order. QRIS: unggah gambar QR statis dari bank/e-wallet.</p></div>
        <button data-metode-tambah class="btn-ghost btn-sm">${icon('plus', 'w-4 h-4')}Tambah metode</button>
      </div>
      <div data-metode class="mt-4 grid gap-3 sm:grid-cols-2"></div>
    </section>`,
  init(el) {
    const fM = $('[data-merek]', el), fL = $('[data-landing]', el), fJ = $('[data-jual]', el);
    pasangUnggah(fM); pasangUnggah(fL);
    const pratinjau = () => Object.keys(SLOT_LABEL).forEach(s => {
      const v = $('[data-pratinjau="' + s + '"]', el), u = fL.elements['video_' + s + '_url'].value.trim();
      v.classList.toggle('hidden', !u);
      if (u && v.getAttribute('src') !== u) { v.src = u; v.poster = fL.elements['poster_' + s + '_url'].value.trim(); }
    });
    fL.addEventListener('input', e => { if (/^video_.*_url$/.test(e.target.name)) pratinjau(); });
    el._isi = d => {
      Object.entries(d.nilai).forEach(([k, v]) => {
        const inp = el.querySelector('[name="' + k + '"]'); if (!inp) return;
        if (inp.type === 'checkbox') inp.checked = v === 'true'; else inp.value = v;
      });
      $$('input,textarea,button', fM).forEach(x => { x.disabled = !d.bolehMerek; });
      $$('input,textarea,button', fJ).forEach(x => { x.disabled = !d.bolehMerek; });
      $('[data-kunci]', el).classList.toggle('hidden', d.bolehMerek);
      $('[data-kunci2]', el).classList.toggle('hidden', d.bolehMerek);
      pratinjau();
    };
    const simpan = (f, kunci) => async e => {
      e.preventDefault();
      const nilai = {};
      kunci().forEach(k => { const x = f.elements[k]; nilai[k] = x.type === 'checkbox' ? x.checked : x.value; });
      const res = await sibuk(f.querySelector('button.btn-primary'), 'Menyimpan…', () => api('settingsSimpan', { nilai }));
      if (!res.success) { toast(res.message, 'error'); return; }
      Store.set(userKey('settings'), { t: Date.now(), h: hashStr(JSON.stringify(res.data)), data: res.data });
      el._isi(res.data);
      toast('Pengaturan disimpan. Landing memakai nilai baru.');
    };
    const renderMetode = () => {
      const box = $('[data-metode]', el), list = (Katalog.data && Katalog.data.metode) || [];
      if (!Katalog.data) { box.innerHTML = '<p class="text-sm text-ink-4">Memuat…</p>'; return; }
      box.innerHTML = list.length ? list.map(m => '<div class="flex items-center gap-3 rounded-xl border border-line p-3" data-id="' + esc(m.id) + '">' +
        (m.jenis === 'qris' && m.qris_image_url ? '<img src="' + esc(m.qris_image_url) + '" alt="QRIS" class="h-12 w-12 rounded-lg bg-white object-contain p-1">' : '<span class="grid h-12 w-12 place-items-center rounded-lg border border-line text-ink-3">' + icon('card', 'w-5 h-5') + '</span>') +
        '<div class="min-w-0 flex-1"><p class="truncate text-sm font-medium">' + esc(m.nama) + (m.aktif ? '' : ' <span class="chip text-ink-4">nonaktif</span>') + '</p>' +
        '<p class="truncate font-mono text-xs text-ink-3">' + esc(m.jenis === 'qris' ? 'QRIS statis' : m.nomor + (m.atas_nama ? ' · ' + m.atas_nama : '')) + '</p></div>' +
        '<button data-a="edit" class="btn-ghost btn-sm" aria-label="Ubah ' + esc(m.nama) + '">' + icon('edit', 'w-3.5 h-3.5') + '</button>' +
        '<button data-a="hapus" class="btn-ghost btn-sm text-danger" aria-label="Hapus ' + esc(m.nama) + '">' + icon('trash', 'w-3.5 h-3.5') + '</button></div>').join('')
        : '<p class="text-sm text-ink-3 sm:col-span-2">Belum ada. Tagihan akan berbunyi "Info rekening akan dikirim admin".</p>';
    };
    Katalog.dengar.push(() => { if (!el.hidden) renderMetode(); });
    el._renderMetode = renderMetode;
    $('[data-metode-tambah]', el).onclick = () => { if (Katalog.data) bukaForm('metode'); };
    $('[data-metode]', el).addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const m = (Katalog.data.metode || []).find(x => x.id === b.closest('[data-id]').dataset.id); if (!m) return;
      if (b.dataset.a === 'edit') bukaForm('metode', m); else hapusItem('metode', m);
    });
    fM.onsubmit = simpan(fM, () => ['brand_name', 'tagline', 'wa_kontak', 'email_kontak', 'logo_url', 'logo_symbol_url', 'favicon_url']);
    fJ.onsubmit = simpan(fJ, () => ['checkout_aktif', 'tagihan_hari_sebelum', 'nama_penandatangan', 'alamat_usaha']);
    fL.onsubmit = simpan(fL, () => Object.keys(SLOT_LABEL).flatMap(s => ['video_' + s + '_url', 'poster_' + s + '_url', 'video_' + s + '_aktif']));
  },
  show(el) { swr('settings', 'settingsAdmin', {}, d => el._isi(d), { fresh: 30000, onError: r => toast(r.message, 'error') }); el._renderMetode(); Katalog.muat(); }
});
