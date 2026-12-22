/**
 * js/dokumen.js — Invoice & kwitansi PDF, dibuat langsung di browser (dipakai lacak.html dan panel).
 *
 * Kenapa di browser, bukan di Apps Script:
 * - tidak memakan kuota Drive/waktu eksekusi Apps Script, dan PDF langsung terunduh
 * - datanya (nomor invoice, item, potongan, kode keaslian) tetap dari server, jadi tidak bisa dipalsukan
 *   isinya tanpa ketahuan: QR kwitansi mengarah ke halaman cek keaslian yang menghitung ulang kode HMAC.
 * Pustaka (jsPDF + qrcode-generator) disimpan di js/vendor/ dan baru dimuat saat tombol unduh ditekan,
 * supaya halaman tetap ringan dan tidak bergantung CDN.
 * Catatan: font bawaan jsPDF hanya huruf Latin dasar, jadi tanda seperti "–" dan "·" diganti dulu (latin_()).
 */

function muatSkrip(src, cek) {
  return new Promise((ok, gagal) => {
    if (cek()) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = () => (cek() ? ok() : gagal(new Error('Pustaka gagal dimuat: ' + src)));
    s.onerror = () => gagal(new Error('Pustaka gagal dimuat: ' + src));
    document.head.appendChild(s);
  });
}
async function siapPdf() {
  await muatSkrip('js/vendor/jspdf.umd.min.js', () => window.jspdf);
  await muatSkrip('js/vendor/qrcode.js', () => window.qrcode);
}
const latin_ = s => String(s == null ? '' : s).replace(/[–—]/g, '-').replace(/[·•]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/−/g, '-').replace(/[^\x00-\xFF]/g, '');
const rpPdf = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const tglPdf = iso => {
  if (!iso) return '-';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T00:00:00') : new Date(iso);
  return isNaN(d) ? String(iso) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
};
const PERIODE_PDF = { bulanan: 'per bulan', '6bulan': 'per 6 bulan', tahunan: 'per tahun' };

/** Kop: nama merek (teks, logo resmi tidak digambar ulang), alamat & kontak. */
function kopPdf(pdf, d, judul, W) {
  pdf.setFillColor(10, 10, 12); pdf.rect(0, 0, W, 6, 'F');
  pdf.setFillColor(139, 211, 255); pdf.rect(0, 6, W, 0.8, 'F');            // aksen biru pucat, tipis
  pdf.setTextColor(10); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(14);
  pdf.text(latin_(d.brand).toUpperCase(), 14, 19);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(95);
  const kontak = [d.alamat_usaha, [d.wa_admin ? 'WA +' + d.wa_admin : '', d.email_admin].filter(Boolean).join('   ')].filter(Boolean);
  kontak.forEach((t, i) => pdf.text(latin_(t), 14, 24.5 + i * 4.2, { maxWidth: 110 }));
  pdf.setTextColor(10); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18);
  pdf.text(judul, W - 14, 20, { align: 'right' });
}

