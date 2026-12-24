// Canopy — js/fly/store.js (from Sky Sticks): what is remembered between visits (this browser only, localStorage key 'canopy').
let all = {};
try { all = JSON.parse(localStorage.getItem('canopy')) || {}; } catch { all = {}; }
let t = 0; const fresh = new Set();           // what this window has changed and not yet written
export const load = k => all[k];
export function save(k, v) {
  all[k] = v; fresh.add(k); if (typeof localStorage === 'undefined') return;
  clearTimeout(t); t = setTimeout(flush, 150);
}
// Only what changed here is written, on top of what is there now: a second window left open can't put old stars back
export function flush() { if (!fresh.size) return; try { const o = JSON.parse(localStorage.getItem('canopy')) || {}; for (const k of fresh) o[k] = all[k]; localStorage.setItem('canopy', JSON.stringify(o)); fresh.clear(); } catch { /* a full or private store: play on, just don't remember */ } }
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', flush);
  addEventListener('storage', e => { if (e.key !== 'canopy' || !e.newValue) return; try { const o = JSON.parse(e.newValue); for (const k in o) if (!fresh.has(k)) all[k] = o[k]; } catch { /* not ours */ } });
}
