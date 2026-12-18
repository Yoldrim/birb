import { httpResource } from '@angular/common/http';
import { Component, isDevMode, signal } from '@angular/core';
import type { Portfolio } from '@du-har-fagel/domain';
import { Allocation, classes, type ClassSelection } from './allocation';
import { PerformanceChart } from './performance-chart';

@Component({
  selector: 'app-root',
  imports: [PerformanceChart, Allocation],
  template: `
    <main>
      <header>
        <span class="brand">
          <svg viewBox="0 0 30 30" aria-hidden="true">
            <path d="M2 22V16Q15 16 15 3H21Q21 22 2 22ZM3 27Q26 27 26 4"/>
          </svg>
          Portföljen
        </span>
        <label class="customer">
          Hej {{ customer() === 'anna' ? 'Anna' : 'Erik' }} <i class="chevron"></i>
          <select aria-label="Byt kund" #person [value]="customer()" (change)="selected.set(null); customer.set(person.value)">
            <option value="anna">Anna Gren</option>
            <option value="erik">Erik Vik</option>
          </select>
        </label>
      </header>
      @if (report.error()) {
        <div class="status" role="alert">Kunde inte hämta portföljen.
          <button (click)="report.reload()">Försök igen</button>
        </div>
      } @else if (report.value(); as data) {
        @if (data.tenantId === customer()) {
          @let key = selected()?.assetClass ?? null;
          <app-performance-chart [history]="data.history" [(hiddenAmounts)]="hiddenAmounts"
            [assetClass]="key" [title]="key ? classes[key][0] : 'Nettoförmögenhet'"
            [style.--asset-color]="key ? classes[key][1] : null">
            <button #back class="back" [hidden]="!key" (click)="overview()" aria-label="Tillbaka till översikt">
              ← Översikt
            </button>
          </app-performance-chart>
          <app-allocation [portfolio]="data" [hiddenAmounts]="hiddenAmounts()"
            (inspect)="inspect($event, back)" />
        }
      } @else {
        <div class="status" role="status">Hämtar portföljen…</div>
      }
    </main>
  `,
})
export class AppComponent {
  readonly customer = signal('anna');
  readonly classes = classes;
  readonly selected = signal<ClassSelection | null>(null);
  readonly hiddenAmounts = signal(false);
  readonly report = httpResource<Portfolio>(() => isDevMode()
    ? `/api/portfolios/${this.customer()}`
    : `data/${this.customer()}.json`);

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
