/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0E0E10',
        coal: '#15151A',
        slate2: '#1E1E25',
        brass: '#C8A24A',
        brasslight: '#E4C878',
        cream: '#F3E9D2',
        muted: '#9C978C',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        arabic: ['Alexandria', 'system-ui', 'sans-serif'],
      },
      boxShadow: { glow: '0 0 60px rgba(200,162,74,.25)' },
    },
  },
  plugins: [],
};
