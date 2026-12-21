// =====================================================================
// backup.js : 백업 안내 (한 달에 한 번 "백업할 때가 됐어요" 창을 띄워요)
// ---------------------------------------------------------------------
// - 기록은 이 폰 안에만 있어서, 앱을 지우거나 폰을 바꾸면 사라져요.
//   그래서 처음 쓴 날부터 1달마다 백업하라고 알려줘요.
// - 백업 파일을 저장하면 그날부터 다시 1달을 세요.
// - "다음에"를 누르면 7일 뒤에 다시 알려줘요.
// - 날짜만 새 저장 칸 "kkini-note.backup.v1"에 적어요.
//   (식단 기록 칸 kkini-note.v2 등 기존 칸은 전혀 건드리지 않아요)
//   모양: { start: "처음 쓴 날", last: "마지막으로 백업한 날" 또는 null, later: "다음에 누른 뒤 다시 알릴 날" 또는 null }
// - 날짜는 폰 안에만 있고 어디로도 보내지 않아요.
// =====================================================================

const BACKUP_KEY = "kkini-note.backup.v1";
const BACKUP_MONTHS = 1;   // 몇 달마다 알릴지
const LATER_DAYS = 7;      // "다음에"를 누르면 며칠 뒤에 다시 알릴지

// 처음 쓴 날 찾기: 사용 안내를 본 날 → 없으면 가장 오래된 기록 날짜 → 없으면 오늘
function guessStartDate() {
  const days = [];
  try { const ob = JSON.parse(localStorage.getItem("kkini-note.onboard.v1")); if (ob?.seenAt) days.push(ymd(new Date(ob.seenAt))); } catch {}
  for (const e of Object.values(data.entries)) if (e.date) days.push(e.date);
  days.push(...Object.keys(weights));
  days.push(ymd(new Date()));
  return days.sort()[0];   // "2026-11-01" 모양은 글자 순서 = 날짜 순서라서 정렬하면 가장 이른 날이 맨 앞
}

function loadBackupInfo() {
  let b = null;
  try { b = JSON.parse(localStorage.getItem(BACKUP_KEY)); } catch {}
  if (!b || !b.start) { b = { start: guessStartDate(), last: null, later: null }; saveBackupInfo(b); }
  return b;
}
function saveBackupInfo(b) {
  try { localStorage.setItem(BACKUP_KEY, JSON.stringify(b)); } catch {}
}

// 날짜("2026-12-21")에 달·날 더하기
function addMonthsYmd(s, n) { const d = parseYmd(s); d.setMonth(d.getMonth() + n); return ymd(d); }
function addDaysYmd(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }

// 다음에 알릴 날: (마지막 백업한 날, 없으면 처음 쓴 날) + 1달. "다음에"를 눌렀으면 그 날짜가 더 늦을 때 그걸로.
function nextBackupDay(b = loadBackupInfo()) {
  const due = addMonthsYmd(b.last || b.start, BACKUP_MONTHS);
  return b.later && b.later > due ? b.later : due;
}

// 지킬 기록이 하나라도 있는지 (아무것도 없으면 백업할 것도 없으니 안 알려요)
function hasAnythingToBackup() {
  if (Object.keys(data.entries).length || Object.keys(weights).length) return true;
  try { return ["kkini-note.exercise.v1", "kkini-note.spend.v1"].some((k) => localStorage.getItem(k) !== null); } catch { return false; }
}

// 백업 파일을 저장했을 때 (app.js exportBackup이 불러요) → 오늘부터 다시 1달
function markBackedUp() {
  const b = loadBackupInfo();
  b.last = ymd(new Date()); b.later = null;
  saveBackupInfo(b);
}

// "8일 전", "오늘" 같은 말
function daysAgoText(s) {
  const n = Math.round((parseYmd(ymd(new Date())) - parseYmd(s)) / 86400000);
  return n <= 0 ? "오늘" : `${n}일 전`;
}
const bkDate = (s) => { const d = parseYmd(s); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

// ⚙ 내 기준 → 백업 칸에 보여줄 한 줄
function backupStatusLine() {
  const b = loadBackupInfo();
  return `<p class="hint num">마지막 백업: ${b.last ? `${bkDate(b.last)} (${daysAgoText(b.last)})` : "아직 없음"} · 다음 알림: ${bkDate(nextBackupDay(b))}</p>`;
}

// 알림 창 내용 (app.js renderSheet의 step "backup"이 불러요)
// 버튼 이름("백업 파일 저장", "백업 불러오기")은 ⚙ 내 기준 화면의 실제 버튼과 똑같이 맞췄어요.
function backupRemindView() {
  const b = loadBackupInfo();
  return `<p class="hint">기록은 이 폰 안에만 있어서 <b>앱을 지우거나 폰을 바꾸면 사라져요.</b> ${b.last ? `마지막 백업이 ${daysAgoText(b.last)}이에요.` : "아직 한 번도 백업하지 않았어요."} 지금 백업 파일을 하나 저장해 두세요.</p>
    <div class="panel">
      <h4>백업하는 법</h4>
      <ol class="bk-steps">
        <li>아래 <b>지금 백업 파일 저장</b>을 눌러요. (언제든 <b>식단·운동 탭의 ⚙ → 내 기준 → 맨 아래 백업 → 백업 파일 저장</b>으로도 할 수 있어요)</li>
        <li>폰의 <b>다운로드</b> 폴더에 <b class="num">Life-백업-날짜.json</b> 파일이 생겨요. (갤럭시: <b>내 파일 → 다운로드</b>)</li>
        <li>폰을 잃어버려도 괜찮게, 그 파일을 구글 드라이브처럼 <b>나만 보는 곳</b>에 한 부 더 올려 두면 더 안전해요.</li>
      </ol>
      <h4>되살리는 법</h4>
      <p class="hint">새 폰이나 다시 설치한 앱에서 <b>⚙ → 내 기준 → 백업 불러오기</b>를 누르고 저장해 둔 파일을 고르면 기록이 그대로 돌아와요.</p>
      <p class="hint"><b>백업 파일에는 몸무게·식단·소비 금액이 들어 있어요.</b> 다른 사람에게 보내거나 인터넷에 올리지 마세요.</p>
    </div>
    <div class="row">
      <button class="btn" data-act="backup-later">다음에 (${LATER_DAYS}일 뒤)</button>
      <button class="btn primary" data-act="export">지금 백업 파일 저장</button>
    </div>`;
}

// 알릴 때가 됐으면 창을 띄워요. 다른 창(음식 고르기, 사용 안내 등)이 열려 있으면 방해하지 않고 다음에.
function maybeRemindBackup() {
  if (!isInstallable || !hasAnythingToBackup()) return;
  if (!$("scrim").hidden || document.querySelector(".ob-scrim:not([hidden])")) return;
  if (ymd(new Date()) < nextBackupDay()) return;
  openSheet({ step: "backup" });
}

// "다음에" 버튼 → 7일 뒤에 다시
$("sheet").addEventListener("click", (ev) => {
  if (ev.target.closest("[data-act]")?.dataset.act !== "backup-later") return;
  const b = loadBackupInfo();
  b.later = addDaysYmd(ymd(new Date()), LATER_DAYS);
  saveBackupInfo(b);
  closeSheet();
  toast(`${bkDate(b.later)}에 다시 알려 드릴게요.`);
});

// 앱을 켤 때, 그리고 다른 앱에 갔다가 돌아올 때 확인해요
loadBackupInfo();   // 처음 쓴 날을 지금 적어 둬요 (아직 없을 때만)
setTimeout(maybeRemindBackup, 1200);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(maybeRemindBackup, 600); });
