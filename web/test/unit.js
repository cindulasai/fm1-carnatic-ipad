// SPDX-License-Identifier: GPL-3.0-only
// The built instrument, the layout and the fingers, without a browser.   node web/test/unit.js  (after web/build.sh)
'use strict';
const fs = require('fs'), assert = require('assert'), path = require('path');
for (const f of ['engine', 'layout', 'touch']) require(path.join(__dirname, '..', 'app', f + '.js'));
const wasm = new WebAssembly.Module(fs.readFileSync(path.join(__dirname, '..', 'dist', 'fm1.wasm')));
assert.deepStrictEqual(WebAssembly.Module.imports(wasm), [], 'the instrument may reach nothing outside itself');

const fm1 = new Instrument(wasm);
fm1.boot(7);
const run = blocks => { let peak = 0; for (let i = 0; i < blocks; i++) for (const s of fm1.run()) { assert(Number.isFinite(s) && Math.abs(s) <= 1); peak = Math.max(peak, Math.abs(s)); } return peak; };
const tap = id => { fm1.press(id, true); run(12); fm1.press(id, false); run(12); };
run(200);
assert(fm1.screen().some(p => p), 'the screen is drawn');
assert.strictEqual(fm1.view().playing, false);
assert(fm1.view().labels.some(l => l.name === 'RAGA'), 'the raga is on a control');
assert(fm1.view().caps.filter(c => c[0]).length > 15, 'the keys name their swaras');
tap(12);                                              // PLAY
assert(run(1500) > 0.02, 'it sounds');
assert.strictEqual(fm1.view().playing, true);
const raga = fm1.view().labels.findIndex(l => l.name === 'RAGA'), { list, chosen } = fm1.options(raga);
assert(list.length >= 151, 'all the ragas');
const want = (chosen + 5) % list.length;
fm1.choose(raga, want, list[want]); run(100);
assert.strictEqual(fm1.view().labels[raga].value, list[want]);
fm1.choose(raga, chosen, 'not the text'); run(20);
assert.strictEqual(fm1.view().labels[raga].value, list[want], 'a stale choice does nothing');
run(1000);
const save = fm1.save();
assert.strictEqual(fm1.load(new Uint8Array(100)), false, 'garbage is refused');
assert.strictEqual(fm1.load(new Uint8Array(save.length + 1)), false, 'too long is refused');
assert.strictEqual(fm1.load(save), true);
const damaged = save.slice(); for (let i = 4; i < damaged.length; i += 97) damaged[i] ^= 0x5a;
assert.strictEqual(fm1.load(damaged), true); fm1.boot(3); assert(run(300) <= 1, 'a damaged backup cannot crash it');
const t0 = process.hrtime.bigint(); tap(12); run(1000); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
console.log(`load: ${(ms / (1024 * 256 / 44.1) * 100).toFixed(1)} % of real time on this Mac`);

// every control is hit at its own centre, nothing overlaps, on every width
for (const w of [1280, 1500, 1777, 1900, 5000]) {
  const l = Panel.layout(w), rects = [...l.encs, l.pot, ...l.buttons.map(b => [b.x, b.y, b.w, b.h]), ...l.keys.map(k => [k.x, k.y, k.w, k.h])];
  for (const [x, y, rw, rh] of rects) assert(x >= 14 && y >= 14 && x + rw <= l.w - 14 && y + rh <= Panel.H - 14);
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const [a, b] = [rects[i], rects[j]];
    assert(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1], `overlap ${i} ${j} at ${w}`);
  }
  for (const b of l.buttons) assert.deepStrictEqual(Panel.hit(l, b.x + b.w / 2, b.y + b.h / 2), { t: 'press', id: b.id });
  for (const k of l.keys) assert.deepStrictEqual(Panel.hit(l, k.x + k.w / 2, k.y + k.h / 2), { t: 'press', id: k.id });
  assert.strictEqual(Panel.hit(l, ...l.menu), null, 'MENU is on no control');
}

// fingers
const log = [], l = Panel.layout(1280);
const touch = new PanelTouch({ hit: (x, y) => Panel.hit(l, x, y), press: (id, d) => log.push(['press', id, d]),
  turn: (i, n) => log.push(['turn', i, n]), pot: v => log.push(['pot', v]), pick: i => log.push(['pick', i]), potTravel: () => l.potTravel }, 900);
const key = l.keys[0], [ex, ey, ew, eh] = l.encs[1];
touch.down(1, key.x + 5, key.y + 50, 0); touch.up(1, 5);
assert.deepStrictEqual(log, [['press', key.id, true]], 'a very short tap is held for the firmware to see');
touch.tick(70); assert.deepStrictEqual(log.pop(), ['press', key.id, false]); log.length = 0;
touch.down(2, ex + ew / 2, ey + eh / 2, 0); touch.up(2, 100); assert.deepStrictEqual(log, [['pick', 1]]); log.length = 0;
touch.down(3, ex + ew - 5, ey + 5, 0); touch.tick(500); touch.up(3, 600); assert.strictEqual(log.filter(e => e[0] === 'turn' && e[2] === 1).length, 2); log.length = 0;
touch.down(4, ex + ew / 2, ey + eh / 2, 0); touch.move(4, ex + ew / 2 + 100, ey, 100, 0, 1000); touch.up(4, 1100);
assert(log.length === 1 && log[0][0] === 'turn' && log[0][2] >= 2, 'a slide turns'); log.length = 0;
touch.down(5, key.x + 5, key.y + 50, 0); touch.down(6, l.keys[3].x + 5, l.keys[3].y + 50, 0); touch.releaseAll();
assert.strictEqual(log.filter(e => e[2] === false).length, 2, 'everything lets go');
console.log('unit: all passed');
