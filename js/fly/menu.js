// Canopy — js/fly/menu.js: the pages over the picture: the loading line, the title with its ways to play, the pause menu and the pages after a fight and after a run, which mouse, keys,
// pad and a radio's sticks can all work. js/game.js gives it the rows and is told what was chosen.
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
// the name, drawn: plain strokes, and for the O a gap between four limbs
export const WORDMARK = `<svg class="mark" viewBox="-6 -10 668 122" aria-label="Canopy"><g fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
<path d="M78 16A48 48 0 1 0 78 84"/><path d="M118 98L160 2L202 98"/><path d="M246 98V2L318 98V2"/><path d="M362 13L460 5M366 95L456 90M378 -5L371 107M444 -6L452 105"/><path d="M500 98V2H534A27 27 0 0 1 534 56H500"/><path d="M582 2L618 52L654 2M618 52V98"/></g></svg>`;
// the pause menu in groups, with a little air between them. A row that is in none comes with the last
const GROUPS = [['resume'], ['arena', 'rival', 'damage', 'goal', 'lock', 'auto'], ['mode', 'sticks', 'order', 'tilt', 'blades'], ['view', 'quality', 'vol'], ['camp', 'again', 'river', 'storm'], ['journey', 'run', 'cruise', 'snow', 'fight', 'free']];
const WAYS = ['fight', 'free', 'journey', 'run', 'cruise', 'snow'];      // the ways to play, in the order of the title. Their names are the labels of the pause menu's rows
const VALUE = '<em><button tabindex="-1" aria-label="less">&#8249;</button><output></output><button tabindex="-1" aria-label="more">&#8250;</button></em>';
const SETTLE = 700;      // ms after a fight in which nothing can be chosen: your thumb is still on the trigger, and Space fires as well as picks
const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = n => NUMBER[n] || String(n), some = (n, one) => word(n) + ' ' + one + (n === 1 ? '' : 's'), cap = s => s[0].toUpperCase() + s.slice(1);

// how it went, in plain words
function story(F) {
  const me = F.me, s = Math.round(F.time), m = Math.floor(s / 60), won = F.winner.me, near = me.shots ? me.hits / me.shots : 0, dodged = me.shaken || 0, luck = Math.max(0, me.dodged - dodged);
  const time = m ? some(m, 'minute') + (s % 60 ? ' and ' + some(s % 60, 'second') : '') : some(s, 'second'), aim = !me.shots ? 'You never fired.' : !me.hits ? 'None of your shots hit.' : near > 0.45 ? 'About every second shot hit.' : `One shot in ${word(Math.round(1 / near))} hit.`;
  const got = dodged ? `You shook off ${some(dodged, 'missile')} in a window${luck ? `, and ${word(luck)} more missed you` : ''}.` : luck ? `${cap(some(luck, 'missile'))} missed you.` : won ? '' : 'When a missile comes, fly through the amber ring: that shakes it off.';
  return `Against the ${F.rival.name}, in ${time}. ${aim} ${got}`;
}

// how a run ended (js/run/run.js, what finish() tells)
const ENDS = { storm: 'The storm caught you', hit: 'You hit the wood', down: 'You came down', water: 'You went into the water', empty: 'The pack ran out' }, far = m => Math.floor(m).toLocaleString('en-US') + ' m';
function tale(o) {
  const s = Math.round(o.secs), m = Math.floor(s / 60), time = m ? some(m, 'minute') + (s % 60 ? ' and ' + some(s % 60, 'second') : '') : some(s, 'second'), all = o.passed + o.touched + o.missed;
  return `${ENDS[o.why] || ENDS.hit} after ${time}. ${all ? `${cap(word(o.passed))} of ${word(all)} gaps threaded. ` : ''}${!o.was ? 'That is the distance to beat, and its ghost flies with you from now on.' : o.best ? `${far(o.dist - o.was)} further than your best so far.` : `Your best here is ${far(o.was)}.`}`;
}

