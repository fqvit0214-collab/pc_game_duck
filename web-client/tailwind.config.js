/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        cute: ['"PingFang SC"', '"Microsoft YaHei UI"', '"Microsoft YaHei"', 'Nunito', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
