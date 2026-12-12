import '../env';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { boolean, customType, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const database = drizzle(pool);

const geometry = customType<{ data: string }>({ dataType: () => 'geometry(Point,4326)' });
export const memberships = pgTable('brg_memberships', {
  userId: text('user_id').primaryKey(),
  role: text('role').notNull(),
  state: text('state'),
  district: text('district'),
  active: boolean('active').notNull(),
});
export const incidents = pgTable('brg_incidents', {
  id: text('id').primaryKey(),
  state: text('state').notNull(),
  district: text('district').notNull(),
  location: geometry('location').notNull(),
  data: jsonb('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});
export const auditLog = pgTable('brg_audit_log', {
  id: uuid('id').primaryKey(),
  actorUserId: text('actor_user_id').notNull(),
  action: text('action').notNull(),
  resourceId: text('resource_id').notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  details: jsonb('details').notNull(),
});
