const { Server } = require('socket.io');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth');
const prisma = require('../lib/prisma');

let io;

// Room conventions:
//   user:<userId>          personal notifications (everyone)
//   restaurant:<id>        incoming orders for a vendor dashboard (vendors)
//   rider:<riderId>        delivery offers for one rider (riders)
//   admin                  platform-wide monitoring (admins)
//   order:<orderId>        live status for one order (joined on demand from Phase 7, after an access check)
function initSockets(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientOrigins, credentials: true } });

  // Every socket must present a valid access token: { auth: { token } }.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('UNAUTHORIZED'));
      socket.user = await authenticate(token);
      next();
    } catch (e) {
      next(new Error(e.code || 'UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const u = socket.user;
    socket.join(`user:${u.id}`);
    if (u.role === 'VENDOR' && u.restaurant) socket.join(`restaurant:${u.restaurant.id}`);
    if (u.role === 'RIDER' && u.rider) socket.join(`rider:${u.rider.id}`);
    if (u.role === 'ADMIN') socket.join('admin');
    socket.emit('ready', { userId: u.id, role: u.role });

    // Live view of one order (tracking map). Only people involved in the order may join.
    socket.on('order:join', async ({ orderId } = {}, ack) => {
      try {
        if (typeof orderId !== 'string' || !/^[0-9a-f-]{36}$/i.test(orderId)) throw new Error('bad id');
        const o = await prisma.order.findUnique({ where: { id: orderId }, select: { customer: { select: { userId: true } }, restaurantId: true, delivery: { select: { rider: { select: { userId: true } } } } } });
        const allowed = o && (u.role === 'ADMIN' || o.customer.userId === u.id || (u.restaurant && o.restaurantId === u.restaurant.id) || o.delivery?.rider?.userId === u.id);
        if (!allowed) throw new Error('forbidden');
        socket.join(`order:${orderId}`);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false });
      }
    });
    socket.on('order:leave', ({ orderId } = {}) => { if (typeof orderId === 'string') socket.leave(`order:${orderId}`); });
  });
  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO not initialised');
  return io;
}

module.exports = { initSockets, getIO };
