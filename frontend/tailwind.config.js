/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#fff1f2',
          100: '#ffe4e6',
          200: '#fecdd3',
          300: '#fda4af',
          400: '#fb7185',
          500: '#f43f5e', // CTA main color
          600: '#e11d48', // Deep pink red
          700: '#be123c',
          800: '#9f1239',
          900: '#881337',
        },
        lavender: {
          50: '#F7F6FF', // Main Background
          100: '#ebe9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
        },
        pinky: {
          50: '#fdf2f8',
          100: '#fce7f3',
          200: '#fbcfe8', // Pastel pink
          300: '#f9a8d4',
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      borderRadius: {
        'xl': '14px',
        '2xl': '18px',
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(0, 0, 0, 0.05)',
        'glow': '0 0 20px rgba(225, 29, 72, 0.15)',
      }
    },
  },
  plugins: [],
}
