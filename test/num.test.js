import { test } from 'node:test';
import assert from 'node:assert/strict';
import { number, parsePrice, toFa, toLatin, toman } from '../src/num.js';

test('numbers in Persian, Arabic and Latin digits, fractions and words up to twenty', () => {
  for (const [t, v] of [['۳', 3], ['٣', 3], ['3', 3], ['۱٫۵', 1.5], ['2.5', 2.5], ['1/2', 0.5], ['سه', 3], ['شیش', 6], ['بیست', 20], ['نیم', 0.5], ['۱۲', 12]]) assert.equal(number(t), v, t);
  for (const t of ['شیر', '1/0', '', '۲کیلو']) assert.equal(number(t), null, t);
});

test('digits normalise both ways, every Arabic decimal separator included', () => {
  assert.equal(toLatin('۱٫۵ و ٢٫٥'), '1.5 و 2.5');
  assert.equal(toFa(2.5), '۲٫۵');
});

test('prices: «۸۵ هزار», «۱٫۲ میلیون», separators and «تومان»', () => {
  assert.equal(parsePrice('۸۵ هزار'), 85000);
  assert.equal(parsePrice('۱٫۲ میلیون'), 1200000);
  assert.equal(parsePrice('۸۵٬۰۰۰'), 85000);
  assert.equal(parsePrice('85,000 تومان'), 85000);
  assert.equal(parsePrice('بیست هزار تومن'), 20000);
  for (const t of ['', 'گران', '0', '۸۵ هزار و پونصد', '۲ کیلو']) assert.equal(parsePrice(t), null, t);
});

test('toman shows Persian digits with the Persian thousands separator', () => {
  assert.equal(toman(85000), '۸۵٬۰۰۰');
  assert.equal(toman(1234567), '۱٬۲۳۴٬۵۶۷');
  assert.equal(toman(950), '۹۵۰');
});
