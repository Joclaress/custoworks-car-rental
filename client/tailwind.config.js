/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: {
          750: '#243146',
          850: '#131c2e',
        },
        brand: {
          navy: '#0a1628',
          'navy-dark': '#060e1b',
          'navy-light': '#132645',
          blue: '#2563eb',
          'blue-light': '#3b82f6',
          accent: '#0f172a',
        },
        status: {
          available: '#10b981',
          pending: '#eab308',
          reserved: '#ef4444',
          ongoing: '#2563eb',
          maintenance: '#6b7280',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(15, 23, 42, 0.06), 0 1px 4px -1px rgba(15, 23, 42, 0.04)',
        elevated: '0 20px 40px -15px rgba(10, 22, 40, 0.14), 0 4px 12px -2px rgba(10, 22, 40, 0.06)',
      },
    },
  },
  plugins: [],
};

