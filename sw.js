// =====================================================================
// sw.js : 서비스 워커 (앱 파일을 폰에 보관해서 인터넷 없이도 열리게 해줘요)
// ---------------------------------------------------------------------
// ▶ 앱 파일(app.js, foods.js 등)을 고친 뒤에는 아래 VERSION 숫자를 하나 올려 주세요.
//   그래야 폰에 보관된 옛날 파일 대신 새 파일을 받아요.
// ▶ 새 파일(.js, .css 등)을 만들면 아래 FILES 목록에도 꼭 넣어 주세요.
// =====================================================================
const VERSION = "kkini-v18";
const FILES = [
  "./", "index.html", "fonts.css", "style.css", "onboard.css", "exercise.css",
  "foods.js", "nutrition.js", "app.js", "exercise.js", "spend.js", "onboard.js", "backup.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
];
// 글꼴은 크기가 커서(약 2MB) 설치 목록에는 안 넣고, 처음 쓸 때 받아서 보관해요.
// (설치 목록이 크면 인터넷이 약할 때 설치가 실패할 수 있어서요)

// 인터넷을 최대 몇 초 기다릴지. 이보다 늦으면 폰에 보관된 파일로 바로 열어요.
const WAIT_MS = 3000;
// 한 번 3초를 넘기면 "지금 인터넷이 느리다"고 기억해 두고, 그 뒤 10초 동안은 나머지 파일도
// 기다리지 않고 바로 보관된 파일을 써요. (안 그러면 파일마다 3초씩 쌓여서 더 늦어져요)
let slowUntil = 0;

// 설치될 때: 앱 파일을 전부 보관함(cache)에 넣어요
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// 새 버전이 켜질 때: 옛날 보관함은 지워요
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 보관함에서 찾기. 앱 첫 화면 주소("./", "?..." 붙은 주소)는 index.html로도 찾아봐요.
async function fromCache(req) {
  const c = await caches.open(VERSION);
  const hit = await c.match(req, { ignoreSearch: true });
  if (hit) return hit;
  if (req.mode === "navigate") return (await c.match("./")) || (await c.match("index.html"));
  return undefined;
}

// 파일을 달라고 할 때
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 다른 주소(외부 서버)는 서비스 워커가 손대지 않아요. (지금 앱은 외부 서버를 쓰지 않아요)
  if (url.origin !== self.location.origin) return;

  // ① 글꼴(fonts/ 폴더): 한 번 받으면 바뀌지 않으니 보관함 먼저, 없으면 받아서 보관
  if (url.pathname.includes("/fonts/")) {
    event.respondWith(
      fromCache(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // ② 나머지 앱 파일: 인터넷에서 새 파일을 받되, WAIT_MS(3초) 안에 안 오면 보관된 파일로 바로 열어요.
  //    늦게라도 새 파일이 도착하면 보관함을 갱신해 두니, 다음에 켤 때 새 내용이 보여요.
  //    cache: "no-cache" → 폰 브라우저가 GitHub에서 받은 옛날 파일을 10분 동안 그대로 쓰는 걸 막아요.
  const net = fetch(req, { cache: "no-cache" }).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      return caches.open(VERSION).then((c) => c.put(req, copy)).then(() => res, () => res);
    }
    return res;
  });
  event.waitUntil(net.catch(() => {}));   // 화면을 먼저 보여 줘도 새 파일 받기는 끝까지 해요

  event.respondWith(new Promise((resolve) => {
    let done = false;
    const finish = (res) => { if (!done && res) { done = true; resolve(res); } };
    // 3초가 지나면: 보관된 파일이 있으면 그걸로 열어요 (없으면 인터넷을 계속 기다려요)
    // 방금 인터넷이 느렸다면 3초도 기다리지 않아요.
    const wait = Date.now() < slowUntil ? 0 : WAIT_MS;
    const timer = setTimeout(() => {
      slowUntil = Date.now() + 10000;
      fromCache(req).then(finish);
    }, wait);
    net.then((res) => { clearTimeout(timer); finish(res); })
      .catch(() => {
        // 인터넷이 아예 안 되면: 보관된 파일, 그것도 없으면 오류
        clearTimeout(timer);
        fromCache(req).then((hit) => finish(hit || Response.error()));
      });
  }));
});
