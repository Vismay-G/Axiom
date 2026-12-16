import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const devSecret = process.env.INTERNAL_PROXY_SECRET || 'axiom-local-smoke-secret';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        headers: {
          'X-Internal-Proxy-Secret': devSecret,
        },
        rewrite: (path) => {
          if (path === '/api/health') return '/healthz';
          if (path === '/api/export-xlsx') return '/export/xlsx';
          return path.replace(/^\/api/, '');
        },
      },
    },
  },
});