async function unduhInvoice(d) {
  await siapPdf();
  const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210;
  kopPdf(pdf, d, 'INVOICE', W);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(60);
  const meta = [['No. invoice', d.no_invoice || '-'], ['Tanggal', tglPdf(d.tgl_invoice)], [d.kode_order ? 'Bayar sebelum' : 'Jatuh tempo', tglPdf(d.batas_bayar)]].concat(d.kode_order ? [['No. order', d.kode_order]] : []);
  meta.forEach(([k, v], i) => { pdf.text(k, W - 76, 28 + i * 4.8); pdf.setTextColor(10); pdf.text(latin_(v), W - 14, 28 + i * 4.8, { align: 'right' }); pdf.setTextColor(60); });
  let y = 52;
  pdf.setDrawColor(225); pdf.line(14, y - 6, W - 14, y - 6);
  pdf.setFontSize(8); pdf.setTextColor(120); pdf.text('DITAGIHKAN KEPADA', 14, y);
  pdf.setFontSize(11); pdf.setTextColor(10); pdf.setFont('helvetica', 'bold'); pdf.text(latin_(d.pelanggan.nama || '-'), 14, y + 6);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); if (d.pelanggan.perusahaan) pdf.text(latin_(d.pelanggan.perusahaan), 14, y + 11);
  y += 22;
  // tabel item
  const kol = [14, 112, 128, 158, W - 14];
  pdf.setFillColor(244, 244, 246); pdf.rect(14, y - 5, W - 28, 8, 'F');
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(40);
  pdf.text('Deskripsi', kol[0] + 2, y); pdf.text('Qty', kol[1] + 6, y, { align: 'right' }); pdf.text('Harga', kol[3] - 2, y, { align: 'right' }); pdf.text('Jumlah', kol[4] - 2, y, { align: 'right' });
  pdf.setFont('helvetica', 'normal'); pdf.setTextColor(10); y += 8;
  d.items.forEach(i => {
    const nama = pdf.splitTextToSize(latin_((i.addon ? '+ ' : '') + i.nama), 92);
    pdf.text(nama, kol[0] + (i.addon ? 5 : 2), y);
    pdf.text(String(i.qty), kol[1] + 6, y, { align: 'right' });
    pdf.text(rpPdf(i.harga), kol[3] - 2, y, { align: 'right' });
    pdf.text(rpPdf(i.qty * i.harga), kol[4] - 2, y, { align: 'right' });
    y += nama.length * 4.4 + 2.6;
    if (y > 250) { pdf.addPage(); y = 20; }
  });
  pdf.setDrawColor(225); pdf.line(14, y - 2, W - 14, y - 2); y += 4;
  const baris = (k, v, tebal) => { pdf.setFont('helvetica', tebal ? 'bold' : 'normal'); pdf.setFontSize(tebal ? 11 : 9); pdf.text(k, 128, y); pdf.text(v, W - 16, y, { align: 'right' }); y += tebal ? 7 : 5.5; };
  baris('Subtotal', rpPdf(d.subtotal));
  if (d.diskon) baris('Potongan kupon' + (d.kupon.length ? ' (' + d.kupon.length + ')' : ''), '-' + rpPdf(d.diskon));
  if (d.ongkir) baris('Ongkir', rpPdf(d.ongkir));
  pdf.setFillColor(10, 10, 12); pdf.rect(124, y - 5, W - 138, 9, 'F'); pdf.setTextColor(255);
  baris('TOTAL', rpPdf(d.total), true); pdf.setTextColor(10);
  if (d.kupon.length) { pdf.setFontSize(8); pdf.setTextColor(110); pdf.text('Kupon: ' + latin_(d.kupon.join(', ')), 128, y); y += 5; pdf.setTextColor(10); }
  y += 4;
  if (d.langganan.length) {
    pdf.setFontSize(8.5); pdf.setTextColor(60);
    const t = 'Biaya langganan (tidak termasuk total di atas): ' + d.langganan.map(l => latin_(l.nama) + ' ' + rpPdf(l.harga) + ' ' + (PERIODE_PDF[l.periode] || '')).join('; ') +
      '. Bulan pertama gratis, tagihan langganan mulai bulan ke-2 dan tidak mendapat potongan kupon.';
    const t2 = pdf.splitTextToSize(t, W - 28); pdf.text(t2, 14, y); y += t2.length * 4 + 4;
  }
  // pembayaran / status
  if (d.kwitansi) {
    pdf.setDrawColor(46, 160, 67); pdf.setTextColor(46, 160, 67); pdf.setLineWidth(0.8);
    pdf.roundedRect(14, y, 34, 11, 2, 2); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.text('LUNAS', 31, y + 7.6, { align: 'center' });
    pdf.setLineWidth(0.2); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(60);
    pdf.text('Kwitansi ' + d.kwitansi.nomor + ', ' + tglPdf(d.kwitansi.tanggal), 52, y + 7);
  } else {
    pdf.setFontSize(8); pdf.setTextColor(120); pdf.text('CARA PEMBAYARAN', 14, y); y += 5; pdf.setFontSize(9); pdf.setTextColor(10);
    const m = d.metode;
    const teks = m ? (m.jenis === 'qris' ? 'QRIS ' + m.nama + ' (scan kode QR di halaman rincian order)' : (m.jenis === 'bank' ? 'Transfer ' : '') + m.nama + ' ' + m.nomor + (m.atas_nama ? ' a.n. ' + m.atas_nama : ''))
      : 'Lihat pilihan pembayaran di halaman rincian (link dari WhatsApp).';
    pdf.text(latin_(teks), 14, y); y += 5;
    pdf.setFontSize(8.5); pdf.setTextColor(90);
    pdf.text('Setelah membayar, kirim bukti transfer ke WhatsApp admin. Pekerjaan dimulai setelah pembayaran diverifikasi.', 14, y, { maxWidth: W - 28 });
  }
  pdf.setFontSize(7.5); pdf.setTextColor(150); pdf.text('Dokumen ini dibuat otomatis oleh sistem ' + latin_(d.brand) + '.', 14, 287);
  pdf.save((d.no_invoice || 'invoice').replace(/[^\w-]/g, '_') + '.pdf');
}

