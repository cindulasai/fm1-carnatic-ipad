// SPDX-License-Identifier: GPL-3.0-only
// The audio thread: the only place the instrument lives. The page sends it touches and gets back what to draw.
'use strict';
class Fm1 extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { wasm, saved, random, volume } = options.processorOptions;
    this.fm1 = new Instrument(new WebAssembly.Module(wasm));
    if (saved) this.fm1.load(saved);
    this.fm1.master(volume);
    this.fm1.boot(random);
    this.block = null; this.at = 256; this.frac = 0; this.step = 44100 / sampleRate;
    this.last = [0, 0]; this.next = [0, 0];
    this.blocks = 0; this.rev = -1; this.flash = this.fm1.flashRev; this.dirtyAt = 0; this.sent = '';
    this.port.onmessage = e => this.on(e.data);
  }
  on(m) {
    const f = this.fm1;
    if (m.t === 'press') f.press(m.id, m.down);
    else if (m.t === 'turn') f.turn(m.i, m.n);
    else if (m.t === 'master') f.master(m.v);
    else if (m.t === 'release') f.release();
    else if (m.t === 'options') this.port.postMessage({ t: 'options', i: m.i, ...f.options(m.i) });
    else if (m.t === 'choose') f.choose(m.i, m.j, m.text);
    else if (m.t === 'quiet') { f.release(); if (f.view().playing) { f.press(12, true); f.press(12, false); } }
    else if (m.t === 'save') this.save();
    else if (m.t === 'restore') {
      const ok = f.load(m.bytes);
      if (ok) { f.release(); f.boot(m.random); this.rev = -1; this.sent = ''; this.save(); }
      this.port.postMessage({ t: 'restored', ok });
    }
  }
  save() { const bytes = this.fm1.save(); this.dirtyAt = 0; this.port.postMessage({ t: 'save', bytes }, [bytes.buffer]); }
  sample(out) {                                 // the instrument's next frame, at 44100 Hz
    if (this.at === 256) { this.block = this.fm1.run(); this.at = 0; this.blocks++; }
    out[0] = this.block[2 * this.at]; out[1] = this.block[2 * this.at + 1];
    this.at++;
  }
  process(_, outputs) {
    const [l, r] = outputs[0];
    for (let i = 0; i < l.length; i++) {
      while (this.frac >= 1) { this.last[0] = this.next[0]; this.last[1] = this.next[1]; this.sample(this.next); this.frac -= 1; }
      l[i] = this.last[0] + (this.next[0] - this.last[0]) * this.frac;
      if (r) r[i] = this.last[1] + (this.next[1] - this.last[1]) * this.frac;
      this.frac += this.step;
    }
    if (this.blocks >= 6) this.report();        // about 30 times a second
    return true;
  }
  report() {
    this.blocks = 0;
    const f = this.fm1, view = f.view(), s = JSON.stringify(view);
    if (s !== this.sent) { this.sent = s; this.port.postMessage({ t: 'view', view }); }
    if (f.screenRev !== this.rev) {
      this.rev = f.screenRev;
      const px = f.screen();
      this.port.postMessage({ t: 'screen', px }, [px.buffer]);
    }
    // settings are saved once they have been still for half a second
    if (f.flashRev !== this.flash) { this.flash = f.flashRev; this.dirtyAt = currentTime; }
    else if (this.dirtyAt && currentTime - this.dirtyAt > 0.5) this.save();
  }
}
registerProcessor('fm1', Fm1);
