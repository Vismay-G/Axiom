import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function axiomApiDevPlugin(): Plugin {
  return {
    name: 'axiom-local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        if (!rawUrl.startsWith('/api/')) {
          return next();
        }

        const pathOnly = rawUrl.split('?')[0];
        let modulePath: string | null = null;

        if (pathOnly === '/api/health') modulePath = '/api/health.ts';
        else if (pathOnly === '/api/prices') modulePath = '/api/prices.ts';
        else if (pathOnly === '/api/search') modulePath = '/api/search.ts';
        else if (pathOnly === '/api/peers') modulePath = '/api/peers.ts';
        else if (pathOnly === '/api/mf') modulePath = '/api/mf.ts';
        else if (pathOnly === '/api/news') modulePath = '/api/news.ts';
        else if (pathOnly === '/api/movers') modulePath = '/api/movers.ts';
        else if (pathOnly === '/api/market-intel') modulePath = '/api/market-intel.ts';
        else if (pathOnly === '/api/calendar-events') modulePath = '/api/calendar-events.ts';
        else if (pathOnly === '/api/export-xlsx') modulePath = '/api/export-xlsx.ts';
        else if (pathOnly.startsWith('/api/ticker/')) modulePath = '/api/ticker/[symbol].ts';
        else if (pathOnly.startsWith('/api/chart/')) modulePath = '/api/chart/[symbol].ts';
        else if (pathOnly.startsWith('/api/crypto/')) modulePath = '/api/crypto/[symbol].ts';

        if (!modulePath) return next();

        try {
          const mod = await server.ssrLoadModule(modulePath);
          const method = (req.method || 'GET').toUpperCase();
          const handler = mod[method] || mod.default;
          if (typeof handler !== 'function') {
            res.statusCode = 405;
            res.end('Method Not Allowed');
            return;
          }

          let bodyBuffer: Buffer | undefined;
          if (method !== 'GET' && method !== 'HEAD') {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            bodyBuffer = Buffer.concat(chunks);
          }

          const fullUrl = `http://${req.headers.host || 'localhost:5173'}${rawUrl}`;
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === 'string') headers.set(k, v);
            else if (Array.isArray(v)) headers.set(k, v.join(', '));
          }

          const webReq = new Request(fullUrl, {
            method,
            headers,
            body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
          });

          const webRes: Response = await handler(webReq);
          res.statusCode = webRes.status;
          webRes.headers.forEach((value, key) => {
            if (key.toLowerCase() !== 'content-encoding') {
              res.setHeader(key, value);
            }
          });
          const ab = await webRes.arrayBuffer();
          res.end(Buffer.from(ab));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              detail: err instanceof Error ? err.message : 'Local API middleware error',
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  worker: { format: 'es' },
  plugins: [react(), tailwindcss(), axiomApiDevPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
});
