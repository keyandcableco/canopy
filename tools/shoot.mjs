#!/usr/bin/env node
// Canopy: opens a page in a hidden Chrome on the NVIDIA card, waits for window.READY, runs what you ask, takes pictures. One at a time (a lock), so timings are true
// and the laptop stays cool.
//   node tools/shoot.mjs 'view.html?cam=0,3,10,0,-5' out.png                          one picture
//   node tools/shoot.mjs view.html --do "CAM(0,3,10,0,-5)" a.png --do "CAM(5,2,0,90,0)" b.png     several from one load (each --do is awaited, then two frames pass)
//   node tools/shoot.mjs view.html --eval "BENCH()"                                   prints what it returns, as JSON
// --size 1920x1080 (default), --gpu intel|nvidia (default nvidia), --wait seconds for READY (default 90). Everything the page logs as an error is printed.
// --window x,y opens a real, full-screen window at that place of the desktop instead (it takes the screen from whoever is there): the only true test of how smooth it is.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
const arg = process.argv.slice(2), steps = []; let page = null, size = [1920, 1080], gpu = 'nvidia', wait = 90, real = null;
for (let i = 0; i < arg.length; i++) { const a = arg[i]; if (a === '--do') steps.push({ js: arg[++i] }); else if (a === '--eval') steps.push({ js: arg[++i], say: true }); else if (a === '--size') size = arg[++i].split('x').map(Number); else if (a === '--gpu') gpu = arg[++i]; else if (a === '--window') real = arg[++i]; else if (a === '--wait') wait = +arg[++i]; else if (!page) page = a; else steps.push({ shot: path.resolve(a) }); }
if (!page) { console.error('which page?'); process.exit(2); }
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname)), LOCK = path.join(os.tmpdir(), 'canopy-shoot.lock'), sleep = ms => new Promise(r => setTimeout(r, ms));
const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
for (let t = 0; ; t++) { try { fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); break; } catch { const p = +fs.readFileSync(LOCK, 'utf8').trim(); if (p && !alive(p)) { fs.rmSync(LOCK, { force: true }); continue; } if (t === 0) console.error('waiting for another run to finish'); await sleep(500); } }
// its own little server, so pictures never depend on one that is running
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { const f = path.normalize(path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'canopy-shoot-')), flags = [...(real ? [`--window-position=${real}`, '--start-fullscreen'] : ['--headless=new']), '--no-first-run', '--no-default-browser-check', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--use-angle=gl', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--window-size=${size[0]},${size[1]}`, 'about:blank'];
const ch = gpu === 'intel' ? spawn('google-chrome', flags, { stdio: 'ignore', detached: true }) : spawn('optirun', [...(real ? JSON.parse(execFileSync('/usr/bin/python3', [path.join(ROOT, 'serve.py'), '--card'], { encoding: 'utf8' }).trim().split('\n').pop()).slice(1) : []), 'google-chrome', ...flags], { stdio: 'ignore', detached: true });
let code = 0, bad = 0; const end = async () => { try { await send('Browser.close', {}, null); } catch { /* gone */ } await sleep(400); try { process.kill(-ch.pid, 'SIGTERM'); } catch { /* gone */ } await sleep(300); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); fs.rmSync(LOCK, { force: true }); srv.close(); process.exit(code); };
process.on('SIGINT', () => { code = 130; end(); }); process.on('SIGTERM', () => { code = 143; end(); });
let ws, id = 0; const waiting = new Map();
const send = (method, params = {}, sessionId = S) => new Promise((ok, no) => { if (!ws || ws.readyState !== 1) return no(new Error('no browser')); const n = ++id; waiting.set(n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); });
let S = null;
try {
  const pf = path.join(prof, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(pf); i++) await sleep(200); await sleep(150);
  const [port, p] = fs.readFileSync(pf, 'utf8').trim().split('\n'); ws = new WebSocket(`ws://127.0.0.1:${port}${p}`); await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('cannot reach Chrome')); });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (w) m.error ? w[1](new Error(m.error.message)) : w[0](m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; bad++; if (bad < 30) console.error('PAGE ERROR', d.exception?.description || d.text, d.url || '', d.lineNumber ?? ''); }
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) { bad++; if (bad < 30) console.error('PAGE', m.params.type, m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 1500)); }
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400 && !/favicon/.test(m.params.response.url)) console.error('MISSING', m.params.response.status, m.params.response.url); };
  const t = real ? (await send('Target.getTargets', {}, null)).targetInfos.find(t => t.type === 'page') : await send('Target.createTarget', { url: 'about:blank' }, null); S = (await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, null)).sessionId;
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); if (!real) await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false });
  const run = async js => { const r = await send('Runtime.evaluate', { expression: `(async()=>{ return await (${js}); })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  if (!real) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'navigator.getGamepads = () => []' });      // a hidden page hears a real game pad too: its buttons would press the test's menus
  const t0 = Date.now(); await send('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/${page}` });
  for (;;) { await sleep(150); let r = false; try { r = await run('window.READY === true'); } catch { /* still loading */ } if (r) break; if (Date.now() - t0 > wait * 1000) throw new Error(`window.READY was not true after ${wait} s`); }
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`); const frames = () => run('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))');
  if (!steps.some(s => s.shot || s.say)) steps.push({ shot: path.resolve('shot.png') });
  for (const s of steps) { if (s.js) { const v = await run(s.js); if (s.say) console.log(JSON.stringify(v, null, 1)); await frames(); } else { await frames(); const q = /\.jpe?g$/.test(s.shot) ? { format: 'jpeg', quality: 88 } : { format: 'png' }, r = await send('Page.captureScreenshot', q); fs.mkdirSync(path.dirname(s.shot), { recursive: true }); fs.writeFileSync(s.shot, Buffer.from(r.data, 'base64')); console.log(s.shot); } }
} catch (e) { console.error('FAILED', e.message); code = 1; }
await end();
