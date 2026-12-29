import { serve } from '@hono/node-server';
import { guardedFetch } from '@trame/adapter-mcp-client';
import { SERVICES } from '../services/index.ts';
import { workshop } from './app.ts';

const token = process.env.WORKSHOP_TOKEN || null;
const hostname = process.env.WORKSHOP_HOST || '127.0.0.1';
const production = process.env.NODE_ENV === 'production';
if (!token && (production || hostname !== '127.0.0.1')) {
  console.error('the workshop needs WORKSHOP_TOKEN');
  process.exit(1);
}
serve(
  {
    fetch: workshop({ services: SERVICES, token, fetch: guardedFetch({ local: !production }) })
      .fetch,
    port: Number(process.env.WORKSHOP_PORT || 8791),
    hostname,
  },
  ({ port }) => console.log(JSON.stringify({ level: 'info', message: 'workshop listening', port })),
);
