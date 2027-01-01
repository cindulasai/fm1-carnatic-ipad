// SPDX-License-Identifier: GPL-3.0-only
// The wasm instrument behind a small class, in the panel's own numbering. Used by the audio thread and by the tests.
'use strict';
(() => {
  const ENC = [0, 2, 1, 3, 4, 5, 6];            // panel order (SELECT PRESETS ALGORITHM K1..4) -> the library's
  const button = id => (id + 12) % 14;          // panel ids: OCT- OCT+ then twelve buttons
  class Instrument {
    constructor(module) {
      this.x = new WebAssembly.Instance(module, {}).exports;
      this.x._initialize();
    }
    get mem() { return this.x.memory.buffer; }
    text(p) {                                   // (no TextDecoder on the audio thread)
      const b = new Uint8Array(this.mem, p, 32);
      let s = '';
      for (let i = 0; i < 32 && b[i]; i++) s += String.fromCharCode(b[i]);
      return s;
    }
    // bytes: a saved file or a backup. False, and nothing changed, when it is neither.
    load(bytes) {
      const max = this.x.w_file_size();
      if (!bytes || bytes.length > max) return false;
      new Uint8Array(this.mem, this.x.w_file(), bytes.length).set(bytes);
      return this.x.w_load(bytes.length) !== 0;
    }
    boot(random) { this.x.w_boot(random >>> 0); }
    save() { this.x.w_save(); return new Uint8Array(this.mem, this.x.w_file(), this.x.w_file_size()).slice(); }
    run() { return new Float32Array(this.mem, this.x.w_lr(), 512); }     // 256 stereo frames
    press(id, down) {
      if (id >= 14) this.x.w_key(id - 14, down ? 1 : 0);
      else this.x.w_button(button(id), down ? 1 : 0);
    }
    turn(i, clicks) { this.x.w_turn(ENC[i], clicks); }
    master(v) { this.x.w_master(v); }
    release() { this.x.w_release(); }
    screen() { return new Uint16Array(this.mem, this.x.w_screen(), 240 * 240).slice(); }
    get screenRev() { return this.x.w_screen_rev(); }
    get flashRev() { return this.x.w_flash_rev(); }
    view() {
      const x = this.x, b = x.w_lit_buttons(), k = x.w_lit_keys();
      const lit = [];
      for (let id = 0; id < 41; id++) lit.push(id < 14 ? b >>> button(id) & 1 : k >>> (id - 14) & 1);
      const labels = ENC.map(e => {
        x.w_enc_label(e);
        const name = this.text(x.w_a()), value = this.text(x.w_b());
        return { name, value, options: x.w_enc_options(e) };
      });
      const caps = [];
      for (let i = 0; i < 27; i++) {
        x.w_key_label(i);
        const t = this.text(x.w_a()).replace('PHRASE ', 'P'), o = x.w_n();
        caps.push([t, o === 9 ? 0 : o]);
      }
      return { lit, labels, caps, playing: x.w_playing() !== 0 };
    }
    options(i) {
      const n = this.x.w_enc_options(ENC[i]), chosen = this.x.w_n(), list = [];
      for (let j = 0; j < n; j++) { this.x.w_enc_option(ENC[i], j); list.push(this.text(this.x.w_a())); }
      return { list, chosen };
    }
    // choice j of control i, only if it still reads `text` (the page may have changed meanwhile)
    choose(i, j, text) {
      const { list, chosen } = this.options(i);
      if (list[j] === text) this.x.w_turn(ENC[i], j - chosen);
    }
  }
  globalThis.Instrument = Instrument;
})();
