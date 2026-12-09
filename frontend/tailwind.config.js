/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        perimeter: {
          black: '#0B0B0C',
          white: '#FFFFFF',
          lime: '#C6F432',
          gray: {
            900: '#121214',
            800: '#1C1C1E',
            700: '#2C2C2E',
            400: '#8E8E93',
          }
        }
      },
      fontFamily: {
        mono: ['Fira Code', 'monospace'],
        sans: ['Inter', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
