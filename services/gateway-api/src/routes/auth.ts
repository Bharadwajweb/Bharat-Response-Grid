import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import {
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../security/crypto.js';
import { requireAuth, type AuthenticatedRequest } from '../security/rbac.js';
import { repo, toPublicUser } from '../store/repository.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4).max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});

const registerCitizenSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid login payload', issues: parsed.error.issues });
    return;
  }

  const user = repo.findUserByEmail(parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    repo.appendAuditLog({
      actorId: 'anonymous',
      actorEmail: parsed.data.email,
      actorRole: 'unknown',
      action: 'auth.login_failed',
      resourceType: 'auth',
      severity: 'warning',
      details: { reason: 'invalid_credentials' },
      ipAddress: req.ip,
    });
    res.status(401).json({ error: 'Invalid official credentials' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({ error: 'Account is suspended; contact National Command Administrator' });
    return;
  }

  user.lastActiveAt = new Date().toISOString();
  const publicUser = toPublicUser(user);
  const accessToken = signAccessToken(publicUser);
  const jti = crypto.randomUUID();
  const refreshToken = signRefreshToken(user.id, jti);

  repo.saveRefreshToken({
    id: jti,
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + config.refreshTokenTtlDays * 86_400_000).toISOString(),
  });

  repo.appendAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'auth.login_success',
    resourceType: 'auth',
    severity: 'info',
    details: { commandLevel: user.commandLevel },
    ipAddress: req.ip,
  });

  res.json({
    accessToken,
    refreshToken,
    user: publicUser,
  });
});

authRouter.post('/register-citizen', (req, res) => {
  const parsed = registerCitizenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration payload', issues: parsed.error.issues });
    return;
  }
  if (repo.findUserByEmail(parsed.data.email)) {
    res.status(409).json({ error: 'Account with this email already exists' });
    return;
  }

  const initials = parsed.data.name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // Public self-registration ALWAYS creates lowest-privilege 'citizen' role
  const created = repo.createUser({
    id: `USR-CIT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    name: parsed.data.name.trim(),
    email: parsed.data.email.toLowerCase(),
    passwordHash: hashPassword(parsed.data.password),
    role: 'citizen',
    commandLevel: 'public',
    avatarInitials: initials || 'CT',
    status: 'active',
    lastActiveAt: new Date().toISOString(),
  });

  res.status(201).json({ user: created });
});

authRouter.post('/refresh', (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid refresh token payload' });
    return;
  }

  try {
    const claims = verifyRefreshToken(parsed.data.refreshToken);
    const tokenHash = hashToken(parsed.data.refreshToken);
    const stored = repo.findRefreshToken(tokenHash);
    if (!stored || stored.revokedAt || new Date(stored.expiresAt).getTime() <= Date.now()) {
      res.status(401).json({ error: 'Refresh token revoked or expired' });
      return;
    }

    const user = repo.findUserById(claims.sub);
    if (!user || user.status !== 'active') {
      res.status(401).json({ error: 'User account inactive' });
      return;
    }

    // Rotate refresh token
    repo.revokeRefreshToken(tokenHash);
    const publicUser = toPublicUser(user);
    const newAccessToken = signAccessToken(publicUser);
    const newJti = crypto.randomUUID();
    const newRefreshToken = signRefreshToken(user.id, newJti);

    repo.saveRefreshToken({
      id: newJti,
      userId: user.id,
      tokenHash: hashToken(newRefreshToken),
      expiresAt: new Date(Date.now() + config.refreshTokenTtlDays * 86_400_000).toISOString(),
    });

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken, user: publicUser });
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

authRouter.post('/logout', (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (parsed.success) {
    repo.revokeRefreshToken(hashToken(parsed.data.refreshToken));
  }
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user ? repo.findUserById(req.user.sub) : undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: toPublicUser(user) });
});

