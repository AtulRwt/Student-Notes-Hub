import rateLimit from 'express-rate-limit';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export function createAuthRateLimiter(max?: number) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES_MS,
    max: max ?? (Number(process.env.AUTH_RATE_LIMIT_MAX) || 20),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts, please try again later.' },
  });
}

export function createAiRateLimiter(max?: number) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES_MS,
    max: max ?? (Number(process.env.AI_RATE_LIMIT_MAX) || 20),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many AI requests, please try again later.' },
  });
}

export const authRateLimiter = createAuthRateLimiter();
export const aiRateLimiter = createAiRateLimiter();
