/**
 * tools/build-sw.js — Menulis VERSI baru ke sw.js dari sidik jari (hash) semua file kerangka panel.
 * Dijalankan otomatis oleh `npm run build:css`. Kalau tidak ada file yang berubah, VERSI tetap sama,
 * jadi HP pengguna tidak mengunduh ulang tanpa alasan.
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const sw = path.join(root, 'sw.js');
let src = fs.readFileSync(sw, 'utf8');
const daftar = JSON.parse(src.match(/const KERANGKA = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
const h = crypto.createHash('sha256');
daftar.forEach(f => {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { console.error('File kerangka tidak ditemukan: ' + f); process.exit(1); }
  h.update(f).update(fs.readFileSync(p));
});
const versi = h.digest('hex').slice(0, 10);
src = src.replace(/const VERSI = '[^']*';/, "const VERSI = '" + versi + "';");
fs.writeFileSync(sw, src);
console.log('sw.js VERSI = ' + versi + ' (' + daftar.length + ' file kerangka)');
