import { resolve } from 'node:path';
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { TODAY } from './config.ts';
import { OrderError, parseChange } from './rules.ts';
import { openStore } from './store.ts';

export function createApi(store: ReturnType<typeof openStore>) {
  const api = express.Router();
  api.use(express.json({ limit: '8kb' }));
  api.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  api.get('/workspace', (_request, response) => response.json(store.workspace()));
  api.get('/orders/:reference', (request, response) => response.json(store.detail(request.params.reference)));
  api.post('/orders/:reference/actions', (request, response) => {
    response.json(store.change(request.params.reference, parseChange(request.body)));
  });
  api.post('/track', (request, response) => {
    const { reference, email } = request.body ?? {};
    if (typeof reference !== 'string' || !reference.trim() || reference.length > 80
      || typeof email !== 'string' || !email.trim() || email.length > 254) {
      throw new OrderError(400, 'Enter your order reference and the email used to place it.');
    }
    response.json(store.lookup(reference, email));
  });

  api.use((_request, response) => response.status(404).json({ error: 'This endpoint does not exist.' }));
  const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof OrderError) {
      response.status(error.status).json({ error: error.message });
      return;
    }
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      response.status(error.status).json({ error: 'Send a valid JSON request under 8 KB.' });
      return;
    }
    console.error(error);
    response.status(500).json({ error: 'Something went wrong. Please try again.' });
  };
  api.use(handleError);
  return api;
}

if (import.meta.main) {
  const production = process.argv.includes('--production');
  const store = openStore(process.env.PAPERTRAIL_DB ?? 'data/papertrail.sqlite', TODAY);
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', createApi(store));
  if (production) {
    app.use(express.static(resolve('dist')));
    app.get(['/', '/priority', '/track'], (_request, response) => response.sendFile(resolve('dist/index.html')));
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true } });
    app.use(vite.middlewares);
  }
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 5173);
  app.listen(port, host, () => console.log(`PaperTrail is running at http://${host}:${port}`));
}
