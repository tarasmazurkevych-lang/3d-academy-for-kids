// Офлайн-режим Академії 3D-друку.
// Сторінка й список озвучки беруться з мережі, коли вона є (щоб оновлення доходили),
// а все інше — з кешу. Після першого відкриття з інтернетом курс працює без нього.
const BUILD = '__BUILD__'; // CI підставляє сюди номер коміту
const CACHE = 'academy-' + BUILD;
const CORE = [
  './',
  './index.html',
  './tailwind.css',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    // Озвучку кешуємо по одному файлу: якщо якогось бракує, решта все одно збережеться.
    try {
      const res = await fetch('./audio/index.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('no index');
      await cache.put('./audio/index.json', res.clone());
      const data = await res.json();
      const keys = Array.isArray(data.keys) ? data.keys : [];
      let i = 0;
      const worker = async () => {
        while (i < keys.length) {
          const url = './audio/' + keys[i++] + '.mp3';
          try {
            const r = await fetch(url);
            if (r.ok) await cache.put(url, r);
          } catch (e) { /* пропускаємо */ }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    } catch (e) { /* без списку озвучки — тільки основні файли */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('academy-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Safari просить аудіо шматками (Range). Віддаємо потрібний шматок із кешованого файлу.
async function rangeResponse(request, response) {
  const range = request.headers.get('range');
  const m = /bytes=(\d*)-(\d*)/.exec(range || '');
  const buf = await response.arrayBuffer();
  const size = buf.byteLength;
  let start = m && m[1] !== '' ? parseInt(m[1], 10) : 0;
  let end = m && m[2] !== '' ? parseInt(m[2], 10) : size - 1;
  if (m && m[1] === '' && m[2] !== '') { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(cacheKey || request, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(cacheKey || request, { ignoreSearch: true });
    if (hit) return hit;
    throw e;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const url = new URL(request.url);
  const key = url.origin + url.pathname;
  let hit = await cache.match(key);
  if (!hit) {
    // Для аудіо качаємо файл цілком (без Range), щоб покласти в кеш.
    const res = await fetch(request.headers.has('range') ? key : request);
    if (!res.ok || res.status !== 200) return res;
    await cache.put(key, res.clone());
    hit = res;
  }
  if (request.headers.has('range')) return rangeResponse(request, hit);
  return hit;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  const path = url.pathname;
  if (request.mode === 'navigate' || path === scope.pathname || path.endsWith('/index.html')) {
    event.respondWith(networkFirst(request, './index.html'));
    return;
  }
  if (path.endsWith('/audio/index.json')) {
    event.respondWith(networkFirst(request, './audio/index.json'));
    return;
  }
  event.respondWith(cacheFirst(request).catch(() => fetch(request)));
});
