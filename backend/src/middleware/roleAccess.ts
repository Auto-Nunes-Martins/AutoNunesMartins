import { configurableRoles, roleAccessSchema, type RoleAccess, type Role } from '@anm/types';
import { prisma } from '../db.js';
import { asyncHandler } from './asyncHandler.js';
import type { AuthedRequest } from './clerk.js';

export const policyKey = (role: Role) => 'crm.roleAccess.' + role;

export async function readPolicy(role: Role) {
  const definition = configurableRoles.find((item) => item.role === role);
  if (!definition) throw Error('Perfil sem política configurável.');
  const row = await prisma.appSetting.findUnique({ where: { key: policyKey(role) } });
  return {
    access: row ? roleAccessSchema.parse(row.value) : definition.defaults,
    revision: row?.updatedAt.toISOString() ?? null,
  };
}

export const requireCapability = (key: keyof RoleAccess) =>
  asyncHandler(async (req: AuthedRequest, res, next) => {
    if (!req.user) {
      res.sendStatus(401);
      return;
    }
    if (req.user.role === 'ADMIN') {
      next();
      return;
    }
    const { access } = await readPolicy(req.user.role);
    if (access[key] === true || access[key] === 'personal') next();
    else res.status(403).json({ error: 'O seu perfil não tem acesso a esta funcionalidade.' });
  });
