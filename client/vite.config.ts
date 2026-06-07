import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Sin data: URIs, para que la política de seguridad del servidor sea simple.
  build: { assetsInlineLimit: 0 },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