export class Menu {
  // on: { pick(id): a row of the pause menu, or of the page after a fight; play(id): one of WAYS, from the title }
  // on.alone(): whether R starts again here
  // rows: [{ id, label, value() (a text, or null for a plain button), turn(d), note(), when(), hint() (beside it on the title), sure() }]
  constructor(root, rows, on) {
    this.root = root; this.on = on; this.at = 0; this.open = false; const place = r => { const g = GROUPS.findIndex(l => l.includes(r.id)); return g < 0 ? 99 : g * 20 + GROUPS[g].indexOf(r.id); }; this.rows = [...rows].sort((a, b) => place(a) - place(b)); this.arena = rows.find(r => r.id === 'arena'); this.rival = rows.find(r => r.id === 'rival'); this.goal = rows.find(r => r.id === 'goal');
    this.load = root.appendChild(el('div', 'page load on', `${WORDMARK}<div class="line"><i></i></div><p></p>`)); this.bar = this.load.querySelector('i'); this.step = this.load.querySelector('p');
    // the page after a fight or a run offers every other way to play too, under its own rows and quieter (not: the one that was played, which has its "again")
    const name = id => rows.find(r => r.id === id).label, others = not => WAYS.filter(id => id !== not).map((id, i) => `<li data-id="${id}" class="way${i ? '' : ' gap'}"><span>${name(id)}</span></li>`).join('');
    this.title = root.appendChild(el('div', 'page title', `${WORDMARK}<ul class="ways">${WAYS.map(id => `<li data-id="${id}"><span>${name(id)}</span>${id === 'fight' ? VALUE : '<em></em>'}</li>${id === 'free' ? `<li data-id="arena"><span>Arena</span>${VALUE}</li>` : ''}`).join('')}</ul><p>Up and down to choose, on the keys or a stick. Enter, a click, a pad&#8217;s lower button or a radio&#8217;s raised throttle starts it.</p>`)); this.ways = [...this.title.querySelectorAll('li')]; this.way = 0;
    if (!this.arena || !this.arena.when()) this.ways.splice(2, 1)[0].remove();
    this.ways.forEach((li, i) => { li.addEventListener('mousemove', () => this._way(i)); li.addEventListener('click', e => { this._way(i); const b = e.target.closest('button'); if (b) this._turn(li, b === li.querySelector('button') ? -1 : 1); else setTimeout(() => this.pick(), 60); }); });
    this.over = root.appendChild(el('div', 'page pause over', `<div class="panel"><h2></h2><div class="score"><b></b><i>:</i><b></b></div><p class="story"></p><ul><li data-id="again" class="plain"><span>Fight again</span></li><li data-id="rival"><span>Rival</span>${VALUE}</li><li data-id="arena"><span>Arena</span>${VALUE}</li>${others('fight')}</ul><p class="note"></p></div>`)); this.sheets = { over: [...this.over.querySelectorAll('li')] }; this.end = 0;
    if (!this.arena || !this.arena.when()) this.sheets.over.splice(2, 1)[0].remove();
    this.ran = root.appendChild(el('div', 'page pause over', `<div class="panel"><h2></h2><p class="story"></p><ul><li data-id="again" class="plain"><span>Once more</span></li><li data-id="storm"><span>Storm</span>${VALUE}</li>${others('run')}</ul><p class="note"></p></div>`)); this.sheets.ran = [...this.ran.querySelectorAll('li')];
    for (const l of Object.values(this.sheets)) l.forEach((li, i) => { li.addEventListener('mousemove', () => this._end(i)); li.addEventListener('click', e => { this._end(i); const b = e.target.closest('button'); if (b) this._turn(li, b === li.querySelector('button') ? -1 : 1); else this.pick(); }); });
    this.pause = root.appendChild(el('div', 'page pause', '<div class="panel"><h2>Paused</h2><ul></ul><p class="note"></p><p class="keys"><span class="arms"><b>Space</b> fires <b>E</b> sends a missile <b>L</b> auto-lock<br>On a pad, the right trigger fires and the left one sends a missile<br></span><b>W A S D</b> left hand <b>&#8592; &#8593; &#8595; &#8594;</b> right hand<br><b>M</b> flight mode <b>V</b> camera <b>H</b> display<span class="alone"> <b>R</b> start again</span></p></div>')); const ul = this.pause.querySelector('ul'); this.note = this.pause.querySelector('.note'); this.arms = this.pause.querySelector('.arms'); this.alone = this.pause.querySelector('.alone');
    this.rows.forEach((r, i) => {
      const li = r.li = ul.appendChild(el('li', r.value ? '' : 'plain', `<span>${r.label}</span>${r.value ? VALUE : ''}`)); r.out = li.querySelector('output'); r.group = GROUPS.findIndex(l => l.includes(r.id));
      li.addEventListener('mousemove', () => this.go(i)); li.addEventListener('click', e => { const b = e.target.closest('button'); this.go(i); if (!r.value) this._pick(r); else this.turn(b && b === li.querySelector('button') ? -1 : 1); });
    });
  }
  _way(i) { this.way = i; this.ways.forEach((li, k) => li.classList.toggle('at', k === i)); }
  // the lines of the page after a fight or a run
  get ends() { return this.sheets[this.page] || this.sheets.over; }
  // the setting a line of the title or of such a page turns, or null
  _row(li) { const id = li && li.dataset.id; return id === 'fight' ? li.querySelector('output') && this.rival :      /* on the title the dogfight's line turns the rival; after a run it only starts one */this.rows.find(r => r.id === id && r.value) || null; }
  _end(i) { this.end = i; this.ends.forEach((li, k) => li.classList.toggle('at', k === i)); const li = this.ends[i], r = this._row(li); this[this.page].querySelector('.note').textContent = r ? r.note().replace(/ (From the next|Pick Start).*/, '') : this._hint(li); }
  // what the title says beside a way to play; under the page after a fight or a run it is the note
  _hint(li) { const id = li.dataset.id, r = this.rows.find(r => r.id === id); return id === 'fight' && this.rival ? `${this.rival.value()}, first to ${this.goal ? this.goal.value() : 5}` : r && r.hint && WAYS.includes(id) ? r.hint() : ''; }
  // the rival and the arena can be changed on the title and after a fight too: they are the settings of the pause menu. li: the line that is turned (none: only write what they are)
  _turn(li, d) { const r = this._row(li); if (r && d) r.turn(d); for (const l of [...this.ways, ...this.sheets.over, ...this.sheets.ran]) { const o = l.querySelector('output'), a = this._row(l); if (o && a) o.textContent = a.value() + (l.dataset.id === 'fight' ? `, first to ${this.goal ? this.goal.value() : 5}` : ''); } if (this.sheets[this.page]) this._end(this.end); if (this.page === 'title') this._hints(); return !!r; }
  // what stands beside a way to play on the title. Written again when the arena is turned: free flight names the place
  _hints() { for (const li of this.ways) if (li.dataset.id !== 'fight' && this._hint(li)) li.querySelector('em').textContent = this._hint(li); }
  // the page after a fight (js/fight/fight.js Fight)
  result(F) { const o = this.over, b = o.querySelectorAll('.score b'); o.querySelector('h2').textContent = F.winner.me ? 'You won' : 'You lost'; b[0].textContent = F.me.score; b[1].textContent = F.foe.score; o.querySelector('.story').textContent = story(F); this.since = performance.now(); this.show('over'); this._end(0); }
  // the page after a run: how far, and how it ended
  outrun(o) { this.ran.querySelector('h2').textContent = far(o.dist); this.ran.querySelector('.story').textContent = tale(o); this.since = performance.now(); this.show('ran'); this._end(0); }
  get settled() { return performance.now() - this.since > SETTLE; }
  progress(k, what) { this.bar.style.transform = `scaleX(${Math.max(0.004, k).toFixed(3)})`; if (what) this.step.textContent = what; }
  fail(s) { this.load.classList.add('bad'); this.step.textContent = s; }
  show(page) { this.page = page; for (const p of ['load', 'title', 'pause', 'over', 'ran']) this[p].classList.toggle('on', p === page); this.open = page === 'pause'; if (this.open) { this.at = 0; this.asked = ''; this.refresh(); } if (page === 'title') { this._way(this.way); this._turn(); } if (this.sheets[page]) this._turn(); document.body.classList.toggle('flying', !page); }
  refresh() { let last = -1, n = 0; for (const r of this.rows) { r.li.hidden = !!r.when && !r.when(); if (r.li.hidden) continue; n++; r.li.classList.toggle('gap', last >= 0 && r.group !== last); last = r.group; if (r.value) r.out.textContent = r.value(); } this.pause.firstChild.classList.toggle('long', n > 17);      /* a fight has twenty rows: closer, so that the keys under them stay on the page */ this.arms.hidden = !this.rival || !this.rival.when(); this.alone.hidden = !this.arms.hidden || !!this.on.alone && !this.on.alone(); this.go(this.at, true); }
  go(i, force) { if (i === this.at && !force) return; if (i !== this.at) this.asked = ''; this.at = i; this.rows.forEach((r, k) => r.li.classList.toggle('at', k === i)); const r = this.rows[i]; this.note.textContent = r.note ? r.note() : ''; r.li.scrollIntoView({ block: 'nearest' }); }
  // up 1, right 2, down 3, left 4 (js/fly/input.js)
  nav(dir) {
    const side = dir === 2 || dir === 4, d = dir === 1 || dir === 4 ? -1 : 1;
    if (this.page === 'title') { if (!side) this._way((this.way + d + this.ways.length) % this.ways.length); else this._turn(this.ways[this.way], d); return; }
    if (this.sheets[this.page]) { if (!side) this._end((this.end + d + this.ends.length) % this.ends.length); else this._turn(this.ends[this.end], d); return; }
    if (side) { this.turn(d); return; } let i = this.at; const n = this.rows.length; do i = (i + d + n) % n; while (this.rows[i].li.hidden); this.go(i);
  }
  // sure(): what it would undo, for a row that asks once more; null: nothing
  _pick(r) { if (r.value) return this.turn(1); const s = r.sure && r.sure(); if (s && this.asked !== r.id) { this.asked = r.id; this.note.textContent = s; return; } this.asked = ''; this.on.pick(r.id); }
  turn(d) { const r = this.rows[this.at]; if (r.turn) { r.turn(d); this.refresh(); } }
  pick() {
    if (this.page === 'title') { const li = this.ways[this.way]; return li.dataset.id === 'arena' ? this._turn(li, 1) : this.on.play(li.dataset.id); }
    if (this.sheets[this.page]) { if (!this.settled) return; const li = this.ends[this.end]; return this._row(li) ? this._turn(li, 1) : this.on.pick(li.dataset.id); }
    this._pick(this.rows[this.at]);
  }
}
