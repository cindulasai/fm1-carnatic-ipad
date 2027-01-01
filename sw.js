// SPDX-License-Identifier: GPL-3.0-only
// The whole app is kept on the iPad at the first visit, so it opens with no internet. A new version is fetched
// completely before it replaces the old one, and takes over the next time the app is opened.
'use strict';
const CACHE = 'fm1-e5388ae99e983cdb', FILES = ["./app.js","./draw.js","./engine.js","./fm1.wasm","./glyphs.js","./icon-180.png","./icon-512.png","./index.html","./layout.js","./licenses/Barlow-OFL.txt","./licenses/GPL-3.0.txt","./licenses/LICENSE-fm1-emu.txt","./licenses/LICENSE-fm1droid.txt","./licenses/LICENSING.md","./licenses/LIRA-8-BSD.txt","./licenses/NIAGARA-GPL-3.0.txt","./licenses/NIAGARA-LICENSING.md","./licenses/SOURCE","./manifest.webmanifest","./style.css","./touch.js","./worklet.js", './'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('fm1-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
