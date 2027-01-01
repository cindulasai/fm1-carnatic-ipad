// SPDX-License-Identifier: GPL-3.0-only
// Multi-touch on the panel, the same rules as the Android app (PanelTouch.kt). One grab a finger.
'use strict';
(() => {
  const STEP = 14, SLOW_STEP = 32, SLOW = 0.15, FAST = 1.5, SMOOTH = 0.4, TAP_WAY = 12,
        HOLD = 400, REPEAT = 120, HOLD_FAST = 2000, REPEAT_FAST = 40, MIN_PRESS = 60, FIRST_NOTE = 14;
  const stepFor = speed => SLOW_STEP + (STEP - SLOW_STEP) * Math.min(1, Math.max(0, (speed - SLOW) / (FAST - SLOW)));
  class PanelTouch {
    // out: hit(x, y), press(id, down), turn(i, clicks), pot(v), pick(i), potTravel()
    constructor(out, pot) { this.out = out; this.pot = pot; this.grabs = new Map(); this.late = new Map(); }
    down(p, x, y, t) {
      if (this.grabs.has(p)) this.up(p, t);
      const h = this.out.hit(x, y);
      if (!h) return;
      if (h.t === 'press') {
        if (this.late.delete(h.id)) this.out.press(h.id, false);
        this.out.press(h.id, true);
        this.grabs.set(p, { t: 'press', id: h.id, since: t });
      } else if (h.t === 'step') {
        this.out.turn(h.i, h.by);
        this.grabs.set(p, { t: 'step', i: h.i, by: h.by, since: t, next: t + HOLD });
      } else if (h.t === 'pot') this.grabs.set(p, { t: 'pot' });
      else this.grabs.set(p, { t: 'enc', i: h.i, since: t, last: t, acc: 0, speed: 0, way: 0 });
    }
    move(p, x, y, dx, dy, t) {
      const g = this.grabs.get(p);
      if (!g) return;
      if (g.t === 'press' && g.id >= FIRST_NOTE) {          // a finger slides over the keys
        const h = this.out.hit(x, y);
        if (h && h.t === 'press' && h.id >= FIRST_NOTE && h.id !== g.id) {
          this.out.press(g.id, false);
          g.id = h.id; this.late.delete(h.id);
          this.out.press(h.id, true);
        }
      } else if (g.t === 'enc') {
        const d = dx - dy;                                  // right or up = clockwise
        g.way += Math.abs(dx) + Math.abs(dy);
        const dt = Math.min(100, Math.max(1, t - g.last));
        g.last = t;
        g.speed += (Math.abs(d) / dt - g.speed) * SMOOTH;
        if (d * g.acc < 0) g.acc = 0;                       // turning back starts from zero
        g.acc += d / stepFor(g.speed);                      // slow = fine, fast = coarse
        const clicks = Math.trunc(g.acc);
        if (clicks) { g.acc -= clicks; this.out.turn(g.i, clicks); }
      } else if (g.t === 'pot') {
        this.pot = Math.min(1023, Math.max(0, this.pot + dx * 1023 / this.out.potTravel()));
        this.out.pot(Math.trunc(this.pot));
      }
    }
    up(p, t) {
      const g = this.grabs.get(p);
      if (!g) return;
      this.grabs.delete(p);
      if (g.t === 'enc' && g.way < TAP_WAY && t - g.since < HOLD) this.out.pick(g.i);
      if (g.t !== 'press') return;
      if (t - g.since >= MIN_PRESS) this.out.press(g.id, false);
      else this.late.set(g.id, g.since + MIN_PRESS);
    }
    tick(t) {                                               // held - / + repeat; very short taps end
      for (const g of this.grabs.values())
        if (g.t === 'step' && t >= g.next) {
          this.out.turn(g.i, g.by);
          g.next = t + (t - g.since < HOLD_FAST ? REPEAT : REPEAT_FAST);
        }
      for (const [id, at] of this.late) if (t >= at) { this.late.delete(id); this.out.press(id, false); }
    }
    releaseAll() {
      for (const p of [...this.grabs.keys()]) this.up(p, Infinity);
      for (const id of this.late.keys()) this.out.press(id, false);
      this.late.clear();
    }
  }
  globalThis.PanelTouch = PanelTouch;
})();
