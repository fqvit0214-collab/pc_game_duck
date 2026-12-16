import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'bundle',
    rollupOptions: {
      output: {
        entryFileNames: 'bundle/journey.js',
        assetFileNames: 'bundle/[name][extname]',
      },
    },
    sourcemap: false,
  },
});
