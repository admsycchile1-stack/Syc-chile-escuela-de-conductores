/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff8ec',
          100: '#dcefd7',
          200: '#bfdfbd',
          300: '#285b49',
          400: '#28634e',
          500: '#367357',
          600: '#245643',
          700: '#164333',
          800: '#183b32',
          900: '#16332e',
          950: '#102c2c',
        },
        dark: {
          50: '#142b2b',
          100: '#1c3531',
          200: '#29423c',
          300: '#3c5149',
          400: '#4f6158',
          500: '#53645a',
          600: '#bdc9bd',
          700: '#d4ddd0',
          800: '#fcfdf8',
          900: '#eef2e9',
          950: '#f2f5ed',
        },
      },
      fontFamily: {
        sans: ['DM Sans', 'system-ui', 'sans-serif'],
        display: ['Barlow Condensed', 'Arial Narrow', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
