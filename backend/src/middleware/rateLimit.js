const { rateLimit } = require('express-rate-limit');

// Tests hit auth endpoints many times; limits are skipped only when NODE_ENV=test.
const skip = () => process.env.NODE_ENV === 'test';
const json = (message) => ({ error: { code: 'RATE_LIMITED', message } });

// General API limit per IP.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  message: json('Too many requests, please slow down.'),
});

// Strict limit for login / register / password endpoints (brute-force protection).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip,
  message: json('Too many attempts. Try again in a few minutes.'),
});

module.exports = { apiLimiter, authLimiter };
