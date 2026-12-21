// =====================================================================
// onboard.js : 처음 켠 사람에게 보여주는 "사용 안내" (몇 장짜리 카드)
// ---------------------------------------------------------------------
// ▶ 언제 뜨나요?
//   - 이 폰에 Life 앱 기록이 하나도 없고, 안내를 아직 안 봤을 때만 자동으로 떠요.
//   - 이미 쓰고 있던 폰(식단·체중·소비 기록이 있는 폰)에서는 자동으로 안 떠요.
//   - ⚙ 내 기준 창 맨 아래 "사용 안내 다시 보기"로 언제든 다시 볼 수 있어요.
//
// ▶ 무엇을 저장하나요?
//   - 안내를 봤는지만 새 저장 칸 "kkini-note.onboard.v1"에 적어요.
//   - 기존 칸(kkini-note.v2 식단, weight.v1 체중, spend.v1 소비)은 읽기만 하고 절대 안 바꿔요.
//
// ▶ 안내 내용을 고치고 싶으면 아래 PAGES 목록의 글자만 바꾸면 돼요.
//   모양은 onboard.css에 있어요.
// =====================================================================

const ONBOARD_KEY = "kkini-note.onboard.v1";

// 이 폰에 예전 기록이 있는지 (있으면 이미 쓰던 사람이니까 안내를 자동으로 안 띄워요)
//   localStorage.getItem(이름)은 그 칸이 없으면 null을 줘요.
function hasOldRecords() {
  try {
    return ["kkini-note.v2", "kkini-note.weight.v1", "kkini-note.spend.v1"]
      .some((key) => localStorage.getItem(key) !== null);
  } catch { return true; }   // 저장 공간을 못 읽으면 괜히 띄우지 않아요
}
function onboardSeen() {
  try { return localStorage.getItem(ONBOARD_KEY) !== null; } catch { return true; }
}
function markOnboardSeen() {
  try { localStorage.setItem(ONBOARD_KEY, JSON.stringify({ seenAt: new Date().toISOString() })); } catch {}
}

// 어떤 폰·브라우저인지 (설치 방법 안내를 그 폰에 맞게 먼저 보여주려고)
const OB_UA = navigator.userAgent;
const obIsIOS = /iphone|ipad|ipod/i.test(OB_UA);
const obIsSamsung = /SamsungBrowser/i.test(OB_UA);

// 설치 방법 글 (폰 종류별)
const INSTALL_HOWTO = {
  chrome:  "크롬 오른쪽 위 <b>⋮</b> → <b>홈 화면에 추가</b> (또는 <b>앱 설치</b>) → <b>설치</b>",
  samsung: "삼성 인터넷 아래쪽 <b>≡</b> → <b>현재 페이지 추가</b> → <b>홈 화면</b>",
  ios:     "Safari 아래쪽 <b>공유 버튼(□↑)</b> → <b>홈 화면에 추가</b> → <b>추가</b>",
};

function installPageBody() {
  // isInstalled, isInstallable, installEvent 는 app.js에 있는 값이에요 (스크립트끼리 같이 써요)
  if (isInstalled) {
    return `<p class="ob-done">✓ 지금 홈 화면에 설치한 앱으로 보고 있어요. 이 장은 넘어가도 돼요.</p>`;
  }
  const mine = obIsIOS ? "ios" : obIsSamsung ? "samsung" : "chrome";
  const others = Object.keys(INSTALL_HOWTO).filter((k) => k !== mine);
  const label = { chrome: "갤럭시·안드로이드 크롬", samsung: "삼성 인터넷", ios: "아이폰 Safari" };
  return `
    <p>주소창으로 열면 그냥 웹페이지예요. <b>홈 화면에 추가</b>하면 아이콘이 생기고 앱처럼 전체 화면으로 열려요. 인터넷이 없어도 열려요.</p>
    ${typeof installEvent !== "undefined" && installEvent
      ? `<button class="btn primary ob-install" data-ob="install">지금 홈 화면에 설치</button>`
      : ""}
    <div class="ob-box"><b class="ob-boxtitle">${label[mine]}</b><p>${INSTALL_HOWTO[mine]}</p></div>
    <details class="ob-more"><summary>다른 폰·브라우저는?</summary>
      ${others.map((k) => `<p><b>${label[k]}</b><br>${INSTALL_HOWTO[k]}</p>`).join("")}
      <p class="hint">카카오톡에서 링크를 열었다면, 오른쪽 아래 <b>⋮</b>(또는 공유) → <b>다른 브라우저로 열기</b>를 먼저 눌러 주세요.</p>
    </details>`;
}

