import { SetMetadata } from '@nestjs/common';

export type Role = 'patient' | 'doctor' | 'admin';
export const ROLES_KEY = 'roles';

// Usage: @Roles('admin') on a route. RolesGuard reads it.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
