/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Microsoft YaHei UI"',
          '"Microsoft YaHei"',
          '"Segoe UI"',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"Cascadia Code"',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        subtle: 'var(--bg-subtle)',
        ink: 'var(--text-primary)',
        muted: 'var(--text-secondary)',
        faint: 'var(--text-muted)',
        brand: {
          DEFAULT: 'var(--accent-primary)',
          hover: 'var(--accent-primary-hover)',
          soft: 'var(--accent-primary-soft)',
          border: 'var(--accent-primary-border)',
        },
        warm: {
          DEFAULT: 'var(--accent-warm)',
          soft: 'var(--accent-warm-soft)',
        },
        line: 'var(--border-subtle)',
      },
      boxShadow: {
        soft: '0 8px 28px -8px var(--shadow-color)',
        card: '0 2px 12px -2px var(--shadow-color)',
        glow: '0 10px 30px -6px var(--glow-color)',
      },
    },
  },
  plugins: [],
};
