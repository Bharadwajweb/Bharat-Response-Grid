import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import type { PublicUser, UserRecord } from '../types.js';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export interface AccessTokenClaims {
  sub: string;
  email: string;
  role: UserRecord['role'];
  commandLevel: UserRecord['commandLevel'];
  stateAssigned?: string;
  districtAssigned?: string;
  type: 'access';
}

export interface RefreshTokenClaims {
  sub: string;
  jti: string;
  type: 'refresh';
}

export function signAccessToken(user: PublicUser): string {
  const payload: AccessTokenClaims = {
    sub: user.id,
    email: user.email,
    role: user.role,
    commandLevel: user.commandLevel,
    stateAssigned: user.stateAssigned,
    districtAssigned: user.districtAssigned,
    type: 'access',
  };
  return jwt.sign(payload, config.jwtAccessSecret, {
    expiresIn: config.accessTokenTtl as jwt.SignOptions['expiresIn'],
    issuer: 'brg-gateway-api',
  });
}

export function signRefreshToken(userId: string, tokenId: string): string {
  const payload: RefreshTokenClaims = {
    sub: userId,
    jti: tokenId,
    type: 'refresh',
  };
  return jwt.sign(payload, config.jwtRefreshSecret, {
    expiresIn: `${config.refreshTokenTtlDays}d`,
    issuer: 'brg-gateway-api',
  });
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  const decoded = jwt.verify(token, config.jwtAccessSecret, {
    issuer: 'brg-gateway-api',
  }) as AccessTokenClaims;
  if (decoded.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshTokenClaims {
  const decoded = jwt.verify(token, config.jwtRefreshSecret, {
    issuer: 'brg-gateway-api',
  }) as RefreshTokenClaims;
  if (decoded.type !== 'refresh') {
    throw new Error('Invalid refresh token type');
  }
  return decoded;
}

