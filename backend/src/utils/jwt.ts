import { Request } from 'express';
import jwt from 'jsonwebtoken';

export interface JwtPayload {
  id: string;
  email: string;
  role?: 'admin' | 'user' | string;
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim() === '') {
    throw new Error('FATAL: JWT_SECRET environment variable is required');
  }
  return secret;
}

export function signToken(payload: JwtPayload, options?: jwt.SignOptions): string {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: '7d',
    ...options,
  });
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (
    !decoded ||
    typeof decoded !== 'object' ||
    typeof (decoded as JwtPayload).id !== 'string' ||
    (decoded as JwtPayload).id.trim() === ''
  ) {
    throw new Error('Invalid token payload');
  }
  return decoded as JwtPayload;
}

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function getOptionalUserId(req: Request): string | null {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return null;
  }
  try {
    const decoded = verifyToken(token);
    return decoded.id;
  } catch {
    return null;
  }
}
