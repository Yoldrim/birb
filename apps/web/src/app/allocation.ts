import { Component, computed, input, output } from '@angular/core';
import { contributionSek, groupHoldings, type AssetClass, type Holding, type Period, type Portfolio } from '@du-har-fagel/domain';
import { dateLabel, money, movement } from './format';

export interface ClassSelection { assetClass: AssetClass; origin: HTMLElement; valuationNote?: string }

export const classes: Record<AssetClass, [string, string]> = {
  private_asset: ['Privata tillgångar', '#235e50'],
  pension: ['Pension', '#78af86'],
  fund: ['Fonder', '#b4ce75'],
  equity: ['Aktier', '#dda857'],
  insurance: ['Försäkringar', '#d08064'],
  private_equity: ['Onoterade aktier', '#8a80ac'],
  pe_fund: ['PE-fonder', '#80abb6'],
  cash: ['Kontanter', '#639090'],
  bond: ['Obligationer', '#476182'],
  loan: ['Lån', '#aa533f'],
};
const source = { market_eod: 'Stängningskurs', nav: 'Fondvärde', book: 'Bokfört värde', appraisal: 'Värdering' };

function valuationNote(items: Holding[], asOfDate: string) {
  const date = items[0].valuationDate;
  if (items.some(item => item.valuationDate !== date)) return 'Olika värdedatum';
  if (date < asOfDate) return `Värde från ${dateLabel(date, date.slice(0, 4) !== asOfDate.slice(0, 4))}`;
  return undefined;
}

@Component({
  selector: 'app-allocation',
  template: `
    @let data = portfolio();
    <section class="allocation">
      <div class="heading"><h2>Fördelning</h2><span>{{ dateLabel(data.asOfDate) }}</span></div>
      <div class="totals">
        <div>Tillgångar<b>{{ money(data.summary.assetsSek, hiddenAmounts()) }}</b></div>
        <div>Skulder<b>{{ money(data.summary.liabilitiesSek, hiddenAmounts()) }}</b></div>
      </div>
      <div class="bar" aria-hidden="true">
        @for (h of assets(); track h.assetClass) {
          <i [style.flex-grow]="h.marketValueSek / (data.summary.assetsSek || 1) * 100"
             [style.background]="classes[h.assetClass][1]"></i>
        }
      </div>
      @for (group of groups(); track group.label) {
        @if (group.rows.length) {
          <div class="columns"><h3>{{ group.label }}</h3><span>Värde · {{ labels[period()] }}</span></div>
        }
        @for (h of group.rows; track h.assetClass) {
          @let debt = h.direction === 'liability';
          @let effect = contribution(h);
          @let open = expanded.has(h.assetClass);
          <button #origin class="summary" [attr.aria-expanded]="open" [attr.aria-controls]="h.assetClass"
                  (click)="toggle(h.assetClass)">
            <i class="dot" [style.background]="classes[h.assetClass][1]"></i>
            <span>{{ classes[h.assetClass][0] }}
              <small>{{ h.items.length }} {{ debt ? 'lån' : 'innehav' }}
                @if (!debt && data.summary.assetsSek) { · {{ weight(h.marketValueSek / data.summary.assetsSek) }} }
              </small>
            </span>
            <span class="amount">{{ money(h.marketValueSek, hiddenAmounts()) }}
              @if (!h.valuationNote || effect !== 0) {
                <small [class.up]="effect > 0" [class.down]="effect < 0">
                  {{ movement(h.marketValueSek, h.previousValueSek) }}
                </small>
              }
              @if (h.valuationNote) { <small class="freshness">{{ h.valuationNote }}</small> }
            </span>
            <i class="chevron"></i>
          </button>
          <div class="panel" [id]="h.assetClass" [inert]="!open">
            <div class="detail">
              @for (item of h.items; track item.id) {
                <div class="holding">
                  <p><b>{{ item.name }}</b><b>{{ money(item.marketValueSek, hiddenAmounts()) }}</b></p>
                  <p>{{ item.currency }}
                    @if (item.valuationDate < data.asOfDate && contribution(item) === 0) {
                      <span>Inget nytt värde</span>
                    } @else {
                      <b [class.up]="contribution(item) > 0" [class.down]="contribution(item) < 0">
                        @if (!hiddenAmounts()) { {{ money(item.marketValueSek - item.previousValueSek, false, true) }} · }
                        {{ movement(item.marketValueSek, item.previousValueSek) }}
                      </b>
                    }
                  </p>
                  @if (info(item); as description) { <small>{{ description }}</small> }
                  @let quote = quoteFor(item);
                  <small class="valuation">
                    <span>{{ item.assetClass === 'fund' ? 'Andelskurs' : source[item.valuationSource] }}
                      @if (quote) { {{ price(quote.current, item.currency) }} }
                    </span>
                    <time [attr.datetime]="item.valuationDate">{{ dateLabel(item.valuationDate) }}</time>
                  </small>
                  @if (quote) {
                    <small class="valuation">
                      <span>GAV {{ price(quote.cost, item.currency) }}</span>
                      <b [class.up]="quote.current > quote.cost" [class.down]="quote.current < quote.cost">
                        {{ movement(quote.current, quote.cost) }}
                      </b>
                    </small>
                  }
                  @if (item.institution) { <small>{{ item.institution }}</small> }
                </div>
              }
              @if (debt && effect !== 0 && !hiddenAmounts()) { <p>Påverkan på nettot <b>{{ money(effect, false, true) }}</b></p> }
              <button class="drill" [attr.aria-label]="'Visa utveckling för ' + classes[h.assetClass][0]"
                      (click)="inspect.emit({ assetClass: h.assetClass, origin, valuationNote: h.valuationNote })">
                Visa utveckling <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
        }
      }
    </section>
  `,
})
export class Allocation {
  readonly portfolio = input.required<Portfolio>();
  readonly period = input.required<Period>();
  readonly opening = input.required<Record<string, number>>();
  readonly labels = { '1D': '1 dag', '1V': '1 vecka', '1M': '1 månad', '3M': '3 månader', '1Å': '1 år', Alla: 'Hela perioden' };
  readonly expanded = new Set<AssetClass>();
  readonly source = source;
  readonly hiddenAmounts = input.required<boolean>();
  readonly inspect = output<ClassSelection>();
  readonly classes = classes;
  readonly dateLabel = dateLabel;
  readonly money = money;
  readonly movement = movement;
  readonly contribution = contributionSek;
  readonly weight = new Intl.NumberFormat('sv-SE', { style: 'percent', maximumFractionDigits: 1 }).format;
  readonly holdings = computed(() => this.portfolio().holdings.map(h => ({ ...h, previousValueSek: this.opening()[h.id] })));
  readonly grouped = computed(() => groupHoldings(this.holdings()).map(group => ({
    ...group, valuationNote: valuationNote(group.items, this.portfolio().asOfDate),
  })));
  readonly assets = computed(() => this.grouped().filter(h => h.direction === 'asset'));
  readonly groups = computed(() => [
    { label: 'Tillgångsslag', rows: this.assets() },
    { label: 'Skulder', rows: this.grouped().filter(h => h.direction === 'liability') },
  ]);

