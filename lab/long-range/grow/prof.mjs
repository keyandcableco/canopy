// self time per function out of a .cpuprofile
import fs from 'node:fs'; const p = JSON.parse(fs.readFileSync(process.argv[2])), self = new Map(), dt = p.timeDeltas, id = new Map(p.nodes.map(n => [n.id, n])); let all = 0; p.samples.forEach((s, i) => { const n = id.get(s), k = n.callFrame.functionName + ' ' + n.callFrame.url.split('/').pop() + ':' + n.callFrame.lineNumber; self.set(k, (self.get(k) || 0) + dt[i]); all += dt[i]; });
console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => (v / all * 100).toFixed(1).padStart(5) + '%  ' + k).join('\n'));
