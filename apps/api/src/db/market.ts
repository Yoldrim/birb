import { groupHoldings, valuePosition, type Position, type ValuationPoint } from '@du-har-fagel/domain';

// Public instrument IDs only. Never send portfolio data to the price provider.
const funds = { SE0012454338: '944976', SE0000538944: '363' };
const books: Record<string, string> = { 'INVE B': '5247', 'VOLV B': '5269', 'ATCO A': '5234', 'SEB A': '5255', ...funds };
type Prices = Record<string, Position['prices']>;
type StockChart = { metadata: { resolution: { chartResolution: string } }; ohlc: { timestamp: number; close: number }[] };
type FundChart = { id: number | string; dataSerie: { x: number; y: number }[] };
const stockholm = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' });
const request = (url: string) => fetch(url, { signal: AbortSignal.timeout(10_000) });

// Chart timestamps are Stockholm midnight. Today's candle may still be trading.
export function mergeCloses(previous: Position['prices'], rows: [number, number][], today: string) {
  const prices = { ...previous };
  let added = false;
  for (const [time, close] of rows) {
    if (!Number.isSafeInteger(time) || !Number.isFinite(close) || close < 0.01) throw Error('Invalid quote');
    const date = stockholm.format(time);
    if (date < today) {
      prices[date] = Math.round(close * 100);
      added = true;
    }
  }
  if (!added) throw Error('Missing completed prices');
  return Object.fromEntries(Object.keys(prices).sort().slice(-390).map(day => [day, prices[day]]));
}

export async function loadPrices(checkpoint: string, refresh: boolean): Promise<Prices> {
  const response = await request(checkpoint);
  if (!response.ok && response.status !== 404) throw Error(`Checkpoint: ${response.status}`);
  const previous = response.ok ? await response.json() as Prices : {};
  const today = stockholm.format(new Date());
  const result: Prices = {};
  for (const [symbol, id] of Object.entries(books)) {
    const saved = previous[id] ?? {};
    const dates = Object.keys(saved).sort();
    if (dates.some(d => !/^\d{4}-\d\d-\d\d$/.test(d) || d >= today || !Number.isSafeInteger(saved[d]) || saved[d] <= 0)) {
      throw Error(`Invalid checkpoint for ${symbol}`);
    }
    if (!refresh && dates.length) {
      result[id] = saved;
      continue;
    }
    const period = dates.length && Date.now() - Date.parse(dates.at(-1)!) < 21 * 86400000 ? 'one_month' : 'one_year';
    const fund = Object.hasOwn(funds, symbol);
    const path = fund ? `fund-guide/chart/${id}/${period}?raw=true`
      : `price-chart/stock/${id}?timePeriod=${period}&resolution=day`;
    const res = await request(`https://www.avanza.se/_api/${path}`);
    if (!res.ok) throw Error(`Avanza ${symbol}: ${res.status}`);
    if (fund) {
      const chart = await res.json() as FundChart;
      if (String(chart.id) !== id) throw Error(`Unexpected fund: ${symbol}`);
      result[id] = mergeCloses(saved, chart.dataSerie.map(p => [p.x, p.y]), today);
    } else {
      const chart = await res.json() as StockChart;
      if (chart.metadata.resolution.chartResolution !== 'day') throw Error(`Expected daily prices for ${symbol}`);
      result[id] = mergeCloses(saved, chart.ohlc.map(p => [p.timestamp, p.close]), today);
    }
  }
  return result;
}

export function reprice(positions: Position[], prices: Prices) {
  const valued = positions.map(p => {
    const symbol = p.assetClass === 'equity' ? p.details.ticker : p.assetClass === 'fund' ? p.details.isin : null;
    if (symbol === null) return p;
    if (!symbol || p.currency !== 'SEK' || !prices[books[symbol]]) throw Error(`Missing SEK prices for ${p.name}`);
    return { ...p, prices: prices[books[symbol]] };
  });
  const stocks = valued.filter(p => p.assetClass === 'equity');
  const start = Object.values(prices).map(series => Object.keys(series).sort()[0]).sort().at(-1)!;
  const days = Object.keys(stocks[0].prices).sort().filter(d => d >= start && stocks.every(p => p.prices[d]));
  if (days.length < 32) throw Error('Incomplete market history');
  const dates = { asOfDate: days.at(-1)!, previousDate: days.at(-2)! };
  return { positions: valued, dates, days };
}

// Reconstruct a hypothetical fixed portfolio. Non-traded opening balances are fictional.
export function marketHistory(positions: Position[], days: string[]): ValuationPoint[] {
  const opening = positions.map(p => {
    if (p.assetClass === 'fund' || p.assetClass === 'equity') return p;
    const first = Object.keys(p.prices).sort()[0];
    if (first <= days[0]) return p;
    return { ...p, prices: { [days[0]]: p.prices[first], ...p.prices } };
  });
  return days.map(date => {
    const marks = opening.map(p => valuePosition(p, { asOfDate: date, previousDate: date }, {}));
    const byClassSek: ValuationPoint['byClassSek'] = {};
    let netWorthSek = 0;
    for (const group of groupHoldings(marks)) {
      byClassSek[group.assetClass] = group.marketValueSek;
      netWorthSek += group.direction === 'asset' ? group.marketValueSek : -group.marketValueSek;
    }
    return { date, netWorthSek, byClassSek };
  });
}
