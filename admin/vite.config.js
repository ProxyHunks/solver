import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Built files are served by the backend at /admin. In dev, API calls are proxied to the backend.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } },
  build: { outDir: 'dist', sourcemap: false },
});
