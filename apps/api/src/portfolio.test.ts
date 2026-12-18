import 'reflect-metadata';
import { ASSET_CLASSES, inPeriod, lastWeek, periods, type Portfolio } from '@du-har-fagel/domain';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from './app.module.js';
import { TenantDatabase } from './db/client.js';
import { holdings, tenants } from './db/schema.js';

describe.runIf(process.env.READER_DATABASE_URL)('Postgres portfolio isolation', () => {
  let app: INestApplication;
  let db: TenantDatabase;
  let url: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    db = app.get(TenantDatabase);
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    url = `${await app.getUrl()}/api/portfolios`;
  });
  afterAll(() => app.close());

  it('filters both tables in Postgres even without application-level filters', async () => {
    await db.read('anna', async tx => {
      const customers = await tx.select().from(tenants);
      expect(customers.map(t => t.id)).toEqual(['anna']);
      const other = await tx.select().from(holdings).where(eq(holdings.tenantId, 'erik'));
      expect(other).toEqual([]);
    });
    expect(await db.read('unknown', tx => tx.select().from(holdings))).toEqual([]);
  });

  it('serves distinct portfolios concurrently even when holding IDs overlap', async () => {
    async function get(id: string): Promise<Portfolio> {
      const response = await fetch(`${url}/${id}`);
      expect(response.status).toBe(200);
      return response.json() as Promise<Portfolio>;
    }
    const [anna, erik] = await Promise.all([get('anna'), get('erik')]);
    expect(new Set(anna.holdings.map(h => h.assetClass))).toEqual(new Set(ASSET_CLASSES));
    expect(anna.holdings.every(h => h.tenantId === 'anna')).toBe(true);
    expect(erik.holdings.map(h => h.tenantId)).toEqual(['erik', 'erik']);
    expect(anna.holdings.find(h => h.id === 'bank')?.name).toBe('Buffert');
    expect(erik.holdings.find(h => h.id === 'bank')?.name).toBe('Lönekonto');
    expect(anna.history[0]).not.toEqual(erik.history[0]);
    for (const { tenantId, history: recent, marketData, summary, asOfDate, previousDate, holdings } of [anna, erik]) {
      expect(recent).toHaveLength(32);
      const archive = await fetch(`${url}/${tenantId}/history`);
      expect(archive.status).toBe(200);
      const history = (await archive.json() as Portfolio['history']).concat(recent);
      if (!marketData) expect(history).toHaveLength(390);
      expect(history.length).toBeLessThanOrEqual(390);
      expect(history.every((p, i) => !i || p.date > history[i - 1].date)).toBe(true);
      const classes = new Set(holdings.map(h => h.assetClass));
      const openings = new Set(periods.map(period => inPeriod(history, period)[0]));
      expect(history.filter(p => p.byHoldingSek)).toHaveLength(openings.size);
      for (const { byHoldingSek, byClassSek } of openings) {
        expect(Object.keys(byHoldingSek!).sort()).toEqual(holdings.map(h => h.id).sort());
        for (const key of classes) {
          const items = holdings.filter(h => h.assetClass === key);
          expect(items.reduce((sum, h) => sum + byHoldingSek![h.id], 0)).toBe(byClassSek[key]);
        }
      }
      for (const { netWorthSek, byClassSek } of history) {
        expect(new Set(Object.keys(byClassSek))).toEqual(classes);
        const { loan = 0, ...assets } = byClassSek;
        const gross = Object.values(assets).reduce((sum, value) => sum + value, 0);
        expect(gross - loan).toBe(netWorthSek);
      }
      for (const key of classes) {
        const items = holdings.filter(h => h.assetClass === key);
        expect(history.at(-1)?.byClassSek[key]).toBe(items.reduce((sum, h) => sum + h.marketValueSek, 0));
        expect(history.at(-2)?.byClassSek[key]).toBe(items.reduce((sum, h) => sum + h.previousValueSek, 0));
        if (key === 'equity' || key === 'fund') {
          const total = items.reduce((sum, h) => sum + ('weekStartSek' in h.details ? h.details.weekStartSek! : 0), 0);
          expect(lastWeek(recent)[0].byClassSek[key]).toBe(total);
        }
      }
      expect(history.slice(-2)).toMatchObject([
        { date: previousDate, netWorthSek: summary.netWorthSek - summary.changeSek },
        { date: asOfDate, netWorthSek: summary.netWorthSek },
      ]);
    }
    expect((await fetch(`${url}/unknown`)).status).toBe(404);
    expect((await fetch(`${url}/unknown/history`)).status).toBe(404);
  });
});
