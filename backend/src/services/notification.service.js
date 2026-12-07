const prisma = require('../lib/prisma');

/**
 * Persist a notification and push it live to the user's socket room.
 * Used by order, delivery and payment flows from Phase 3 onward.
 */
async function notify(userId, { type, title, body, data }) {
  const n = await prisma.notification.create({ data: { userId, type, title, body, data } });
  try {
    // Lazy require avoids a circular import and lets scripts/tests run without a socket server.
    const { getIO } = require('../sockets');
    getIO().to(`user:${userId}`).emit('notification', n);
  } catch { /* socket server not running (tests, scripts) */ }
  return n;
}
module.exports = { notify };