async function unduhKwitansi(d) {
  const k = d.kwitansi;
  if (!k) throw new Error('Kwitansi belum tersedia (belum lunas).');
  await siapPdf();
  const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a5', orientation: 'landscape' }), W = 210, H = 148;
  kopPdf(pdf, d, 'KWITANSI', W);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(60);
  pdf.text('No. ' + k.nomor, W - 14, 27, { align: 'right' }); pdf.text('Tanggal ' + tglPdf(k.tanggal), W - 14, 31.5, { align: 'right' });
  let y = 44;
  pdf.setDrawColor(225); pdf.line(14, y - 5, W - 14, y - 5);
  const baris = (lbl, v) => { pdf.setTextColor(110); pdf.text(lbl, 14, y); pdf.setTextColor(10); const t = pdf.splitTextToSize(latin_(v), W - 70); pdf.text(t, 56, y); y += t.length * 4.6 + 2; };
  baris('Telah terima dari', d.pelanggan.nama + (d.pelanggan.perusahaan ? ' (' + d.pelanggan.perusahaan + ')' : ''));
  baris('Untuk pembayaran', k.untuk);
  if (k.metode) baris('Metode', k.metode);
  y += 2;
  pdf.setFillColor(244, 244, 246); pdf.rect(14, y - 5, W - 28, 12, 'F');
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15); pdf.text(rpPdf(k.jumlah), 18, y + 3);
  pdf.setFont('helvetica', 'italic'); pdf.setFontSize(8.5); pdf.setTextColor(70); pdf.text(latin_(k.terbilang), 80, y + 2.5, { maxWidth: W - 98 });
  const qr = qrcode(0, 'M'); qr.addData(k.url || k.nomor); qr.make();
  const qy = H - 40;
  pdf.addImage(qr.createDataURL(4, 0), 'GIF', 14, qy, 28, 28);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7.5); pdf.setTextColor(110);
  pdf.text(['Pindai untuk cek keaslian', 'Kode: ' + k.kode], 46, qy + 11);
  pdf.setFontSize(9); pdf.setTextColor(10); pdf.text('Hormat kami,', W - 60, qy + 4);
  pdf.setFont('helvetica', 'bold'); pdf.text(latin_(d.penandatangan || d.brand), W - 60, qy + 24);
  pdf.save(k.nomor.replace(/[^\w-]/g, '_') + '.pdf');
}

/** Pasang tombol unduh di dalam elemen: [data-pdf="invoice"|"kwitansi"]. */
function pasangTombolPdf(root, d) {
  $$('[data-pdf]', root).forEach(b => b.onclick = async () => {
    const jenis = b.dataset.pdf;
    try { await sibuk(b, 'Membuat PDF…', () => (jenis === 'kwitansi' ? unduhKwitansi(d) : unduhInvoice(d))); }
    catch (e) { toast(e.message || 'PDF gagal dibuat.', 'error'); }
  });
}
