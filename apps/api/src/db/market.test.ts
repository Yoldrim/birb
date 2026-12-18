import { afterEach, expect, it, vi } from 'vitest';
import { positions } from './fixtures.js';
import { loadPrices, marketHistory, mergeCloses, reprice } from './market.js';

afterEach(() => vi.unstubAllGlobals());

it('carries a delayed fund NAV and the latest book balance through the stock trading calendar', () => {
  const days = Array.from({ length: 32 }, (_, i) => new Date(Date.UTC(2027, 0, i + 1)).toISOString().slice(0, 10));
  const own = positions.filter(p => p.tenantId === 'anna' && ['bank', 'emerging', 'investor'].includes(p.id));
  const market = reprice(own, {
    '5247': Object.fromEntries(days.map(day => [day, 30000])),
    '944976': { '2027-01-01': 15000, '2027-01-31': 15500 },
  });
  const last = marketHistory(market.positions, market.days).at(-1)!;
  expect(last.byClassSek).toEqual({ cash: 1_480_000_000, fund: 135_000 * 15500, equity: 65_000 * 30000 });
});

it('merges corrections by Stockholm business date and excludes today even across DST', () => {
  const previous = { '2026-03-26': 950, '2026-03-27': 980 };
  const merged = mergeCloses(previous, [
    [Date.parse('2026-03-26T23:00Z'), 10.25],
    [Date.parse('2026-03-29T22:00Z'), 10.5],
    [Date.parse('2026-03-30T22:00Z'), 11],
  ], '2026-03-31');
  expect(merged).toEqual({ '2026-03-26': 950, '2026-03-27': 1025, '2026-03-30': 1050 });
  expect(() => mergeCloses(previous, [[0, -1]], '2026-03-31')).toThrow('Invalid quote');
});

it('bootstraps once per instrument, reuses prices on push and fails closed on refresh errors', async () => {
  const time = Date.parse('2025-01-01T23:00Z');
  const request = vi.fn(async (url: string) => url.includes('fund-guide')
    ? Response.json({ id: url.split('/').at(-2), dataSerie: [{ x: time, y: 150 }] })
    : Response.json({ metadata: { resolution: { chartResolution: 'day' } }, ohlc: [{ timestamp: time, close: 300 }] }));
  vi.stubGlobal('fetch', request);
  request.mockResolvedValueOnce(new Response(null, { status: 404 }));
  const prices = await loadPrices('checkpoint', true);
  expect(request).toHaveBeenCalledTimes(7);
  expect(prices['363']).toEqual({ '2025-01-02': 15000 });
  expect(prices['5247']).toEqual({ '2025-01-02': 30000 });
  request.mockResolvedValueOnce(Response.json(prices));
  expect(await loadPrices('checkpoint', false)).toEqual(prices);
  expect(request).toHaveBeenCalledTimes(8);
  request.mockResolvedValueOnce(Response.json(prices)).mockResolvedValueOnce(new Response(null, { status: 429 }));
  await expect(loadPrices('checkpoint', true)).rejects.toThrow('429');
});
