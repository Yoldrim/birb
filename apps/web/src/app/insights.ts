import { Component, computed, input, signal } from '@angular/core';
import { weeklyInsights, type Portfolio } from '@du-har-fagel/domain';
import { dateLabel, money, movement } from './format';

@Component({
  selector: 'app-insights',
  template: `
    @let goal = portfolio().summary;
    @let reached = goal.goalProgress === 1;
    <section aria-label="Milstolpe och veckans insikter" aria-roledescription="karusell">
      <div class="rail" #rail tabindex="0" (scroll)="onScroll(rail)">
        <article>
          <div class="caption"><span>✦ {{ reached ? 'Milstolpe nådd' : 'Nästa milstolpe' }}</span>
            <b>{{ percent(goal.goalProgress) }}</b>
          </div>
          <strong>{{ money(goal.goalSek, hiddenAmounts()) }}</strong>
          <div class="progress">
            <div class="track"><div [style.width.%]="goal.goalProgress * 100"></div></div>
            @if (!hiddenAmounts() && !reached) { {{ money(goal.goalSek - goal.netWorthSek, false) }} kvar }
          </div>
        </article>
        @for (card of cards(); track card.kind) {
          <article>
            <div class="caption"><span>{{ labels[card.kind] }}</span>Senaste veckan</div>
            <strong>{{ card.kind === 'day' ? dateLabel(card.name) : card.name || 'Nettoförmögenhet' }}</strong>
            <div class="result" [class.negative]="card.current < card.previous">
              @let amount = money(card.current - card.previous, hiddenAmounts(), true);
              @if (card.kind === 'gain' && !hiddenAmounts()) { {{ amount }} · }
              {{ movement(card.current, card.previous) }}
              @if (card.kind !== 'gain' && !hiddenAmounts()) { · {{ amount }} }
            </div>
          </article>
        }
      </div>
      <div class="pages">
        @for (label of pages(); track label; let i = $index) {
          <button [attr.aria-label]="label" [attr.aria-current]="page() === i"
            (click)="rail.children[i].scrollIntoView({ inline: 'start', block: 'nearest' })"></button>
        }
      </div>
    </section>
  `,
  styles: `
    .rail { display: flex; gap: 10px; padding-inline: 16px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: 16px; scrollbar-width: none; }
    .rail::-webkit-scrollbar { display: none; }
    article {
      flex: 0 0 calc(100% - 10px); min-width: 0; scroll-snap-align: start;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: 14px 16px; border: 1px solid #ffffff24; border-radius: 19px;
      background: linear-gradient(115deg, #ffffff10, #ffffff06); font-size: 13px;
    }
    article:first-child { background: linear-gradient(115deg, #f8da951c, #ffffff06); border-color: #f8da9540; }
    .caption, .progress { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; color: #d2e4da; }
    .caption span, .caption b { font-weight: 750; color: #f7da9b; }
    strong { margin: 6px 0; letter-spacing: -.035em; font-size: clamp(16px, 5vw, 22px); text-wrap: balance; }
    .progress { min-height: 18px; }
    .track { flex: 1; background: #ffffff26; border-radius: 6px; }
    .track div { height: 6px; border-radius: inherit; background: #f7da9b; transform-origin: left; }
    .result { color: var(--spring); font-weight: 700; }
    .negative { color: #ffb29c; }
    .pages { display: flex; justify-content: center; }
    button { width: 28px; min-height: 36px; }
    button::before { content: ''; display: block; width: 6px; height: 6px; margin: auto; border-radius: 6px; background: #ffffff66; }
    button[aria-current=true]::before { width: 18px; background: #f7da9b; }
    @media (prefers-reduced-motion: no-preference) {
      .rail { scroll-behavior: smooth; }
      .track div { animation: fill .7s ease-out; }
      @keyframes fill { from { transform: scaleX(0); } }
    }
  `,
})
export class Insights {
  readonly portfolio = input.required<Portfolio>();
  readonly hiddenAmounts = input.required<boolean>();
  readonly page = signal(0);
  readonly labels = { gain: 'Störst värdeökning', best: 'Störst uppgång i %', loss: 'Störst nedgång i %', day: 'Största dagsrörelse', week: 'Veckans förändring' };
  readonly cards = computed(() => weeklyInsights(this.portfolio()));
  readonly pages = computed(() => ['Milstolpe', ...this.cards().map(c => this.labels[c.kind])]);
  readonly percent = new Intl.NumberFormat('sv-SE', { style: 'percent', maximumFractionDigits: 1, roundingMode: 'floor' }).format;
  readonly money = money;
  readonly movement = movement;
  readonly dateLabel = dateLabel;

  onScroll(rail: HTMLElement) {
    this.page.set(Math.round(rail.scrollLeft / (rail.scrollWidth - rail.clientWidth) * this.cards().length));
  }
}
