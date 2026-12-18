// Monetary amounts, including prices, are integer minor units (öre or cents).
export interface HoldingDetailsByClass {
  cash: { accountType: 'checking' | 'savings'; interestRatePct: number };
  loan: {
    loanType: 'mortgage' | 'lombard' | 'other';
    interestRatePct: number;
    maturityDate?: string;
  };
  insurance: { policyType: 'kapitalforsakring' | 'depaforsakring' };
  pension: { scheme: 'tjanstepension' | 'private' | 'ips' };
  bond: { isin?: string; couponPct: number; maturityDate: string };
  equity: { ticker: string; exchange: string; shares: number; unitPrice: number; averageCost: number; weekStartSek?: number };
  fund: { isin?: string; units: number; nav: number; feePct: number; averageCost: number; weekStartSek?: number };
  private_equity: { ownershipPct?: number; lastRoundDate?: string };
  pe_fund: {
    vintageYear: number;
    committedSek: number;
    calledSek: number;
    distributedSek: number;
  };
  private_asset: {
    category: 'real_estate' | 'art' | 'vehicle' | 'other';
    location?: string;
  };
}

export type AssetClass = keyof HoldingDetailsByClass;
export const ASSET_CLASSES = [
  'cash', 'loan', 'insurance', 'pension', 'bond',
  'equity', 'fund', 'private_equity', 'pe_fund', 'private_asset',
] as const satisfies readonly AssetClass[];

export type Currency = 'SEK' | 'EUR' | 'USD';
export type Liquidity = 'liquid' | 'semi_liquid' | 'illiquid';
export type ValuationSource = 'market_eod' | 'nav' | 'book' | 'appraisal';

interface BaseHolding<C extends AssetClass> {
  id: string;
  tenantId: string;
  name: string;
  institution?: string;
  assetClass: C;
  direction: C extends 'loan' ? 'liability' : 'asset';
  liquidity: Liquidity;
  currency: Currency;
  marketValue: number;
  marketValueSek: number;
  previousValueSek: number;
  valuationDate: string;
  valuationSource: ValuationSource;
  details: HoldingDetailsByClass[C];
}

// Distribute over classes so narrowing assetClass also narrows details and direction.
export type Holding<C extends AssetClass = AssetClass> = {
  [K in C]: BaseHolding<K>;
}[C];
