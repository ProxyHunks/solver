import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Built files are served by the backend at /. In dev, API calls are proxied to the backend.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, proxy: { '/v1': 'http://localhost:3000' } },
  build: { outDir: 'dist', sourcemap: false },
});
