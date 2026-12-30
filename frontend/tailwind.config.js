/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        linen: '#FAF8F3',
        cream: '#F3EFE6',
        moss: {
          50: '#F1F6F3',
          100: '#DCE9E1',
          200: '#B9D3C4',
          500: '#3F6B54',
          700: '#2D4F3E',
          800: '#213B2E',
          900: '#16281F',
        },
        chamomile: {
          100: '#FDF5DF',
          300: '#F4D582',
          500: '#E2B44B',
          600: '#9A6F14',
        },
        blush: {
          50: '#FDF4F2',
          100: '#F8E3DD',
          500: '#B83B24',
          600: '#A5321D',
          700: '#8F2917',
        },
        ink: '#1E2822',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Cormorant Fallback"', 'Georgia', 'serif'],
        sans: ['Manrope', '"Manrope Fallback"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(30, 40, 34, 0.08)',
        card: '0 4px 20px -6px rgba(30, 40, 34, 0.07)',
      },
    },
  },
  plugins: [],
};
