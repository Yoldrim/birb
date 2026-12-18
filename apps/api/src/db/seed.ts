import { valuePosition, weekCutoff } from '@du-har-fagel/domain';
import { mkdir, writeFile } from 'node:fs/promises';
import { inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { customers, dates as demoDates, positions as fixtures } from './fixtures.js';
import { loadPrices, marketHistory, reprice } from './market.js';
import { holdings, tenants } from './schema.js';

const db = drizzle(process.env.DATABASE_URL ?? 'postgresql://fagel:fagel@localhost:5439/fagel');

try {
  const checkpoint = process.env.MARKET_CHECKPOINT;
  const prices = checkpoint && await loadPrices(checkpoint, process.env.REFRESH_MARKET === 'true');
  const { dates, positions, days } = prices ? reprice(fixtures, prices) : { dates: demoDates, positions: fixtures, days: null };
  const cutoff = weekCutoff(dates.asOfDate);
  const weekStart = days?.findLast(day => day <= cutoff) ?? cutoff;
  await db.transaction(async tx => {
    // Only for the disposable demo database in Compose and CI.
    await tx.execute(sql`
      do $$ begin
        if not exists (select from pg_roles where rolname = 'fagel_reader') then
          create role fagel_reader login password 'demo';
        end if;
      end $$;
      grant select on tenants, holdings to fagel_reader;
    `);
    for (const customer of customers) {
      const own = positions.filter(p => p.tenantId === customer.id);
      const report = { ...customer, ...dates, marketHistory: days && marketHistory(own, days) };
      await tx.insert(tenants).values(report).onConflictDoUpdate({ target: tenants.id, set: report });
    }
    await tx.delete(holdings).where(inArray(holdings.tenantId, customers.map(c => c.id)));
    await tx.insert(holdings).values(positions.map(p => valuePosition(p, dates, {}, weekStart)));
  });
  if (prices) {
    const output = new URL('../../../web/dist/browser/data/', import.meta.url);
    await mkdir(output, { recursive: true });
    await writeFile(new URL('market.json', output), JSON.stringify(prices));
  }
} finally {
  await db.$client.end();
}
