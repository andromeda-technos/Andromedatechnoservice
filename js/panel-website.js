/**
 * js/panel-website.js — Menu Website klien (Stage 5, admin/owner).
 *
 * Fungsi: daftar website yang kita buat untuk klien, lalu saklar aktif/suspend.
 * Cara kerjanya di situs klien: situs klien memasang 1 baris <script> (status-situs.js).
 * Skrip itu bertanya ke API "situs ini aktif?" — kalau disuspend, muncul layar penutup.
 * Suspend otomatis: bila website ditautkan ke langganan & "otomatis" dicentang, tugas harian
 * menyuspend saat tagihan lewat masa tenggang, dan mengaktifkan lagi saat tagihan lunas.
 */

const Web = { data: null };

registerPage('website', {
  auth: 'admin', judul: 'Website klien', menu: { label: 'Website', icon: 'ext', urut: 3.7 },
  template: () => `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div><h1 class="text-2xl font-semibold">Website klien</h1><p class="mt-1 text-sm text-ink-3">Aktif / suspend website klien. Situs berubah dalam ±5 menit.</p></div>
      <div class="flex gap-2"><button data-segar class="btn-ghost" aria-label="Muat ulang">${icon('refresh', 'w-4 h-4')}</button>
        <button data-baru class="btn-primary">${icon('plus', 'w-4 h-4')}<span>Daftarkan website</span></button></div>
    </div>
    <div data-kpi class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4"></div>
    <div class="mt-6 flex flex-wrap gap-2">
      <input data-cari type="search" class="field h-10 max-w-xs flex-1" placeholder="Cari website / pelanggan…" aria-label="Cari website">
      <div class="seg" data-f>${['semua', 'aktif', 'suspend', 'rawan'].map((k, i) => `<button type="button" data-v="${k}" class="${i ? '' : 'aktif'}">${{ semua: 'Semua', aktif: 'Aktif', suspend: 'Suspend', rawan: 'Rawan' }[k]}</button>`).join('')}</div>
    </div>
    <div data-list class="mt-3 space-y-2"></div>`,
  init(el) {
    const st = { cari: '', f: 'semua' };
    el._st = st;
    $('[data-segar]', el).onclick = e => sibuk(e.currentTarget, '', () => muatWeb(el, true));
    $('[data-baru]', el).onclick = () => formWeb(el);
    $('[data-cari]', el).oninput = e => { st.cari = e.target.value.toLowerCase(); renderWeb(el); };
    $('[data-f]', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('[data-f] button', el).forEach(x => x.classList.toggle('aktif', x === b)); st.f = b.dataset.v; renderWeb(el); };
    $('[data-list]', el).onclick = e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const w = Web.data.websites.find(x => x.id === b.closest('[data-w]').dataset.w); if (!w) return;
      if (b.dataset.a === 'toggle') dialogToggle(el, w);
      else if (b.dataset.a === 'ubah') formWeb(el, w);
      else if (b.dataset.a === 'pasang') dialogPasang(w);
    };
  },
  show(el) { muatWeb(el); }
});

function muatWeb(el, force) {
  return swr('webList', 'webList', {}, d => { Web.data = d; renderWeb(el); }, { force, fresh: 20000, onError: r => { $('[data-list]', el).innerHTML = '<div class="card p-6 text-center text-sm text-ink-3">' + esc(r.message) + '</div>'; } });
}

