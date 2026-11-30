import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISH_NAMES, findDish, ingredients } from '../src/dishes.js';
import { parse } from '../src/parse.js';
import { add, applyCard, blank } from '../src/store.js';
import { CATALOG_BY_KEY, normalize } from '../src/catalog.js';

const SPEC = ['قورمه‌سبزی', 'قیمه', 'فسنجان', 'زرشک‌پلو با مرغ', 'عدس‌پلو', 'آبگوشت', 'کوبیده', 'کشک‌بادمجان', 'میرزاقاسمی', 'استانبولی', 'ماکارونی', 'کوکوسبزی'];
const MEAT = ['گوشت گوسفندی', 'گوشت چرخ‌کرده'];
const steps = (q, step) => Math.abs(q / step - Math.round(q / step)) < 1e-9;

test('the twelve dishes of the spec', () => {
  assert.deepEqual(DISH_NAMES, SPEC);
  for (const name of SPEC) assert.equal(parse(`${name} برای ۴ نفر`).dishes[0]?.dish, name, name);
});

test('every dish gives sensible, purchasable amounts for 1, 4 and 9 people', () => {
  for (const name of SPEC) {
    const dish = findDish(name).dish;
    const [one, four, nine] = [1, 4, 9].map(n => ingredients(dish, n));
    four.forEach((r, i) => {
      assert.ok(one[i].qty > 0, `${name}/${r.name}`);
      assert.ok(one[i].qty <= r.qty && r.qty <= nine[i].qty, `${name}/${r.name} grows with people`);
      if (r.pantry) return assert.equal(one[i].qty, nine[i].qty, `${name}/${r.name} pantry pack`);
      if (MEAT.includes(r.name)) for (const x of [one[i], r, nine[i]]) assert.ok(steps(x.qty, 0.1), `${name}/${r.name} meat by 100 g: ${x.qty}`);
      if (r.name === 'تخم‌مرغ') for (const x of [one[i], r, nine[i]]) assert.ok(Number.isInteger(x.qty), `${name} eggs whole: ${x.qty}`);
      if (r.unit === 'عدد') assert.ok(Number.isInteger(nine[i].qty));
    });
    assert.ok(nine.filter(r => !r.pantry).some((r, i) => r.qty > four.filter(x => !x.pantry)[i].qty), `${name} scales up`);
  }
});

test('scaling: 6 people of قورمه‌سبزی, eggs of کوکوسبزی for 1 and 9', () => {
  const qorme = Object.fromEntries(ingredients(findDish('قورمه‌سبزی').dish, 6).map(r => [r.name, r.qty]));
  assert.equal(qorme['گوشت گوسفندی'], 0.8);
  assert.equal(qorme['لیمو عمانی'], 8);
  const kuku = n => ingredients(findDish('کوکوسبزی').dish, n).find(r => r.name === 'تخم‌مرغ').qty;
  assert.deepEqual([kuku(1), kuku(4), kuku(9)], [2, 6, 14]);
});

test('pantry rows (salt, oil, spice) come unticked as «شاید داری» with the catalog pack', () => {
  const [d] = parse('قیمه').dishes;
  const pantry = d.rows.filter(r => r.pantry);
  assert.deepEqual(pantry.map(r => r.name), ['برنج', 'رب گوجه', 'روغن', 'نمک', 'زردچوبه']);
  assert.ok(pantry.every(r => !r.checked));
  assert.deepEqual(pantry.find(r => r.name === 'برنج'), { name: 'برنج', qty: 5, unit: 'کیلو', pantry: true, key: 'برنج', known: true, checked: false });
});

test('applying a dish merges into the list like any add: same unit sums, other units stay alongside', () => {
  const s = blank();
  add(s, { name: 'پیاز', qty: 1, unit: 'کیلو' });
  add(s, { name: 'تخم‌مرغ' });
  const [d] = parse('میرزاقاسمی').dishes;
  applyCard(s, d.rows, { source: 'dish' });
  const qs = key => s.list.find(r => r.key === key)?.qs;
  assert.deepEqual(qs('تخم مرغ'), [[1, 'شانه'], [4, 'عدد']]);
  assert.equal(qs('روغن'), undefined);
  assert.equal(s.stats.fromDish, 4);
  const [k] = parse('کوبیده').dishes;
  applyCard(s, k.rows, { source: 'dish' });
  assert.deepEqual(qs('پیاز'), [[1.5, 'کیلو']]);
});

test('every ingredient of every dish is a catalog item', () => {
  for (const name of DISH_NAMES) {
    const { dish } = findDish(name);
    for (const n of [...dish.items.map(([x]) => x), ...dish.pantry]) assert.ok(CATALOG_BY_KEY.get(normalize(n)), `${name}: ${n}`);
  }
});
