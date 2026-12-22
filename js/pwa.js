/**
 * js/pwa.js — Bagian "aplikasi" dari panel (Stage 4).
 *
 * 1. Daftarkan service worker (sw.js) → kerangka panel tersimpan di HP, buka instan dari ikon.
 * 2. Tombol "Pasang aplikasi": Android/Chrome/Edge memakai prompt bawaan; iPhone diberi langkah
 *    Safari → Bagikan → Tambah ke Layar Utama (Apple tidak menyediakan tombol otomatis).
 * 3. Versi baru tersedia → banner "Muat ulang" (tidak memaksa, supaya isian form tidak hilang).
 * 4. Offline → banner kecil. Data yang tampil berasal dari simpanan terakhir (localStorage).
 * 5. Antrean offline: aksi yang AMAN ditunda (saat ini: catat interaksi CRM) disimpan di HP lalu
 *    dikirim otomatis saat sinyal kembali. Membawa reqId yang sama, jadi server tidak mencatat dobel.
 *    Aksi yang menyangkut uang/pesan ke pelanggan TIDAK ditunda: harus online.
 */

const PWA = {
  prompt: null,
  get terpasang() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
  get ios() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); },
  get bisaPasang() { return !this.terpasang && (!!this.prompt || this.ios); },
  dengar: [],
  kabari() { this.dengar.forEach(fn => { try { fn(); } catch (e) {} }); },

  async pasang() {
    if (this.prompt) {
      this.prompt.prompt();
      const { outcome } = await this.prompt.userChoice;
      this.prompt = null; this.kabari();
      if (outcome === 'accepted') toast('Aplikasi dipasang. Buka dari ikon Andromeda di layar utama.');
      return;
    }
    if (this.ios) {
      bukaDialog('<div class="p-6"><h2 class="text-base font-semibold">Pasang di iPhone / iPad</h2><ol class="mt-4 list-decimal space-y-2 pl-5 text-sm text-ink-2">' +
        '<li>Buka halaman ini di <b class="text-ink">Safari</b>.</li><li>Ketuk tombol <b class="text-ink">Bagikan</b> (kotak dengan panah ke atas).</li>' +
        '<li>Pilih <b class="text-ink">Tambah ke Layar Utama</b>, lalu <b class="text-ink">Tambah</b>.</li></ol>' +
        '<p class="mt-4 text-xs text-ink-4">Setelah itu buka panel dari ikon Andromeda, bukan dari Safari.</p>' +
        '<div class="mt-6 flex justify-end"><button data-tutup class="btn-primary">Mengerti</button></div></div>', d => { $('[data-tutup]', d).onclick = () => d.close(); });
    }
  },

  /** HTML kartu "Pasang aplikasi" untuk beranda/akun. Kosong bila sudah terpasang atau browser tidak mendukung. */
  kartu() {
    if (!this.bisaPasang) return '';
    return '<div class="card flex flex-wrap items-center gap-4 p-5"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line-2 text-ink-2">' + icon('phone', 'w-5 h-5') + '</span>' +
      '<div class="min-w-0 flex-1"><p class="font-medium">Pasang panel sebagai aplikasi</p><p class="text-xs text-ink-3">Buka langsung dari layar utama HP/laptop, tanpa bolak-balik browser. Tetap bisa melihat data terakhir saat sinyal hilang.</p></div>' +
      '<button type="button" data-pasang class="btn-primary btn-sm">' + icon('download', 'w-4 h-4') + 'Pasang</button></div>';
  }
};

/* ---------- Antrean offline ---------- */
const Antrean = {
  BOLEH: { crmInteraksi: 1 },                 // hanya aksi aman (tidak menyangkut uang / pesan ke pelanggan)
  kunci() { return 'antrean:' + (AppState.email || 'anon'); },
  daftar() { return Store.get(this.kunci(), []); },
  simpan(l) { Store.set(this.kunci(), l); renderJaringan(); },
  get jumlah() { return this.daftar().length; },

  /** Kirim sekarang; bila jaringan gagal, simpan di HP. Hasil {success, antre?:true, message} */
  async kirim(action, data, label) {
    if (!this.BOLEH[action]) return api(action, data);
    const item = { action, data: Object.assign({ waktu: new Date().toISOString() }, data), reqId: newReqId(), label: label || action, t: Date.now() };
    if (navigator.onLine !== false) {
      const res = await api(action, item.data, { reqId: item.reqId, tries: 1 });
      if (res.success || !res.network) return res;
    }
    this.simpan(this.daftar().concat(item));
    return { success: true, antre: true, data: null, message: 'Tersimpan di perangkat. Dikirim otomatis saat online.' };
  },

  sedang: false,
  async kosongkan() {
    if (this.sedang || !AppState.token || navigator.onLine === false) return;
    const l = this.daftar(); if (!l.length) return;
    this.sedang = true;
    let terkirim = 0;
    const sisa = [];
    for (const it of l) {
      const res = await api(it.action, it.data, { reqId: it.reqId, tries: 1 });
      if (res.success) { terkirim++; continue; }
      if (res.network || res.code === 'AUTH') { sisa.push(it); continue; }   // coba lagi nanti
      toast('Gagal mengirim "' + it.label + '": ' + res.message, 'error');      // ditolak server (mis. kontak sudah dihapus): dibuang
    }
    const baruMasuk = this.daftar().filter(x => !l.some(y => y.reqId === x.reqId));   // dicatat selama proses kirim
    this.simpan(sisa.concat(baruMasuk));
    this.sedang = false;
    if (terkirim) toast(terkirim + ' catatan offline terkirim.');
  }
};

/* ---------- Banner jaringan & versi baru ---------- */
function renderJaringan() {
  const b = $('#banner-offline'); if (!b) return;
  const off = navigator.onLine === false, n = AppState.token ? Antrean.jumlah : 0;
  b.classList.toggle('hidden', !off && !n);
  b.innerHTML = off
    ? icon('wifioff', 'mr-1.5 inline w-3.5 h-3.5') + 'Kamu offline. Data yang tampil dari simpanan terakhir' + (n ? ' · <b>' + n + '</b> catatan menunggu dikirim' : '') + '.'
    : icon('refresh', 'mr-1.5 inline w-3.5 h-3.5') + '<b>' + n + '</b> catatan offline sedang dikirim…';
}
function tawarkanVersiBaru(reg) {
  const b = $('#banner-update'); if (!b) return;
  b.classList.remove('hidden'); b.classList.add('flex');
  $('[data-muat-ulang]', b).onclick = () => { if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING'); else location.reload(); };
}

function mulaiPWA() {
  addEventListener('online', () => { renderJaringan(); Antrean.kosongkan(); });
  addEventListener('offline', renderJaringan);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Antrean.kosongkan(); });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; PWA.kabari(); });
  addEventListener('appinstalled', () => { PWA.prompt = null; PWA.kabari(); });
  document.addEventListener('click', e => { if (e.target.closest('[data-pasang]')) PWA.pasang(); });
  renderJaringan();
  setTimeout(() => Antrean.kosongkan(), 1500);

  // Service worker hanya jalan di https (GitHub Pages) atau localhost
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
  let pindah = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pindah) return; pindah = true; location.reload(); });
  navigator.serviceWorker.register('./sw.js', { scope: './app.html' }).then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) tawarkanVersiBaru(reg);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) tawarkanVersiBaru(reg); });
    });
    // cek versi baru saat app dibuka lagi dari latar belakang (app terpasang jarang "dimuat ulang")
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(err => console.warn('Service worker gagal didaftarkan:', err.message));
}
document.addEventListener('DOMContentLoaded', mulaiPWA);
