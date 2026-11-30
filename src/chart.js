import { projectMonth, spendByMonth } from './money.js';
import { MONTHS, short } from './fmt.js';

const W = 330, H = 184, BAR = 30, FOOT = 38;

// Six Jalali months of spend as bars, with the budget's 100% and 80% lines when there is a budget.
// The current month's bar continues pale to its projection, or is marked «تا امروز» until there is enough data.
export function chart(s, now) {
  const months = spendByMonth(s.history, now);
  const bud = s.budget;
  const proj = projectMonth(months.at(-1), now);
  const gap = (W - 24 - BAR * 6) / 5;
  const mx = Math.max(bud ?? 0, proj ?? 0, ...months.map(m => m.total), 1) * 1.1;
  const y = v => H - FOOT - (v / mx) * (H - FOOT - 12);
  const bars = months.map((m, i) => {
    const x = 12 + i * (BAR + gap);
    const ahead = i === 5 && proj > m.total ? `<rect x="${x}" y="${y(proj)}" width="${BAR}" height="${y(m.total) - y(proj)}" rx="4" fill="var(--acc)" opacity=".22"/>` : '';
    const soFar = i === 5 && !proj ? `<text x="${x + BAR / 2}" y="${H - 4}" text-anchor="middle">تا امروز</text>` : '';
    return `${ahead}${soFar}<rect x="${x}" y="${y(m.total)}" width="${BAR}" height="${H - FOOT - y(m.total)}" rx="4" fill="${i === 5 ? 'var(--acc)' : 'color-mix(in srgb,var(--ink2) 28%,transparent)'}"/><text x="${x + BAR / 2}" y="${H - 20}" text-anchor="middle">${MONTHS[m.m - 1]}</text>`;
  }).join('');
  const lines = bud ? [[1, '۱۰۰٪'], [0.8, '۸۰٪']].map(([f, l]) => `<line x1="6" x2="${W - 6}" y1="${y(bud * f)}" y2="${y(bud * f)}" stroke="var(--ink2)" stroke-dasharray="${f === 1 ? '0' : '3 4'}" stroke-width="1" opacity=".7"/><text x="${W - 6}" y="${y(bud * f) - 5}" text-anchor="start">${l}</text>`).join('') : '';
  const cur = months.at(-1);
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="خرج شش ماه شمسی اخیر؛ ${MONTHS[cur.m - 1]} تا امروز ${short(cur.total)} تومان${proj ? `، با همین روند ${short(proj)}` : ''}">${lines}${bars}</svg>`;
}
