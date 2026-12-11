const cors = require('cors');

function isOriginAllowed(origin, allowedOrigins) {
  if (!origin) {
    return false;
  }

  return allowedOrigins.includes('*') || allowedOrigins.includes(origin);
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

module.exports = { isOriginAllowed, createCorsMiddleware };
