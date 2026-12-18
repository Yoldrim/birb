import { relativeChange } from '@du-har-fagel/domain';

export function money(ore: number, hidden: boolean, signed = false) {
  if (hidden) return '••••••';
  return (ore / 100).toLocaleString('sv-SE', {
    style: 'currency', currency: 'SEK', maximumFractionDigits: 0,
    signDisplay: signed ? 'exceptZero' : 'auto',
  });
}

export function movement(current: number, previous: number) {
  const ratio = relativeChange(current, previous);
  return ratio === null ? '–' : ratio.toLocaleString('sv-SE', {
    style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 2,
  });
}

export function dateLabel(date: string, year = true) {
  return new Date(date).toLocaleDateString('sv-SE', {
    day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC',
  }).replace('.', '');
}
