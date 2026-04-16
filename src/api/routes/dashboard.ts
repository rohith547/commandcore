import { type FastifyInstance } from 'fastify';
import { readFileSync } from 'fs';
import { join } from 'path';

// Try dist/ path first (production), fall back to src/ (dev/ts-node)
function loadDashboard(): string {
  const paths = [
    join(__dirname, 'dashboard.html'),
    join(__dirname, '../../src/api/routes/dashboard.html'),
  ];
  for (const p of paths) {
    try { return readFileSync(p, 'utf8'); } catch { /* try next */ }
  }
  return '<h1>Dashboard HTML not found</h1>';
}

const DASHBOARD_HTML = loadDashboard();

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.get('/dashboard', async (_request, reply) => {
    return reply.type('text/html').send(DASHBOARD_HTML);
  });
}