  toggle(key: AssetClass) {
    if (!this.expanded.delete(key)) this.expanded.add(key);
  }

  quoteFor(h: Holding) {
    if (h.assetClass === 'equity') return { current: h.details.unitPrice, cost: h.details.averageCost };
    if (h.assetClass === 'fund') return { current: h.details.nav, cost: h.details.averageCost };
  }

  price(value: number, currency: string) {
    return this.hiddenAmounts() ? '' : (value / 100).toLocaleString('sv-SE', { style: 'currency', currency });
  }

  info(h: Holding) {
    const pct = (n: number) => `${n.toLocaleString('sv-SE')} %`;
    switch (h.assetClass) {
      case 'equity': return `${h.details.ticker} · ${h.details.exchange}` +
        (this.hiddenAmounts() ? '' : ` · ${h.details.shares.toLocaleString('sv-SE')} aktier`);
      case 'fund': return `Förvaltningsavgift ${pct(h.details.feePct)}`;
      case 'loan': case 'cash': return `Ränta ${pct(h.details.interestRatePct)}`;
      case 'bond': return `Kupongränta ${pct(h.details.couponPct)} · Förfall ${dateLabel(h.details.maturityDate)}`;
      case 'private_equity': return h.details.ownershipPct && `Ägarandel ${pct(h.details.ownershipPct)}`;
      case 'pe_fund': return `Startår ${h.details.vintageYear}`;
      case 'insurance': return h.details.policyType === 'kapitalforsakring' ? 'Kapitalförsäkring' : 'Depåförsäkring';
      case 'private_asset': return h.details.location;
    }
  }
}
