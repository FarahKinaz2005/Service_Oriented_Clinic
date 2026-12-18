import { SetMetadata } from '@nestjs/common';

// 'service' = another microservice calling with the X-Internal-Secret header (not a person).
export type Role = 'patient' | 'doctor' | 'admin' | 'service';
export const ROLES_KEY = 'roles';

// Usage: @Roles('admin') on a route. RolesGuard reads it.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