// ---------------------------------------------------------------------
// 안내 카드 목록 : { 제목, 본문(HTML) }  ← 글자를 고치려면 여기!
//   body가 함수면 열 때마다 새로 만들어요 (설치 장처럼 폰마다 달라지는 내용)
// ---------------------------------------------------------------------
const PAGES = [
  {
    icon: "🌱",
    title: "Life에 오신 걸 환영해요",
    body: `
      <p>먹은 음식과 양을 적으면 <b>오늘 무엇이 부족한지</b> 바로 보여주는 식단 기록 앱이에요.</p>
      <ul class="ob-list">
        <li><b>먹은 열량</b> : 오늘 목표까지 얼마나 남았는지</li>
        <li><b>오늘 부족한 것</b> : 단백질·식이섬유처럼 더 먹으면 좋은 것</li>
        <li><b>오늘의 목표</b> : 한 끼로 채울 만한 양을 콕 집어서</li>
        <li><b>체중</b> : 매일 적으면 최근 7일 그래프로</li>
      </ul>
      <p class="hint">회원가입도, 돈 드는 것도 없어요. 맨 위 <b>소비</b> 탭은 한 달 용돈 계획을 적어 보는 메모장이에요. 안 써도 괜찮아요.</p>`,
  },
  {
    icon: "✍️",
    title: "먹은 것 기록하는 법",
    body: `
      <ol class="ob-steps">
        <li>화면 아래 <span class="ob-chip">+ 먹은 것 기록</span>을 눌러요.</li>
        <li>음식 이름을 검색해요. 초성만 써도 돼요 (<b>ㄷㄱㅅ</b> → 닭가슴살).</li>
        <li>양을 넣고 <b>기록</b>을 누르면 끝! 1공기·1개처럼 단위로도, g으로도 넣을 수 있어요.</li>
      </ol>
      <div class="ob-box"><p>목록에 없는 음식은 검색 창의 <b>목록에 없는 음식 등록</b>으로 직접 넣을 수 있어요. 성분을 모르면 질문을 복사해서 챗GPT 같은 AI에게 물어보고, 답을 붙여 넣으면 자동으로 채워져요.</p></div>
      <div class="ob-box"><p><b>빨리 적기</b> : 한 번 먹은 음식은 맨 위 <b>최근 먹은 음식</b>·<b>자주 먹는 음식</b>에 생겨요. 오른쪽 <b>+</b>를 누르면 지난번 양 그대로 바로 기록돼요. 어제와 같은 걸 먹었으면 끼니 칸의 <b>↺ 어제 … 그대로 넣기</b> 한 번이면 끝!</p></div>
      <p class="hint">적은 기록을 누르면 고치거나 지울 수 있어요. 위쪽 <b>‹ ›</b>로 다른 날짜도 볼 수 있어요.</p>`,
  },
  {
    icon: "🔒",
    title: "기록은 이 폰에만 저장돼요",
    body: `
      <p>먹은 것, 몸무게, 내 정보는 <b>이 폰 안에만</b> 저장돼요. 서버도, 회원 정보도, 사용 기록을 모으는 분석·광고 장치도 없어서 <b>어디로도 보내지 않아요.</b> 앱을 만든 사람도 내 기록을 볼 수 없어요.</p>
      <div class="ob-box ob-warn">
        <b class="ob-boxtitle">⚠ 이것만 조심하세요</b>
        <p><b>앱을 지우거나</b> 브라우저의 <b>인터넷 사용 기록·사이트 데이터를 지우면</b> 기록도 같이 사라져요. 되살릴 방법이 없어요.</p>
      </div>
      <p>폰을 바꾸거나 정리하기 전에는 오른쪽 위 <b>⚙</b> → <b>백업 파일 저장</b>을 눌러 파일로 챙겨 두세요. 새 폰에서 <b>백업 불러오기</b>로 그대로 옮길 수 있어요.</p>
      <p class="hint">백업 파일에는 내 기록이 그대로 들어 있어요. 다른 사람에게 보내거나 인터넷에 올리지 마세요.</p>`,
  },
  {
    icon: "📲",
    title: "홈 화면에 설치하기",
    body: installPageBody,
  },
  {
    icon: "🙋",
    title: "마지막으로, 내 정보",
    body: () => `
      <p>몸무게·키·나이·운동량을 넣으면 <b>나에게 맞는 하루 목표</b>(열량·단백질 등)를 계산해요.</p>
      <p class="hint">이 정보도 이 폰에만 저장돼요. 나중에 오른쪽 위 <b>⚙</b>에서 언제든 바꿀 수 있어요.</p>
      ${data.profileSet
        ? `<p class="ob-done">✓ 내 정보는 이미 넣어 두셨어요.</p>`
        : `<p>안내를 닫으면 바로 <b>내 기준</b> 창이 나와요. 숫자만 넣고 <b>저장</b>을 누르면 시작이에요!</p>`}`,
  },
];

