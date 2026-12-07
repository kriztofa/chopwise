const { Server } = require('socket.io');
const env = require('../config/env');

let io;

// Room conventions (used from Phase 7):
//   user:<userId>          personal notifications
//   order:<orderId>        live status for customer, vendor, rider and admins
//   restaurant:<id>        incoming orders for a vendor dashboard
//   riders:online          broadcast pool for delivery requests
//   admin                  platform-wide monitoring
function initSockets(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientOrigins, credentials: true } });
  // Phase 2 adds JWT handshake authentication here (io.use(...)).
  io.on('connection', (socket) => {
    socket.emit('hello', { message: 'connected', at: new Date().toISOString() });
  });
  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO not initialised');
  return io;
}

module.exports = { initSockets, getIO };
