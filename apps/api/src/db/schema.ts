import { ASSET_CLASSES, type Holding, type ValuationPoint } from '@du-har-fagel/domain';
import { sql } from 'drizzle-orm';
import { bigint, check, date, jsonb, pgEnum, pgPolicy, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

const tenant = sql`current_setting('app.tenant_id', true)`;
const amount = (column: string) => bigint(column, { mode: 'number' }).notNull();
export const assetClass = pgEnum('asset_class', ASSET_CLASSES);

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  goalSek: amount('goal_sek'),
  asOfDate: date('as_of_date').notNull(),
  previousDate: date('previous_date').notNull(),
  marketHistory: jsonb('market_history').$type<ValuationPoint[]>(),
}, t => [
  check('valid_report', sql`${t.goalSek} > 0 and ${t.previousDate} < ${t.asOfDate}`),
  pgPolicy('own_tenant', { for: 'select', using: sql`${t.id} = ${tenant}` }),
]).enableRLS();

export const holdings = pgTable('holdings', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  id: text('id').notNull(),
  name: text('name').notNull(),
  institution: text('institution'),
  assetClass: assetClass('asset_class').notNull(),
  direction: text('direction', { enum: ['asset', 'liability'] }).notNull(),
  currency: text('currency').$type<Holding['currency']>().notNull(),
  liquidity: text('liquidity').$type<Holding['liquidity']>().notNull(),
  marketValue: amount('market_value'),
  marketValueSek: amount('market_value_sek'),
  previousValueSek: amount('previous_value_sek'),
  valuationDate: date('valuation_date').notNull(),
  valuationSource: text('valuation_source').$type<Holding['valuationSource']>().notNull(),
  details: jsonb('details').$type<Holding['details']>().notNull(),
}, t => [
  primaryKey({ columns: [t.tenantId, t.id] }),
  check('unsigned_amounts', sql`least(${t.marketValue}, ${t.marketValueSek}, ${t.previousValueSek}) >= 0`),
  check('loan_direction', sql`${t.direction} = case when ${t.assetClass} = 'loan' then 'liability' else 'asset' end`),
  pgPolicy('own_holdings', { for: 'select', using: sql`${t.tenantId} = ${tenant}` }),
]).enableRLS();
