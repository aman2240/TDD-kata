const jwt = require('jsonwebtoken');
const { config } = require('../config');
const { HttpError } = require('../errors/http-error');

function readBearerToken(req) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    throw new HttpError('Authentication required.', 401);
  }

  const token = header.slice('Bearer '.length).trim();

  if (!token) {
    throw new HttpError('Authentication required.', 401);
  }

  return token;
}

function authenticate(req) {
  const token = readBearerToken(req);

  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError('Invalid or expired token.', 401);
  }
}

function requireAuth(req, res, next) {
  try {
    res.locals.auth = authenticate(req);
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  try {
    const claims = authenticate(req);

    if (claims.role !== 'admin') {
      throw new HttpError('Admin access required.', 403);
    }

    res.locals.auth = claims;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { requireAuth, requireAdmin };
