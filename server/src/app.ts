import cookie from '@fastify/cookie';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type pg from 'pg';
import { authRoutes, SESSION_COOKIE } from './api/auth-routes.ts';
import { metaRoutes } from './api/meta-routes.ts';
import { resourceRoutes } from './api/resource-routes.ts';
import { config } from './lib/config.ts';
import './lib/db.ts'; // registers pg type parsers (DATE stays 'YYYY-MM-DD')
import { userForToken, type SessionUser } from './platform/auth.ts';
import { ensureTable, Registry } from './platform/metadata/index.ts';
import { runMigrations } from './platform/migrate.ts';

declare module 'fastify' {
  interface FastifyRequest {
    user: SessionUser | null;
  }
  interface FastifyInstance {
    registry: Registry;
  }
}

const PUBLIC_ROUTES = new Set(['/api/auth/login', '/api/health']);

export interface AppOptions {
  pool: pg.Pool;
  metadataDir?: string;
  logger?: boolean;
}

/** Runs migrations, loads metadata, syncs tables and returns a ready Fastify app. */
export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const { pool } = opts;
  await runMigrations(pool);
  const registry = await Registry.fromDirectory(opts.metadataDir ?? config.metadataDir);
  for (const def of registry.listEntities()) await ensureTable(pool, def);

  const app = Fastify({ logger: opts.logger ?? false });
  await app.register(cookie);

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (req, reply) => {
    req.user = await userForToken(pool, req.cookies[SESSION_COOKIE]);
    const path = req.url.split('?')[0]!;
    if (path.startsWith('/api/') && !PUBLIC_ROUTES.has(path) && !req.user) {
      return reply.code(401).send({ error: 'UNAUTHENTICATED', message: 'Please sign in' });
    }
  });

  app.setErrorHandler((err: FastifyError, req, reply) => {
    // Body parse errors and similar come with a 4xx status; everything else is a 500.
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status === 500) req.log.error(err);
    reply.code(status).send({ error: status === 500 ? 'INTERNAL' : 'BAD_REQUEST', message: status === 500 ? 'Something went wrong' : err.message });
  });

  app.get('/api/health', async () => ({ ok: true }));
  await app.register(authRoutes, { pool, ttlHours: config.sessionTtlHours, secureCookies: process.env.NODE_ENV === 'production' });
  await app.register(metaRoutes, { registry });
  await app.register(resourceRoutes, { pool, registry });

  app.decorate('registry', registry);
  return app;
}
