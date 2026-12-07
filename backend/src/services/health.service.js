const prisma = require('../lib/prisma');

async function check() {
  const started = Date.now();
  let database = 'up';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = 'down';
  }
  return { status: database === 'up' ? 'ok' : 'degraded', database, latencyMs: Date.now() - started, time: new Date().toISOString() };
}
module.exports = { check };
