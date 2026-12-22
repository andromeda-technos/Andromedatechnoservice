/**
 * js/panel-workspace.js — Menu Workspace (Stage 5): proyek, papan Kanban, dokumen, tim.
 *
 * Dua tampilan dalam satu halaman:
 *   #/workspace        → daftar proyek, tugas saya, tim
 *   #/workspace/PRJ…   → papan Kanban 1 proyek (Antre → Dikerjakan → Review → Selesai)
 * Proyek lahir otomatis saat order lunas (4 tugas awal). Admin bisa membuat proyek manual.
 * Memindah kartu: tombol panah ◀ ▶ (jalan di HP & desktop, tanpa drag yang sulit di layar sentuh).
 * Pindah langsung tampil (optimistic), lalu dikirim ke server; bila gagal, kartu kembali ke kolom asal.
 * Staff hanya melihat tugasnya sendiri; server tetap memeriksa hak akses.
 */

const WS = { data: null, detail: {} };
const KOLOM = [['todo', 'Antre'], ['in_progress', 'Dikerjakan'], ['review', 'Review'], ['done', 'Selesai']];
const LABEL_PRJ = { todo: 'Antre', in_progress: 'Dikerjakan', review: 'Review', done: 'Selesai', hold: 'Ditunda', batal: 'Batal' };
const CHIP_PRJ = { todo: '', in_progress: 'border-accent/50 text-accent', review: 'border-warn/40 text-warn', done: 'border-ok/40 text-ok', hold: 'text-ink-4', batal: 'border-danger/40 text-danger' };
const CHIP_PRIO = { tinggi: 'border-danger/40 text-danger', normal: '', rendah: 'text-ink-4' };

registerPage('workspace', {
  judul: 'Workspace', menu: { label: 'Workspace', icon: 'activity', urut: 2.7 },
  template: () => `
    <div data-v="daftar">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div><h1 class="text-2xl font-semibold">Workspace</h1><p class="mt-1 text-sm text-ink-3">Proyek dari order lunas, papan tugas tim, dan dokumen.</p></div>
        <div class="flex gap-2"><button data-segar class="btn-ghost" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button>
          <button data-baru class="btn-primary" hidden>${icon('plus', 'w-4 h-4')}<span>Proyek baru</span></button></div>
      </div>
      <div data-kpi class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"></div>
      <div data-tabs class="scroll-x mt-6" role="tablist"></div>
      <div data-filter class="mt-3 flex flex-wrap gap-2">
        <input data-cari type="search" class="field h-10 max-w-xs flex-1" placeholder="Cari proyek / pelanggan…" aria-label="Cari proyek">
        <select data-f-status class="field h-10 w-auto text-sm" aria-label="Filter status">
          <option value="jalan">Sedang berjalan</option><option value="">Semua</option>
          ${Object.keys(LABEL_PRJ).map(k => `<option value="${k}">${LABEL_PRJ[k]}</option>`).join('')}
        </select>
      </div>
      <div data-list class="mt-3"></div>
    </div>
    <div data-v="papan" hidden></div>`,
  init(el) {
    const st = { tab: 'proyek', cari: '', status: 'jalan' };
    WS.el = el; WS.st = st;
    $('[data-segar]', el).onclick = e => sibuk(e.currentTarget, '', () => muatWs(true));
    $('[data-baru]', el).onclick = () => formProyek();
    $('[data-cari]', el).oninput = e => { st.cari = e.target.value; renderDaftar(); };
    $('[data-f-status]', el).onchange = e => { st.status = e.target.value; renderDaftar(); };
  },
  show(el) {
    const id = location.hash.split('/')[2];
    $('[data-v="daftar"]', el).hidden = !!id;
    $('[data-v="papan"]', el).hidden = !id;
    if (id) bukaPapan(decodeURIComponent(id)); else muatWs();
  }
});

