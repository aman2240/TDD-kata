import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { MongoServerError, type WithId } from 'mongodb';
import { config } from '../config';
import { getDb } from '../db/pool';
import { HttpError } from '../errors/http-error';
import type { PublicUser, UserDocument } from '../types/user';

const BCRYPT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthError extends HttpError {
  constructor(message: string, statusCode: number) {
    super(message, statusCode);
    this.name = 'AuthError';
  }
}

interface Credentials {
  email: string;
  password: string;
}

interface AuthResult {
  user: PublicUser;
  token: string;
}

function readCredentials(body: unknown): Credentials {
  if (typeof body !== 'object' || body === null) {
    throw new AuthError('Email and password are required.', 400);
  }

  const { email, password } = body as Record<string, unknown>;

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

function validateRegistration({ email, password }: Credentials): void {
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

function toPublicUser(user: WithId<UserDocument>): PublicUser {
  return {
    id: user._id.toHexString(),
    email: user.email,
    role: user.role,
  };
}

function issueToken(user: PublicUser): string {
  return jwt.sign({ email: user.email, role: user.role }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === 11000;
}

export async function registerUser(body: unknown): Promise<AuthResult> {
  const credentials = readCredentials(body);
  validateRegistration(credentials);

  const users = getDb().collection<UserDocument>('users');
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

    const user: PublicUser = {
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

export async function loginUser(body: unknown): Promise<AuthResult> {
  const credentials = readCredentials(body);
  const users = getDb().collection<UserDocument>('users');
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
