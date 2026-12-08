const env = require('../config/env');
const auth = require('../services/auth.service');

const COOKIE = 'cw_rt';
const cookieOptions = () => ({
  httpOnly: true,
  // "none" (web app on a different site from the API) only works over HTTPS.
  secure: env.isProd || env.COOKIE_SAMESITE === 'none',
  sameSite: env.COOKIE_SAMESITE,
  path: '/api/v1', // sent to /auth/* and /me/password (keeps this device signed in)
  maxAge: env.JWT_REFRESH_TTL_DAYS * 86400000,
});

function sendSession(res, status, { user, accessToken, refreshToken }) {
  res.cookie(COOKIE, refreshToken, cookieOptions());
  res.status(status).json({ data: { user, accessToken } });
}

const ua = (req) => req.get('user-agent');

exports.registerCustomer = async (req, res) => sendSession(res, 201, await auth.registerCustomer(req.body, ua(req)));
exports.registerVendor = async (req, res) => sendSession(res, 201, await auth.registerVendor(req.body, ua(req)));
exports.registerRider = async (req, res) => sendSession(res, 201, await auth.registerRider(req.body, ua(req)));
exports.login = async (req, res) => sendSession(res, 200, await auth.login(req.body, ua(req)));

exports.refresh = async (req, res) => {
  try {
    sendSession(res, 200, await auth.refresh(req.cookies?.[COOKIE], ua(req)));
  } catch (e) {
    res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined });
    throw e;
  }
};

exports.logout = async (req, res) => {
  await auth.logout(req.cookies?.[COOKIE]);
  res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.status(204).end();
};

exports.me = async (req, res) => res.json({ data: await auth.getUser(req.user.id) });
exports.forgotPassword = async (req, res) => {
  await auth.requestPasswordReset(req.body);
  res.json({ data: { message: 'If an account uses that email, we’ve sent a link to reset the password.' } });
};
exports.resetPassword = async (req, res) => {
  await auth.resetPassword(req.body);
  res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ data: { message: 'Password updated. Sign in with your new password.' } });
};
exports.COOKIE = COOKIE;
