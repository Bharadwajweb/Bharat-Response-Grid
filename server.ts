// ─── BRG Command Gateway Full-Stack Server Entry Point ───
import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiRouter } from './src/server/routes/api';
import { setupWebSocket } from './src/server/websocket/wsHandler';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const HOST = '0.0.0.0';

  // Middlewares
  const allowedOrigin = process.env.CORS_ORIGIN;
  app.use(cors({ origin: allowedOrigin || true, credentials: Boolean(allowedOrigin) }));
  app.use(express.json({ limit: '256kb' }));

  // Mount API router
  app.use('/api', apiRouter);

  // Create HTTP server
  const server = http.createServer(app);

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    // Vite Dev Server middleware mode
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      // Middleware mode needs the parent HTTP server to handle HMR upgrades.
      server: { middlewareMode: true, ws: { server } },
      appType: 'spa',
    });
    // Register the application socket after Vite has installed its HMR upgrade
    // listener. The /ws-only guard then leaves Vite's upgrade path untouched.
    setupWebSocket(server);
    app.use(vite.middlewares);
  } else {
    // Production static serving
    setupWebSocket(server);
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`[BRG Command Server] Live on http://${HOST}:${PORT}`);
    console.log(`[BRG WebSocket] ws://${HOST}:${PORT}/ws`);
  });
}

startServer().catch((err) => {
  console.error('[BRG Server startup error]', err);
  process.exit(1);
});
