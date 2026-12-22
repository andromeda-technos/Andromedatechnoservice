/**
 * tailwind.config.js — Token desain Andromeda (dari UIUX v2.0).
 * Tailwind memindai file di "content" lalu hanya membuat class yang benar-benar dipakai,
 * jadi CSS akhir kecil (bukan CDN 300 KB yang dikompilasi di browser).
 */
module.exports = {
  content: ['./*.html', './js/**/*.js'],
  theme: {
    extend: {
      colors: {
        bg: '#050507', surface: '#0D0D10', card: '#15151A', card2: '#1C1C21',
        line: '#2A2A31', 'line-2': '#3A3A42', 'line-3': '#4B5563',
        ink: '#FFFFFF', 'ink-2': '#B8B8C0', 'ink-3': '#A0A7B4', 'ink-4': '#7B8494',
        glow: '#E8EAEE', accent: '#8BD3FF',
        ok: '#86EFAC', 'ok-bg': '#0F2A1A', warn: '#E9C46A', 'warn-bg': '#2A230F', danger: '#F28B82', 'danger-bg': '#2A1414'
      },
      fontFamily: {
        display: ['Orbitron', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      maxWidth: { content: '72rem' }
    }
  },
  plugins: []
};
