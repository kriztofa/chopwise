const { Prisma } = require('@prisma/client');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let error = err;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') error = new ApiError(409, `A record with this ${err.meta?.target?.join?.(', ') || 'value'} already exists`);
    else if (err.code === 'P2025') error = ApiError.notFound();
    else if (err.code === 'P2003') error = ApiError.badRequest('Related record does not exist');
  } else if (err?.type === 'entity.parse.failed') {
    error = ApiError.badRequest('Malformed JSON body');
  } else if (err?.type === 'entity.too.large') {
    error = new ApiError(413, 'Request body too large');
  }

  if (!(error instanceof ApiError)) {
    console.error('[unhandled]', err);
    error = new ApiError(500, 'Something went wrong. Please try again.');
  }

  res.status(error.status).json({
    error: {
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
      ...(!env.isProd && error.status === 500 ? { debug: String(err?.message || err) } : {}),
    },
  });
}

module.exports = { notFound, errorHandler };
