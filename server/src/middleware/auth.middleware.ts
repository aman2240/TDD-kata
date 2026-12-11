import type { NextFunction, Request, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { config } from '../config';
import { HttpError } from '../errors/http-error';
import type { UserRole } from '../types/user';

export interface AuthClaims extends JwtPayload {
  email?: string;
  role?: UserRole;
}

function readBearerToken(req: Request): string {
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

function authenticate(req: Request): AuthClaims {
  const token = readBearerToken(req);

  try {
    return jwt.verify(token, config.jwtSecret) as AuthClaims;
  } catch {
    throw new HttpError('Invalid or expired token.', 401);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  try {
    res.locals.auth = authenticate(req);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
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
