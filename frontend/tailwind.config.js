/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Warm "library at dusk" identity tokens
        ink: {
          DEFAULT: '#191713',
          light: '#211E18',
          lighter: '#29251D',
        },
        line: {
          DEFAULT: '#3B352B',
          faint: '#2C2821',
        },
        paper: {
          DEFAULT: '#EDE6DA',
          dim: '#A89F91',
          bright: '#F6F1E7',
        },
        indigo: {
          DEFAULT: '#7F8BE8',
          light: '#9AA4F0',
          dark: '#5D68C9',
          faint: 'rgba(127, 139, 232, 0.14)',
        },
        gold: {
          DEFAULT: '#D4B26A',
          light: '#E2C88C',
          dark: '#B8944E',
          faint: 'rgba(212, 178, 106, 0.14)',
        },
        primary: {
          50: '#f5f5f5',
          100: '#e6e6e6',
          200: '#cccccc',
          300: '#b3b3b3',
          400: '#999999',
          500: '#808080',
          600: '#666666',
          700: '#4d4d4d',
          800: '#333333',
          900: '#1a1a1a',
        },
        dark: {
          DEFAULT: '#121212',
          lighter: '#1e1e1e',
          light: '#2d2d2d', 
          medium: '#404040',
          accent: '#525252'
        },
        light: {
          DEFAULT: '#e2e2e2',
          darker: '#d1d1d1',
        },
        accent: {
          DEFAULT: '#8c8c8c',
          light: '#a3a3a3',
          dark: '#737373',
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        '2xl': '24px',
      },
    },
  },
  plugins: [],
} 