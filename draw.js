// SPDX-License-Identifier: GPL-3.0-only
// The panel drawn on a canvas, as the Android app draws it (layout.rs).
'use strict';
(() => {
  const AMBER = '#f2a33a', GREEN = '#62d36e', ROOM = '#18191b', SILK = '#c9c6bd';
  const THEME = { body: ['#5e6166', '#4a4d52'], tray: '#2b2c2f', btn: ['#4b4e54', '#3b3d42'], ink: '#9c9a94' };
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const x = rgb(a), y = rgb(b), k = Math.min(1, Math.max(0, t));
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
  };
  function rrect(c, x, y, w, h, r, top, bot = top) {
    if (top !== bot) { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; }
    else c.fillStyle = top;
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
  }
  function text(c, cx, y, s, scale, color) {
    const adv = 6 * scale, x0 = Math.trunc(cx) - Math.trunc(s.length * adv / 2) + Math.trunc(scale / 2);
    c.fillStyle = color;
    for (let i = 0; i < s.length; i++) {
      const g = GLYPHS[s[i].toUpperCase()];
      if (!g) continue;
      for (let gx = 0; gx < 5; gx++)
        for (let gy = 0; gy < 7; gy++)
          if (g[gx] >> gy & 1) c.fillRect(x0 + i * adv + gx * scale, y + gy * scale, scale, scale);
    }
  }
  // centred text, made smaller and then cut to fit `room`
  function fitted(c, cx, y, s, scale, room, color) {
    if (s.length * 6 * scale > room) scale = Math.min(scale, 2);
    text(c, cx, y, s.slice(0, Math.floor(room / (6 * scale))), scale, color);
  }
  function groove(c, x, y, w, h, glow) {
    rrect(c, x, y, w, h, 12, mix('#2a2b2e', AMBER, glow * 0.8));
    rrect(c, x + 3, y + 3, w - 6, h - 6, 10, '#232428', '#2e3034');
  }
  function strip(c, [x, y, w, h], clicks, glow) {
    const S = Panel.STEP_W, tx = x + S + 4, tw = w - 2 * S - 8, mid = tx + tw / 2, half = tw / 2 - 12, n = Math.floor(half / 32);
    groove(c, tx, y, tw, h, glow);
    for (let k = -n; k <= n; k++) {               // every third rib is bright, so the way it moves can be seen
      const col = mix((((k - clicks) % 3) + 3) % 3 === 0 ? '#b9bcc2' : '#5d6169', '#2e3034', 0.6 * Math.abs(k * 32 / half));
      rrect(c, mid + k * 32 - 3, y + h - 22, 6, 12, 3, col);
    }
    for (const [bx, plus] of [[x, false], [x + w - S, true]]) {
      rrect(c, bx + 1, y + 3, S, h, 12, '#1c1d20');
      rrect(c, bx, y, S, h, 12, ...THEME.btn);
      const cx = bx + S / 2, cy = y + h / 2;
      rrect(c, cx - 12, cy - 2.5, 24, 5, 2, '#eeeae2');
      if (plus) rrect(c, cx - 2.5, cy - 12, 5, 24, 2, '#eeeae2');
    }
  }
  function base(c, l) {
    c.fillStyle = ROOM; c.fillRect(0, 0, l.w, Panel.H);
    rrect(c, 14, 14, l.w - 28, Panel.H - 28, 30, ...THEME.body);
    rrect(c, ...l.bezel, 22, '#0e0e10', '#0b0b0c');
    rrect(c, ...l.trayOct, 14, THEME.tray);
    rrect(c, ...l.trayBtn, 16, THEME.tray);
    rrect(c, ...l.tray, 26, '#2f2f33', '#27272a');
    const [x, y, w, h] = l.playRec;
    rrect(c, x, y, w, h, 10, '#3c6b43');
    rrect(c, x + 2, y + 2, w - 4, h - 4, 9, THEME.tray);
    text(c, l.w / 2, 548, 'FM-1', 1, '#8c8a85');
    const [mx, my] = l.menu;
    rrect(c, mx - 60, my - 22, 120, 44, 12, '#2a2b2e');
    text(c, mx, my - 7, 'MENU', 2, SILK);
  }
  // st: { clicks[7], glow[8], pot, down Set }, view: what the instrument says
  function panel(c, l, view, st) {
    base(c, l);
    const { labels, caps, lit } = view;
    l.encs.forEach((s, i) => {
      strip(c, s, st.clicks[i], Math.min(1, st.glow[i]));
      const { name, value } = labels[i], room = s[2] - 2 * Panel.STEP_W - 24, cx = s[0] + s[2] / 2;
      fitted(c, cx, s[1] + (value ? 9 : 18), name, 2, room, '#d5d8de');
      fitted(c, cx, s[1] + 29, value, 3, room, '#ffe2b0');
    });
    const [x, y, w, h] = l.pot, at = l.potTravel * st.pot / 1023, glow = Math.min(1, st.glow[7]);
    groove(c, x, y, w, h, glow);
    rrect(c, x + 6, y + 47, at + Panel.CAP_W / 2, 14, 7, mix('#8a5a1c', AMBER, 0.4 + 0.6 * glow));
    rrect(c, x + 6 + at, y + 33, Panel.CAP_W, h - 39, 9, '#8b8f97', '#5a5e66');
    rrect(c, x + 6 + at + Panel.CAP_W / 2 - 2, y + 41, 4, h - 55, 2, '#eeeae2');
    text(c, x + w / 2, y + 9, 'VOLUME ' + Math.round(st.pot * 100 / 1023) + '%', 2, '#d5d8de');
    for (const b of l.buttons) {
      const led = lit[b.id], off = st.down.has(b.id) ? 2 : 0, tint = b.id === 12 ? GREEN : AMBER;
      rrect(c, b.x + 1, b.y + 3, b.w, b.h, 9, '#1c1d20');
      rrect(c, b.x, b.y + off, b.w, b.h, 9, mix(THEME.btn[0], tint, led * 0.85), mix(THEME.btn[1], tint, led * 0.7));
      text(c, b.x + b.w / 2, b.y + b.h / 2 - 7 + off, b.name, 2, led ? '#2a1a03' : '#d0cec8');
    }
    for (const k of l.keys) {
      const down = st.down.has(k.id), led = lit[k.id], off = down ? 3 : 0, heat = down ? 0.55 : led * 0.6;
      rrect(c, k.x + 1, k.y + 4, k.w, k.h, k.w / 2, '#1a1a1c');
      rrect(c, k.x, k.y + off, k.w, k.h, k.w / 2, mix('#6a5557', AMBER, heat), mix('#4f3f42', AMBER, heat * 0.8));
      const cx = k.x + k.w / 2, cy = k.y + k.h / 2 + off, [name, octave] = caps[k.id - 14] || ['', 0];
      if (name) {
        fitted(c, cx, cy - 7, name, 2, k.w, mix('#ffe2b0', '#ffffff', down ? 1 : led));
        const n = Math.abs(octave), dy = octave > 0 ? cy - 20 : cy + 14;
        for (let i = 0; i < n; i++) rrect(c, cx - 3 + (i - (n - 1) / 2) * 11, dy, 6, 6, 3, '#ffe2b0');
      } else rrect(c, cx - 2.5, k.y + 18 + off, 5, k.h - 36, 2.5, mix('#8f7c7e', '#ffe2b0', down ? 1 : led));
    }
  }
  globalThis.Draw = { panel };
})();
