// SPDX-License-Identifier: GPL-3.0-only
// The page: draws the panel, takes the fingers, keeps the settings. The instrument itself is on the audio thread.
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('panel'), ctx2d = canvas.getContext('2d', { alpha: false });
  const lcd = document.createElement('canvas'); lcd.width = lcd.height = 240;
  const lcdCtx = lcd.getContext('2d'), lcdImage = lcdCtx.createImageData(240, 240);
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };

  let layout = Panel.layout(1280), scale = 1, dirty = true, screenDirty = true;
  let audio = null, node = null, booting = false, wake = null;
  let view = { lit: new Array(41).fill(0), labels: Array.from({ length: 7 }, () => ({ name: '', value: '', options: 0 })), caps: [], playing: false };
  const saved = Number(store('volume'));
  const st = { clicks: new Array(7).fill(0), glow: new Array(8).fill(0), pot: store('volume') === null || !(saved >= 0) ? 900 : Math.min(1023, saved), down: new Set() };
  const send = m => node && node.port.postMessage(m);

  /* ---- fingers ---- */
  const touch = new PanelTouch({
    hit: (x, y) => Panel.hit(layout, x, y),
    press: (id, down) => { down ? st.down.add(id) : st.down.delete(id); dirty = true; send({ t: 'press', id, down }); },
    turn: (i, n) => { st.clicks[i] += n; st.glow[i] = 1; dirty = true; send({ t: 'turn', i, n }); },
    pot: v => { st.pot = v; st.glow[7] = 1; dirty = true; store('volume', v); send({ t: 'master', v }); },
    pick: i => { if (view.labels[i].options > 1) send({ t: 'options', i }); },
    potTravel: () => layout.potTravel,
  }, st.pot);
  const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
  const last = new Map();
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    const [x, y] = at(e);
    if (Math.abs(x - layout.menu[0]) < 60 && Math.abs(y - layout.menu[1]) < 22) return menu();
    last.set(e.pointerId, [x, y]);
    touch.down(e.pointerId, x, y, performance.now());
  });
  canvas.addEventListener('pointermove', e => {
    const was = last.get(e.pointerId);
    if (!was) return;
    const [x, y] = at(e);
    last.set(e.pointerId, [x, y]);
    touch.move(e.pointerId, x, y, x - was[0], y - was[1], performance.now());
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, e => { if (last.delete(e.pointerId)) touch.up(e.pointerId, performance.now()); });
  for (const type of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(type, e => e.preventDefault());
  const letGo = () => { touch.releaseAll(); last.clear(); st.down.clear(); send({ t: 'release' }); dirty = true; };

  /* ---- picture ---- */
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    layout = Panel.layout(Panel.H * vw / Math.max(1, vh));
    scale = Math.min(vw / layout.w, vh / Panel.H);
    const w = layout.w * scale, h = Panel.H * scale, dpr = window.devicePixelRatio || 1;
    Object.assign(canvas.style, { width: w + 'px', height: h + 'px', left: (vw - w) / 2 + 'px', top: (vh - h) / 2 + 'px' });
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    letGo(); screenDirty = true;
  }
  function frame(now) {
    touch.tick(now);
    const k = canvas.width / layout.w;
    if (dirty) {
      ctx2d.setTransform(k, 0, 0, k, 0, 0);
      Draw.panel(ctx2d, layout, view, st);
      dirty = false; screenDirty = true;
      st.glow = st.glow.map(g => { if (g > 0) dirty = true; return Math.max(0, g - 0.1); });
    }
    if (screenDirty) {
      ctx2d.setTransform(k, 0, 0, k, 0, 0);
      ctx2d.imageSmoothingEnabled = false;
      ctx2d.drawImage(lcd, layout.lcd[0], layout.lcd[1], 480, 480);
      screenDirty = false;
    }
    requestAnimationFrame(frame);
  }
  function showScreen(px) {                       // RGB565 -> RGBA
    const o = lcdImage.data;
    for (let i = 0, j = 0; i < px.length; i++, j += 4) {
      const p = px[i];
      o[j] = (p >> 11) * 255 / 31; o[j + 1] = (p >> 5 & 63) * 255 / 63; o[j + 2] = (p & 31) * 255 / 31; o[j + 3] = 255;
    }
    lcdCtx.putImageData(lcdImage, 0, 0);
    screenDirty = true;
  }

  /* ---- settings, kept on this iPad only ---- */
  const db = () => new Promise((ok, no) => {
    const q = indexedDB.open('fm1-carnatic', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('s');
    q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
  });
  async function keep(mode, act) {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction('s', mode), q = act(t.objectStore('s'));
      t.oncomplete = () => { d.close(); ok(q.result); }; t.onabort = t.onerror = () => { d.close(); no(t.error); };
    });
  }
  const readSave = () => keep('readonly', s => s.get('save')).catch(() => null);
  const writeSave = b => keep('readwrite', s => s.put(b, 'save')).catch(() => say('Settings could not be saved'));

  /* ---- sound ---- */
  function fail(text) {
    booting = false;
    $('start').hidden = false; $('problem').hidden = false; $('problem').textContent = text;
    $('fresh').hidden = false; $('go').textContent = '\u25B6 Try again';
  }
  async function start() {
    if (booting) return;
    if (node && audio) { await audio.resume().catch(() => {}); return running(); }
    booting = true; $('problem').hidden = $('fresh').hidden = true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx || !window.AudioWorkletNode) throw new Error('This iPad is too old. It needs iPadOS 16.4 or later.');
      if (navigator.audioSession) navigator.audioSession.type = 'playback';    // sound even with the silent switch on
      audio = new Ctx({ sampleRate: 44100, latencyHint: 'interactive' });
      audio.resume().catch(() => {});             // must be asked for inside the tap
      const [wasm, save] = await Promise.all([
        fetch('fm1.wasm').then(r => { if (!r.ok) throw new Error('The instrument could not be loaded. Check the internet and try again.'); return r.arrayBuffer(); }),
        readSave()]);
      await audio.audioWorklet.addModule('engine.js');
      await audio.audioWorklet.addModule('worklet.js');
      node = new AudioWorkletNode(audio, 'fm1', { numberOfInputs: 0, outputChannelCount: [2],
        processorOptions: { wasm, saved: save, random: crypto.getRandomValues(new Uint32Array(1))[0], volume: st.pot } });
      node.port.onmessage = e => heard(e.data);
      node.onprocessorerror = () => { stop(); fail('The instrument stopped. Tap Try again.'); };
      node.connect(audio.destination);
      audio.onstatechange = running;
      audio.resume().catch(() => {});             // (never waited for: Safari may hold it until the next tap)
      booting = false;
      running();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) {
      stop();
      fail(e.message || 'Something went wrong.');
    }
  }
  function stop() { if (audio) audio.close().catch(() => {}); audio = node = null; }
  function running() {
    if (booting || !audio) return;
    const on = audio.state === 'running';
    $('start').hidden = on;
    if (!on) { letGo(); $('go').textContent = '\u25B6 Tap to continue'; $('install').hidden = true; }
    awake();
  }
  async function awake() {                        // the screen stays on while music plays
    try {
      const want = view.playing && document.visibilityState === 'visible';
      if (want && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.onrelease = () => { wake = null; }; }
      else if (!want && wake) await wake.release();
    } catch { wake = null; }
  }
  function heard(m) {
    if (m.t === 'view') { const was = view.playing; view = m.view; dirty = true; if (was !== view.playing) awake(); }
    else if (m.t === 'screen') showScreen(m.px);
    else if (m.t === 'save') writeSave(m.bytes);
    else if (m.t === 'options') picker(m);
    else if (m.t === 'restored') say(m.ok ? 'Backup restored' : 'This is not an FM1 Carnatic backup. Nothing was changed.');
  }

  /* ---- sheets ---- */
  let noticeTimer;
  function say(text) {
    $('notice').textContent = text; $('notice').hidden = false;
    clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 3500);
  }
  function sheet(title, text) {
    letGo();
    $('title').textContent = title; $('body').textContent = ''; $('body').className = text ? 'text' : '';
    $('search').hidden = true; $('search').value = ''; $('search').oninput = null;
    if (!$('sheet').open) $('sheet').showModal();
    $('sheet').scrollTop = 0;
    return $('body');
  }
  const add = (parent, tag, text) => { const e = document.createElement(tag); if (text) e.textContent = text; return parent.appendChild(e); };
  const close = () => $('sheet').close();
  function picker({ i, list, chosen }) {
    const name = view.labels[i].name || 'Choose', body = sheet(name, false);
    const buttons = list.map((text, j) => {
      const b = add(body, 'button', text);
      if (j === chosen) b.className = 'on';
      b.onclick = () => { send({ t: 'choose', i, j, text }); close(); };
      return b;
    });
    if (list.length > 12) {
      $('search').hidden = false;
      $('search').oninput = () => { const q = $('search').value.trim().toLowerCase(); buttons.forEach((b, j) => { b.hidden = !list[j].toLowerCase().includes(q); }); };
    }
    if (buttons[chosen]) buttons[chosen].scrollIntoView({ block: 'center' });
  }
  function menu() {
    const body = sheet('Menu', false);
    const tile = (title, about, act) => { const b = add(body, 'button', title); add(b, 'small', about); b.onclick = act; };
    tile('Stop all sound', 'Ends the music and every note', () => { send({ t: 'quiet' }); close(); });
    tile('Help', 'How to play', help);
    tile('Back up', 'Your settings into a file', backup);
    tile('Restore', 'Settings from a backup file', () => { close(); $('file').value = ''; $('file').click(); });
    tile('Privacy and about', 'What this app can and cannot do', about);
  }
  function help() {
    const b = sheet('How to play', true), list = add(b, 'ul');
    for (const t of [
      'Press PLAY to hear music. Press it again to pause. HOME shows the stage.',
      'Play the keys at the bottom. Each one shows its swara.',
      'Slide a strip, or tap - and +, to change what it names. Tap the middle of a strip to choose from a list, such as the raga.',
      'VOLUME is the top left strip.',
      'SEQ opens practice, SCL shows the raga, GLO and EDIT start concerts, REC records a song.',
      'MENU: stop all sound, back up and restore.']) add(list, 'li', t);
  }
  function backup() {
    close();
    if (!node) return;
    node.port.addEventListener('message', function once(e) {
      if (e.data.t !== 'save') return;
      node.port.removeEventListener('message', once);
      const name = 'fm1-carnatic-' + new Date().toISOString().slice(0, 10) + '.fm1backup';
      const file = new File([e.data.bytes], name, { type: 'application/octet-stream' });
      const b = sheet('Back up', true);
      add(b, 'p', 'Your settings and songs are ready as one file.');
      add(b, 'button', 'Save the file').onclick = () => {
        if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
      };
    });
    send({ t: 'save' });
  }
  $('file').onchange = async () => {
    const f = $('file').files[0];
    if (!f || !node) return;
    if (f.size > 4 + 56 * 4096) return say('This is not an FM1 Carnatic backup. Nothing was changed.');
    const b = sheet('Restore a backup?', true);
    add(b, 'p', 'The settings and songs saved in the app now are replaced by the file\u2019s.');
    add(b, 'button', 'Restore').onclick = async () => {
      close();
      send({ t: 'restore', bytes: new Uint8Array(await f.arrayBuffer()), random: crypto.getRandomValues(new Uint32Array(1))[0] });
    };
  };
  function about() {
    const b = sheet('Privacy and about', true);
    add(b, 'h3', 'Nothing leaves this iPad');
    add(b, 'p', 'No accounts, no ads, no tracking. It asks for no camera, microphone, photos or location. After the first visit it works without internet; when online it only checks GitHub for a newer version, and GitHub sees that visit as any web page.');
    add(b, 'h3', 'Free software');
    add(b, 'p', 'GPL-3.0-only, with no warranty. Source: github.com/cindulasai/fm1-carnatic-ipad. The instrument is FM1 Carnatic, built on Felucca (Leo Kuroshita, H\u00fcgelton Instruments). The panel follows fm1droid (c) criapix and fm1-emu (c) Joakim Eriksson and contributors, MIT. FM-1 and M-VAVE are trademarks of their owners; this app is not affiliated with them.');
    add(b, 'h3', 'Licences');
    for (const f of ['SOURCE', 'LICENSING.md', 'GPL-3.0.txt', 'LICENSE-fm1-emu.txt', 'LICENSE-fm1droid.txt', 'Barlow-OFL.txt', 'NIAGARA-LICENSING.md', 'LIRA-8-BSD.txt'])
      add(b, 'button', f).onclick = () => fetch('licenses/' + f).then(r => r.text()).then(t => { const p = sheet(f, true); add(p, 'pre', t); });
  }

  /* ---- going ---- */
  $('close').onclick = close;
  $('go').onclick = start;
  $('fresh').onclick = async () => { await keep('readwrite', s => s.delete('save')).catch(() => {}); stop(); start(); };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { letGo(); send({ t: 'save' }); }
    else if (audio) { audio.resume().catch(() => {}); running(); }
  });
  window.addEventListener('blur', letGo);
  window.addEventListener('resize', fit);
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('install').hidden = !!installed;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  fit();
  requestAnimationFrame(frame);
})();
