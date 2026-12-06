import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { env } from './lib/env.js';
import { auditRoutes } from './routes/audit.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import { catalogRoutes } from './routes/catalog.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { salesRoutes } from './routes/sales.routes.js';
import { settingsRoutes } from './routes/settings.routes.js';
import { usersRoutes } from './routes/users.routes.js';

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'test' ? 'silent' : 'info',
      redact: [
        'req.headers.authorization',
        'body.password',
        'body.pin',
        'body.refreshToken',
      ],
    },
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
  });

  await app.register(
    async (api) => {
      await api.register(healthRoutes);
      await api.register(authRoutes);
      await api.register(usersRoutes);
      await api.register(settingsRoutes);
      await api.register(auditRoutes);
      await api.register(catalogRoutes);
      await api.register(salesRoutes);
    },
    { prefix: '/api' }
  );

  // Serve built React SPA in production / desktop launcher mode
  const webDistDir = path.resolve(import.meta.dirname, '../../web/dist');
  if (fs.existsSync(webDistDir) && env.NODE_ENV !== 'test') {
    await app.register(fastifyStatic, {
      root: webDistDir,
      prefix: '/',
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) {
        return reply.code(404).send({ error: 'NotFound', message: 'API route not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  app.setErrorHandler((err, _request, reply) => {
    app.log.error(err);
    const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
    const message = err instanceof Error ? err.message : 'An unexpected error occurred';
    reply.code(statusCode).send({
      error: statusCode >= 500 ? 'InternalServerError' : 'RequestError',
      message: statusCode >= 500 ? 'An unexpected error occurred' : message,
    });
  });

  return app;
}
