import { CK, J, PLUS, esc, qtyText } from './fmt.js';
import { Spring } from './motion.js';
import { round, toFa as fa, toLatin } from './num.js';

const $ = s => document.querySelector(s);
let proposal = [], ctx = null, onAccept = null, dropMsg = '';

function countBtn() {
  const n = proposal.filter(p => p.on).length;
  $('#addAll').disabled = !n;
  $('#addAll').innerHTML = `${PLUS}افزودن ${fa(n)} قلم`;
}

// Dish card: what is in it, why, pantry rows unticked; nothing changes until «افزودن».
export function answer(ui, r) {
  const inList = new Set(ui.S.list.map(x => x.key));
  proposal = [...r.dishes.flatMap(d => d.rows), ...r.rows].map(p => ({ ...p, on: p.checked }));
  const d = r.dishes[0];
  const un = proposal.filter(p => p.pantry).length;
  const skipped = r.dishes.flatMap(x => x.skipped ?? []);
  const meta = (d.assumed ? 'نفرات را نگفتی؛ ۴ نفر حساب کردم. ' : `چرا: دستور ۴‌نفره${d.people !== 4 ? '، ضرب در ' + fa(round(d.people / 4, 2)) : ''}. `)
    + (un ? `${fa(un)} مورد انباری است؛ تیک نزدم.` : '') + (skipped.length ? ` ${skipped.join('، ')} را نیاوردم چون «هیچ‌وقت» زدی.` : '');
  const lis = proposal.map(p => {
    const li = document.createElement('li');
    if (p.pantry) li.className = 'unsure';
    li.innerHTML = `<button class="tg" role="checkbox" aria-checked="${p.on}" aria-label="${esc(p.name)}">${CK}</button><div class="nm">${esc(p.name)}${p.pantry ? '<small>شاید داری؛ تیک نزدم.</small>' : inList.has(p.key) ? '<small>در فهرستت هست؛ با آن یکی می‌شود.</small>' : ''}</div><span class="qt num"><span class="qv">${fa(p.qty)}</span><input class="qe" inputmode="decimal" aria-label="مقدار ${esc(p.name)}" value="${fa(p.qty)}"> ${p.unit}</span>`;
    li.querySelector('.qe').oninput = e => { const v = +toLatin(e.target.value); if (v > 0) { p.qty = v; li.querySelector('.qv').textContent = fa(v); } };
    li.querySelector('.tg').onclick = e => { p.on = !p.on; e.currentTarget.setAttribute('aria-checked', p.on); countBtn(); };
    return li;
  });
  openTray(ui, r.dishes.map(x => `${x.dish} برای ${fa(x.people)} نفر`).join(' و '), meta, lis, '', () => ui.addRows(proposal.filter(p => p.on), $('#addAll'), { source: 'dish' }), true);
  countBtn();
  ui.announce(`${fa(proposal.length)} قلم برای ${d.dish} پیشنهاد شد. ${un ? fa(un) + ' مورد نامطمئن تیک نخورده.' : ''}`);
}

const since = t => {
  const m = Math.round((Date.now() - t) / 6e4);
  return m < 1 ? 'همین حالا' : m < 60 ? `${fa(m)} دقیقه پیش` : m < 1440 ? `${fa(Math.round(m / 60))} ساعت پیش` : `${fa(Math.round(m / 1440))} روز پیش`;
};

// Merge card for an opened link: what changed, no zero counts, crossed-out rows set apart, then one confirm.
export function merge(ui, payload, { added, changed, removed }, applyShare) {
  const line = (name, note, gone) => {
    const li = document.createElement('li');
    if (gone) li.className = 'gone';
    li.innerHTML = `<div class="nm">${esc(name)}<small>${note}</small></div>`;
    return li;
  };
  const lis = [
    ...added.map(a => line(a.name, `تازه، ${qtyText(a.qs)}`)),
    ...changed.map(c => line(c.name, `${qtyText(c.from)} ← <b>${qtyText(c.to)}</b>`)),
    ...removed.map(r => line(r.name, r.bought ? 'در گوشیِ دیگر خریده شد' : 'در گوشیِ دیگر حذف شد', true)),
  ];
  const counts = [[added, 'قلم تازه'], [changed, 'تغییر'], [removed, 'خط‌خورده']].filter(([x]) => x.length).map(([x, l]) => `${fa(x.length)} ${l}`).join('، ');
  openTray(ui, 'فهرستی که برایت فرستادند', `چرا: از فهرست مشترکِ ${J(payload.at, { day: 'numeric', month: 'long' })}. ${counts}؛ ${since(payload.at)} فرستاده شده.`, lis, `ادغام ${fa(lis.length)} تغییر`, () => {
    const from = $('#addAll').getBoundingClientRect();
    const before = ui.positions();
    const { id } = ui.act('share', s => applyShare(s, payload), counts);
    ui.renderList(added.map(a => ui.S.list.find(r => r.key === a.key)?.id));
    ui.flip(before);
    ui.pulse(1);
    if (!ui.RM && added.length) flyTo(from, added.length, 'drop', 90);
    ui.toast('فهرست‌ها ادغام شد', id);
    ui.refreshSide();
  }, false, { drop: 'فعلاً نه', dropped: 'باشد؛ پیوند را هر وقت خواستی دوباره باز کن' });
  const h = $('#trayH');
  h.tabIndex = -1;
  h.focus();
  ui.announce(`فهرستی که برایت فرستادند: ${counts}. برای ادغام تأیید کن.`);
}

