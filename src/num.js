const FA = '۰۱۲۳۴۵۶۷۸۹';
const AR = '٠١٢٣٤٥٦٧٨٩';

export const toLatin = s => s.replace(/[۰-۹٠-٩]/g, d => String(FA.includes(d) ? FA.indexOf(d) : AR.indexOf(d))).replace(/٫/g, '.');
export const toFa = v => String(v).replace(/\d/g, d => FA[d]).replace('.', '٫');

export const WORDS = {
  یک: 1, یه: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, شیش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10,
  یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پانزده: 15, پونزده: 15, شانزده: 16, شونزده: 16,
  هفده: 17, هیفده: 17, هجده: 18, هیجده: 18, نوزده: 19, بیست: 20, نیم: 0.5,
};

// One token as a number: Persian, Arabic or Latin digits («۱٫۵», «1/2») or a word up to بیست.
export function number(token) {
  if (token in WORDS) return WORDS[token];
  const t = toLatin(token).replace(/[٬,]/g, '');
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const f = t.match(/^(\d+)\/(\d+)$/);
  return f && Number(f[2]) ? Number(f[1]) / Number(f[2]) : null;
}

export const round = (v, places = 3) => Math.round(v * 10 ** places) / 10 ** places;

const SCALE = { هزار: 1e3, میلیون: 1e6, میلیارد: 1e9 };

// «۸۵ هزار»، «۱٫۲ میلیون»، «۸۵٬۰۰۰ تومان» → toman, or null.
export function parsePrice(text) {
  const tokens = toLatin(String(text)).replace(/ي/g, 'ی').replace(/تومان|تومن/g, '').trim().split(/\s+/);
  if (tokens.length > 2) return null;
  const n = number(tokens[0]);
  const scale = tokens[1] === undefined ? 1 : SCALE[tokens[1]];
  if (n === null || !scale) return null;
  const v = Math.round(n * scale);
  return v > 0 ? v : null;
}

export const toman = v => toFa(String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '٬'));
