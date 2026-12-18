import type { AssetClass, Currency, Holding, HoldingDetailsByClass } from './holding.js';

// ISO business date -> official unit price, NAV per unit, or total balance/appraisal.
type Series = Record<string, number>;
export type FxRates = Partial<Record<Exclude<Currency, 'SEK'>, Series>>;
export interface ReportDates {
  asOfDate: string;
  previousDate: string;
}

type Computed = 'direction' | 'marketValue' | 'marketValueSek' | 'previousValueSek' | 'valuationDate';
export type Position = {
  [C in AssetClass]: Omit<Holding<C>, Computed | 'details'> & {
    details: Omit<HoldingDetailsByClass[C], 'unitPrice' | 'nav' | 'weekStartSek'>;
    prices: Series;
  };
}[AssetClass];

function latest(series: Series | undefined, cutoff: string) {
  const date = series && Object.keys(series).sort().findLast(day => day <= cutoff);
  if (!date) throw new Error(`No valuation on or before ${cutoff}`);
  return { date, value: series[date] };
}

function amount(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid monetary amount');
  return value;
}

// Four decimals for quantities and FX. Round half up once, using integer arithmetic.
function multiply(minorUnits: number, factor: number) {
  const scaled = amount(Math.round(factor * 10_000));
  const product = BigInt(amount(minorUnits)) * BigInt(scaled);
  return amount(Number((product + 5_000n) / 10_000n));
}

export function valuePosition(position: Position, dates: ReportDates, fx: FxRates, weekStart?: string): Holding {
  const { prices, ...base } = position;
  let quantity = 1;
  if (base.assetClass === 'equity') quantity = base.details.shares;
  if (base.assetClass === 'fund') quantity = base.details.units;

  function mark(day: string) {
    const { date, value } = latest(prices, day);
    const rate = base.currency === 'SEK' ? 1 : latest(fx[base.currency], day).value;
    if (rate < 0.0001) throw new Error('Invalid FX rate');
    const marketValue = multiply(value, quantity);
    const marketValueSek = multiply(marketValue, rate);
    return { valuationDate: date, marketValue, marketValueSek, price: value };
  }

  const { price, ...current } = mark(dates.asOfDate);
  const values = { ...current, previousValueSek: mark(dates.previousDate).marketValueSek };
  const weekly = weekStart && (base.assetClass === 'equity' || base.assetClass === 'fund')
    ? { weekStartSek: mark(weekStart).marketValueSek } : {};
  switch (base.assetClass) {
    case 'equity':
      return { ...base, ...values, direction: 'asset', details: { ...base.details, ...weekly, unitPrice: price } };
    case 'fund':
      return { ...base, ...values, direction: 'asset', details: { ...base.details, ...weekly, nav: price } };
    case 'loan':
      return { ...base, ...values, direction: 'liability' };
    default:
      return { ...base, ...values, direction: 'asset' };
  }
}
