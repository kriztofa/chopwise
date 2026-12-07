const http = require('http');
const env = require('./config/env');
const app = require('./app');
const prisma = require('./lib/prisma');
const { initSockets } = require('./sockets');

const server = http.createServer(app);
initSockets(server);

server.listen(env.PORT, () => {
  console.log(`Chopwise API listening on http://localhost:${env.PORT} (${env.NODE_ENV}, payments: ${env.PAYMENT_MODE})`);
});

// Every 5 minutes: re-check unpaid orders with the payment provider and cancel ones left unpaid.
const sweep = () => require('./services/payment.service').sweepStale().catch((e) => console.error('[payments] sweep failed', e.message));
const sweeper = setInterval(sweep, 5 * 60_000);
sweeper.unref();
// Every 20 seconds: expire unanswered delivery offers and offer waiting deliveries to riders again.
const dispatcher = setInterval(() => require('./services/dispatch.service').tick().catch((e) => console.error('[dispatch] tick failed', e.message)), 20_000);
dispatcher.unref();

async function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  clearInterval(sweeper);
  clearInterval(dispatcher);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
