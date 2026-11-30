import * as store from './store.js';
import { price } from './money.js';
import { esc, short, sym } from './fmt.js';
import { inline } from './inline.js';
import { toFa as fa } from './num.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const QR_MODULE = 2.5, QR_MIN = 145, DAY = 864e5;
const OK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const USUAL = [[1, 'هر روز'], [3, 'هر ۳ روز'], [7, 'هفته‌ای'], [14, 'دو هفته‌ای'], [30, 'ماهی']];
const RULE_NOTE = { norm: 'وقتش برسد پیشنهاد می‌کنم.', always: 'وقتش برسد خودم اضافه می‌کنم و خبر می‌دهم؛ برگرداندنی است.', never: 'دیگر پیشنهادش نمی‌کنم.' };
const sync = () => import('./sync.js');
let link = '', target = null, ctx = null;
const prNow = $('#prNow');

/* اشتراک: پیوند # و QR، بی‌سرور */
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(link); $('#copy').textContent = 'کپی شد'; } catch { $('#copy').textContent = 'کپی نشد'; }
};
$('#natShare').onclick = () => { if (navigator.share) navigator.share({ title: 'فهرست خرید', url: link }).catch(() => {}); else $('#copy').click(); };

export async function share(ui) {
  $('#copy').textContent = 'کپی پیوند';
  const { shareLink } = await sync();
  link = await shareLink(ui.S, location.origin + location.pathname, Date.now());
  $('#link').textContent = link;
  const { qr } = await import('./share.js');
  const m = await qr(link);
  const box = $('#qr');
  box.hidden = !m;
  if (!m) return;
  const n = m.length, c = Math.max(QR_MODULE, QR_MIN / n);
  let d = '';
  m.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x * c} ${y * c}h${c}v${c}h-${c}z`; }));
  box.innerHTML = `<svg width="${n * c}" height="${n * c}" viewBox="0 0 ${n * c} ${n * c}"><path d="${d}" fill="#1F2421"/></svg>`;
}

export async function openLink(ui) {
  const fragment = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  const { readShare, applyShare } = await sync();
  const got = await readShare(ui.S, fragment, Date.now());
  if (!got) return ui.toast('این پیوند خوانا نیست');
  if (got.stale) return ui.toast('پیوند قدیمی‌تر از ۹۰ روز است؛ ادغام نشد');
  const { added, changed, removed } = got.summary;
  if (!added.length && !changed.length && !removed.length) return ui.toast('فهرست‌ها یکی‌اند');
  (await import('./tray.js')).merge(ui, got.payload, got.summary, applyShare);
}

/* محل هر قلم، تکرار، قیمت، جای سفارشی */
export function openPlace(ui, it, { price: atPrice = false } = {}) {
  ctx = ui;
  target = it;
  const rec = ui.S.items[it.key];
  $('#plItem').textContent = `«${it.name}» را از کجا می‌خری؟ انتخابت برای دفعه‌های بعد می‌ماند.`;
  $('#plChips').innerHTML = store.allPlaces(ui.S).map(p => `<button class="chip" data-p="${p.id}" aria-pressed="${p.id === it.place}">${sym(p.sym)}${esc(p.name)}</button>`).join('')
    + '<button class="chip" id="plAdd"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>جای تازه</button>';
  $('#plAdd').onclick = newPlace;
  $$('#plChips .chip[data-p]').forEach(c => {
    c.onclick = () => {
      ui.act('place', s => store.setPlace(s, it.key, c.dataset.p), it.name);
      ui.renderList([it.id]);
      ui.closeSheet();
    };
  });
  $('#rpChips').innerHTML = [['norm', 'عادی'], ['always', 'همیشه'], ['never', 'هیچ‌وقت']].map(([k, l]) => `<button class="chip" data-r="${k}" aria-pressed="${(rec.rule || 'norm') === k}">${l}</button>`).join('');
  $$('#rpChips .chip').forEach(c => {
    c.onclick = () => {
      const r = c.dataset.r;
      const { r: res } = ui.act('rule', s => store.setRule(s, it.key, r === 'norm' ? null : r), it.name);
      $$('#rpChips .chip').forEach(x => x.setAttribute('aria-pressed', x === c));
      $('#rpNote').textContent = res.ask ? 'معمولاً هر چند وقت؟' : RULE_NOTE[r];
      askUsual(res.ask);
      ui.renderDue();
    };
  });
  $('#rpNote').textContent = '';
  askUsual(false);
  $('#prForm')?.replaceWith(prNow);
  showPrice();
  $('#prLast').className = 'cap';
  $('#plDel').onclick = () => ui.loadListx().then(m => {
    const pl = [...document.querySelectorAll('#groups .row')], i = pl.findIndex(li => li.dataset.id === String(it.id));
    const near = (pl[i + 1] ?? pl[i - 1])?.dataset.id;
    ui.closeSheet();
    m.remove(it.id, () => (document.querySelector(`#groups .row[data-id="${near}"] .pl`) ?? ui.q).focus());
  });
  ui.openSheet('#shPlace');
  if (atPrice) setTimeout(editPrice, 60);
}

