const cors = require('cors');

function normalizeOrigin(origin) {
  return typeof origin === 'string' ? origin.trim().replace(/\/+$/, '') : origin;
}

function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) {
    return false;
  }

  const normalizedOrigin = normalizeOrigin(origin);

  return allowedOrigins.some(
    (allowed) => allowed === '*' || normalizeOrigin(allowed) === normalizedOrigin
  );
}

function createCorsMiddleware(allowedOrigins) {
  return cors({
    origin(origin, callback) {
      callback(null, isOriginAllowed(origin, allowedOrigins));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  });
}

module.exports = { normalizeOrigin, isOriginAllowed, createCorsMiddleware };
