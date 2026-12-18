import { groupHoldings, weekCutoff, type Holding, type Position, type ReportDates, type ValuationPoint } from '@du-har-fagel/domain';

const today = '2026-12-04';
const yesterday = '2026-12-03';
const weekStart = weekCutoff(today);
export const dates = { asOfDate: today, previousDate: yesterday };
export const customers = [
  { id: 'anna', name: 'Anna Gren', goalSek: 50_000_000_000 },
  { id: 'erik', name: 'Erik Vik', goalSek: 10_000_000_000 },
];

// Anchor generated weekday observations to the daily and weekly valuations.
export function demoHistory(report: ReportDates & { id: string }, holdings: Holding[]) {
  const groups = groupHoldings(holdings);
  const points: ValuationPoint[] = [];
  const date = new Date(report.previousDate);
  let seed = report.id === 'anna' ? 23 : 71;
  while (points.length < 390) {
    const byClassSek: ValuationPoint['byClassSek'] = {};
    let netWorthSek = 0;
    const day = points.length ? date.toISOString().slice(0, 10) : report.asOfDate;
    for (const { assetClass, direction, marketValueSek, previousValueSek, items } of groups) {
      let balance = points.length === 0 ? marketValueSek : previousValueSek;
      // Keep appraisals and book balances flat, rather than simulating daily trades.
      if (points.length >= 2 && ['equity', 'fund', 'bond', 'pension', 'insurance'].includes(assetClass)) {
        seed = seed * 16807 % 2147483647;
        const factor = 0.9994 + (seed / 2147483647 - 0.5) * 0.024;
        balance = Math.round(points.at(-1)!.byClassSek[assetClass]! * factor);
      }
      if (day === weekStart && (assetClass === 'equity' || assetClass === 'fund')) {
        balance = items.reduce((sum, h) => {
          const start = 'weekStartSek' in h.details ? h.details.weekStartSek : undefined;
          return sum + (start ?? h.previousValueSek);
        }, 0);
      }
      byClassSek[assetClass] = balance;
      netWorthSek += direction === 'liability' ? -balance : balance;
    }
    points.push({ date: day, netWorthSek, byClassSek });
    if (points.length === 1) continue;
    date.setUTCDate(date.getUTCDate() - 1);
    while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() - 1);
  }
  return points.reverse();
}

// Real listed instruments, fictional positions and prices (SEK in öre).
export const positions: Position[] = [
  {
    tenantId: 'anna', id: 'bank', name: 'Buffert', assetClass: 'cash',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'book',
    details: { accountType: 'savings', interestRatePct: 2 },
    prices: { [yesterday]: 1_500_000_000, [today]: 1_480_000_000 },
  },
  {
    tenantId: 'anna', id: 'mortgage', name: 'Bolån', assetClass: 'loan',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'book',
    details: { loanType: 'mortgage', interestRatePct: 3.25 },
    prices: { [yesterday]: 12_000_000_000, [today]: 11_980_000_000 },
  },
  {
    tenantId: 'anna', id: 'policy', name: 'Kapitalförsäkring', assetClass: 'insurance',
    currency: 'SEK', liquidity: 'semi_liquid', valuationSource: 'book',
    details: { policyType: 'kapitalforsakring' },
    prices: { [yesterday]: 2_250_000_000, [today]: 2_252_500_000 },
  },
  {
    tenantId: 'anna', id: 'retirement', name: 'Tjänstepension', assetClass: 'pension',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'nav',
    details: { scheme: 'tjanstepension' },
    prices: { [yesterday]: 680_000_000 },
  },
  {
    tenantId: 'anna', id: 'bond', name: 'Myrhamn 2029', assetClass: 'bond',
    currency: 'SEK', liquidity: 'semi_liquid', valuationSource: 'market_eod',
    details: { couponPct: 3, maturityDate: '2029-05-10' },
    prices: { [yesterday]: 997_000_000, [today]: 995_500_000 },
  },
  {
    tenantId: 'anna', id: 'investor', name: 'Investor B', assetClass: 'equity',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'INVE B', exchange: 'XSTO', shares: 65_000 },
    prices: { [weekStart]: 38_200, [yesterday]: 39_400, [today]: 40_020 },
  },
  {
    tenantId: 'anna', id: 'volvo', name: 'Volvo B', assetClass: 'equity',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'VOLV B', exchange: 'XSTO', shares: 60_000 },
    prices: { [weekStart]: 32_910, [yesterday]: 32_500, [today]: 32_170 },
  },
  {
    tenantId: 'anna', id: 'atlas', name: 'Atlas Copco A', assetClass: 'equity',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'ATCO A', exchange: 'XSTO', shares: 85_000 },
    prices: { [weekStart]: 19_410, [yesterday]: 20_100, [today]: 20_500 },
  },
  {
    tenantId: 'anna', id: 'emerging', name: 'Avanza Emerging Markets', assetClass: 'fund',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'nav',
    details: { isin: 'SE0012454338', units: 135_000, feePct: 0.15 },
    prices: { [weekStart]: 17_780, [yesterday]: 17_710, [today]: 17_600 },
  },
  {
    tenantId: 'anna', id: 'technology', name: 'Swedbank Robur Technology A', assetClass: 'fund',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'nav',
    details: { isin: 'SE0000538944', units: 22_500, feePct: 1.25 },
    prices: { [weekStart]: 166_500, [yesterday]: 168_200, [today]: 169_200 },
  },
  {
    tenantId: 'anna', id: 'startup', name: 'Fjäderverk AB', assetClass: 'private_equity',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'appraisal',
    details: { ownershipPct: 2, lastRoundDate: '2026-08-14' },
    prices: { '2026-08-14': 7_920_000_000 },
  },
  {
    tenantId: 'anna', id: 'venture', name: 'Näste II', assetClass: 'pe_fund',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'nav',
    details: { vintageYear: 2022, committedSek: 2_500_000_000, calledSek: 1_500_000_000, distributedSek: 0 },
    prices: { '2026-09-30': 1_650_000_000 },
  },
  {
    tenantId: 'anna', id: 'properties', name: 'Fastighetsbestånd', assetClass: 'private_asset',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'appraisal',
    details: { category: 'real_estate' },
    prices: { '2026-06-01': 32_000_000_000 },
  },
  {
    tenantId: 'erik', id: 'bank', name: 'Lönekonto', assetClass: 'cash',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'book',
    details: { accountType: 'checking', interestRatePct: 0 },
    prices: { [yesterday]: 650_000_000, [today]: 650_000_000 },
  },
  {
    tenantId: 'erik', id: 'seb', name: 'SEB A', assetClass: 'equity',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'SEB A', exchange: 'XSTO', shares: 200_000 },
    prices: { [weekStart]: 22_450, [yesterday]: 22_100, [today]: 21_370 },
  },
];
