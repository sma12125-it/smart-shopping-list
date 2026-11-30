export const PREFIX = '#s=';
export const FORMAT = 1;
export const TOMB_TTL = 90 * 864e5;
export const MAX_SKEW = 864e5;
export const QR_MAX_VERSION = 25;

// Total order for last-writer-wins: time, then device id, then a tombstone over a row on a full tie.
const rank = e => [e.t, e.d, e.gone ? 1 : 0];
function newer(a, b) {
  const x = rank(a), y = rank(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// Entries are keyed rows { qs, t, d, name } or tombstones { gone: true, bought, t, d }.
// Union; for a shared key the newer entry wins. Commutative, associative and idempotent.
export function merge(local, remote) {
  const out = { ...local };
  const summary = { added: [], changed: [], removed: [] };
  for (const [key, r] of Object.entries(remote)) {
    const l = local[key];
    if (l && !newer(r, l)) continue;
    out[key] = r;
    if (r.gone) { if (l && !l.gone) summary.removed.push({ key, name: l.name, bought: !!r.bought }); }
    else if (!l || l.gone) summary.added.push({ key, name: r.name, qs: r.qs });
    else if (JSON.stringify(l.qs) !== JSON.stringify(r.qs)) summary.changed.push({ key, name: r.name, from: l.qs, to: r.qs });
  }
  return { entries: out, summary };
}

const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

// Times are sent as offsets back from `at`, devices as indexes: deflate-raw then base64url in the # fragment.
export async function encode(entries, device, at) {
  const devices = [device];
  const dev = d => (devices.includes(d) ? devices.indexOf(d) : devices.push(d) - 1);
  const rows = [], gone = [];
  for (const [key, e] of Object.entries(entries)) {
    if (e.gone) gone.push([key, at - e.t, dev(e.d), e.bought ? 1 : 0]);
    else rows.push(e.name === key ? [key, e.qs, at - e.t, dev(e.d)] : [key, e.qs, at - e.t, dev(e.d), e.name]);
  }
  const json = JSON.stringify([FORMAT, at, devices, rows, gone]);
  return PREFIX + b64url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
}

const validQs = qs => Array.isArray(qs) && qs.length > 0 && qs.every(p => Array.isArray(p) && p[0] > 0 && typeof p[1] === 'string');

// Fragment → { at, from, entries }, or null when it is not a readable list. Entries dated in the future are dropped.
export async function decode(fragment, now) {
  if (!fragment?.startsWith(PREFIX)) return null;
  try {
    const bytes = await pipe(unb64url(fragment.slice(PREFIX.length)), new DecompressionStream('deflate-raw'));
    const [format, at, devices, rows, gone] = JSON.parse(new TextDecoder().decode(bytes));
    if (format !== FORMAT || !Number.isFinite(at) || !Array.isArray(devices) || !Array.isArray(rows) || !Array.isArray(gone)) return null;
    const entries = {};
    const time = dt => (Number.isFinite(dt) ? at - dt : NaN);
    for (const [key, qs, dt, di, name] of rows) {
      const t = time(dt);
      if (typeof key === 'string' && key && validQs(qs) && t <= now + MAX_SKEW && typeof devices[di] === 'string') entries[key] = { qs, t, d: devices[di], name: name ?? key };
    }
    for (const [key, dt, di, bought] of gone) {
      const t = time(dt);
      if (typeof key === 'string' && key && t <= now + MAX_SKEW && typeof devices[di] === 'string') entries[key] = { gone: true, bought: !!bought, t, d: devices[di] };
    }
    return { at, from: devices[0], entries };
  } catch {
    return null;
  }
}

// QR modules as rows of booleans, or null when the link needs more than QR_MAX_VERSION (then share the link only).
export async function qr(text, maxVersion = QR_MAX_VERSION) {
  const { default: { QrCode, QrSegment } } = await import('../vendor/qrcodegen.js');
  try {
    const code = QrCode.encodeSegments(QrSegment.makeSegments(text), QrCode.Ecc.LOW, 1, maxVersion);
    return Array.from({ length: code.size }, (_, y) => Array.from({ length: code.size }, (_, x) => code.getModule(x, y)));
  } catch {
    return null;
  }
}
