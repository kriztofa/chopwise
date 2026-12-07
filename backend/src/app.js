const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { UPLOAD_DIR } = require('./lib/uploads');

const app = express();

app.set('trust proxy', 1); // correct client IPs behind a load balancer (rate limiting)
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: env.clientOrigins, credentials: true }));
// Raw body is kept for the Paystack webhook signature check (Phase 8).
app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
app.use(cookieParser());
if (env.NODE_ENV !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

// Uploaded images. Random file names, no directory listing, long cache.
app.use('/uploads', helmet.crossOriginResourcePolicy({ policy: 'cross-origin' }), express.static(UPLOAD_DIR, { index: false, maxAge: '30d', immutable: true }));
app.use('/api/v1', apiLimiter, routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
