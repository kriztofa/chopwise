// Starts the real app (HTTP + Socket.IO) on a random port against the database in
// DATABASE_URL, and cleans up every user the tests create.
process.env.NODE_ENV = 'test';
const http = require('http');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { initSockets } = require('../src/sockets');

const createdEmails = new Set();
const uniq = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const uniqPhone = () => `+23481${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function start() {
  const server = http.createServer(app);
  initSockets(server);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, { body, token, cookie } = {}) {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const setCookie = res.headers.get('set-cookie');
    return { status: res.status, body: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(';')[0] : null };
  }

  return { server, base, call };
}

function track(email) { createdEmails.add(email); return email; }

async function cleanup(server) {
  try {
    const emails = [...createdEmails];
    if (emails.length) {
      const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
      const ids = users.map((u) => u.id);
      // Orders touching test users (as customer, vendor or rider), then their money rows.
      const orders = await prisma.order.findMany({
        where: { OR: [{ customer: { userId: { in: ids } } }, { restaurant: { ownerId: { in: ids } } }, { delivery: { rider: { userId: { in: ids } } } }] },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);
      await prisma.transaction.deleteMany({ where: { OR: [{ orderId: { in: orderIds } }, { userId: { in: ids } }] } });
      await prisma.refund.deleteMany({ where: { payment: { orderId: { in: orderIds } } } });
      const refs = (await prisma.payment.findMany({ where: { orderId: { in: orderIds } }, select: { reference: true } })).map((p) => p.reference);
      await prisma.testGatewayCharge.deleteMany({ where: { reference: { in: refs } } });
      await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.complaint.deleteMany({ where: { OR: [{ orderId: { in: orderIds } }, { raisedById: { in: ids } }] } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
      await prisma.restaurant.deleteMany({ where: { ownerId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    await prisma.$disconnect();
  }
}

module.exports = { start, cleanup, track, uniq, uniqPhone, prisma };
