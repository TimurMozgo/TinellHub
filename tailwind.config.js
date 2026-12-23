/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0A0D14',
        card: '#131824',
        card2: '#1A2130',
        line: 'rgba(0, 240, 255, 0.15)',
        cyan: { DEFAULT: '#00F0FF', dim: 'rgba(0,240,255,0.12)' },
        electric: '#2B7FFF',
        profit: '#00E676',
        warn: '#FFB020',
        danger: '#FF4D6A',
        muted: '#8A94A8',
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        num: ['Inter', 'Manrope', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 14px rgba(0, 240, 255, 0.22)',
      },
      keyframes: {
        screenIn: { '0%': { opacity: 0, transform: 'translate3d(var(--from, 0), 0, 0)' }, '100%': { opacity: 1, transform: 'none' } },
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } },
        toastIn: { '0%': { opacity: 0, transform: 'translateY(-12px) scale(.96)' }, '100%': { opacity: 1, transform: 'none' } },
        shimmer: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(100%)' } },
        pop: { '0%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.25)' }, '100%': { transform: 'scale(1)' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        orbit: { '0%': { transform: 'rotate(0deg)' }, '100%': { transform: 'rotate(360deg)' } },
        glowPulse: { '0%,100%': { opacity: 0.55, transform: 'scale(1)' }, '50%': { opacity: 0.9, transform: 'scale(1.08)' } },
      },
      animation: {
        screenIn: 'screenIn .32s cubic-bezier(.2,.8,.3,1) both',
        fadeUp: 'fadeUp .35s ease-out both',
        toastIn: 'toastIn .25s ease-out both',
        shimmer: 'shimmer 1.4s linear infinite',
        pop: 'pop .35s ease-out',
        float: 'float 4s ease-in-out infinite',
        orbit: 'orbit 18s linear infinite',
        glowPulse: 'glowPulse 3.5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
