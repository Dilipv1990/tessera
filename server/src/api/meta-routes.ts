import type { FastifyInstance } from 'fastify';
import type { Registry } from '../platform/metadata/index.ts';

export async function metaRoutes(app: FastifyInstance, opts: { registry: Registry }) {
  app.get('/api/meta', async () => ({
    entities: opts.registry.listEntities().map((e) => ({ name: e.name, label: e.label, module: e.module })),
  }));

  app.get<{ Params: { entity: string } }>('/api/meta/:entity', async (req, reply) => {
    const def = opts.registry.getEntity(req.params.entity);
    if (!def) return reply.code(404).send({ error: 'NOT_FOUND', message: `Unknown entity "${req.params.entity}"` });
    return def;
  });
}
