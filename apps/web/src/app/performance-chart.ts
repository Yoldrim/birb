import { httpResource } from '@angular/common/http';
import { Component, computed, input, linkedSignal, model, signal } from '@angular/core';
import { lastWeek, type AssetClass, type ValuationPoint } from '@du-har-fagel/domain';
import { dateLabel, money, movement } from './format';

const ranges = ['1D', '1V', '1M', '3M', '1Å', 'Alla'] as const;
type Period = typeof ranges[number];
const needsArchive = (period: Period) => period === '3M' || period === '1Å' || period === 'Alla';

function inPeriod(history: ValuationPoint[], period: Period) {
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

@Component({
  selector: 'app-performance-chart',
  template: `
    <section class="hero" [class.focused]="assetClass() !== null">
      @let point = selected();
      <div class="chart-heading">
        <h1>{{ title() }}</h1>
        <button class="eye" [attr.aria-label]="hiddenAmounts() ? 'Visa belopp' : 'Dölj belopp'"
                (click)="hiddenAmounts.set(!hiddenAmounts())">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
            @if (hiddenAmounts()) { <path d="M3 3L21 21"/> }
          </svg>
        </button>
        @if (index() !== null && !assetClass()) { <time>{{ dateLabel(point.date) }}</time> }
        <ng-content />
      </div>
      @let change = point.value - baseline();
      <div class="balance">{{ money(point.value, hiddenAmounts()) }}</div>
      <div class="movement" [class.loss]="assetClass() === 'loan' ? change > 0 : change < 0">
        @if (!valuationNote() || !flat() || index() !== null) {
          <strong>{{ movement(point.value, baseline()) }}</strong>
          @if (!hiddenAmounts()) { <b>{{ money(change, false, true) }}</b> }
          <span>{{ range() === '1D' && index() === null ? 'senaste dagen' : 'sedan ' + startLabel() }}</span>
        }
        @if (valuationNote() && index() === null) { <span>{{ valuationNote() }}</span> }
      </div>
      <div #chart class="plot">
        <svg viewBox="0 0 340 136" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="wash" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".31"/>
              <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M0 20H340 M0 68H340 M0 116H340" stroke="#ffffff30" stroke-dasharray="3 5"/>
          <path [attr.d]="line() + ' L340 136H0Z'" fill="url(#wash)"/>
          <path [attr.d]="line()" fill="none" stroke="currentColor" stroke-width="2.6"
                stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
          @if (index() !== null) {
            <line [attr.x1]="point.x" [attr.x2]="point.x" y2="136" stroke="currentColor"/>
          }
        </svg>
        <i class="marker" [style.left.%]="point.x / 3.4" [style.top.%]="point.y / 1.36"></i>
        <input #slider type="range" min="0" [max]="points().length - 1"
               [attr.aria-label]="'Utveckling: ' + title()" [value]="index() ?? points().length - 1"
               [attr.aria-valuetext]="dateLabel(point.date) + (hiddenAmounts() ? '' : ', ' + money(point.value, false))"
               (input)="index.set(slider.valueAsNumber)" (pointerup)="index.set(null)"
               (pointercancel)="index.set(null)" (keydown.escape)="index.set(null)" (blur)="index.set(null)" />
      </div>
      <div class="axis">
        <span>{{ startLabel() }}</span>
        @if (index() !== null && assetClass()) {
          <time>{{ dateLabel(point.date) }}</time>
        } @else {
          <span>Värden per {{ dateLabel(history().at(-1)!.date) }}</span>
        }
      </div>
      <div class="periods" role="group" aria-label="Tidsperiod">
        @for (period of periods; track period) {
          <button [attr.aria-pressed]="range() === period" (click)="choose(period, chart)">{{ period }}</button>
        }
      </div>
      @if (waiting()) {
        @if (archive.error()) {
          <div role="alert">Kunde inte hämta historiken. <button (click)="archive.reload()">Försök igen</button></div>
        } @else {
          <div role="status">Hämtar historik…</div>
        }
      }
    </section>
  `,
})
export class PerformanceChart {
  readonly recent = input.required<ValuationPoint[]>();
  readonly archiveUrl = input.required<string>();
  readonly requested = signal(false);
  readonly archive = httpResource<ValuationPoint[]>(() => this.requested() ? this.archiveUrl() : undefined);
  readonly history = computed(() => this.archive.hasValue() ? this.archive.value().concat(this.recent()) : this.recent());
  readonly title = input.required<string>();
  readonly assetClass = input.required<AssetClass | null>();
  readonly valuationNote = input<string>();
  readonly hiddenAmounts = model.required<boolean>();
  readonly periods = ranges;
  readonly overviewPeriod = signal<Period>('1M');
  readonly chosen = linkedSignal({ source: this.assetClass, computation: () => this.overviewPeriod() });
  readonly waiting = computed(() => needsArchive(this.chosen()) && !this.archive.hasValue());
  readonly range = computed(() => this.waiting() ? '1M' : this.chosen());
  readonly index = linkedSignal({ source: () => [this.assetClass(), this.range()], computation: (): number | null => null });
  readonly money = money;
  readonly movement = movement;
  readonly dateLabel = dateLabel;

  readonly points = computed(() => {
    const data = inPeriod(this.history(), this.range());
    const key = this.assetClass();
    const values = data.map(p => key ? p.byClassSek[key]! : p.netWorthSek);
    const min = Math.min(...values);
    const span = Math.max(...values) - min;
    return data.map((p, i) => ({
      date: p.date, value: values[i], x: i * 340 / (data.length - 1),
      y: span ? 120 - (values[i] - min) * 104 / span : 68,
    }));
  });
  readonly line = computed(() => 'M' + this.points().map(p => `${p.x},${p.y}`).join(' L'));
  readonly selected = computed(() => this.points().at(this.index() ?? -1)!);
  readonly baseline = computed(() => this.points()[0].value);
  readonly flat = computed(() => this.points().every(p => p.value === this.baseline()));
  readonly startLabel = computed(() => dateLabel(this.points()[0].date, this.range() === 'Alla' || this.range() === '1Å'));

  choose(period: Period, chart: HTMLElement) {
    this.index.set(null);
    if (needsArchive(period)) this.requested.set(true);
    if (!this.assetClass()) this.overviewPeriod.set(period);
    this.chosen.set(period);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      chart.animate([{ opacity: 0.4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 220);
    }
  }
}
