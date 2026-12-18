import { httpResource } from '@angular/common/http';
import { Component, isDevMode, signal } from '@angular/core';
import type { Portfolio } from '@du-har-fagel/domain';
import { Allocation, classes, type ClassSelection } from './allocation';
import { Insights } from './insights';
import { PerformanceChart } from './performance-chart';

function tenantFromUrl() {
  const id = location.hash.slice(1) || 'anna';
  return id === 'anna' || id === 'erik' ? id : null;
}

@Component({
  selector: 'app-root',
  imports: [PerformanceChart, Allocation, Insights],
  host: { '(window:hashchange)': 'onTenantChange()' },
  template: `
    <main>
      <header>
        <span class="brand">
          <svg viewBox="0 0 30 30" aria-hidden="true">
            <path d="M2 22V16Q15 16 15 3H21Q21 22 2 22ZM3 27Q26 27 26 4"/>
          </svg>
          Portföljen
        </span>
        @if (customer()) {
          <label class="customer">
            Hej {{ customer() === 'anna' ? 'Anna' : 'Erik' }} <i class="chevron"></i>
            <select aria-label="Byt kund" #person [value]="customer()" (change)="navigate(person.value)">
              <option value="anna">Anna Gren</option>
              <option value="erik">Erik Vik</option>
            </select>
          </label>
        }
      </header>
      @if (!customer()) {
        <div class="status" role="alert">Okänd portfölj. <button (click)="navigate('anna')">Till startsidan</button></div>
      } @else if (report.error()) {
        <div class="status" role="alert">Kunde inte hämta portföljen.
          <button (click)="report.reload()">Försök igen</button>
        </div>
      } @else if (report.value(); as data) {
        @if (data.tenantId === customer()) {
          @let key = selected()?.assetClass ?? null;
          <app-performance-chart #chart [recent]="data.history" [archiveUrl]="archiveUrl(data)" [(hiddenAmounts)]="hiddenAmounts"
            [valuationNote]="selected()?.valuationNote"
            [assetClass]="key" [title]="key ? classes[key][0] : 'Nettoförmögenhet'"
            [style.--asset-color]="key ? classes[key][1] : null">
            <button #back class="back" [hidden]="!key" (click)="overview()" aria-label="Tillbaka till översikt">
              ← Översikt
            </button>
          </app-performance-chart>
          <app-insights [portfolio]="data" [hiddenAmounts]="hiddenAmounts()" />
          <app-allocation [portfolio]="data" [hiddenAmounts]="hiddenAmounts()"
            [period]="chart.range()" [opening]="chart.interval()[0].byHoldingSek!"
            (inspect)="inspect($event, back)" />
          <footer>Fiktiva innehav · {{ data.marketData ? 'Aktie- och fondkurser från Avanza' : 'Fiktiva kurser' }}</footer>
        }
      } @else {
        <div class="status" role="status">Hämtar portföljen…</div>
      }
    </main>
  `,
})
export class AppComponent {
  readonly customer = signal(tenantFromUrl());
  readonly classes = classes;
  readonly selected = signal<ClassSelection | null>(null);
  readonly hiddenAmounts = signal(false);
  readonly report = httpResource<Portfolio>(() => !this.customer() ? undefined : isDevMode()
    ? `/api/portfolios/${this.customer()}`
    : `data/${this.customer()}.json`);

  navigate(id: string) {
    location.hash = id;
  }

  onTenantChange() {
    this.selected.set(null);
    this.customer.set(tenantFromUrl());
  }

  archiveUrl(data: Portfolio) {
    return isDevMode() ? `/api/portfolios/${data.tenantId}/history`
      : `data/${data.tenantId}.${data.asOfDate}.history.json`;
  }

  inspect(selection: ClassSelection, back: HTMLElement) {
    this.selected.set(selection);
    requestAnimationFrame(() => back.focus({ preventScroll: true }));
    window.scrollTo({ top: 0 });
  }

  overview() {
    const origin = this.selected()?.origin;
    this.selected.set(null);
    origin?.focus({ preventScroll: true });
    origin?.scrollIntoView({ block: 'center' });
  }
}
