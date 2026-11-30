import { curve } from './motion.js';
import { esc } from './fmt.js';
import { toFa as fa } from './num.js';

const $ = s => document.querySelector(s);
const THINK_MS = curve('state').duration;
let ui, P_ = null, stopMic = null, thinkTimer = null;

const cardOf = r => (r.rows.length || r.dishes.length || r.unclear.length ? r : null);
const understand = () => (P_ && ui.q.value.trim() ? cardOf(P_.understand(ui.S, ui.q.value)) : null);
const loadParse = () => import('./parse.js').then(m => { P_ = m; });

export function sendLabel(r) {
  const b = $('#send');
  if (r && !r.dishes.length && !r.unclear.length && r.rows.length) {
    b.classList.add('pill');
    b.textContent = `افزودن ${r.rows.length > 1 ? fa(r.rows.length) + ' قلم' : ''}`.trim();
    b.setAttribute('aria-label', `افزودن ${r.rows.map(i => i.name).join(' و ')}`);
  } else {
    b.classList.remove('pill');
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
    b.setAttribute('aria-label', r?.dishes.length ? 'ببین چه لازم است' : 'بفرست');
  }
}

function showUnderstanding(r) {
  sendLabel(r);
  ui.voice.style.opacity = 0;
  if (!r) { ui.und.innerHTML = ''; ui.voice.style.opacity = 1; return; }
  ui.und.innerHTML = [
    ...r.dishes.map(d => `<span class="tok meal">${esc(d.dish)} برای ${fa(d.people)} نفر${d.assumed ? '؟' : ''} <i>← ${fa(d.rows.length)} قلم</i></span>`),
    ...r.rows.map(i => `<span class="tok${i.known ? '' : ' unk'}">${esc(i.name)} <i>${fa(i.qty)} ${i.unit}${i.known ? '' : '، ناشناخته'}</i></span>`),
    ...r.unclear.map(u => `<span class="tok unk">${esc(u)} <i>؟</i></span>`),
  ].join('');
}

function onFocus() {
  loadParse().then(() => { if (document.activeElement === ui.q) showUnderstanding(understand()); });
  if (ui.state === 'idle') ui.setState('listen');
}

function onInput() {
  $('#send').disabled = !ui.q.value.trim();
  if (ui.state !== 'listen') ui.setState('listen');
  ui.SH.amp.v += 5;
  ui.wake();
  if (P_) showUnderstanding(understand());
  else loadParse().then(() => showUnderstanding(understand()));
}

export function init(context) {
  ui = context;
  ui.q.addEventListener('focus', onFocus);
  ui.q.addEventListener('input', onInput);
  ui.q.addEventListener('blur', () => { setTimeout(() => { if (ui.state === 'listen' && !ui.q.value.trim() && !ui.micOn) { ui.setState('idle'); ui.idleVoice(); } }, 120); });
}

// Whatever happened before this module loaded: focus, and the text typed so far, exactly as typed.
export function replay(type) {
  if (type === 'focus') onFocus();
  if (ui.q.value) onInput();
}

export async function send() {
  await loadParse();
  const r = understand();
  if (r) submit(r);
}

// صدا: فقط اگر تشخیص فارسی هست؛ متن را در ورودی می‌گذارد و هرگز خودش نمی‌فرستد
function micOff() {
  ui.micOn = false;
  $('#mic').setAttribute('aria-pressed', 'false');
  ui.SH.amp.t = 0;
  stopMic?.();
  stopMic = null;
}

export async function mic() {
  if (ui.micOn) return micOff();
  ui.micOn = true;
  $('#mic').setAttribute('aria-pressed', 'true');
  ui.setState('listen');
  loadParse();
  const { listen } = await import('./voice.js');
  stopMic = listen({
    onText: text => { ui.q.value = text; $('#send').disabled = !text.trim(); showUnderstanding(understand()); },
    onEnd: () => { if (ui.micOn) micOff(); },
    onUnsupported: () => { micOff(); $('#mic').hidden = true; ui.toast('تشخیص گفتار فارسی روی این مرورگر نیست'); },
  });
  ui.wake();
}

function submit(r) {
  micOff();
  const { voice, und, q } = ui;
  if (r.unclear.length) {
    voice.innerHTML = `<p>${esc(r.ask)}</p>`;
    voice.style.opacity = 1;
    ui.announce(r.ask);
    return;
  }
  if (r.dishes.length) {
    const d = r.dishes[0];
    ui.setState('think');
    und.innerHTML = '';
    voice.innerHTML = `<p>دارم مواد ${esc(d.dish)} را برای ${fa(d.people)} نفر حساب می‌کنم<span class="sub">از دستورهای ذخیره‌شده؛ چیزی بی‌اجازه اضافه نمی‌شود.</span></p><div class="acts"><button class="b-ghost" id="stopBtn">بس کن</button></div>`;
    voice.style.opacity = 1;
    $('#stopBtn').onclick = stopThink;
    thinkTimer = setTimeout(() => import('./tray.js').then(m => m.answer(ui, r)), ui.RM ? 0 : THINK_MS);
    return;
  }
  ui.addRows(r.rows, $('#ask'), { source: 'text' });
  q.value = '';
  $('#send').disabled = true;
  sendLabel(null);
  q.blur();
  ui.setState('idle');
  ui.idleVoice();
}

export function stopThink() {
  clearTimeout(thinkTimer);
  ui.setState('listen');
  showUnderstanding(understand());
  ui.q.focus();
}
