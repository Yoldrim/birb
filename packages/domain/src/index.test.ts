import { describe, expect, it } from 'vitest';
import { calendarDays, contributionSek, groupHoldings, relativeChange, summarize, valuePosition, weeklyInsights, type Position } from './index.js';

const dates = { previousDate: '2026-09-30', asOfDate: '2026-10-01' };
const stock = {
  id: '1', tenantId: 'a', name: 'Starling', assetClass: 'equity',
  currency: 'USD', liquidity: 'liquid', valuationSource: 'market_eod',
  details: { ticker: 'STAR', exchange: 'XNAS', shares: 2, averageCost: 80 },
  prices: { '2026-09-30': 100, '2026-10-02': 900, '2026-09-29': 50 },
} satisfies Position;
const fx = { USD: { '2026-09-30': 10, '2026-10-01': 11 } };

describe('chart calendar', () => {
  const friday = { date: '2026-03-27', netWorthSek: 100, byClassSek: { equity: 70 } };
  const monday = { date: '2026-03-30', netWorthSek: 105, byClassSek: { equity: 75 } };

  it('carries the previous valuation across the DST weekend without changing the trading history', () => {
    const history = [friday, monday];
    expect(calendarDays(history, '2026-03-31')).toEqual([
      { date: friday.date, valuation: friday }, { date: '2026-03-28', valuation: friday },
      { date: '2026-03-29', valuation: friday }, { date: monday.date, valuation: monday },
    ]);
    expect(history).toHaveLength(2);
  });

  it('shows the ongoing weekend before Monday closes, but never projects future or unreported weekdays', () => {
    expect(calendarDays([friday], '2026-03-28').at(-1)?.date).toBe('2026-03-28');
    expect(calendarDays([friday], '2026-03-30').at(-1)?.date).toBe('2026-03-29');
  });
});

describe('weekly insights', () => {
  const history = ['2026-09-22', '2026-09-23', '2026-09-30', '2026-10-01'].map((date, i) =>
    ({ date, netWorthSek: [100, 900, 920, 915][i], byClassSek: {} }));
  const share = (name: string, start: number, end: number) => valuePosition({
    ...stock, name, currency: 'SEK', prices: { '2026-09-23': start, '2026-10-01': end },
  }, dates, {}, '2026-09-23');

  it('distinguishes gains in kronor from percentage winners and losers', () => {
    const holdings = [share('A', 1000, 1100), share('B', 100, 120), share('C', 200, 190)];
    expect(weeklyInsights({ holdings, history }).map(c => c.name)).toEqual(['A', 'B', 'C']);
  });

  it('avoids duplicate winners and uses the last close before a holiday as the baseline', () => {
    expect(weeklyInsights({ history, holdings: [share('A', 100, 110)] })).toMatchObject([
      { kind: 'gain', name: 'A' }, { kind: 'day', name: '2026-09-30' }, { kind: 'week', previous: 900 },
    ]);
  });
});

describe('EOD valuation', () => {
  it('carries the last available close forward but converts each day at its own FX rate', () => {
    expect(valuePosition(stock, dates, fx)).toMatchObject({
      valuationDate: '2026-09-30', details: { unitPrice: 100 },
      marketValue: 200, marketValueSek: 2_200, previousValueSek: 2_000,
    });
  });

  it('rejects missing prices or FX instead of treating them as zero', () => {
    expect(() => valuePosition(stock, dates, {})).toThrow('No valuation');
    const prices = { '2026-10-01': 100 };
    expect(() => valuePosition({ ...stock, prices }, dates, fx)).toThrow('2026-09-30');
  });

  it('rejects negative amounts', () => {
    const prices = { '2026-09-30': -100 };
    expect(() => valuePosition({ ...stock, prices }, dates, fx)).toThrow('Invalid monetary amount');
  });

  it('rounds 50 cents at 10.03 SEK/USD up from 501.5 to 502 öre', () => {
    const prices = { '2026-09-30': 25 };
    const rates = { USD: { '2026-09-30': 10.03 } };
    expect(valuePosition({ ...stock, prices }, dates, rates).marketValueSek).toBe(502);
  });
});

describe('portfolio summary', () => {
  const equity = valuePosition(stock, dates, fx);
  const loan = valuePosition({
    id: '2', tenantId: 'a', name: 'Loan', assetClass: 'loan',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'book',
    details: { loanType: 'other', interestRatePct: 3 },
    prices: { '2026-09-30': 800, '2026-10-01': 700 },
  }, dates, {});

  it('subtracts unsigned debts and counts a smaller debt as an increase in net worth', () => {
    expect(summarize([equity, loan], 3_000)).toEqual({
      assetsSek: 2_200, liabilitiesSek: 700, netWorthSek: 1_500,
      changeSek: 300, goalSek: 3_000, goalProgress: 0.5,
    });
  });

  it('bounds progress without hiding negative net worth', () => {
    expect(summarize([loan], 100)).toMatchObject({ goalProgress: 0, netWorthSek: -700 });
    expect(summarize([equity], 100).goalProgress).toBe(1);
    expect(() => summarize([], 0)).toThrow('Invalid goal');
  });

  it('distinguishes debt movement from its contribution to net worth', () => {
    expect(contributionSek(loan)).toBe(100);
    expect(contributionSek({ ...loan, marketValueSek: 950 })).toBe(-150);
    expect(contributionSek(loan) + contributionSek(equity)).toBe(summarize([loan, equity], 100).changeSek);
  });

  it('only reports percentage changes with a positive baseline', () => {
    expect(relativeChange(700, 800)).toBe(-0.125);
    expect(relativeChange(700, 0)).toBeNull();
    expect(relativeChange(700, -800)).toBeNull();
  });

  it('uses class balances for changes, not the average of holding percentages', () => {
    const second = { ...equity, id: '3', previousValueSek: 8_000, marketValueSek: 7_600 };
    const [stocks, debts] = groupHoldings([loan, equity, second]);
    expect(stocks.items).toEqual([equity, second]);
    expect(relativeChange(stocks.marketValueSek, stocks.previousValueSek)).toBe(-0.02);
    expect(contributionSek(debts)).toBe(100);
  });

  it('rejects a portfolio containing multiple customers', () => {
    expect(() => summarize([equity, { ...loan, tenantId: 'b' }], 100)).toThrow('Mixed tenants');
    expect(() => groupHoldings([equity, { ...loan, tenantId: 'b' }])).toThrow('Mixed tenants');
  });
});