function renderWeb(el) {
  const d = Web.data; if (!d) return;
  const r = d.ringkas, st = el._st;
  const kpi = (l, v, s, w) => '<div class="card p-4"><p class="text-xs text-ink-4">' + l + '</p><p class="mt-1 font-mono text-lg ' + (w || '') + '">' + v + '</p><p class="mt-0.5 text-[11px] text-ink-4">' + s + '</p></div>';
  $('[data-kpi]', el).innerHTML = kpi('Total website', r.total, 'terdaftar') + kpi('Aktif', r.aktif, 'tampil normal', 'text-ok') +
    kpi('Suspend', r.suspend, 'tertutup layar', r.suspend ? 'text-danger' : '') + kpi('Rawan', r.rawan, 'ada tunggakan, auto-suspend', r.rawan ? 'text-warn' : '');
  const rows = d.websites.filter(w => (st.f === 'semua' || (st.f === 'rawan' ? w.status === 'aktif' && w.tunggakan : w.status === st.f)) &&
    (!st.cari || (w.nama + ' ' + w.url + ' ' + w.pelanggan.nama).toLowerCase().includes(st.cari)));
  $('[data-list]', el).innerHTML = rows.length ? rows.map(w => {
    const sus = w.status === 'suspend';
    return '<div class="card flex flex-wrap items-center gap-3 p-4" data-w="' + esc(w.id) + '">' +
      '<span class="h-2.5 w-2.5 shrink-0 rounded-full ' + (sus ? 'bg-danger' : 'bg-ok') + '" aria-hidden="true"></span>' +
      '<div class="min-w-0 flex-1"><div class="flex flex-wrap items-center gap-2"><p class="font-medium">' + esc(w.nama) + '</p><span class="chip text-[11px] ' + (sus ? 'border-danger/40 text-danger' : 'border-ok/40 text-ok') + '">' + (sus ? 'Suspend' : 'Aktif') + '</span>' +
        (w.otomatis ? '<span class="chip text-[11px] text-ink-3" title="Suspend otomatis saat tagihan lewat ' + w.grace_days + ' hari">otomatis · ' + w.grace_days + ' hr</span>' : '') + '</div>' +
        '<a href="' + esc(w.url) + '" target="_blank" rel="noopener" class="mt-0.5 block truncate font-mono text-xs text-ink-3 hover:text-accent">' + esc(w.url) + '</a>' +
        '<p class="mt-1 text-xs text-ink-4">' + esc(w.pelanggan.nama) + (w.langganan ? ' · ' + esc(w.langganan.nama) : ' · tanpa langganan') + '</p>' +
        (w.tunggakan ? '<p class="mt-1 text-xs text-warn">' + icon('alert', 'mr-1 inline w-3.5 h-3.5') + 'Tunggakan ' + esc(w.tunggakan.nama) + ' ' + rupiah(w.tunggakan.jumlah) + ', jatuh tempo ' + tgl(w.tunggakan.jatuh_tempo, false) +
          (w.otomatis && !sus ? ' · suspend otomatis setelah ' + tgl(w.tunggakan.batas, false) : '') + '</p>' : '') +
        (sus ? '<p class="mt-1 text-xs text-danger">Alasan: ' + esc(w.alasan || '-') + ' · ' + tgl(w.suspended_at) + (w.suspended_by === 'SYSTEM' ? ' (otomatis)' : '') + '</p>' : '') + '</div>' +
      '<div class="flex flex-wrap gap-1.5"><button data-a="pasang" class="btn-ghost btn-sm">' + icon('copy', 'w-4 h-4') + '<span class="hidden sm:inline">Kode pasang</span></button>' +
        '<button data-a="ubah" class="btn-ghost btn-sm" aria-label="Ubah ' + esc(w.nama) + '">' + icon('edit', 'w-4 h-4') + '</button>' +
        '<button data-a="toggle" class="' + (sus ? 'btn-primary' : 'btn-danger') + ' btn-sm">' + (sus ? 'Aktifkan' : 'Suspend') + '</button></div></div>';
  }).join('') : '<div class="card p-8 text-center text-sm text-ink-3">' + (d.websites.length ? 'Tidak ada website yang cocok.' : 'Belum ada website klien. Klik <b class="text-ink">Daftarkan website</b>, lalu pasang kode di situs klien.') + '</div>';
}

