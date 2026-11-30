import { anim } from './motion.js';

// Swaps a shown number for a borderless input on the same line: Enter saves, Esc or leaving it empty puts the line back.
export function inline(row, { id, input, label, placeholder, unit, save, reduced }) {
  const f = document.createElement('form');
  f.id = id;
  f.className = 'bud-edit';
  f.innerHTML = `<input id="${input}" inputmode="decimal" aria-label="${label}" placeholder="${placeholder}"><span class="u">${unit}</span><button type="submit" class="inl">ثبت</button>`;
  row.replaceWith(f);
  const field = f.querySelector('input');
  const back = () => {
    if (!f.isConnected) return;
    f.replaceWith(row);
    row.querySelector('button')?.focus();
  };
  f.onsubmit = e => { e.preventDefault(); save(field.value); };
  field.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); back(); } };
  field.onblur = () => setTimeout(() => { if (!field.value.trim() && !f.contains(document.activeElement)) back(); }, 150);
  anim(f, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 'sheet', reduced);
  field.focus();
  return f;
}
