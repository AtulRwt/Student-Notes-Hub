import { Request, Response, NextFunction } from 'express';
import { prisma } from '../index';
import { extractBearerToken, verifyToken } from '../utils/jwt';

// Extend Express Request to include the user property
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
      };
    }
  }
}

function getAdminEmailAllowlist(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export const auth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ error: 'No token provided' });
      return;
    }

    const decoded = verifyToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
    });

    if (!user) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }

    const adminEmails = getAdminEmailAllowlist();
    const dbRole = (user as { role?: string }).role;
    const isAdmin =
      dbRole === 'admin' || adminEmails.includes(user.email.toLowerCase());

    req.user = {
      id: user.id,
      email: user.email,
      role: isAdmin ? 'admin' : 'user',
    };

    next();
  } catch (error) {
    if ((error as { name?: string })?.name === 'TokenExpiredError') {
      res.status(401).json({ error: 'token_expired' });
      return;
    }
    console.error('Auth middleware error:', error);
    res.status(401).json({ error: 'Invalid token' });
  }
};

export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: admin access required' });
    return;
  }

  next();
};
