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

export function weekCutoff(day: string) {
  return new Date(Date.parse(day) - 7 * 86_400_000).toISOString().slice(0, 10);
}

export function lastWeek(history: ValuationPoint[]) {
  const cutoff = weekCutoff(history.at(-1)!.date);
  return history.slice(Math.max(0, history.findLastIndex(p => p.date <= cutoff)));
}

export const periods = ['1D', '1V', '1M', '3M', '1Å', 'Alla'] as const;
export type Period = typeof periods[number];

export function inPeriod(history: ValuationPoint[], period: Period) {
  if (period === '1D') return history.slice(-2);
  if (period === '1V') return lastWeek(history);
  if (period === 'Alla') return history;
  const cutoff = new Date(history.at(-1)!.date);
  const day = cutoff.getUTCDate();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - { '1M': 1, '3M': 3, '1Å': 12 }[period]);
  if (cutoff.getUTCDate() !== day) cutoff.setUTCDate(0);
  const start = cutoff.toISOString().slice(0, 10);
  return history.slice(Math.max(0, history.findLastIndex(p => p.date <= start)));
}

// Expand only for display: period returns still compare actual closes.
export function calendarDays(history: readonly ValuationPoint[], today: string) {
  const days: { date: string; valuation: ValuationPoint }[] = [];
  for (const [i, valuation] of history.entries()) {
    days.push({ date: valuation.date, valuation });
    const next = history[i + 1]?.date;
    const cursor = new Date(valuation.date);
    while (true) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      const date = cursor.toISOString().slice(0, 10);
      if (next && date >= next) break;
      // Before the next close arrives, extend through the weekend only.
      if (!next && (date > today || ![0, 6].includes(cursor.getUTCDay()))) break;
      days.push({ date, valuation });
    }
  }
  return days;
}

interface Insight {
  kind: 'gain' | 'best' | 'loss' | 'day' | 'week';
  name: string;
  current: number;
  previous: number;
}

export function weeklyInsights({ holdings, history }: Pick<Portfolio, 'holdings' | 'history'>) {
  const movers = holdings.flatMap(h => {
    if (h.assetClass !== 'equity' && h.assetClass !== 'fund') return [];
    const previous = h.details.weekStartSek;
    const current = h.marketValueSek;
    return previous ? [{ name: h.name, previous, current, change: current - previous }] : [];
  });
  const gain = movers.toSorted((a, b) => b.change - a.change)[0];
  const ranked = movers.sort((a, b) => b.change / b.previous - a.change / a.previous);
  const best = ranked[0], loss = ranked.at(-1);
  const cards: Insight[] = [];
  if (gain?.change > 0) cards.push({ kind: 'gain', ...gain });
  if (best?.change > 0 && best !== gain) cards.push({ kind: 'best', ...best });
  if (loss && loss.change < 0) cards.push({ kind: 'loss', ...loss });

  // Fill spare slots with portfolio metrics rather than repeating a winner.
  const week = lastWeek(history);
  const days = week.slice(1).map((p, i) => ({ name: p.date, current: p.netWorthSek, previous: week[i].netWorthSek }));
  const largest = days.sort((a, b) => Math.abs(b.current - b.previous) - Math.abs(a.current - a.previous))[0];
  if (largest && largest.current !== largest.previous) cards.push({ kind: 'day', ...largest });
  cards.push({ kind: 'week', name: '', current: week.at(-1)!.netWorthSek, previous: week[0].netWorthSek });
  return cards.slice(0, 3);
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
  byHoldingSek?: Record<string, number>;
}

export interface Portfolio extends ReportDates {
  tenantId: string;
  name: string;
  marketData: boolean;
  holdings: Holding[];
  history: ValuationPoint[];
  summary: ReturnType<typeof summarize>;
}
