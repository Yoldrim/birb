import { valuePosition } from '@du-har-fagel/domain';
import { inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { customers, dates, fx, positions } from './fixtures.js';
import { holdings, tenants } from './schema.js';

const db = drizzle(process.env.DATABASE_URL ?? 'postgresql://fagel:fagel@localhost:5439/fagel');

try {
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
      const report = { ...customer, ...dates };
      await tx.insert(tenants).values(report).onConflictDoUpdate({ target: tenants.id, set: report });
    }
    await tx.delete(holdings).where(inArray(holdings.tenantId, customers.map(c => c.id)));
    await tx.insert(holdings).values(positions.map(p => valuePosition(p, dates, fx)));
  });
} finally {
  await db.$client.end();
}
