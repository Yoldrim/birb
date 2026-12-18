import { groupHoldings, inPeriod, periods, type Holding, type ValuationPoint } from '@du-har-fagel/domain';

export function historyPoint(date: string, marks: Holding[]) {
  const byClassSek: ValuationPoint['byClassSek'] = {};
  const byHoldingSek = Object.fromEntries(marks.map(h => [h.id, h.marketValueSek]));
  let netWorthSek = 0;
  for (const group of groupHoldings(marks)) {
    byClassSek[group.assetClass] = group.marketValueSek;
    netWorthSek += group.direction === 'asset' ? group.marketValueSek : -group.marketValueSek;
  }
  return { date, netWorthSek, byClassSek, byHoldingSek };
}

// Only the chart's opening dates need individual balances.
export function compactHistory(points: ValuationPoint[]) {
  const openings = new Set(periods.map(period => inPeriod(points, period)[0]));
  for (const point of points) if (!openings.has(point)) delete point.byHoldingSek;
  return points;
}
