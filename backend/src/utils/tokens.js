const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const ISSUER = 'chopwise-api';

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: user.id, expiresIn: env.JWT_ACCESS_TTL, issuer: ISSUER, algorithm: 'HS256',
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: ISSUER, algorithms: ['HS256'] });
}

// Refresh tokens are opaque random strings. Only their SHA-256 hash is stored,
// so a database leak does not leak usable sessions.
const newRefreshToken = () => crypto.randomBytes(48).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = { signAccessToken, verifyAccessToken, newRefreshToken, hashToken };
