import { serve } from '@hono/node-server';
import { app } from './app.js';

// An empty PORT in .env falls back to the default too.
const port = Number(process.env.PORT) || 8787;
serve({ fetch: app.fetch, port });
console.log(`Backend listening on http://localhost:${port}`);