function askUsual(on) {
  const box = $('#rpAsk');
  box.hidden = !on;
  box.innerHTML = on ? USUAL.map(([d, l]) => `<button class="chip" data-d="${d}">${l}</button>`).join('') : '';
  $$('#rpAsk .chip').forEach(c => {
    c.onclick = () => {
      ctx.act('usual', s => store.setUsual(s, target.key, +c.dataset.d), target.name);
      $('#rpNote').textContent = RULE_NOTE.always;
      askUsual(false);
      ctx.runAuto();
    };
  });
}

const ago = t => {
  const d = Math.round((Date.now() - t) / DAY);
  return d < 1 ? 'امروز' : d === 1 ? 'دیروز' : d < 7 ? `${fa(d)} روز پیش` : d < 30 ? `${fa(Math.round(d / 7))} هفته پیش` : `${fa(Math.round(d / 30))} ماه پیش`;
};

// The price is the number itself; tapping it edits it in place.
function showPrice() {
  const rec = ctx.S.items[target.key];
  const last = rec.prices?.at(-1);
  $('#prL').textContent = `قیمت هر ${last?.u ?? rec.unit}`;
  prNow.innerHTML = last
    ? `<button class="inl num" id="prEdit" aria-label="تغییر قیمت هر ${last.u}">${short(last.v)}</button> تومان`
    : '<button class="inl" id="prEdit">قیمت بده</button>';
  $('#prLast').textContent = last ? `آخرین بار ${short(last.v)}، ${ago(last.t)}` : '';
  $('#prEdit').onclick = editPrice;
}

function editPrice() {
  inline(prNow, {
    id: 'prForm', input: 'prIn', label: $('#prL').textContent, placeholder: 'مثلاً ۸۵ هزار', unit: 'تومان', reduced: ctx.RM,
    save: text => {
      const { r, id } = ctx.act('price', s => price(s, target.key, text, undefined, Date.now()), target.name);
      if (!r) { $('#prLast').textContent = 'قیمت را نفهمیدم؛ مثلاً «۸۵ هزار»'; return; }
      $('#prForm').replaceWith(prNow);
      showPrice();
      $('#prEdit').focus();
      ctx.refreshSide();
      if (r.warn) {
        $('#prLast').className = 'cap warn';
        $('#prLast').textContent = `${fa(r.warn.pct)}٪ گران‌تر از دفعهٔ قبل (${short(r.warn.from)}).`;
      }
      ctx.toast(r.warn ? `${target.name} ${fa(r.warn.pct)}٪ گران‌تر از دفعهٔ قبل` : 'قیمت ثبت شد', id);
    },
  });
}

// «جای تازه» is the last chip; it becomes a small field in place, Esc puts the chip back.
function newPlace() {
  const chip = $('#plAdd');
  const f = document.createElement('form');
  f.className = 'price';
  f.id = 'plNew';
  f.innerHTML = `<input id="plIn" aria-label="جای تازه" placeholder="مثلاً عطاری" maxlength="18"><button type="submit" class="ok" aria-label="افزودن جای تازه" disabled>${OK}</button>`;
  chip.replaceWith(f);
  const field = $('#plIn'), ok = f.querySelector('.ok');
  field.oninput = () => { ok.disabled = !field.value.trim(); };
  field.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); f.replaceWith(chip); chip.focus(); } };
  field.focus();
  f.onsubmit = e => {
    e.preventDefault();
    const v = field.value.trim();
    if (!v) return;
    const { r } = ctx.act('place', s => {
      const p = store.addPlace(s, v);
      if (p) store.setPlace(s, target.key, p.id);
      return p;
    }, target.name);
    if (!r) { $('#rpNote').textContent = 'این جا هست یا نامش بلند است.'; return; }
    ctx.renderList([target.id]);
    ctx.closeSheet();
  };
}
