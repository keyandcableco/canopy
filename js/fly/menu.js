// Canopy — js/fly/menu.js: the pages over the picture: the loading line, the title, and the pause menu, which mouse, keys, pad and a radio's sticks can all work.
// js/game.js gives it the rows and is told what was chosen.
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
// the name, drawn: plain strokes, and for the O a gap between four limbs
export const WORDMARK = `<svg class="mark" viewBox="-6 -10 668 122" aria-label="Canopy"><g fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
<path d="M78 16A48 48 0 1 0 78 84"/><path d="M118 98L160 2L202 98"/><path d="M246 98V2L318 98V2"/><path d="M362 13L460 5M366 95L456 90M378 -5L371 107M444 -6L452 105"/><path d="M500 98V2H534A27 27 0 0 1 534 56H500"/><path d="M582 2L618 52L654 2M618 52V98"/></g></svg>`;

export class Menu {
  // rows: [{ id, label, value() (a text, or null for a plain button), turn(d), note(), when() }]. on: { pick(id) }
  constructor(root, rows, on) {
    this.root = root; this.rows = rows; this.on = on; this.at = 0; this.open = false;
    this.load = root.appendChild(el('div', 'page load on', `${WORDMARK}<div class="line"><i></i></div><p></p>`)); this.bar = this.load.querySelector('i'); this.step = this.load.querySelector('p');
    this.title = root.appendChild(el('div', 'page title', `${WORDMARK}<p>Press any key or button, or raise the throttle</p>`));
    this.pause = root.appendChild(el('div', 'page pause', '<div class="panel"><h2>Paused</h2><ul></ul><p class="note"></p><p class="keys"><b>W A S D</b> left hand <b>&#8592; &#8593; &#8595; &#8594;</b> right hand<br><b>M</b> flight mode <b>V</b> camera <b>H</b> display <b>R</b> start again</p></div>')); const ul = this.pause.querySelector('ul'); this.note = this.pause.querySelector('.note');
    rows.forEach((r, i) => {
      const li = r.li = ul.appendChild(el('li', r.value ? '' : 'plain', `<span>${r.label}</span>${r.value ? '<em><button tabindex="-1" aria-label="less">&#8249;</button><output></output><button tabindex="-1" aria-label="more">&#8250;</button></em>' : ''}`)); r.out = li.querySelector('output');
      li.addEventListener('mousemove', () => this.go(i)); li.addEventListener('click', e => { const b = e.target.closest('button'); this.go(i); if (!r.value) on.pick(r.id); else this.turn(b && b === li.querySelector('button') ? -1 : 1); });
    });
  }
  progress(k, what) { this.bar.style.transform = `scaleX(${Math.max(0.004, k).toFixed(3)})`; if (what) this.step.textContent = what; }
  fail(s) { this.load.classList.add('bad'); this.step.textContent = s; }
  show(page) { for (const p of ['load', 'title', 'pause']) this[p].classList.toggle('on', p === page); this.open = page === 'pause'; if (this.open) { this.at = 0; this.refresh(); } document.body.classList.toggle('flying', !page); }
  refresh() { for (const r of this.rows) { r.li.hidden = !!r.when && !r.when(); if (r.value) r.out.textContent = r.value(); } this.go(this.at, true); }
  go(i, force) { if (i === this.at && !force) return; this.at = i; this.rows.forEach((r, k) => r.li.classList.toggle('at', k === i)); const r = this.rows[i]; this.note.textContent = r.note ? r.note() : ''; }
  // up 1, right 2, down 3, left 4 (js/fly/input.js)
  nav(dir) { if (dir === 1 || dir === 3) { let i = this.at; const n = this.rows.length; do i = (i + (dir === 3 ? 1 : n - 1)) % n; while (this.rows[i].li.hidden); this.go(i); } else this.turn(dir === 2 ? 1 : -1); }
  turn(d) { const r = this.rows[this.at]; if (r.turn) { r.turn(d); this.refresh(); } }
  pick() { const r = this.rows[this.at]; if (r.value) this.turn(1); else this.on.pick(r.id); }
}
