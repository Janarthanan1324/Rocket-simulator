// ...existing code...
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./**/*.{html,js,ts,jsx,tsx}" // added: scan whole project (catch files outside src)
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}
// ...existing code...
