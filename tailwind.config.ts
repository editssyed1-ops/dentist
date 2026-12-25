import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0F1012',
        canvas: '#ECEEF0',
        limeaccent: '#E3F574',
        ink: '#0F1012',
        muted: '#5A6266',
      },
      fontFamily: {
        sans: ['var(--font-body)', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', '"Playfair Display"', 'Georgia', 'serif'],
        serif: ['var(--font-display)', '"Playfair Display"', 'Georgia', 'serif'],
        num: ['var(--font-num)', '"Space Grotesk"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
