import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { createSession, deleteSession, verifyPassword } from '../platform/auth.ts';

export const SESSION_COOKIE = 'tessera_session';

export async function authRoutes(app: FastifyInstance, opts: { pool: pg.Pool; ttlHours: number; secureCookies: boolean }) {
  const { pool } = opts;

  app.post('/api/auth/login', async (req, reply) => {
    const body = (req.body ?? {}) as { email?: unknown; password?: unknown };
    if (typeof body.email !== 'string' || typeof body.password !== 'string') {
      return reply.code(400).send({ error: 'BAD_REQUEST', message: 'Email and password are required' });
    }
    const { rows } = await pool.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM users WHERE email = lower($1)',
      [body.email.trim()],
    );
    const user = rows[0];
    // Same message for unknown email and wrong password.
    if (!user || !(await verifyPassword(body.password, user.password_hash))) {
      return reply.code(401).send({ error: 'INVALID_LOGIN', message: 'Email or password is incorrect' });
    }
    const token = await createSession(pool, user.id, opts.ttlHours);
    reply.setCookie(SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: opts.secureCookies,
      maxAge: opts.ttlHours * 3600,
    });
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await deleteSession(pool, req.cookies[SESSION_COOKIE]);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => ({ user: req.user }));
}
