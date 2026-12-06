import { buildApp } from './app.js';
import { bootstrapDatabase } from './lib/bootstrap.js';
import { env } from './lib/env.js';
import { prisma } from './lib/prisma.js';

async function start() {
  try {
    await bootstrapDatabase();
  } catch (err) {
    console.error('Database bootstrap failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  }

  const app = await buildApp();

  try {
    await app.listen({ port: env.PORT, host: env.HOST });
    app.log.info(`ATLAS POS API listening on http://${env.HOST}:${env.PORT}`);
  } catch (err) {
    app.log.error(err);
    await prisma.$disconnect();
    process.exit(1);
  }
}

start();
