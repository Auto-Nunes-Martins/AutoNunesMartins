import { z } from 'zod';

export const roleAccessSchema = z
  .object({
    createVehicle: z.boolean(),
    editCatalog: z.boolean(),
    socialPublishing: z.boolean(),
    dashboard: z.enum(['personal', 'off']),
  })
  .strict();
export type RoleAccess = z.infer<typeof roleAccessSchema>;
export const managerDefaults: RoleAccess = {
  createVehicle: true,
  editCatalog: true,
  socialPublishing: true,
  dashboard: 'personal',
};
export const configurableRoles = [
  { role: 'MANAGER', label: 'Gerente', defaults: managerDefaults },
] as const;
