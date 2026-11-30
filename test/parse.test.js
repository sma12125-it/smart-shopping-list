import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PEOPLE, parse, understand } from '../src/parse.js';
import { add, blank, setRule } from '../src/store.js';

const rows = text => parse(text).rows.map(r => [r.name, r.qty, r.unit, r.known]);

test('the spec sentence becomes three editable rows', () => {
  assert.deepEqual(rows('۲ کیلو گوجه و نون سنگک، سه تا شیر'), [['گوجه‌فرنگی', 2, 'کیلو', true], ['سنگک', 2, 'عدد', true], ['شیر', 3, 'لیتر', true]]);
});

test('separators: «و», «،», comma and new lines', () => {
  assert.equal(parse('شیر و ماست،پنیر, کره\nدوغ').rows.length, 5);
});

test('«و نیم» and «نیم» are halves, not separators', () => {
  assert.deepEqual(rows('۲ و نیم کیلو گوجه'), [['گوجه‌فرنگی', 2.5, 'کیلو', true]]);
  assert.deepEqual(rows('یک و نیم لیتر شیر و نیم کیلو پنیر'), [['شیر', 1.5, 'لیتر', true], ['پنیر', 0.5, 'کیلو', true]]);
});

test('Arabic letters and digits, digits glued to words', () => {
  assert.deepEqual(rows('٢ كيلو سيب‌زميني'), [['سیب‌زمینی', 2, 'کیلو', true]]);
  assert.deepEqual(rows('۳تا ماست'), [['ماست', 3, 'سطل', true]]);
  assert.deepEqual(rows('برنج۵کیلو'), [['برنج', 5, 'کیلو', true]]);
});

test('no unit takes the catalog default; an unknown item stays «ناشناخته» with no nearest-match guess', () => {
  assert.deepEqual(rows('دو تا شیر'), [['شیر', 2, 'لیتر', true]]);
  assert.deepEqual(rows('گوجه سبز'), [['گوجه سبز', 1, 'عدد', false]]);
  assert.deepEqual(rows('هل ۲ گرم'), [['هل', 2, 'گرم', false]]);
  assert.deepEqual(rows('زعفران ۲ گرم'), [['زعفران', 2, 'گرم', true]]);
});

test('unclear text asks a short question instead of guessing', () => {
  const r = parse('سلام خوبی؟');
  assert.deepEqual(r.rows, []);
  assert.equal(r.ask, 'منظورت از «سلام خوبی؟» چه بود؟');
  assert.deepEqual(parse('۲ کیلو').unclear, ['2 کیلو']);
  assert.equal(parse('یه چیزی برای شام امشب بخر').rows.length, 0);
  assert.equal(parse('شیر و ۲ کیلو').rows.length, 1);
});

test('items the user already has are known with their own unit', () => {
  const s = blank();
  add(s, { name: 'زعفران', qty: 1, unit: 'گرم' });
  s.items['زعفران'].unit = 'گرم';
  assert.deepEqual(understand(s, 'زعفران').rows.map(r => [r.name, r.qty, r.unit, r.known]), [['زعفران', 1, 'گرم', true]]);
});

test('a dish without servings is for 4 and «چرا» says so', () => {
  const [d] = parse('قورمه سبزی').dishes;
  assert.equal(d.dish, 'قورمه‌سبزی');
  assert.equal(d.people, 4);
  assert.equal(d.assumed, true);
  assert.equal(d.why, 'برای ۴ نفر حساب کردم، چون تعداد نفرات را نگفتی.');
});

test('servings: «برای ۶ نفر», «شش نفره», «برای 6»; out of range asks', () => {
  for (const t of ['قورمه‌سبزی برای ۶ نفر', 'قورمه‌سبزی شش نفره', 'قورمه‌سبزی برای 6', 'قورمه سبزی ۶نفر']) {
    const [d] = parse(t).dishes;
    assert.equal(d?.people, 6, t);
    assert.equal(d.why, 'مواد قورمه‌سبزی برای ۶ نفر.');
  }
  assert.ok(parse(`فسنجان برای ${MAX_PEOPLE + 1} نفر`).ask);
  assert.ok(parse('فسنجان برای ۰ نفر').ask);
});

