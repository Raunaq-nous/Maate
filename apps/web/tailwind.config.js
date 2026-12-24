/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  darkMode: ['class'],
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: token('ink'),
        muted: { DEFAULT: token('chip'), foreground: token('soft') },
        soft: token('soft'),
        primary: { DEFAULT: token('on'), foreground: token('on-ink') },
        cream: token('cream'),
        paper: token('paper'),
        note: token('note'),
        chip: token('chip'),
        off: token('off'),
        line: 'var(--line)',
        good: token('good'),
        bad: token('bad'),
        background: token('wall-2'),
        foreground: token('ink'),
        popover: { DEFAULT: token('cream'), foreground: token('ink') },
        accent: { DEFAULT: token('chip'), foreground: token('ink') },
        border: 'var(--line)',
        ring: token('on'),
      },
      fontFamily: { sans: ['var(--font-geist)', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
