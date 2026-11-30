import { CATALOG_BY_KEY, normalize } from './catalog.js';
import { BASE_PEOPLE, findDish, ingredients } from './dishes.js';
import { round, toFa, toLatin } from './num.js';
import { number } from './amount.js';

const UNITS = {
  کیلو: 'کیلو', کیلوگرم: 'کیلو', کیلویی: 'کیلو', گرم: 'گرم', گرمی: 'گرم', لیتر: 'لیتر', لیتری: 'لیتر',
  عدد: 'عدد', عددی: 'عدد', دونه: 'عدد', دانه: 'عدد', بسته: 'بسته', شانه: 'شانه', سطل: 'سطل', بطری: 'بطری',
  قوطی: 'قوطی', شیشه: 'شیشه', جعبه: 'جعبه', پاکت: 'پاکت', کیسه: 'کیسه', دسته: 'دسته', کارتن: 'کارتن',
};
const COUNTER = 'تا';
export const MAX_PEOPLE = 50;
const MAX_QTY = 999;

// Explicit spoken forms only; anything else stays «ناشناخته» rather than a nearest-match guess.
const ALIASES = new Map([
  ['نون سنگک', 'سنگک'], ['نان سنگک', 'سنگک'], ['نون بربری', 'بربری'], ['نان بربری', 'بربری'],
  ['نون لواش', 'لواش'], ['نان لواش', 'لواش'], ['نون تافتون', 'تافتون'], ['نان تافتون', 'تافتون'], ['نون تست', 'نان تست'],
  ['گوجه', 'گوجه‌فرنگی'], ['رب', 'رب گوجه'], ['رب گوجه فرنگی', 'رب گوجه'], ['تن ماهی', 'کنسرو تن ماهی'],
  ['ابمعدنی', 'آب معدنی'], ['اب معدنی', 'آب معدنی'], ['پودر رختشویی', 'پودر لباسشویی'], ['گوشت چرخی', 'گوشت چرخ‌کرده'],
].map(([a, b]) => [normalize(a), b]));

export const catalogLookup = key => CATALOG_BY_KEY.get(key);

export const keyOf = name => {
  const k = normalize(name);
  return ALIASES.has(k) ? normalize(ALIASES.get(k)) : k;
};

const SEPARATORS = /[ \t]+و[ \t]+|[،,؛;\n]+/;

function prepare(text) {
  return toLatin(String(text))
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064B-\u0652]/g, '').replace(/\r/g, '')
    .replace(/(\d)(?=[^\d\s.\/٬,،؛;])/g, '$1 ').replace(/([^\d\s.\/٬,])(?=\d)/g, '$1 ')
    .replace(/(\S+)[ \t]+و[ \t]+نیم(?=[\s،,؛;]|$)/g, (m, n) => (number(n) === null ? m : String(number(n) + 0.5)));
}

function people(rest) {
  if (!rest) return BASE_PEOPLE;
  const m = rest.match(/^(?:برای )?(\S+?)(?: ?نفر(?:ه)?)?$/);
  if (!m || (!/نفر/.test(rest) && !rest.startsWith('برای'))) return null;
  return number(m[1]);
}

function dishCard(seg, lookup) {
  const found = findDish(seg);
  if (!found) return null;
  const { dish, rest } = found;
  if (!rest && CATALOG_BY_KEY.has(normalize(dish.name))) return null;
  const n = people(rest);
  if (n === null) return null;
  if (!Number.isInteger(n) || n < 1 || n > MAX_PEOPLE) return { unclear: true };
  const assumed = !rest;
  const rows = ingredients(dish, n, lookup).map(r => ({ ...r, key: keyOf(r.name), known: true, checked: !r.pantry }));
  const why = assumed ? `برای ${toFa(BASE_PEOPLE)} نفر حساب کردم، چون تعداد نفرات را نگفتی.` : `مواد ${dish.name} برای ${toFa(n)} نفر.`;
  return { dish: dish.name, people: n, assumed, why, rows };
}

function itemRow(seg, lookup) {
  const whole = lookup(keyOf(seg));
  if (whole) return { name: whole.name, key: keyOf(seg), qty: whole.qty, unit: whole.unit, known: true, checked: true };
  const tokens = seg.split(' ');
  let qty = null, unit = null;
  const i = tokens.findIndex(t => number(t) !== null);
  if (i >= 0) {
    qty = number(tokens[i]);
    tokens.splice(i, 1);
    if (UNITS[tokens[i]] && !lookup(keyOf(tokens.slice(i).join(' ')))) unit = UNITS[tokens.splice(i, 1)[0]];
    else if (tokens[i] === COUNTER) tokens.splice(i, 1);
  }
  const name = tokens.join(' ');
  if (!name || /[?؟!]/.test(seg) || (qty !== null && (!(qty > 0) || qty > MAX_QTY))) return null;
  const key = keyOf(name);
  const info = lookup(key);
  if (!info && tokens.length > 3) return null;
  return { name: info?.name ?? name, key, qty: round(qty ?? info?.qty ?? 1, 2), unit: unit ?? info?.unit ?? 'عدد', known: !!info, checked: true };
}

// Free text → editable card rows, dish cards and the parts it could not read. Nothing is applied here.
export function parse(text, lookup = catalogLookup) {
  const out = { rows: [], dishes: [], unclear: [] };
  for (const seg of prepare(text).split(SEPARATORS).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
    const dish = dishCard(seg, lookup);
    if (dish?.rows) { out.dishes.push(dish); continue; }
    const row = dish ? null : itemRow(seg, lookup);
    if (row) out.rows.push(row);
    else out.unclear.push(seg);
  }
  if (out.unclear.length) out.ask = `منظورت از «${toFa(out.unclear[0])}» چه بود؟`;
  return out;
}

// Free text → card. Dish rows for «هیچ‌وقت» items are left out and listed in `skipped`.
export function understand(s, text) {
  const card = parse(text, key => s.items[key] ?? CATALOG_BY_KEY.get(key));
  for (const dish of card.dishes) {
    dish.skipped = dish.rows.filter(r => s.items[r.key]?.rule === 'never').map(r => r.name);
    dish.rows = dish.rows.filter(r => s.items[r.key]?.rule !== 'never');
  }
  return card;
}
