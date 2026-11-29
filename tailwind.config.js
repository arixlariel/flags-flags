/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        flag: '0 10px 28px -6px rgba(20, 25, 35, 0.2), 0 3px 10px -2px rgba(20, 25, 35, 0.1)',
        'flag-dark': '0 14px 36px -8px rgba(0, 0, 0, 0.65), 0 3px 12px -2px rgba(0, 0, 0, 0.45)',
        stamp: '3px 3px 0px #141923',
        'stamp-sm': '2px 2px 0px #141923',
        'stamp-dark': '3px 3px 0px #000000',
      },
    },
  },
  plugins: [],
};
