/**
 * js/landing-data.js — Mengisi landing dengan data asli dari server (Stage 1).
 *
 * Urutan supaya terasa instan:
 * 1. Saat halaman dibuka, isi dari cache perangkat (kunjungan sebelumnya) langsung dipasang.
 * 2. Di belakang, ambil data terbaru dari API "landing" (satu panggilan untuk semua section).
 * 3. Kalau ada yang berubah, section diisi ulang lalu efek scroll disambung lagi (__rebindLanding).
 * Section tanpa data (belum ada karya / logo / demo) disembunyikan, bukan diisi contoh palsu.
 */
(function () {
  const KUNCI = 'landing';
  const hemat = matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  const q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => Array.from(r.querySelectorAll(s));
  const svg = n => '<svg class="i" data-i="' + n + '"></svg>';
  const IKON_TIPE = { basic: 'cpu', advance: 'layers', super: 'star', mega: 'box' };
  const NAMA_TIPE = { basic: 'Basic', advance: 'Advance', super: 'Super', mega: 'Mega' };
  const PERIODE = { bulanan: 'Langganan bulanan', '6bulan': 'Langganan 6 bulanan', tahunan: 'Langganan tahunan' };
  const urlProduk = p => 'katalog.html#/produk/' + encodeURIComponent(p.slug);
  let demoTerakhir = '';

  function harga(p, kunci = 'harga') {
    const v = p[kunci];
    if (v === null || v === undefined || v === '') return 'Harga via penawaran';
    return (p.harga_mulai_dari || kunci === 'harga_mulai' ? 'Mulai dari ' : '') + rupiah(v);
  }
  function waLink(s, teks) { return s.wa_kontak ? 'https://wa.me/' + s.wa_kontak + '?text=' + encodeURIComponent(teks || 'Halo ' + (s.brand_name || '') + ', saya mau tanya.') : ''; }

  function pasangMerek(s) {
    qa('[data-brand]').forEach(e => { e.textContent = s.brand_name || ''; });
    q('#ftahun') && (q('#ftahun').textContent = new Date().getFullYear());
    if (s.logo_url) qa('#nav .logo, #drawer .logo, footer .logo').forEach(e => {
      e.classList.add('img'); e.innerHTML = '<img src="' + esc(s.logo_url) + '" alt="' + esc(s.brand_name) + '">';
    });
    if (s.favicon_url) { let l = q('link[rel="icon"]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); } l.href = s.favicon_url; }
    const wa = waLink(s);
    qa('[data-wa]').forEach(a => { a.hidden = !wa; if (wa) a.href = wa; });
    qa('[data-wa-teks]').forEach(a => { a.textContent = s.wa_kontak ? 'WhatsApp +' + s.wa_kontak : ''; });
    const em = q('#femail');
    if (em) { em.hidden = !s.email_kontak; em.textContent = s.email_kontak; em.href = 'mailto:' + s.email_kontak; }
  }

  function kosong(teks, s) {
    const wa = waLink(s, 'Halo, saya mau tanya katalog produk.');
    return '<div class="kosong">' + esc(teks) + (wa ? ' <a href="' + esc(wa) + '" target="_blank" rel="noopener">Tanya lewat WhatsApp</a>' : '') + '</div>';
  }

  function pasangKatalog(d) {
    const el = q('#kat-list'); if (!el) return;
    const list = d.produk.slice(0, 4);
    el.innerHTML = list.length ? list.map((p, i) => {
      const feat = !!p.label;
      return '<article class="glass pc rev' + (feat ? ' feat' : '') + '" style="transition-delay:' + (i * 0.08) + 's">' +
        '<div><div class="im">' + (p.galeri[0] ? '<img src="' + esc(p.galeri[0]) + '" alt="' + esc(p.nama) + '" loading="lazy">' : svg(IKON_TIPE[p.tipe] || 'box')) + '</div></div>' +
        '<div><div class="row"><span class="pill">' + esc(NAMA_TIPE[p.tipe] || p.tipe) + '</span>' + (p.label ? '<span class="pill acc">' + esc(p.label) + '</span>' : '') + '</div>' +
        '<h3 style="margin:10px 0 6px">' + esc(p.nama) + '</h3><p' + (feat ? ' style="color:var(--tx2)"' : '') + '>' + esc(p.ringkasan || '') + '</p>' +
        (PERIODE[p.periode_langganan] ? '<p style="font-size:12px;margin-top:8px;color:var(--tx4)">' + PERIODE[p.periode_langganan] + ' · bulan pertama gratis</p>' : '') + '</div>' +
        '<div><div class="pr">' + esc(harga(p)) + '</div><a class="btn ' + (feat ? 'p' : 's') + ' sm" style="width:100%" href="' + urlProduk(p) + '">Detail</a></div></article>';
    }).join('') : kosong('Katalog sedang kami siapkan.', d.settings);
  }

  function pasangAddon(d) {
    const el = q('#stk'), lnk = q('#lnk'); if (!el) return;
    qa('.ad', el).forEach(x => x.remove());
    const list = d.addon.slice(0, 3);
    lnk.insertAdjacentHTML('beforebegin', list.map(a =>
      '<div class="glass ad"><div class="l"><div class="ic">' + svg('box') + '</div><div><h3>' + esc(a.nama) + '</h3><p>' + esc(harga(a, 'harga_mulai')) + '</p></div></div><b></b></div>').join(''));
    lnk.hidden = !list.length;
    q('#addon').hidden = !list.length;
  }

  function pasangPerangkat(d) {
    const el = q('#hw-list'); if (!el) return;
    const list = d.perangkat.slice(0, 3);
    el.innerHTML = list.length ? list.map((p, i) => {
      const habis = Number(p.stok) <= 0;
      return '<a href="' + urlProduk(p) + '" class="glass hw rev" style="transition-delay:' + (i * 0.1) + 's;color:inherit">' +
        '<div class="im">' + (p.galeri[0] ? '<img src="' + esc(p.galeri[0]) + '" alt="' + esc(p.nama) + '" loading="lazy">' : svg('box')) + '</div>' +
        '<div class="r">' + (p.kategori ? '<span class="pill">' + esc(p.kategori) + '</span>' : '<span></span>') +
        '<i class="tag ' + (habis ? 'stokhabis' : 'ok') + '" style="font-style:normal">' + (habis ? 'Habis' : 'Tersedia') + '</i></div>' +
        '<h3>' + esc(p.nama) + '</h3><div class="pr">Harga<b>' + esc(p.harga == null ? 'via penawaran' : rupiah(p.harga)) + '</b></div></a>';
    }).join('') : '';
    q('#hardware').hidden = !list.length;
  }

  function pasangDemo(d) {
    const sec = q('#demo'); if (!sec) return false;
    const list = d.produk.filter(p => p.demo_url);
    sec.hidden = !list.length;
    qa('#tour a[href="#demo"]').forEach(a => { a.href = list.length ? '#demo' : 'katalog.html'; });
    if (!list.length) return false;
    const pilih = i => {
      const p = list[i];
      q('#dbuka').href = p.demo_url;
      q('#durl').textContent = p.demo_url.replace(/^https:\/\//, '').replace(/\/$/, '');
      q('#dnama').textContent = 'Demo ' + p.nama;
      q('#u1').dataset.v = p.demo_user; q('#p1').dataset.v = p.demo_pass;
      q('#u1').value = p.demo_user; q('#p1').value = p.demo_pass;
      qa('#dchips button').forEach((b, k) => b.classList.toggle('on', k === i));
    };
    q('#dchips').innerHTML = list.length > 1 ? list.map(p => '<button type="button">' + esc(p.nama) + '</button>').join('') : '';
    qa('#dchips button').forEach((b, i) => { b.onclick = () => pilih(i); });
    pilih(0);
    const tanda = list.map(p => p.demo_url + p.demo_user + p.demo_pass).join('|');
    const berubah = tanda !== demoTerakhir; demoTerakhir = tanda;
    return berubah;
  }

  function pasangKarya(d) {
    const sec = q('#karya'); if (!sec) return;
    sec.hidden = !d.karya.length;
    qa('a[href="#karya"]').forEach(a => { a.hidden = !d.karya.length; });
    const brk = '<span class="brk a" style="left:0;top:0"></span><span class="brk b" style="right:0;top:0"></span><span class="brk c" style="left:0;bottom:0"></span><span class="brk d" style="right:0;bottom:0"></span>';
    q('#car').innerHTML = d.karya.map((k, i) =>
      '<article class="glass slide' + (i ? '' : ' act') + '"><div class="pic">' + brk + '<div class="in">' +
      (k.gambar_url ? '<img src="' + esc(k.gambar_url) + '" alt="Tampilan karya untuk ' + esc(k.klien) + '" loading="lazy">' : svg('globe')) +
      '<span class="pill">Karya Klien</span></div></div><div class="inf"><div><h3>' + esc(k.klien) + (k.industri ? '<span class="pill">' + esc(k.industri) + '</span>' : '') + '</h3>' +
      (k.judul || k.deskripsi ? '<p class="sub" style="margin-top:6px">' + esc([k.judul, k.deskripsi].filter(Boolean).join(' — ')) + '</p>' : '') + '</div>' +
      (k.link ? '<a class="btn s sm" href="' + esc(k.link) + '" target="_blank" rel="noopener">Kunjungi situs ↗</a>' : '') + '</div></article>').join('');
    q('#cdots').innerHTML = d.karya.map((k, i) => '<button class="' + (i ? '' : 'on') + '" aria-label="Karya ' + (i + 1) + '"></button>').join('');
    q('#karya .ctl').hidden = d.karya.length < 2;
  }

  function pasangLogo(d) {
    const sec = q('#klien'); if (!sec) return;
    sec.hidden = !d.logo.length;
    if (!d.logo.length) return;
    const satu = d.logo.map(l => {
      const isi = l.logo_url ? '<img src="' + esc(l.logo_url) + '" alt="' + esc(l.nama) + '" loading="lazy">' : esc(l.nama);
      return l.link ? '<a class="lg" href="' + esc(l.link) + '" target="_blank" rel="noopener" title="' + esc(l.nama) + '">' + isi + '</a>' : '<span class="lg" title="' + esc(l.nama) + '">' + isi + '</span>';
    }).join('');
    let isi = satu; while ((isi.match(/class="lg"/g) || []).length < 12) isi += satu;   // cukup panjang untuk berjalan mulus
    q('#mq').innerHTML = isi + isi;
  }

  /* Video latar: hanya dipasang bila aktif, tidak dimuat di mode hemat/gerak dikurangi */
  let ioVid = null;
  function pasangVideo(s) {
    if (!ioVid) ioVid = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }), { threshold: 0.05 });
    qa('[data-slot]').forEach(slot => {
      const k = slot.dataset.slot, url = s['video_' + k + '_url'], aktif = s['video_' + k + '_aktif'] === 'true', poster = s['poster_' + k + '_url'];
      const lama = q('video', slot);
      if (lama && lama.dataset.src === url && aktif) return;
      if (lama) { ioVid.unobserve(lama); lama.remove(); slot.classList.remove('vid-on'); }
      if (!aktif || !url) return;
      if (hemat) {
        if (poster) { slot.classList.add('vid-on'); slot.insertAdjacentHTML('beforeend', '<video muted playsinline poster="' + esc(poster) + '" data-src=""></video>'); }
        return;
      }
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: k === 'hero' });
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      v.preload = k === 'hero' ? 'auto' : 'metadata';
      if (poster) v.poster = poster;
      v.dataset.src = url; v.src = url;
      v.addEventListener('error', () => { v.remove(); slot.classList.remove('vid-on'); });   // gagal → cadangan CSS tampil lagi
      v.addEventListener('loadeddata', () => slot.classList.add('vid-on'), { once: true });
      slot.appendChild(v);
      ioVid.observe(v);
    });
  }

  function render(d) {
    pasangMerek(d.settings);
    pasangKatalog(d);
    pasangAddon(d);
    pasangPerangkat(d);
    const demoBerubah = pasangDemo(d);
    pasangKarya(d);
    pasangLogo(d);
    pasangVideo(d.settings);
    return demoBerubah;
  }

  // 1) dari cache perangkat (sinkron, sebelum efek scroll dipasang)
  const c = Store.get(KUNCI, null);
  if (c && c.data) render(c.data);

  // 2) data terbaru dari server
  warmUpServer();
  api('landing', {}).then(res => {
    if (res.success) {
      const h = hashStr(JSON.stringify(res.data));
      Store.set(KUNCI, { t: Date.now(), h, data: res.data });
      if (!c || c.h !== h) { const db = render(res.data); window.__rebindLanding && window.__rebindLanding(db); }
    } else if (!c) {
      const pesan = '<div class="kosong">Katalog belum bisa dimuat. <a href="" onclick="location.reload();return false">Muat ulang</a></div>';
      q('#kat-list').innerHTML = pesan; q('#hw-list').innerHTML = '';
      ['#addon', '#hardware', '#demo', '#karya', '#klien'].forEach(s => { q(s).hidden = true; });
      window.__rebindLanding && window.__rebindLanding();
    }
  });
})();
