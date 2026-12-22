// 예전 Gatsby 블로그가 방문자 브라우저에 설치한 서비스 워커를 지운다.
// 오랜만에 온 방문자도 있으므로 2028년까지는 남겨 둔다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key);
      await self.registration.unregister();
      // 옛 화면이 떠 있는 탭을 새 사이트로 다시 연다.
      for (const client of await self.clients.matchAll({ type: 'window' }))
        client.navigate(client.url);
    })(),
  );
});
