const mix = (p, other) =>
  `color-mix(in srgb, color-mix(in srgb, rgb(var(--brand)) ${p}%, ${other}) calc(<alpha-value> * 100%), transparent)`;
const teal = Object.fromEntries([[50, 8], [100, 18], [200, 35], [300, 55], [400, 75], [500, 100]].map(([k, p]) => [k, mix(p, 'white')]));
Object.assign(teal, { 600: mix(100, 'black'), 700: mix(82, 'black'), 800: mix(68, 'black'), 900: mix(55, 'black') });

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        teal,
        medstore: {
          bg: '#F2F6F6',
          sidebar: 'rgb(var(--sidebar) / <alpha-value>)',
          teal: 'rgb(var(--brand) / <alpha-value>)',
          'teal-hover': mix(82, 'black'),
          success: '#10B981',
          warning: '#F59E0B',
          danger: '#EF4444',
          info: '#3B82F6',
          overstock: '#8B5CF6',
          card: '#FFFFFF',
          border: '#DCE6E6',
          'text-main': '#1A1D23',
          'text-muted': '#6B7280',
        }
      },
      fontFamily: {
        sans: ['Inter', 'Mukta', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'Mukta', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      }
    },
  },
  plugins: [],
}
