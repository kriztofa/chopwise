const prisma = require('../lib/prisma');
const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');

function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/**
 * Verifies the access token and loads the user's current role and status from
 * the database, so a suspension or role change takes effect on the next request
 * rather than when the token expires.
 */
async function authenticate(token) {
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (e) {
    throw new ApiError(401, e.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid token', { code: e.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHORIZED' });
  }
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true, role: true, status: true, firstName: true,
      customer: { select: { id: true } }, restaurant: { select: { id: true, status: true } }, rider: { select: { id: true, status: true } },
    },
  });
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  if (user.status === 'SUSPENDED') throw ApiError.forbidden('This account has been suspended. Contact support.');
  return user;
}

const requireAuth = async (req, _res, next) => {
  const token = bearer(req);
  if (!token) return next(ApiError.unauthorized());
  try {
    req.user = await authenticate(token);
    next();
  } catch (e) {
    next(e);
  }
};

/** Attaches req.user when a valid token is present; never fails the request. */
const optionalAuth = async (req, _res, next) => {
  const token = bearer(req);
  if (token) {
    try { req.user = await authenticate(token); } catch { /* anonymous */ }
  }
  next();
};

/** Role-based access control. Use after requireAuth. */
const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(ApiError.unauthorized());
  if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
  next();
};

module.exports = { requireAuth, optionalAuth, requireRole, authenticate };
