import crypto from 'node:crypto';

const isProduction = process.env.NODE_ENV === 'production';

function resolveSecret(envKey: string): string {
  const val = process.env[envKey];
  if (val && val.length >= 32) return val;
  if (isProduction) {
    throw new Error(`Security configuration error: ${envKey} must be set (>= 32 chars) in production.`);
  }
  // Ephemeral random secret per dev/test process — never hardcoded
  return crypto.randomBytes(32).toString('hex');
}

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  jwtAccessSecret: resolveSecret('JWT_ACCESS_SECRET'),
  jwtRefreshSecret: resolveSecret('JWT_REFRESH_SECRET'),
  accessTokenTtl: process.env.JWT_ACCESS_TTL || '15m',
  refreshTokenTtlDays: Number(process.env.JWT_REFRESH_DAYS || 7),
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  intelligenceApiUrl: process.env.INTELLIGENCE_API_URL || 'http://localhost:8000',
  seedDevUsers: !isProduction && process.env.SEED_DEV_USERS !== 'false',
  devSeedPassword: process.env.DEV_BOOTSTRAP_PASSWORD || 'BrgCommand#2026!',
};

