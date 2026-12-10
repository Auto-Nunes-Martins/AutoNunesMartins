import type { NextFunction, Response } from 'express';
import type { AuthedRequest } from './clerk.js';

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.user?.role === 'ADMIN') return next();
  res.status(req.user ? 403 : 401).json({ error: 'Acesso reservado à administração.' });
}