function adminWs() { return RANK[peran()] >= RANK.admin; }
async function muatWs(force) {
  const res = await swr('wsList', 'wsList', {}, d => { WS.data = d; renderDaftar(); }, { force, fresh: 20000, onError: r => { $('[data-list]', WS.el).innerHTML = gagalMuat(r.message); } });
  return res;
}
function gagalMuat(m) { return '<div class="card p-6 text-center text-sm text-ink-3">' + esc(m || 'Gagal memuat.') + '</div>'; }
function barProg(p) { return '<div class="h-1.5 overflow-hidden rounded-full bg-line"><div class="h-full rounded-full ' + (p >= 100 ? 'bg-ok' : 'bg-accent') + '" style="width:' + p + '%"></div></div>'; }

function renderDaftar() {
  const el = WS.el, d = WS.data, st = WS.st;
  if (!d) return;
  $('[data-baru]', el).hidden = !d.admin;
  const r = d.ringkas;
  const kpi = (l, v, s, w) => '<div class="card p-4"><p class="text-xs text-ink-4">' + l + '</p><p class="mt-1 font-mono text-lg ' + (w || '') + '">' + v + '</p><p class="mt-0.5 text-[11px] text-ink-4">' + s + '</p></div>';
  $('[data-kpi]', el).innerHTML = kpi('Proyek berjalan', r.jalan, d.admin ? 'semua tim' : 'yang melibatkanmu') + kpi('Menunggu review', r.review, 'siap dicek', r.review ? 'text-warn' : '') +
    kpi('Lewat target', r.telat, 'perlu perhatian', r.telat ? 'text-danger' : '') + kpi('Tugas saya', r.tugasSaya, 'belum selesai', r.tugasSaya ? 'text-accent' : '');
  const tabs = [['proyek', 'Proyek'], ['saya', 'Tugas saya' + (r.tugasSaya ? ' <span class="font-mono text-accent">' + r.tugasSaya + '</span>' : '')], ['tim', 'Tim']];
  $('[data-tabs]', el).innerHTML = tabs.map(([k, l]) => '<button role="tab" data-t="' + k + '" aria-selected="' + (st.tab === k) + '" class="chip h-9 shrink-0 px-3 text-xs ' + (st.tab === k ? 'border-accent/60 text-ink' : 'text-ink-3') + '">' + l + '</button>').join('');
  $$('[data-t]', el).forEach(b => b.onclick = () => { st.tab = b.dataset.t; renderDaftar(); });
  $('[data-filter]', el).hidden = st.tab !== 'proyek';
  const list = $('[data-list]', el);
  if (st.tab === 'proyek') {
    const q = st.cari.toLowerCase();
    const rows = d.proyek.filter(p => (st.status === 'jalan' ? ['todo', 'in_progress', 'review'].includes(p.status) : !st.status || p.status === st.status) &&
      (!q || (p.nama + ' ' + p.pelanggan + ' ' + p.order).toLowerCase().includes(q)));
    list.innerHTML = rows.length ? '<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">' + rows.map(p =>
      '<a href="#/workspace/' + encodeURIComponent(p.id) + '" class="card block p-4 transition-colors hover:border-line-2"><div class="flex items-start justify-between gap-2"><p class="min-w-0 font-medium leading-snug">' + esc(p.nama) + '</p><span class="chip shrink-0 text-[11px] ' + (CHIP_PRJ[p.status] || '') + '">' + esc(p.statusLabel) + '</span></div>' +
      '<p class="mt-1 truncate text-xs text-ink-4">' + esc(p.pelanggan || 'Internal') + (p.order ? ' · <span class="font-mono">' + esc(p.order) + '</span>' : '') + '</p>' +
      '<div class="mt-4 flex items-center justify-between text-xs text-ink-3"><span>' + p.nSelesai + '/' + p.nTugas + ' tugas' + (d.admin ? '' : ' milikmu') + '</span><span class="font-mono">' + p.progress + '%</span></div><div class="mt-1.5">' + barProg(p.progress) + '</div>' +
      '<p class="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-4">' + (p.pjNama ? '<span>PJ ' + esc(p.pjNama) + '</span>' : '<span>Belum ada PJ</span>') +
      (p.target_selesai ? '<span class="' + (p.telat ? 'text-danger' : '') + '">Target ' + tgl(p.target_selesai, false) + (p.telat ? ' (lewat)' : '') + '</span>' : '') + '</p></a>').join('') + '</div>'
      : '<div class="card p-8 text-center text-sm text-ink-3">' + (d.proyek.length ? 'Tidak ada proyek yang cocok dengan filter.' : d.admin ? 'Belum ada proyek. Proyek muncul otomatis saat order lunas, atau buat manual.' : 'Belum ada proyek yang ditugaskan ke kamu.') + '</div>';
  } else if (st.tab === 'saya') {
    list.innerHTML = d.tugasSaya.length ? '<div class="space-y-2">' + d.tugasSaya.map(t => '<a href="#/workspace/' + encodeURIComponent(t.project_id) + '" class="card flex items-center gap-3 p-4 hover:border-line-2"><span class="h-2 w-2 shrink-0 rounded-full ' + (t.status === 'in_progress' ? 'bg-accent' : t.status === 'review' ? 'bg-warn' : 'bg-line-3') + '"></span>' +
      '<span class="min-w-0 flex-1"><span class="block truncate text-sm">' + esc(t.judul) + '</span><span class="block truncate text-xs text-ink-4">' + esc(t.proyek) + ' · ' + esc(LABEL_PRJ[t.status]) + '</span></span>' +
      (t.due_date ? '<span class="whitespace-nowrap text-xs ' + (t.telat ? 'text-danger' : 'text-ink-4') + '">' + tgl(t.due_date, false) + '</span>' : '') + '</a>').join('') + '</div>'
      : '<div class="card p-8 text-center text-sm text-ink-3">' + icon('check', 'mx-auto mb-2 w-6 h-6 text-ok') + 'Tidak ada tugas terbuka untukmu.</div>';
  } else {
    list.innerHTML = '<div class="card divide-y divide-line/60">' + d.tim.map(u => '<div class="flex items-center gap-3 px-4 py-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-xs uppercase">' + esc((u.nama || '?').slice(0, 2)) + '</span>' +
      '<span class="min-w-0 flex-1"><span class="block truncate text-sm">' + esc(u.nama) + '</span><span class="block truncate text-xs capitalize text-ink-4">' + esc(u.role) + '</span></span><span class="text-xs text-ink-3"><span class="font-mono text-ink">' + u.tugasAktif + '</span> tugas aktif</span></div>').join('') + '</div>';
  }
}

