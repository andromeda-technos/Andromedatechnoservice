/**
 * status-situs.js — dipasang di WEBSITE KLIEN (bukan di situs Andromeda).
 *
 * Cara pasang (1 baris, sebelum </body>), kodenya disalin dari panel → menu Website → "Kode pasang":
 *   <script src="https://USER.github.io/REPO/status-situs.js" data-site="WEBxxxx" data-api="https://script.google.com/.../exec" defer></script>
 *
 * Yang dilakukan:
 *   1. Tanya API: "website ini aktif?" (GET ?api=site_status&site=ID), batas tunggu 4 detik.
 *   2. Jawaban disimpan di browser pengunjung 10 menit, jadi tidak tiap buka halaman bertanya.
 *   3. Kalau disuspend → tampil layar penutup + tombol WhatsApp penyedia.
 *   4. Kalau server tidak bisa dihubungi / error → situs TETAP tampil (fail-open). Klien tidak boleh
 *      ikut mati hanya karena server kita gangguan.
 * Tidak memakai pustaka apa pun dan tidak menyentuh CSS situs klien (semua gaya inline + id unik).
 */
(function () {
  'use strict';
  var el = document.currentScript || document.querySelector('script[data-site][data-api]');
  if (!el) return;
  var site = String(el.getAttribute('data-site') || '').trim();
  var apiUrl = String(el.getAttribute('data-api') || '').trim();
  if (!/^[A-Za-z0-9]{4,40}$/.test(site) || apiUrl.indexOf('https://') !== 0) return;

  var KUNCI = 'ats-status:' + site, UMUR = 10 * 60 * 1000;

  function baca() { try { return JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch (e) { return null; } }
  function simpan(d) { try { localStorage.setItem(KUNCI, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function tutup(d) {
    if (document.getElementById('ats-penutup')) return;
    var wa = String(d.wa || '').replace(/\D/g, '').replace(/^0/, '62');
    var box = document.createElement('div');
    box.id = 'ats-penutup';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'ats-judul');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;' +
      'background:#0a0a0b;color:#e7e7ea;font:15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center';
    box.innerHTML = '<div style="max-width:420px">' +
      '<div aria-hidden="true" style="margin:0 auto 20px;width:56px;height:56px;border-radius:50%;border:1px solid #2a2a2e;display:grid;place-items:center"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" stroke-width="2" stroke-linecap="round"><path d="M9 6v12M15 6v12"/></svg></div>' +
      '<h1 id="ats-judul" style="margin:0 0 8px;font-size:20px;font-weight:600;color:#fff">' + esc(d.nama || 'Website ini') + ' sedang dinonaktifkan</h1>' +
      '<p style="margin:0;color:#a1a1aa">' + esc(d.pesan || 'Website ini sedang dinonaktifkan sementara.') + '</p>' +
      (wa ? '<a href="https://wa.me/' + wa + '?text=' + encodeURIComponent('Halo, saya pemilik website ' + (d.nama || '') + '. Mohon info untuk mengaktifkan kembali.') +
        '" target="_blank" rel="noopener" style="display:inline-block;margin-top:24px;padding:12px 20px;border-radius:999px;background:#fff;color:#0a0a0b;text-decoration:none;font-weight:600">Hubungi ' + esc(d.penyedia || 'penyedia') + '</a>' : '') +
      '<p style="margin:24px 0 0;font-size:12px;color:#71717a">Dikelola oleh ' + esc(d.penyedia || 'penyedia layanan') + '</p></div>';
    document.documentElement.style.overflow = 'hidden';
    (document.body || document.documentElement).appendChild(box);
  }
  function buka() {
    var b = document.getElementById('ats-penutup');
    if (b) { b.parentNode.removeChild(b); document.documentElement.style.overflow = ''; }
  }
  function terapkan(d) { if (d && d.dikenal && d.aktif === false) tutup(d); else buka(); }

  var c = baca();
  if (c && c.d) terapkan(c.d);                        // pakai jawaban terakhir dulu, tanpa kedip
  if (c && Date.now() - c.t < UMUR) return;           // masih segar → tidak perlu bertanya

  if (!window.fetch) return;
  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 4000);
  fetch(apiUrl + (apiUrl.indexOf('?') > -1 ? '&' : '?') + 'api=site_status&site=' + encodeURIComponent(site), { cache: 'no-store', redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j || !j.success || !j.data) return;        // error server → biarkan (fail-open)
      simpan(j.data);
      terapkan(j.data);
    })
    .catch(function () { /* jaringan/timeout → situs tetap tampil */ })
    .then(function () { clearTimeout(timer); });
})();
