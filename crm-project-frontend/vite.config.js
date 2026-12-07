import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normId = id.replace(/\\/g, '/');
          if (!normId.includes('/node_modules/')) return;

          if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(normId)) {
            return 'react-vendor';
          }
          if (/\/node_modules\/(@react-pdf|pdfkit|fontkit)\//.test(normId)) {
            return 'pdf-vendor';
          }
          if (/\/node_modules\/xlsx\//.test(normId)) {
            return 'xlsx-vendor';
          }
          if (/\/node_modules\/(apexcharts|react-apexcharts|chart\.js|react-chartjs-2)\//.test(normId)) {
            return 'charts-vendor';
          }
          if (/\/node_modules\/(country-state-city|react-country-state-city)\//.test(normId)) {
            return 'geo-vendor';
          }
          if (/\/node_modules\/(lucide-react|react-icons|@fortawesome)\//.test(normId)) {
            return 'icons-vendor';
          }
          if (/\/node_modules\/(framer-motion|sweetalert2|react-select)\//.test(normId)) {
            return 'ui-vendor';
          }
        },
      },
    },
  },

  server: {
    host: true,
    port: 5173,

    watch: {
      usePolling: true,
    },
  },
})
