import { IncomingMessage } from 'http';
import { CorsOptions } from 'cors';

const DEV_DEFAULT_ORIGINS = ['http://localhost:5173', 'http://localhost:3000'];

export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS;
  if (!raw || raw.trim() === '') {
    return process.env.NODE_ENV === 'production' ? [] : [...DEV_DEFAULT_ORIGINS];
  }

  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

export function isOriginAllowed(origin?: string): boolean {
  if (!origin) {
    return true;
  }
  return getAllowedOrigins().includes(origin);
}

export function corsOriginValidator(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
): void {
  if (isOriginAllowed(origin)) {
    callback(null, true);
    return;
  }
  callback(new Error('Not allowed by CORS'));
}

export const expressCorsOptions: CorsOptions = {
  origin: corsOriginValidator,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Content-Disposition'],
  credentials: true,
};

export const socketCorsOptions = {
  origin: corsOriginValidator,
  methods: ['GET', 'POST'],
  credentials: true,
};

export function socketAllowRequest(
  req: IncomingMessage,
  fn: (err: string | null | undefined, success: boolean) => void
): void {
  if (isOriginAllowed(req.headers.origin)) {
    fn(null, true);
    return;
  }
  fn('Not allowed by CORS', false);
}
