const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoServerError } = require('mongodb');
const { config } = require('../config');
const { getDb } = require('../db/pool');
const { HttpError } = require('../errors/http-error');

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class AuthError extends HttpError {
  constructor(message, statusCode) {
    super(message, statusCode);
    this.name = 'AuthError';
  }
}

function readCredentials(body) {
  if (typeof body !== 'object' || body === null) {
    throw new AuthError('Email and password are required.', 400);
  }

  const { email, password } = body;

  if (typeof email !== 'string' || email.trim() === '') {
    throw new AuthError('Email is required.', 400);
  }

  if (typeof password !== 'string' || password === '') {
    throw new AuthError('Password is required.', 400);
  }

  return {
    email: email.trim().toLowerCase(),
    password,
  };
}

function validateRegistration({ email, password }) {
  if (!EMAIL_PATTERN.test(email)) {
    throw new AuthError('A valid email address is required.', 400);
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
      400
    );
  }
}

function toPublicUser(user) {
  return {
    id: user._id.toHexString(),
    email: user.email,
    role: user.role,
  };
}

function issueToken(user) {
  return jwt.sign({ email: user.email, role: user.role }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
  });
}

function isDuplicateKeyError(error) {
  return error instanceof MongoServerError && error.code === 11000;
}

async function registerUser(body) {
  const credentials = readCredentials(body);
  validateRegistration(credentials);

  const users = getDb().collection('users');
  const existing = await users.findOne({ email: credentials.email });

  if (existing) {
    throw new AuthError('Email is already registered.', 409);
  }

  const passwordHash = await bcrypt.hash(credentials.password, BCRYPT_ROUNDS);

  try {
    const result = await users.insertOne({
      email: credentials.email,
      password_hash: passwordHash,
      role: 'customer',
      created_at: new Date(),
    });

    const user = {
      id: result.insertedId.toHexString(),
      email: credentials.email,
      role: 'customer',
    };

    return { user, token: issueToken(user) };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AuthError('Email is already registered.', 409);
    }

    throw error;
  }
}

async function loginUser(body) {
  const credentials = readCredentials(body);
  const users = getDb().collection('users');
  const user = await users.findOne({ email: credentials.email });

  if (!user) {
    throw new AuthError('Invalid email or password.', 401);
  }

  const passwordMatches = await bcrypt.compare(credentials.password, user.password_hash);

  if (!passwordMatches) {
    throw new AuthError('Invalid email or password.', 401);
  }

  const publicUser = toPublicUser(user);

  return { user: publicUser, token: issueToken(publicUser) };
}

module.exports = { AuthError, registerUser, loginUser };