/* ================= Papan Kanban ================= */
async function bukaPapan(id) {
  const box = $('[data-v="papan"]', WS.el);
  const c = WS.detail[id];
  if (c) renderPapan(c); else box.innerHTML = '<div class="h-64 animate-pulse rounded-2xl bg-card"></div>';
  const res = await api('wsDetail', { id });
  if (!res.success) { box.innerHTML = '<a href="#/workspace" class="btn-ghost btn-sm mb-4">' + icon('back', 'w-4 h-4') + 'Workspace</a>' + gagalMuat(res.message); return; }
  WS.detail[id] = res.data; renderPapan(res.data);
}
function renderPapan(d) {
  const box = $('[data-v="papan"]', WS.el), p = d.proyek, adm = d.admin, saya = AppState.email;
  const kartu = (t, i) => {
    const bisa = adm || t.assignee === saya, k = KOLOM.findIndex(x => x[0] === t.status);
    return '<article class="rounded-xl border border-line bg-surface p-3" data-tugas="' + esc(t.id) + '">' +
      '<p class="text-sm leading-snug">' + esc(t.judul) + '</p>' + (t.deskripsi ? '<p class="mt-1 line-clamp-2 text-xs text-ink-4">' + esc(t.deskripsi) + '</p>' : '') +
      '<div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">' + (t.prioritas !== 'normal' ? '<span class="chip ' + CHIP_PRIO[t.prioritas] + '">' + esc(t.prioritas) + '</span>' : '') +
        (t.due_date ? '<span class="' + (t.telat ? 'text-danger' : 'text-ink-4') + '">' + icon('clock', 'mr-0.5 inline w-3 h-3') + tgl(t.due_date, false) + '</span>' : '') +
        '<span class="ml-auto truncate text-ink-3">' + esc(t.assigneeNama || 'Belum ditugaskan') + '</span></div>' +
      (bisa || adm ? '<div class="mt-2 flex items-center gap-1 border-t border-line/60 pt-2">' +
        (bisa ? '<button data-geser="-1" class="btn-ghost h-8 w-8 px-0" aria-label="Pindah ke ' + (KOLOM[k - 1] || ['', ''])[1] + '"' + (k <= 0 ? ' disabled' : '') + '>' + icon('back', 'w-4 h-4') + '</button>' +
          '<button data-geser="1" class="btn-ghost h-8 w-8 px-0" aria-label="Pindah ke ' + (KOLOM[k + 1] || ['', ''])[1] + '"' + (k >= 3 ? ' disabled' : '') + '>' + icon('back', 'w-4 h-4 rotate-180') + '</button>' : '') +
        (adm ? '<button data-ubah-tugas class="btn-ghost ml-auto h-8 px-2 text-xs">' + icon('edit', 'w-3.5 h-3.5') + 'Ubah</button>' : '') + '</div>' : '') + '</article>';
  };
  box.innerHTML = '<a href="#/workspace" class="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">' + icon('back', 'w-4 h-4') + 'Workspace</a>' +
    '<div class="flex flex-wrap items-start justify-between gap-4"><div class="min-w-0"><div class="flex flex-wrap items-center gap-2"><h1 class="text-xl font-semibold sm:text-2xl">' + esc(p.nama) + '</h1><span class="chip ' + (CHIP_PRJ[p.status] || '') + '">' + esc(p.statusLabel) + '</span></div>' +
      '<p class="mt-1 text-sm text-ink-3">' + esc(d.pelanggan.nama || 'Proyek internal') + (d.pelanggan.perusahaan ? ' · ' + esc(d.pelanggan.perusahaan) : '') + (d.order ? ' · order <span class="font-mono">' + esc(d.order.kode) + '</span> (' + esc(d.order.statusLabel) + ')' : '') + '</p></div>' +
      (adm ? '<div class="flex gap-2"><button data-ubah-proyek class="btn-ghost btn-sm">' + icon('edit', 'w-4 h-4') + 'Ubah proyek</button><button data-tambah-tugas class="btn-primary btn-sm">' + icon('plus', 'w-4 h-4') + 'Tugas</button></div>' : '') + '</div>' +
    '<div class="mt-4 grid gap-3 sm:grid-cols-3"><div class="card p-4 sm:col-span-2"><div class="flex items-center justify-between text-xs text-ink-3"><span>Progres</span><span data-prog class="font-mono text-ink">' + p.progress + '%</span></div><div data-prog-bar class="mt-2">' + barProg(p.progress) + '</div>' +
      '<p class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-4"><span>PJ ' + esc((d.tim.find(u => u.email === p.pj) || {}).nama || '-') + '</span>' + (p.target_selesai ? '<span>Target ' + tgl(p.target_selesai, false) + '</span>' : '') + '<span>Dibuat ' + tgl(p.dibuat, false) + '</span></p></div>' +
      '<div class="card p-4 text-xs"><p class="text-ink-4">Catatan untuk klien (tampil di Member Area)</p><p class="mt-1 text-sm text-ink-2">' + esc(p.catatan_klien || '—') + '</p></div></div>' +
    (d.tersembunyi ? '<p class="mt-3 text-xs text-ink-4">' + d.tersembunyi + ' tugas lain dikerjakan anggota tim lain.</p>' : '') +
    '<div class="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0" data-papan>' +
      KOLOM.map(([k, l]) => { const ts = d.tugas.filter(t => t.status === k); return '<section class="w-[78vw] max-w-xs shrink-0 snap-start rounded-2xl border border-line bg-card/60 p-3 sm:w-72 lg:w-auto lg:max-w-none" data-kolom="' + k + '"><h2 class="mb-3 flex items-center justify-between px-1 text-xs font-medium uppercase tracking-[.15em] text-ink-3"><span>' + l + '</span><span class="font-mono text-ink-4">' + ts.length + '</span></h2><div class="space-y-2">' + (ts.map(kartu).join('') || '<p class="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-ink-4">Kosong</p>') + '</div></section>'; }).join('') + '</div>' +
    '<section class="card mt-5 p-4 sm:p-5"><div class="flex items-center justify-between"><h2 class="text-sm font-medium">Dokumen</h2><button data-tambah-dok class="btn-ghost btn-sm">' + icon('plus', 'w-4 h-4') + 'Tautan</button></div>' +
      (d.dokumen.length ? '<div class="mt-3 divide-y divide-line/60">' + d.dokumen.map(x => '<div class="flex items-center gap-3 py-2.5"><a href="' + esc(x.url) + '" target="_blank" rel="noopener" class="flex min-w-0 flex-1 items-center gap-2 text-sm hover:text-accent">' + icon('file', 'w-4 h-4 shrink-0 text-ink-4') + '<span class="truncate">' + esc(x.nama) + '</span></a>' +
        (x.untuk_klien ? '<span class="chip text-[11px] border-accent/40 text-accent">klien</span>' : '<span class="chip text-[11px] text-ink-4">internal</span>') + (adm ? '<button data-hapus-dok="' + esc(x.id) + '" class="text-ink-4 hover:text-danger" aria-label="Hapus ' + esc(x.nama) + '">' + icon('trash', 'w-4 h-4') + '</button>' : '') + '</div>').join('') + '</div>'
        : '<p class="mt-2 text-sm text-ink-4">Belum ada dokumen. Tempel link Google Drive/Docs/Figma.</p>') + '</section>' +
    (p.catatan ? '<p class="mt-4 text-xs text-ink-4">Catatan internal: ' + esc(p.catatan) + '</p>' : '');

  $$('[data-geser]', box).forEach(b => b.onclick = () => geserTugas(d, b.closest('[data-tugas]').dataset.tugas, Number(b.dataset.geser)));
  $$('[data-ubah-tugas]', box).forEach(b => b.onclick = () => formTugas(d, d.tugas.find(t => t.id === b.closest('[data-tugas]').dataset.tugas)));
  const tt = $('[data-tambah-tugas]', box); if (tt) tt.onclick = () => formTugas(d);
  const up = $('[data-ubah-proyek]', box); if (up) up.onclick = () => formProyek(d);
  $('[data-tambah-dok]', box).onclick = () => formDokumen(d);
  $$('[data-hapus-dok]', box).forEach(b => b.onclick = async () => {
    if (!await konfirmasi('Hapus dokumen?', 'Tautan dokumen dihapus dari proyek ini. File aslinya di Drive tidak ikut terhapus.', 'Hapus', true)) return;
    const res = await api('wsDokumenHapus', { id: b.dataset.hapusDok });
    if (!res.success) return toast(res.message, 'error');
    WS.detail[p.id] = res.data; renderPapan(res.data); toast('Dokumen dihapus.');
  });
}

