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

async function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
