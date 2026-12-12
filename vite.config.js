import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' garante compatibilidade automática no GitHub Pages em qualquer repositório
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: true,
    port: 5174
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('exceljs')) return 'vendor-excel';
            if (id.includes('jspdf')) return 'vendor-pdf';
            if (id.includes('@supabase')) return 'vendor-supabase';
            return 'vendor-core';
          }
        }
      }
    }
  }
});