/** Optimistic: kartu langsung pindah, server menyusul. Gagal → dikembalikan. */
async function geserTugas(d, id, arah) {
  const t = d.tugas.find(x => x.id === id), k = KOLOM.findIndex(x => x[0] === t.status), ke = KOLOM[k + arah];
  if (!ke) return;
  const asal = t.status;
  t.status = ke[0]; renderPapan(d);
  const res = await api('wsTugasPindah', { id, status: ke[0] });
  if (!res.success) { t.status = asal; renderPapan(d); return toast(res.message, 'error'); }
  if (res.data.progress !== undefined) { d.proyek.progress = res.data.progress; const pr = $('[data-prog]', WS.el); if (pr) { pr.textContent = res.data.progress + '%'; $('[data-prog-bar]', WS.el).innerHTML = barProg(res.data.progress); } }
  if (d.proyek.status === 'todo' && ke[0] !== 'todo') { d.proyek.status = 'in_progress'; d.proyek.statusLabel = 'Dikerjakan'; renderPapan(d); }
  WS.data = null; Store.del(userKey('wsList'));
}

function formTugas(d, t) {
  t = t || { judul: '', deskripsi: '', status: 'todo', prioritas: 'normal', assignee: '', due_date: '' };
  bukaDialog('<form class="space-y-4 p-6" novalidate><h2 class="text-base font-semibold">' + (t.id ? 'Ubah tugas' : 'Tugas baru') + '</h2>' +
    '<div><label class="label" for="t-judul">Judul</label><input id="t-judul" class="field" maxlength="140" value="' + esc(t.judul) + '" required></div>' +
    '<div><label class="label" for="t-desk">Deskripsi</label><textarea id="t-desk" class="field h-auto min-h-[72px] py-2.5" maxlength="1000">' + esc(t.deskripsi) + '</textarea></div>' +
    '<div class="grid gap-4 sm:grid-cols-2"><div><label class="label" for="t-as">Ditugaskan ke</label><select id="t-as" class="field"><option value="">— belum —</option>' + d.tim.map(u => '<option value="' + esc(u.email) + '"' + (u.email === t.assignee ? ' selected' : '') + '>' + esc(u.nama) + '</option>').join('') + '</select></div>' +
    '<div><label class="label" for="t-due">Tenggat</label><input id="t-due" type="date" class="field" value="' + esc(t.due_date) + '"></div>' +
    '<div><label class="label" for="t-st">Kolom</label><select id="t-st" class="field">' + KOLOM.map(([k, l]) => '<option value="' + k + '"' + (k === t.status ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
    '<div><label class="label" for="t-pr">Prioritas</label><select id="t-pr" class="field">' + ['rendah', 'normal', 'tinggi'].map(k => '<option' + (k === t.prioritas ? ' selected' : '') + '>' + k + '</option>').join('') + '</select></div></div>' +
    '<div class="flex flex-wrap justify-between gap-2 pt-2">' + (t.id ? '<button type="button" data-hapus class="btn-danger">' + icon('trash', 'w-4 h-4') + 'Hapus</button>' : '<span></span>') +
    '<div class="flex gap-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></div></form>', dlg => {
    $('[data-batal]', dlg).onclick = () => dlg.close();
    const h = $('[data-hapus]', dlg);
    if (h) h.onclick = async () => {
      const res = await sibuk(h, 'Menghapus…', () => api('wsTugasHapus', { id: t.id }));
      if (!res.success) return toast(res.message, 'error');
      dlg.close(); WS.detail[d.proyek.id] = res.data; renderPapan(res.data); toast('Tugas dihapus.');
    };
    $('form', dlg).onsubmit = async e => {
      e.preventDefault();
      const res = await sibuk($('button:not([type])', dlg), 'Menyimpan…', () => api('wsTugasSimpan', { project_id: d.proyek.id, id: t.id, judul: $('#t-judul').value, deskripsi: $('#t-desk').value,
        assignee: $('#t-as').value, due_date: $('#t-due').value, status: $('#t-st').value, prioritas: $('#t-pr').value }));
      if (!res.success) return toast(res.message, 'error');
      dlg.close(); WS.detail[d.proyek.id] = res.data; renderPapan(res.data); toast('Tugas tersimpan.');
    };
  });
}

async function formProyek(d) {
  const p = d ? d.proyek : { nama: '', status: 'todo', pj: '', target_selesai: '', catatan_klien: '', catatan: '', customer_id: '' };
  const tim = d ? d.tim : ((WS.data && WS.data.tim) || []).map(u => ({ email: u.email, nama: u.nama }));
  let pelanggan = [];
  if (!d) { const r = await api('pelangganList', {}); pelanggan = r.success ? (r.data.rows || r.data || []) : []; }
  bukaDialog('<form class="space-y-4 p-6" novalidate><h2 class="text-base font-semibold">' + (d ? 'Ubah proyek' : 'Proyek baru') + '</h2>' +
    '<div><label class="label" for="p-nama">Nama proyek</label><input id="p-nama" class="field" maxlength="120" value="' + esc(p.nama) + '" required></div>' +
    (!d ? '<div><label class="label" for="p-cust">Pelanggan (opsional)</label><select id="p-cust" class="field"><option value="">— proyek internal —</option>' + pelanggan.map(c => '<option value="' + esc(c.id) + '">' + esc(c.nama) + (c.wa ? ' · ' + esc(c.wa) : '') + '</option>').join('') + '</select></div>' : '') +
    '<div class="grid gap-4 sm:grid-cols-3"><div><label class="label" for="p-st">Status</label><select id="p-st" class="field">' + Object.keys(LABEL_PRJ).map(k => '<option value="' + k + '"' + (k === p.status ? ' selected' : '') + '>' + LABEL_PRJ[k] + '</option>').join('') + '</select></div>' +
    '<div><label class="label" for="p-pj">Penanggung jawab</label><select id="p-pj" class="field"><option value="">—</option>' + tim.map(u => '<option value="' + esc(u.email) + '"' + (u.email === p.pj ? ' selected' : '') + '>' + esc(u.nama) + '</option>').join('') + '</select></div>' +
    '<div><label class="label" for="p-tg">Target selesai</label><input id="p-tg" type="date" class="field" value="' + esc(p.target_selesai) + '"></div></div>' +
    '<div><label class="label" for="p-ck">Catatan untuk klien</label><textarea id="p-ck" class="field h-auto min-h-[64px] py-2.5" maxlength="500" placeholder="Tampil di Member Area, contoh: Menunggu logo dari klien">' + esc(p.catatan_klien) + '</textarea></div>' +
    '<div><label class="label" for="p-ci">Catatan internal</label><textarea id="p-ci" class="field h-auto min-h-[64px] py-2.5" maxlength="1000">' + esc(p.catatan) + '</textarea></div>' +
    '<div class="flex justify-end gap-2 pt-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>', dlg => {
    $('[data-batal]', dlg).onclick = () => dlg.close();
    $('form', dlg).onsubmit = async e => {
      e.preventDefault();
      const res = await sibuk($('button:not([type])', dlg), 'Menyimpan…', () => api('wsProyekSimpan', { id: d ? p.id : '', nama: $('#p-nama').value, status: $('#p-st').value, pj: $('#p-pj').value,
        target_selesai: $('#p-tg').value, catatan_klien: $('#p-ck').value, catatan: $('#p-ci').value, customer_id: d ? p.customer_id : $('#p-cust').value }));
      if (!res.success) return toast(res.message, 'error');
      dlg.close(); toast('Proyek tersimpan.');
      WS.detail[res.data.proyek.id] = res.data; Store.del(userKey('wsList')); WS.data = null;
      if (d) renderPapan(res.data); else location.hash = '#/workspace/' + encodeURIComponent(res.data.proyek.id);
    };
  }, true);
}

function formDokumen(d) {
  bukaDialog('<form class="space-y-4 p-6" novalidate><h2 class="text-base font-semibold">Tambah tautan dokumen</h2>' +
    '<div><label class="label" for="d-nama">Nama</label><input id="d-nama" class="field" maxlength="120" placeholder="Contoh: Desain final v2" required></div>' +
    '<div><label class="label" for="d-url">Link (https://)</label><input id="d-url" type="url" class="field" placeholder="https://drive.google.com/…" required></div>' +
    '<label class="flex items-start gap-3 text-sm text-ink-2"><input id="d-klien" type="checkbox" class="mt-0.5 h-4 w-4 accent-white"><span>Tampilkan ke klien di Member Area<span class="block text-[11px] text-ink-4">Pastikan akses link Drive sudah "siapa saja yang punya link".</span></span></label>' +
    '<div class="flex justify-end gap-2 pt-2"><button type="button" data-batal class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></form>', dlg => {
    $('[data-batal]', dlg).onclick = () => dlg.close();
    $('form', dlg).onsubmit = async e => {
      e.preventDefault();
      const res = await sibuk($('button:not([type])', dlg), 'Menyimpan…', () => api('wsDokumenSimpan', { project_id: d.proyek.id, nama: $('#d-nama').value, url: $('#d-url').value, untuk_klien: $('#d-klien').checked }));
      if (!res.success) return toast(res.message, 'error');
      dlg.close(); WS.detail[d.proyek.id] = res.data; renderPapan(res.data); toast('Dokumen ditambahkan.');
    };
  });
}
