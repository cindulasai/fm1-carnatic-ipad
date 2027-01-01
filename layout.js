// SPDX-License-Identifier: GPL-3.0-only
// The panel's geometry, the same numbers as the Android app (native/fm1droid/src/layout.rs): 820 units tall, 1280 to
// 1900 wide. Drawing and hit-testing both read it, so they cannot disagree.
'use strict';
(() => {
  const H = 820, MIN_W = 1280, MAX_W = 1900, STEP_W = 66, CAP_W = 44, ROW = 88, STRIP = 80, BEZEL = 516, GAP = 8;
  const NAMES = ['OCT-', 'OCT+', 'FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC'];
  function layout(width) {
    const w = Math.min(MAX_W, Math.max(MIN_W, Math.round(width))), m = 34;
    const sides = w - 2 * m - BEZEL - 2 * GAP;
    const leftW = Math.min(sides * 0.45, 400), rightW = Math.min(sides * 0.55, 400);
    const lx = m, rx = w - m - rightW, cx0 = lx + leftW + (w - 2 * m - leftW - rightW - BEZEL) / 2;
    const row = (x, rw, i) => [x, 26 + i * ROW, rw, STRIP];
    const pot = row(lx, leftW, 0);
    const encs = [0, 1, 2, 3, 4, 5, 6].map(i => i < 3 ? row(lx, leftW, i + 1) : row(rx, rightW, i - 3));
    const ty = 22 + 4 * ROW + 4, th = 170, pad = 9, gap = 6;
    const bh = (th - 2 * pad - gap) / 2, ow = (leftW - 2 * pad - gap) / 2, bw = (rightW - 2 * pad - 5 * gap) / 6;
    const cell = (c, r) => [rx + pad + c * (bw + gap), ty + pad + r * (bh + gap)];
    const buttons = NAMES.map((name, id) => {
      if (id < 2) return { name, id, x: lx + pad + id * (ow + gap), y: ty + pad, w: ow, h: bh };
      const [x, y] = cell((id - 2) % 6, Math.floor((id - 2) / 6));
      return { name, id, x, y, w: bw, h: bh };
    });
    const [px, py] = cell(4, 1);
    const tray = [m, 562, w - 2 * m, 236], p = (tray[2] - 54) / 15.85, kw = 0.85 * p, kgap = 0.15 * p, x0 = tray[0] + 27;
    const keys = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16, 18, 19, 21, 23, 24, 26]
      .map((n, i) => ({ id: 14 + n, x: x0 + i * p, y: 680, w: kw, h: 106, black: false }));
    for (const [n, after] of [[1, 0], [3, 1], [5, 2], [8, 4], [10, 5], [13, 7], [15, 8], [17, 9], [20, 11], [22, 12], [25, 14]])
      keys.push({ id: 14 + n, x: x0 + (after + 1) * p - kgap / 2 - kw / 2, y: 574, w: kw, h: 94, black: true });
    return {
      w, pot, encs, buttons, keys, tray,
      lcd: [cx0 + 18, 42], bezel: [cx0, 24, BEZEL, BEZEL],
      trayOct: [lx, ty, leftW, th], trayBtn: [rx, ty, rightW, th],
      playRec: [px - 3, py - 3, 2 * bw + gap + 6, bh + 6],
      menu: [lx + leftW / 2, ty + pad + gap + bh * 1.5],
      potTravel: pot[2] - 12 - CAP_W,
    };
  }
  const inside = (x, y, bx, by, bw, bh) => x >= bx && x < bx + bw && y >= by && y < by + bh;
  function hit(l, x, y) {
    const strip = s => inside(x, y, s[0], s[1] - 4, s[2], s[3] + 8);
    for (let i = 0; i < 7; i++) {
      const s = l.encs[i];
      if (strip(s)) return x < s[0] + STEP_W ? { t: 'step', i, by: -1 } : x >= s[0] + s[2] - STEP_W ? { t: 'step', i, by: 1 } : { t: 'enc', i };
    }
    if (strip(l.pot)) return { t: 'pot' };
    for (const b of l.buttons) if (inside(x, y, b.x, b.y, b.w, b.h)) return { t: 'press', id: b.id };
    // black keys first: they sit above the white row
    for (const black of [true, false])
      for (const k of l.keys) if (k.black === black && inside(x, y, k.x, k.y, k.w, k.h)) return { t: 'press', id: k.id };
    return null;
  }
  globalThis.Panel = { H, MIN_W, MAX_W, STEP_W, CAP_W, layout, hit };
})();