function openTray(ui, title, meta, items, label, accept, editable, { drop = 'نه', dropped = 'باشد، چیزی اضافه نشد' } = {}) {
  ctx = ui;
  dropMsg = dropped;
  $('#dropAll').textContent = drop;
  $('#trayH').textContent = title;
  $('#trayMeta').textContent = meta;
  $('#prop').replaceChildren(...items);
  $('#editAll').hidden = !editable;
  onAccept = accept;
  $('#addAll').innerHTML = label;
  $('#addAll').disabled = false;
  $('#addAll').onclick = () => { onAccept?.(); closeTray(); };
  $('#dropAll').onclick = dropAll;
  $('#editAll').onclick = e => {
    const on = ui.tray.classList.toggle('edit');
    e.currentTarget.textContent = on ? 'تمام' : 'ویرایش';
    if (on) ui.tray.querySelector('.qe')?.focus();
  };
  $('#toast').classList.remove('on');
  ui.voice.style.opacity = 0;
  ui.und.innerHTML = '';
  ui.tray.classList.add('on');
  if (ui.RM) ui.tray.animate([{ opacity: 0 }, { opacity: 1 }], 150);
  ui.setState('answer');
  setTimeout(emerge, ui.RM ? 0 : 260);
}

// Answer drops leave the core and each becomes one row.
function emerge() {
  const { SH, RM } = ctx;
  const lis = [...$('#prop').children];
  if (RM || !ctx.glOK) {
    lis.forEach((li, i) => { li.classList.add('in'); if (!RM) li.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: i * 60, fill: 'backwards' }); });
    return;
  }
  const c = ctx.core.getBoundingClientRect();
  ctx.drops = lis.slice(0, 8).map((li, i) => {
    const r = (li.querySelector('.tg span') ?? li.querySelector('.nm')).getBoundingClientRect();
    const tx = r.left + r.width / 2 - c.left, ty = r.top + r.height / 2 - c.top;
    const ang = Math.atan2(ty - SH.cy.p, tx - SH.cx.p);
    const sx = SH.cx.p + Math.cos(ang) * SH.S.p * 0.55, sy = SH.cy.p + Math.sin(ang) * SH.S.p * 0.55;
    return { li, x: new Spring(sx, 'drop'), y: new Spring(sy, 'drop'), r: new Spring(0, 'grow'), tx, ty, at: performance.now() + i * 90, phase: 0 };
  });
  lis.slice(8).forEach(li => li.classList.add('in'));
  ctx.wake();
}

function closeTray() {
  const ui = ctx;
  ui.tray.classList.remove('on', 'edit');
  $('#editAll').textContent = 'ویرایش';
  ui.drops = [];
  onAccept = null;
  ui.q.value = '';
  $('#send').disabled = true;
  ui.ask?.sendLabel(null);
  ui.setState('idle');
  ui.idleVoice();
}

export function dropAll() {
  if (!ctx) return;
  closeTray();
  ctx.toast(dropMsg);
}

// Sparks from where rows came from to the list count.
export function flyTo(f, n, spring = 'fly', gap = 60) {
  const phone = matchMedia('(max-width:699px)').matches;
  const tgt = $(phone ? '#pgList' : '#listH').getBoundingClientRect();
  for (let i = 0; i < Math.min(n, 6); i++) {
    const el = document.createElement('div');
    el.className = 'spark';
    document.body.appendChild(el);
    const x = new Spring(f.left + f.width / 2 + (i - n / 2) * 8, spring), y = new Spring(f.top + f.height / 2, spring);
    x.t = tgt.left + tgt.width / 2;
    y.t = tgt.top + tgt.height / 2;
    y.v = -500 - i * 60;
    let last = performance.now();
    const st = last + i * gap;
    const step = now => {
      const dt = Math.min(32, now - last) / 1000;
      last = now;
      if (now > st) { x.step(dt); y.step(dt); }
      el.style.transform = `translate(${x.p}px,${y.p}px)`;
      if (Math.abs(x.p - x.t) < 2 && Math.abs(y.p - y.t) < 2) {
        el.remove();
        $(phone ? '#pgCnt' : '#listCnt').animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 300 });
      } else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