test('«ماکارونی» alone is the pasta pack; with servings it is the dish', () => {
  assert.deepEqual(rows('ماکارونی'), [['ماکارونی', 1, 'بسته', true]]);
  assert.deepEqual(rows('۲ بسته ماکارونی'), [['ماکارونی', 2, 'بسته', true]]);
  assert.equal(parse('ماکارونی ۶ نفره').dishes[0].dish, 'ماکارونی');
});

test('a dish and items in one sentence', () => {
  const r = parse('کوبیده برای ۸ نفر و ۲ تا دوغ');
  assert.equal(r.dishes[0].people, 8);
  assert.deepEqual(r.rows.map(x => x.name), ['دوغ']);
});

test('«هیچ‌وقت» items are left out of dish cards and named as skipped', () => {
  const s = blank();
  add(s, { name: 'لیمو عمانی' });
  setRule(s, 'لیمو عمانی', 'never');
  const [d] = understand(s, 'قورمه سبزی').dishes;
  assert.ok(!d.rows.some(r => r.name === 'لیمو عمانی'));
  assert.deepEqual(d.skipped, ['لیمو عمانی']);
});

// Stand-in for Nima's 20 sentences (acceptance: at least 90% of rows right).
const SENTENCES = [
  ['۲ کیلو گوجه و نون سنگک، سه تا شیر', [['گوجه‌فرنگی', 2, 'کیلو'], ['سنگک', 2, 'عدد'], ['شیر', 3, 'لیتر']]],
  ['یه شانه تخم مرغ', [['تخم‌مرغ', 1, 'شانه']]],
  ['نیم کیلو پنیر و یک بسته کره', [['پنیر', 0.5, 'کیلو'], ['کره', 1, 'بسته']]],
  ['۵ کیلو برنج', [['برنج', 5, 'کیلو']]],
  ['ماست، دوغ، خامه', [['ماست', 1, 'سطل'], ['دوغ', 1, 'بطری'], ['خامه', 1, 'بسته']]],
  ['دو تا نون بربری و یه لواش', [['بربری', 2, 'عدد'], ['لواش', 1, 'بسته']]],
  ['۳ بطری آب معدنی', [['آب معدنی', 3, 'بطری']]],
  ['سیب‌زمینی ۲ کیلو\nپیاز ۱ کیلو', [['سیب‌زمینی', 2, 'کیلو'], ['پیاز', 1, 'کیلو']]],
  ['یک و نیم کیلو مرغ', [['مرغ', 1.5, 'کیلو']]],
  ['۲ و نیم کیلو گوشت چرخ کرده', [['گوشت چرخ‌کرده', 2.5, 'کیلو']]],
  ['چای و قند و شکر', [['چای', 1, 'بسته'], ['قند', 1, 'کیلو'], ['شکر', 1, 'کیلو']]],
  ['٣ قوطی رب', [['رب گوجه', 3, 'قوطی']]],
  ['ده تا تخم‌مرغ', [['تخم‌مرغ', 10, 'شانه']]],
  ['دو بسته ماکارونی و یه قوطی تن ماهی', [['ماکارونی', 2, 'بسته'], ['کنسرو تن ماهی', 1, 'قوطی']]],
  ['خیار ۳ کیلو، گوجه ۲ کیلو', [['خیار', 3, 'کیلو'], ['گوجه‌فرنگی', 2, 'کیلو']]],
  ['مایع ظرفشویی و دستمال کاغذی', [['مایع ظرفشویی', 1, 'بطری'], ['دستمال کاغذی', 1, 'بسته']]],
  ['۴ عدد لیمو ترش', [['لیمو ترش', 4, 'عدد']]],
  ['شیر کاکائو ۲ تا', [['شیر کاکائو', 2, 'بطری']]],
  ['دوازده تا نون تست', [['نان تست', 12, 'بسته']]],
  ['یه کیسه زباله و شامپو', [['کیسه زباله', 1, 'بسته'], ['شامپو', 1, 'بطری']]],
];

test('20 test sentences: at least 90% of rows right', () => {
  let right = 0, total = 0;
  for (const [text, want] of SENTENCES) {
    const got = parse(text).rows.map(r => [r.name, r.qty, r.unit]);
    total += want.length;
    right += want.filter((w, i) => JSON.stringify(got[i]) === JSON.stringify(w)).length;
  }
  assert.equal(SENTENCES.length, 20);
  assert.ok(right / total >= 0.9, `${right}/${total}`);
  assert.equal(right, total, `${right}/${total}`);
});
