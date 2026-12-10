import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { app } from './src/server/app.ts';

const PORT = Number(process.env['PORT'] || 3000);

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ScholarFlow AI server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env['VERCEL']) {
  startServer();
}

export { app };
export default app;
