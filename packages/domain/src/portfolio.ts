import type { AssetClass, Holding } from './holding.js';
import type { ReportDates } from './valuation.js';

export function contributionSek(h: Pick<Holding, 'direction' | 'marketValueSek' | 'previousValueSek'>) {
  const change = h.marketValueSek - h.previousValueSek;
  return h.direction === 'liability' ? -change : change;
}

export function groupHoldings(holdings: readonly Holding[]) {
  const groups = new Map<AssetClass, Holding[]>();
  for (const h of holdings) {
    if (h.tenantId !== holdings[0].tenantId) throw new Error('Mixed tenants');
    if (!groups.has(h.assetClass)) groups.set(h.assetClass, []);
    groups.get(h.assetClass)!.push(h);
  }
  return Array.from(groups, ([assetClass, items]) => ({
    assetClass, items, direction: items[0].direction,
    marketValueSek: items.reduce((sum, h) => sum + h.marketValueSek, 0),
    previousValueSek: items.reduce((sum, h) => sum + h.previousValueSek, 0),
  })).sort((a, b) => b.marketValueSek - a.marketValueSek);
}

export function relativeChange(current: number, previous: number) {
  return previous > 0 ? (current - previous) / previous : null;
}

export function summarize(holdings: readonly Holding[], goalSek: number) {
  if (!Number.isSafeInteger(goalSek) || goalSek <= 0) throw new Error('Invalid goal');
  let assetsSek = 0;
  let liabilitiesSek = 0;
  let changeSek = 0;
  for (const h of holdings) {
    if (h.tenantId !== holdings[0].tenantId) throw new Error('Mixed tenants');
    if (h.direction === 'liability') liabilitiesSek += h.marketValueSek;
    else assetsSek += h.marketValueSek;
    changeSek += contributionSek(h);
  }
  const netWorthSek = assetsSek - liabilitiesSek;
  return {
    assetsSek, liabilitiesSek, netWorthSek, goalSek, changeSek,
    goalProgress: Math.min(1, Math.max(0, netWorthSek / goalSek)),
  };
}

export interface ValuationPoint {
  date: string;
  netWorthSek: number;
  byClassSek: Partial<Record<AssetClass, number>>;
}

export interface Portfolio extends ReportDates {
  tenantId: string;
  name: string;
  marketData: boolean;
  holdings: Holding[];
  history: ValuationPoint[];
  summary: ReturnType<typeof summarize>;
}