// ---------------------------------------------------------------------
// 안내 화면 그리기
// ---------------------------------------------------------------------
let obPage = 0;
let obEl = null;   // 안내 화면 칸 (처음 열 때 만들어요)

function openOnboard() {
  obPage = 0;
  if (!obEl) {
    obEl = document.createElement("div");
    obEl.className = "ob-scrim";
    obEl.innerHTML = `<div class="ob-card" role="dialog" aria-modal="true" aria-labelledby="obTitle"></div>`;
    document.body.appendChild(obEl);
    obEl.addEventListener("click", onOnboardClick);
    addSwipe(obEl.firstElementChild);
  }
  obEl.hidden = false;
  document.body.classList.add("locked");
  renderOnboard();
}

function closeOnboard() {
  markOnboardSeen();
  obEl.hidden = true;
  // 아래에 내 기준 창이 열려 있으면 화면 고정(locked)은 그대로 둬요
  if ($("scrim").hidden) document.body.classList.remove("locked");
  // 내 정보를 아직 안 넣었으면 내 기준 창을 열어줘요 (이미 열려 있으면 그대로)
  if (!data.profileSet && $("scrim").hidden) openSheet({ step: "settings" });
}

function renderOnboard() {
  const p = PAGES[obPage];
  const last = obPage === PAGES.length - 1;
  const body = typeof p.body === "function" ? p.body() : p.body;
  obEl.firstElementChild.innerHTML = `
    <div class="ob-top">
      <span class="ob-count">${obPage + 1} / ${PAGES.length}</span>
      ${last ? "" : `<button class="ob-skip" data-ob="close">건너뛰기</button>`}
    </div>
    <div class="ob-icon" aria-hidden="true">${p.icon}</div>
    <h3 id="obTitle">${p.title}</h3>
    <div class="ob-body">${body}</div>
    <div class="ob-dots" aria-hidden="true">${PAGES.map((_, i) => `<i class="${i === obPage ? "on" : ""}"></i>`).join("")}</div>
    <div class="ob-nav">
      ${obPage > 0 ? `<button class="btn" data-ob="prev">이전</button>` : `<span></span>`}
      <button class="btn primary" data-ob="${last ? "close" : "next"}">${last ? (data.profileSet ? "시작하기" : "내 정보 넣으러 가기") : "다음"}</button>
    </div>`;
  obEl.firstElementChild.scrollTop = 0;
  obEl.querySelector('[data-ob="next"], [data-ob="close"].primary')?.focus({ preventScroll: true });
}

function goOnboard(n) {
  const next = obPage + n;
  if (next < 0 || next >= PAGES.length) return;
  obPage = next;
  renderOnboard();
}

async function onOnboardClick(ev) {
  const act = ev.target.closest("[data-ob]")?.dataset.ob;
  if (act === "next") goOnboard(1);
  else if (act === "prev") goOnboard(-1);
  else if (act === "close") closeOnboard();
  else if (act === "install" && installEvent) {
    // 안드로이드 크롬이 주는 "설치" 창을 바로 띄워요
    installEvent.prompt();
    await installEvent.userChoice.catch(() => {});
    installEvent = null;
    $("installBanner").hidden = true;
    renderOnboard();
  }
}

// 손가락으로 옆으로 밀면 다음/이전 장으로 (위아래 스크롤은 그대로)
function addSwipe(el) {
  let x0 = null, y0 = null;
  el.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goOnboard(dx < 0 ? 1 : -1);
  });
}

// 키보드(컴퓨터에서 볼 때): ← → 로 넘기고, Esc로 닫기
//   capture(true)로 먼저 받아서, 아래 내 기준 창까지 같이 닫히지 않게 막아요
window.addEventListener("keydown", (ev) => {
  if (!obEl || obEl.hidden) return;
  if (ev.key === "ArrowRight") goOnboard(1);
  else if (ev.key === "ArrowLeft") goOnboard(-1);
  else if (ev.key === "Escape") { ev.stopPropagation(); closeOnboard(); }
}, true);

// ---------------------------------------------------------------------
// 앱 시작할 때: 처음 온 사람(기록 없음 + 안내 안 봄)에게만 띄워요
// ---------------------------------------------------------------------
if (!onboardSeen() && !hasOldRecords()) openOnboard();
