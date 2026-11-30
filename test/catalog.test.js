import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, addQty, parseEntry, search } from '../src/catalog.js';
import { toFa } from '../src/num.js';

test('same unit adds up, different unit stays alongside', () => {
  assert.deepEqual(addQty([[1, 'کیلو']], 2, 'کیلو'), [[3, 'کیلو']]);
  assert.deepEqual(addQty([[1, 'کیلو']], 2, 'بسته'), [[1, 'کیلو'], [2, 'بسته']]);
});

test('parses a trailing quantity and unit in Persian or Latin digits', () => {
  assert.deepEqual(parseEntry('گوجه ۲ کیلو'), { name: 'گوجه', qty: 2, unit: 'کیلو' });
  assert.deepEqual(parseEntry('سنگک 3'), { name: 'سنگک', qty: 3, unit: undefined });
  assert.deepEqual(parseEntry('برنج ۱٫۵ کیلو'), { name: 'برنج', qty: 1.5, unit: 'کیلو' });
  assert.deepEqual(parseEntry('ماست'), { name: 'ماست' });
  assert.deepEqual(parseEntry('شیر 0'), { name: 'شیر 0' });
});

test('search starts at two letters, prefers prefixes, caps at 4 and ignores ZWNJ/Arabic letters', () => {
  assert.deepEqual(search('ش', CATALOG), []);
  const hits = search('شی', CATALOG).map(c => c.name);
  assert.equal(hits[0], 'شیر');
  assert.ok(hits.length <= 4);
  assert.equal(search('تخم مرغ', CATALOG)[0].name, 'تخم‌مرغ');
  assert.equal(search('شير', CATALOG)[0].name, 'شیر');
});

test('herbs, cooking vegetables and meat start with suggestions off', () => {
  for (const n of ['سبزی خوردن', 'شوید', 'گوجه‌فرنگی', 'مرغ']) assert.equal(CATALOG.find(c => c.name === n).suggest, false, n);
  assert.equal(CATALOG.find(c => c.name === 'شیر').suggest, true);
});

test('Persian digits for display', () => {
  assert.equal(toFa(12), '۱۲');
  assert.equal(toFa(1.5), '۱٫۵');
});

test('an exact name match ranks first, ahead of longer names sharing the prefix', () => {
  assert.equal(search('سیب', CATALOG)[0].name, 'سیب');
  assert.equal(search('سیب', CATALOG)[1].name, 'سیب‌زمینی');
  const own = [{ name: 'شیر کاکائو' }, { name: 'شیر' }];
  assert.equal(search('شیر', own)[0].name, 'شیر');
});
