const { rateLimit } = require('express-rate-limit');

const json = (message) => ({ error: { code: 'RATE_LIMITED', message } });

// General API limit per IP.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: json('Too many requests, please slow down.'),
});

// Strict limit for login / register / password endpoints (brute-force protection).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: json('Too many attempts. Try again in a few minutes.'),
});

module.exports = { apiLimiter, authLimiter };
