// Opens the page without the network, always from files of one same version. The version is a hash of
// the files: pwa.test.mjs gives the new one when they change. Nothing of the API goes through here.
const VERSION = '251f059a8a96';
const FILES = ['./', 'app.js', 'phone.js', 'protocol.js', 'store.js', 'texts.js', 'style.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const file = url.href.slice(self.registration.scope.length).split(/[?#]/)[0];
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope) || !FILES.includes(file || './')) return;
  event.respondWith(caches.open(VERSION).then((cache) => cache.match(file || './')).then((kept) => kept ?? fetch(request)));
});
