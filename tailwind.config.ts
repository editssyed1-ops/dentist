import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        tealdeep: '#0E2A2F',
        tealmid: '#163D44',
        ivory: '#F6F2EB',
        travertine: '#EAE2D4',
        brass: '#C29B61',
        brassdark: '#9F7A42',
        ink: '#162225',
        slatewarm: '#4D5E62',
      },
      fontFamily: {
        serif: ['"Libre Baskerville"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