function dialogToggle(el, w) {
  const sus = w.status === 'suspend';
  const d = bukaDialog('<form class="space-y-4 p-6" novalidate><h2 class="text-base font-semibold">' + (sus ? 'Aktifkan lagi ' : 'Suspend ') + esc(w.nama) + '?</h2>' +
    '<p class="text-sm text-ink-3">' + (sus ? 'Layar penutup hilang dan situs tampil normal lagi dalam ±5 menit.' : 'Pengunjung situs akan melihat layar "dinonaktifkan sementara" dalam ±5 menit. Alasan tidak ditampilkan ke pengunjung.') + '</p>' +
    '<div><label class="label" for="w-alasan">' + (sus ? 'Catatan (opsional)' : 'Alasan (untuk catatan & pesan WA ke klien)') + '</label><input id="w-alasan" class="field" maxlength="200" placeholder="' + (sus ? 'contoh: sudah lunas' : 'contoh: tagihan Desember belum dibayar') + '"></div>' +
    '<label class="flex items-center gap-3 text-sm text-ink-2"><input id="w-kabari" type="checkbox" class="h-4 w-4 accent-white" checked>Kabari klien lewat WhatsApp</label>' +
    '<p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="flex justify-end gap-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="' + (sus ? 'btn-primary' : 'btn-danger') + '">' + (sus ? 'Aktifkan' : 'Suspend') + '</button></div></form>');
  $('[data-tutup]', d).onclick = () => d.close();
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    const er = $('[data-err]', d); er.classList.add('hidden');
    const res = await sibuk($('button:not([type])', d), 'Menyimpan…', () => api('webToggle', { id: w.id, aktif: sus, alasan: $('#w-alasan', d).value, kabari: $('#w-kabari', d).checked }));
    if (!res.success) { er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close(); toast(res.message);
    w.status = res.data.status; if (!sus) { w.alasan = $('#w-alasan', d).value; w.suspended_at = new Date().toISOString(); w.suspended_by = AppState.email; }
    Web.data.ringkas.aktif += sus ? 1 : -1; Web.data.ringkas.suspend += sus ? -1 : 1;
    renderWeb(el); muatWeb(el, true);
  };
}

function formWeb(el, w) {
  const d0 = Web.data || { pelanggan: [], langganan: [], grace_default: 7 };
  w = w || { nama: '', url: 'https://', pelanggan: { id: '' }, langganan: null, otomatis: true, grace_days: '', catatan: '' };
  const d = bukaDialog('<form class="space-y-4 p-6" novalidate><h2 class="text-base font-semibold">' + (w.id ? 'Ubah website' : 'Daftarkan website klien') + '</h2>' +
    '<div class="grid gap-4 sm:grid-cols-2"><div><label class="label" for="f-nama">Nama website</label><input id="f-nama" class="field" maxlength="100" value="' + esc(w.nama) + '" placeholder="Toko Kue Bu Ani" required></div>' +
    '<div><label class="label" for="f-url">Alamat (https://)</label><input id="f-url" type="url" class="field" value="' + esc(w.url) + '" required></div></div>' +
    '<div><label class="label" for="f-cust">Pelanggan</label><select id="f-cust" class="field"><option value="">— pilih —</option>' + d0.pelanggan.map(c => '<option value="' + esc(c.id) + '"' + (c.id === w.pelanggan.id ? ' selected' : '') + '>' + esc(c.nama) + (c.wa ? ' · ' + esc(c.wa) : '') + '</option>').join('') + '</select></div>' +
    '<div><label class="label" for="f-sub">Langganan yang membayar website ini</label><select id="f-sub" class="field"></select><p class="mt-1 text-[11px] text-ink-4">Wajib untuk suspend otomatis. Kosongkan bila website tanpa biaya bulanan.</p></div>' +
    '<div class="grid gap-4 sm:grid-cols-2"><label class="flex items-start gap-3 text-sm text-ink-2"><input id="f-oto" type="checkbox" class="mt-0.5 h-4 w-4 accent-white"' + (w.otomatis ? ' checked' : '') + '><span>Suspend otomatis bila menunggak<span class="block text-[11px] text-ink-4">Aktif lagi otomatis setelah lunas.</span></span></label>' +
    '<div><label class="label" for="f-grace">Masa tenggang (hari)</label><input id="f-grace" type="number" min="0" max="60" class="field" value="' + esc(w.id && w.grace_days !== d0.grace_default ? w.grace_days : '') + '" placeholder="bawaan ' + d0.grace_default + ' hari"></div></div>' +
    '<div><label class="label" for="f-cat">Catatan internal</label><input id="f-cat" class="field" maxlength="300" value="' + esc(w.catatan) + '"></div>' +
    '<p data-err class="hidden rounded-lg border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger" role="alert"></p>' +
    '<div class="flex flex-wrap justify-between gap-2 pt-2">' + (w.id ? '<button type="button" data-hapus class="btn-danger">' + icon('trash', 'w-4 h-4') + 'Hapus</button>' : '<span></span>') +
    '<div class="flex gap-2"><button type="button" data-tutup class="btn-ghost">Batal</button><button class="btn-primary">Simpan</button></div></div></form>', null, true);
  const isiSub = () => {
    const cid = $('#f-cust', d).value, pilih = w.langganan ? w.langganan.id : '';
    const subs = d0.langganan.filter(s => s.customer_id === cid);
    $('#f-sub', d).innerHTML = '<option value="">— tanpa langganan —</option>' + subs.map(s => '<option value="' + esc(s.id) + '"' + (s.id === pilih ? ' selected' : '') + '>' + esc(s.nama) + ' (' + esc(s.status) + ')</option>').join('');
    $('#f-oto', d).disabled = !$('#f-sub', d).value;
  };
  isiSub();
  $('#f-cust', d).onchange = isiSub;
  $('#f-sub', d).onchange = () => { $('#f-oto', d).disabled = !$('#f-sub', d).value; };
  $('[data-tutup]', d).onclick = () => d.close();
  const h = $('[data-hapus]', d);
  if (h) h.onclick = async () => {
    if (!await konfirmasi('Hapus ' + w.nama + '?', 'Website dihapus dari daftar. Kode yang masih terpasang di situs klien akan menganggap situs aktif.', 'Hapus', true)) return;
    const res = await api('webHapus', { id: w.id });
    if (!res.success) return toast(res.message, 'error');
    toast(res.message); Web.data.websites = Web.data.websites.filter(x => x.id !== w.id); renderWeb(el); muatWeb(el, true);
  };
  $('form', d).onsubmit = async e => {
    e.preventDefault();
    const er = $('[data-err]', d); er.classList.add('hidden');
    const res = await sibuk($('button:not([type])', d), 'Menyimpan…', () => api('webSimpan', { id: w.id || '', nama: $('#f-nama', d).value, url: $('#f-url', d).value.trim(),
      customer_id: $('#f-cust', d).value, subscription_id: $('#f-sub', d).value, auto_suspend: $('#f-oto', d).checked && !!$('#f-sub', d).value,
      grace_days: $('#f-grace', d).value, catatan: $('#f-cat', d).value }));
    if (!res.success) { er.textContent = res.message; er.classList.remove('hidden'); return; }
    d.close(); toast(res.message);
    await muatWeb(el, true);
    if (!w.id) { const baru = Web.data.websites.find(x => x.id === res.data.id); if (baru) dialogPasang(baru); }
  };
}

