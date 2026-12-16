import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, type AccessTokenClaims } from './crypto.js';
import type { UserRole } from '../types.js';

export type Permission =
  | 'incidents:read'
  | 'incidents:create'
  | 'incidents:verify'
  | 'alerts:read'
  | 'alerts:issue_official'
  | 'alerts:issue_analytical'
  | 'alerts:acknowledge'
  | 'shelters:manage'
  | 'hospitals:manage'
  | 'resources:allocate'
  | 'users:manage'
  | 'audit:read'
  | 'intelligence:read';

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  national_admin: [
    'incidents:read',
    'incidents:create',
    'incidents:verify',
    'alerts:read',
    'alerts:issue_official',
    'alerts:issue_analytical',
    'alerts:acknowledge',
    'shelters:manage',
    'hospitals:manage',
    'resources:allocate',
    'users:manage',
    'audit:read',
    'intelligence:read',
  ],
  state_officer: [
    'incidents:read',
    'incidents:create',
    'incidents:verify',
    'alerts:read',
    'alerts:issue_official',
    'alerts:issue_analytical',
    'alerts:acknowledge',
    'shelters:manage',
    'hospitals:manage',
    'resources:allocate',
    'audit:read',
    'intelligence:read',
  ],
  district_officer: [
    'incidents:read',
    'incidents:create',
    'incidents:verify',
    'alerts:read',
    'alerts:issue_official',
    'alerts:issue_analytical',
    'alerts:acknowledge',
    'shelters:manage',
    'resources:allocate',
    'intelligence:read',
  ],
  responder: [
    'incidents:read',
    'incidents:create',
    'alerts:read',
    'alerts:acknowledge',
    'intelligence:read',
  ],
  medical_coordinator: [
    'incidents:read',
    'alerts:read',
    'alerts:acknowledge',
    'hospitals:manage',
    'shelters:manage',
    'intelligence:read',
  ],
  resource_manager: [
    'incidents:read',
    'alerts:read',
    'alerts:acknowledge',
    'shelters:manage',
    'resources:allocate',
    'intelligence:read',
  ],
  citizen: ['incidents:read', 'alerts:read'],
};

export interface AuthenticatedRequest extends Request {
  user?: AccessTokenClaims;
}

export function hasPermission(role: UserRole, perm: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(perm) ?? false;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

export function requirePermission(permission: Permission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!hasPermission(req.user.role, permission)) {
      res.status(403).json({
        error: 'Forbidden: insufficient role permissions',
        requiredPermission: permission,
        role: req.user.role,
      });
      return;
    }
    next();
  };
}

