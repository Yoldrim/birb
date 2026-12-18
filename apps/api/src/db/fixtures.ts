import { groupHoldings, type FxRates, type Holding, type Position, type ReportDates, type ValuationPoint } from '@du-har-fagel/domain';

const today = '2026-12-04';
const yesterday = '2026-12-03';
export const dates = { asOfDate: today, previousDate: yesterday };
export const customers = [
  { id: 'anna', name: 'Anna Gren', goalSek: 500_000_000 },
  { id: 'erik', name: 'Erik Vik', goalSek: 100_000_000 },
];

// Build older weekday observations backwards from the two known closes.
export function demoHistory(report: ReportDates & { id: string }, holdings: Holding[]) {
  const groups = groupHoldings(holdings);
  const points: ValuationPoint[] = [];
  const date = new Date(report.previousDate);
  let seed = report.id === 'anna' ? 23 : 71;
  while (points.length < 390) {
    const byClassSek: ValuationPoint['byClassSek'] = {};
    let netWorthSek = 0;
    for (const { assetClass, direction, marketValueSek, previousValueSek } of groups) {
      let balance = points.length === 0 ? marketValueSek : previousValueSek;
      // Keep appraisals and book balances flat, rather than simulating daily trades.
      if (points.length >= 2 && ['equity', 'fund', 'bond', 'pension', 'insurance'].includes(assetClass)) {
        seed = seed * 16807 % 2147483647;
        const factor = 0.9994 + (seed / 2147483647 - 0.5) * 0.024;
        balance = Math.round(points.at(-1)!.byClassSek[assetClass]! * factor);
      }
      byClassSek[assetClass] = balance;
      netWorthSek += direction === 'liability' ? -balance : balance;
    }
    points.push({ date: points.length ? date.toISOString().slice(0, 10) : report.asOfDate, netWorthSek, byClassSek });
    if (points.length === 1) continue;
    date.setUTCDate(date.getUTCDate() - 1);
    while ([0, 6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate() - 1);
  }
  return points.reverse();
}

// Synthetic SEK per unit of foreign currency. No live market data required.
export const fx: FxRates = {
  USD: { [yesterday]: 10.15, [today]: 10.2 },
  EUR: { [yesterday]: 11.05, [today]: 11.1 },
};

export const positions: Position[] = [
  {
    tenantId: 'anna', id: 'bank', name: 'Buffert', assetClass: 'cash',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'book',
    details: { accountType: 'savings', interestRatePct: 2 },
    prices: { [yesterday]: 15_000_000, [today]: 14_800_000 },
  },
  {
    tenantId: 'anna', id: 'mortgage', name: 'Bolån', assetClass: 'loan',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'book',
    details: { loanType: 'mortgage', interestRatePct: 3.25 },
    prices: { [yesterday]: 120_000_000, [today]: 119_800_000 },
  },
  {
    tenantId: 'anna', id: 'policy', name: 'Kapitalförsäkring', assetClass: 'insurance',
    currency: 'SEK', liquidity: 'semi_liquid', valuationSource: 'book',
    details: { policyType: 'kapitalforsakring' },
    prices: { [yesterday]: 22_500_000, [today]: 22_525_000 },
  },
  {
    tenantId: 'anna', id: 'retirement', name: 'Tjänstepension', assetClass: 'pension',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'nav',
    details: { scheme: 'tjanstepension', unlockAge: 65 },
    prices: { [yesterday]: 68_000_000 },
  },
  {
    tenantId: 'anna', id: 'bond', name: 'Myrhamn 2029', assetClass: 'bond',
    currency: 'SEK', liquidity: 'semi_liquid', valuationSource: 'market_eod',
    details: { couponPct: 3, maturityDate: '2029-05-10' },
    prices: { [yesterday]: 9_970_000, [today]: 9_955_000 },
  },
  {
    tenantId: 'anna', id: 'stock', name: 'Cloud Finch', assetClass: 'equity',
    currency: 'USD', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'CFNX', exchange: 'XNAS', shares: 200 },
    prices: { [yesterday]: 12_500, [today]: 12_750 },
  },
  {
    tenantId: 'anna', id: 'timber', name: 'Norrvik Skog', assetClass: 'equity',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'NVSK', exchange: 'XSTO', shares: 800 },
    prices: { [yesterday]: 24_500, [today]: 24_125 },
  },
  {
    tenantId: 'anna', id: 'solar', name: 'Solbris Energi', assetClass: 'equity',
    currency: 'EUR', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'SLBR', exchange: 'XHEL', shares: 400 },
    prices: { [yesterday]: 3_900, [today]: 3_925 },
  },
  {
    tenantId: 'anna', id: 'nordic', name: 'Skärgård Norden', assetClass: 'fund',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'nav',
    details: { units: 1_200, feePct: 0.35 },
    prices: { [yesterday]: 19_800, [today]: 19_750 },
  },
  {
    tenantId: 'anna', id: 'index', name: 'Svala Global', assetClass: 'fund',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'nav',
    details: { units: 1_500, feePct: 0.2 },
    prices: { [yesterday]: 25_345, [today]: 25_425 },
  },
  {
    tenantId: 'anna', id: 'startup', name: 'Fjäderverk AB', assetClass: 'private_equity',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'appraisal',
    details: { ownershipPct: 2, lastRoundDate: '2026-08-14' },
    prices: { '2026-08-14': 18_000_000 },
  },
  {
    tenantId: 'anna', id: 'venture', name: 'Näste II', assetClass: 'pe_fund',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'nav',
    details: { vintageYear: 2022, committedSek: 25_000_000, calledSek: 15_000_000, distributedSek: 0 },
    prices: { '2026-09-30': 16_500_000 },
  },
  {
    tenantId: 'anna', id: 'home', name: 'Bostad', assetClass: 'private_asset',
    currency: 'SEK', liquidity: 'illiquid', valuationSource: 'appraisal',
    details: { category: 'real_estate' },
    prices: { '2026-06-01': 320_000_000 },
  },
  {
    tenantId: 'erik', id: 'bank', name: 'Lönekonto', assetClass: 'cash',
    currency: 'SEK', liquidity: 'liquid', valuationSource: 'book',
    details: { accountType: 'checking', interestRatePct: 0 },
    prices: { [yesterday]: 6_500_000, [today]: 6_500_000 },
  },
  {
    tenantId: 'erik', id: 'stock', name: 'Gull Marine', assetClass: 'equity',
    currency: 'EUR', liquidity: 'liquid', valuationSource: 'market_eod',
    details: { ticker: 'GLMR', exchange: 'XHEL', shares: 1_000 },
    prices: { [yesterday]: 4_000, [today]: 3_850 },
  },
];