/** Kode yang ditempel di situs klien, tepat sebelum </body>. */
function kodePasang(w) {
  const src = new URL('status-situs.js', location.href).href;
  return '<script src="' + src + '" data-site="' + w.id + '" data-api="' + GAS_URL + '" defer></script>';
}
function dialogPasang(w) {
  const kode = kodePasang(w);
  const d = bukaDialog('<div class="space-y-4 p-6"><h2 class="text-base font-semibold">Pasang di ' + esc(w.nama) + '</h2>' +
    '<p class="text-sm text-ink-3">Tempel 1 baris ini di situs klien, tepat sebelum tag <code class="font-mono text-ink">&lt;/body&gt;</code> (semua halaman, atau di template/footer).</p>' +
    '<pre class="scroll-x whitespace-pre-wrap break-all rounded-xl border border-line bg-surface p-3 font-mono text-xs text-ink-2">' + esc(kode) + '</pre>' +
    '<ul class="list-disc space-y-1 pl-5 text-xs text-ink-4"><li>Bila server kita sedang tidak bisa dihubungi, situs klien tetap tampil normal (tidak ikut mati).</li>' +
    '<li>Status disimpan di browser pengunjung ±10 menit, jadi situs tetap ringan.</li><li>Untuk situs WordPress: pakai plugin "Insert Headers and Footers" bagian footer.</li></ul>' +
    '<div class="flex justify-end gap-2"><button data-tutup class="btn-ghost">Tutup</button><button data-salin class="btn-primary">' + icon('copy', 'w-4 h-4') + 'Salin kode</button></div></div>');
  $('[data-tutup]', d).onclick = () => d.close();
  $('[data-salin]', d).onclick = () => salin(kode);
}
