// =====================================================================
// spend.js : "소비" 탭 (소비 계획판)
// ---------------------------------------------------------------------
// 월급을 항목별로 나눠 계획하고, 매달 실제로 쓴 돈을 넣어 계획과 비교하는 화면이에요.
// 식단 기능과는 완전히 따로 움직여요.
//
// ▶ 저장 칸: "kkini-note.spend.v1" (식단 기록 칸 kkini-note.v2와 다른 칸)
//   - 이 칸은 폰 안에만 있어요. 인터넷으로 어디에도 보내지 않아요.
//   - 이 저장소는 누구나 볼 수 있는 공개 저장소라서, 아래 기본값은 전부 0이에요.
//     실제 금액은 앱에서 직접 넣으면 폰에만 저장돼요.
//
// ▶ 달마다 계획 바꾸기 (2026-12 추가)
//   - 맨 위 ‹ 12월 › 로 달을 넘기면 화면 전체(월급 계산판 + 매달 점검)가 그 달 것으로 바뀌어요.
//   - 그 달에 계획(월급·항목 금액)을 고치면, 그 달 칸 months["2026-12"].p 에 따로 저장돼요.
//   - 따로 정하지 않은 달은 "그 전 달 중 가장 가까운 달"의 계획을 이어 써요.
//     그런 달이 하나도 없으면 예전에 쓰던 계획(S.salary, S.items = "처음 계획")을 그대로 써요.
//   - 그래서 예전에 저장한 값은 하나도 바뀌거나 지워지지 않아요. 새 칸(p)만 더해져요.
//
// ▶ A안/B안 없애고 하나로 (2026-12 추가)
//   - 예전에는 항목마다 A안 금액(A), B안 금액(B)이 따로 있었어요. 이제는 금액 하나(v)만 써요.
//   - 처음 열 때 v가 없으면, 예전에 고르고 있던 안(plan)의 금액을 v로 옮겨요.
//     고르지 않았던 안에만 있던 항목(예: B안을 골랐다면 차 대출)은 0으로 시작해요.
//   - 예전 A·B 금액은 지우지 않고 저장 칸에 그대로 남겨 둬요(화면에만 안 보여요).
//
// ▶ 지출 내역 (2026-12 추가)
//   - 돈을 쓸 때마다 날짜·금액(원)·항목·메모를 한 줄씩 적는 칸이에요. 그 달 칸 months["2026-12"].log 에 저장돼요.
//     log = [{ id, d: "2026-12-14", w: 금액(원), item: 항목id 또는 "etc"(기타), memo }]
//   - 월말 점검표의 "실제" 칸을 비워 두면, 그 항목의 지출 내역 합계가 자동으로 실제 금액이 돼요(actualRaw).
//     직접 적은 숫자가 있으면 그 숫자가 먼저예요. 그래서 예전에 적은 점검 기록은 그대로예요.
//   - 같은 지출(항목·메모·금액)을 2번 넘게 적으면 "자주 쓰는 지출" 버튼으로 떠요. 누르면 칸이 채워져요.
//
// ▶ 금액 단위는 전부 "원" (2026-12 변경)
//   - 예전에는 계획(월급·항목·청약·점검표)은 만원, 지출 내역만 원이었어요. 이제 전부 원이에요.
//   - 예전에 만원으로 저장된 값은 처음 열 때 한 번만 × 10000 해서 원으로 바꿔요(toWon).
//     바꾼 뒤에는 저장 칸에 unit: "won" 표시가 붙어서, 다시 열어도 또 곱하지 않아요.
//     옛 백업 파일(unit 표시 없음)을 불러와도 같은 방식으로 한 번만 바뀌어요.
//
// ▶ 소비 설정 (2026-12 추가)
//   - 소비 탭에서 ⚙를 누르면 식단용 "내 기준" 대신 "소비 설정" 창이 열려요(spendSettingsView).
//   - 여기서 월급(세후·세전), 실제 받은 월급, 한 달 목표 소비, 기준 월급, 청약통장 잔액·목표를 정해요.
//   - 월급은 이 창에서만 바꿀 수 있어요. 소비 탭 본문의 월급은 보여주기만 하고, 누르면 이 창이 열려요.
//   - 월급·세전·목표 소비는 달별 계획(p)에 저장돼요. 다음 달들도 따로 안 정하면 이어 써요.
//   - 목표 소비(goal) = 한 달에 "쓰는 돈"(저축·투자 항목 빼고) 상한. 지출 내역 칸에서 얼마나 썼는지 막대로 보여요.
//
// 크게 5부분이에요.
//   1. 기본값과 저장
//   2. 계산 (달별 계획 찾기, 남는 돈, 저축률, 인상분 배분, 청약 잔액)
//   3. 화면 만들기 (입력 칸이 있는 뼈대)
//   4. 숫자만 다시 채우기 (입력하는 동안 칸이 깜빡이지 않게)
//   5. 입력 처리 + 탭 바꾸기
//
// app.js에 있는 $ (id로 칸 찾기), esc (글자 안전하게), ymd (날짜 글자), toast (알림)를 같이 써요.
// 그래서 index.html에서 app.js 다음에 불러와요.
// =====================================================================

// ---------------------------------------------------------------------
// 1. 기본값과 저장
// ---------------------------------------------------------------------
const SPEND_KEY = "kkini-note.spend.v1";
const TAB_KEY = "kkini-note.tab";   // 마지막으로 본 탭 (식단/운동/소비)

// 항목 목록. v = 계획 금액 (원).
//   save: 1 → 저축으로 셈,  inv: 1 → 투자 항목 표시(저축으로도 셈),  car: 1 → 차 관련 항목 표시
//   새 항목을 더해도 예전 데이터는 그대로예요. 저장 칸에 없는 항목은 0으로 시작해요.
function defaultItems() {
  return [
    { id: "rent",    name: "월세·관리비",       v: 0 },
    { id: "food",    name: "식비",              v: 0 },
    { id: "trans",   name: "교통·기름값",       v: 0 },
    { id: "tel",     name: "통신·구독",         v: 0 },
    { id: "ins",     name: "보험",              v: 0 },
    { id: "life",    name: "생활·경조사",       v: 0 },
    { id: "sub",     name: "청약통장",          v: 0, save: 1 },
    { id: "hi",      name: "고금리 상품",       v: 0, save: 1 },
    { id: "bond",    name: "채권",              v: 0, save: 1, inv: 1 },
    { id: "gold",    name: "금",                v: 0, save: 1, inv: 1 },
    { id: "stock",   name: "주식",              v: 0, save: 1, inv: 1 },
    { id: "carloan", name: "차 대출 상환",      v: 0, car: 1 },
    { id: "carkeep", name: "차 보험·세금·정비", v: 0, car: 1 },
    { id: "emer",    name: "비상금",            v: 0 },
    { id: "fun",     name: "여가·자기계발",     v: 0 },
  ];
}
// 예전 A안/B안 시절에 한쪽 안에만 있던 항목 (옛 데이터를 옮길 때만 써요)
const OLD_ONLY = { carloan: "A", carkeep: "A", emer: "B", fun: "B" };
// 옛 항목 하나(x = {A, B, v?})에서 금액 하나(v)를 꺼내요.
//   v가 이미 있으면 그대로, 없으면 그때 고르고 있던 안(plan)의 금액. 그 안에 없던 항목이면 0.
function migrateV(id, x, plan) {
  if (!x) return 0;
  if (x.v !== undefined) return num(x.v);
  const pl = plan === "A" ? "A" : "B";
  return OLD_ONLY[id] && OLD_ONLY[id] !== pl ? 0 : num(x[pl]);
}
const thisMonth = () => ymd(new Date()).slice(0, 7);    // "2026-12"
function defaultSpend() {
  return {
    unit: "won",          // 금액 단위 표시. 이게 없으면 예전 만원 데이터라서 toWon이 한 번 바꿔요
    salary: 0,            // 이번 월급 (세후, 원)
    goal: 0,              // 한 달 목표 소비 (원, 0이면 안 씀)
    base: 0,              // 기준 월급: 이보다 늘어난 만큼을 "인상분"으로 봐요
    ratios: { bond: 0, gold: 0, stock: 0 },   // 인상분 배분 비율(%)
    items: defaultItems(),
    sub: { start: 0, from: thisMonth(), goal: 0 },   // 청약통장: 시작 잔액, 그 잔액 기준 달, 목표 잔액
    memo: "",             // 내 메모 (목표, 가정, 규칙 등)
    months: {},           // 달별 점검 { "2026-12": { sal, actual: {항목id: 금액}, chk: {}, memo, p, log } }
                          //   log (있을 때만) = 그 달 지출 내역 [{ id, d, w(원), item, memo }]
                          //   p (있을 때만) = 그 달에 따로 정한 계획 { salary, gross, goal, items: {항목id: {v}} }
                          //   gross = 세전 월급(참고용). 계산은 전부 세후(salary) 기준이에요. 없으면 빈칸.
  };
}

const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const fm = (n) => (Math.round(n * 10) / 10).toLocaleString("ko-KR");   // 소수점 한 자리 + 쉼표
const isBlank = (v) => v === undefined || v === null || v === "";
const MAN = 10000;                                                   // 1만원 = 10000원 (예전 데이터 바꿀 때만 써요)
const wn = (n) => Math.round(n).toLocaleString("ko-KR");            // 1234567 → "1,234,567"
const won = (n) => wn(n) + "원";                                     // 8500 → "8,500원"

// 예전(만원 단위) 데이터를 원 단위로 한 번만 바꿔요. 원래 객체는 건드리지 않고 복사본을 돌려줘요.
//   unit: "won" 표시가 이미 있으면 그대로 돌려줘요 → 두 번 곱해지는 일이 없어요.
//   지출 내역(log)은 원래부터 원이라 그대로 둬요.
function toWon(s) {
  if (!s || typeof s !== "object" || s.unit === "won") return s;
  const c = JSON.parse(JSON.stringify(s));
  const n = (v) => Math.round(num(v) * MAN);                         // 숫자 칸: 1.5(만원) → 15000(원)
  const str = (v) => isBlank(v) ? v : String(n(v));                 // 글자로 저장된 칸(점검표 실제·실제 월급): 빈칸은 빈칸 그대로
  const fixAmt = (x) => { if (x && typeof x === "object") for (const f of ["v", "A", "B"]) if (x[f] !== undefined) x[f] = n(x[f]); };
  for (const f of ["salary", "gross", "base", "goal"]) if (c[f] !== undefined) c[f] = n(c[f]);
  if (Array.isArray(c.items)) c.items.forEach(fixAmt);
  if (c.sub && typeof c.sub === "object") for (const f of ["start", "goal"]) if (c.sub[f] !== undefined) c.sub[f] = n(c.sub[f]);
  if (c.months && typeof c.months === "object") for (const m of Object.values(c.months)) {
    if (!m || typeof m !== "object") continue;
    if (m.sal !== undefined) m.sal = str(m.sal);
    if (m.actual && typeof m.actual === "object") for (const k of Object.keys(m.actual)) m.actual[k] = str(m.actual[k]);
    if (m.p && typeof m.p === "object") {
      for (const f of ["salary", "gross", "goal"]) if (m.p[f] !== undefined) m.p[f] = n(m.p[f]);
      if (m.p.items && typeof m.p.items === "object") Object.values(m.p.items).forEach(fixAmt);
    }
  }
  c.unit = "won";
  return c;
}

// 저장된 값을 읽되, 모양이 이상해도 앱이 멈추지 않게 기본값과 합쳐요
function cleanSpend(s) {
  const d = defaultSpend();
  if (!s || typeof s !== "object") return d;
  s = toWon(s);                                    // 예전 만원 데이터면 여기서 한 번 원으로 바뀌어요
  const out = { ...d, ...s, unit: "won" };
  out.ratios = { ...d.ratios, ...(s.ratios || {}) };
  out.sub = { ...d.sub, ...(s.sub || {}) };
  out.months = s.months && typeof s.months === "object" ? s.months : {};
  // 항목: 기본 목록 순서를 따르고, 저장된 금액이 있으면 그 금액을 써요.
  //   예전 A·B 금액(m.A, m.B)은 지우지 않고 같이 넣어 둬요(혹시 필요할 때 되찾을 수 있게).
  const saved = Array.isArray(s.items) ? s.items : [];
  out.items = d.items.map((it) => {
    const m = saved.find((x) => x && x.id === it.id);
    if (!m) return it;
    const keep = {};
    if (m.A !== undefined) keep.A = m.A;
    if (m.B !== undefined) keep.B = m.B;
    return { ...it, ...keep, v: migrateV(it.id, m, s.plan) };
  });
  // 달마다 따로 정한 계획(p)도 모양을 정리해요. 이상한 값이면 그 달만 p를 빼요(점검 기록은 그대로).
  for (const k of Object.keys(out.months)) {
    const m = out.months[k];
    if (!m || typeof m !== "object") { delete out.months[k]; continue; }
    if (m.p) { const c = cleanPlan(m.p); if (c) m.p = c; else delete m.p; }
    if (m.log !== undefined) { const l = cleanLog(m.log); if (l.length) m.log = l; else delete m.log; }
  }
  return out;
}
// 달별 계획 하나 정리: 금액은 숫자로, 빠진 항목은 0으로 채워요
function cleanPlan(p) {
  if (!p || typeof p !== "object") return null;
  const items = {};
  for (const it of defaultItems()) items[it.id] = { v: migrateV(it.id, p.items && p.items[it.id], p.plan) };
  return { salary: num(p.salary), gross: num(p.gross), goal: num(p.goal), items };
}
// 지출 내역 정리: 날짜·금액이 이상한 줄은 빼고, 나머지는 모양을 맞춰요
function cleanLog(log) {
  if (!Array.isArray(log)) return [];
  return log.filter((e) => e && typeof e.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.d) && num(e.w) > 0)
    .map((e) => ({ id: String(e.id || newLogId()), d: e.d, w: num(e.w), item: String(e.item || "etc"), memo: String(e.memo || "").slice(0, 60) }));
}
const newLogId = () => "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let S = defaultSpend();
try { S = cleanSpend(JSON.parse(localStorage.getItem(SPEND_KEY))); } catch {}

function saveSpend() {
  // 아무것도 안 적힌 달은 지워서 기록 목록이 지저분해지지 않게 해요
  for (const k of Object.keys(S.months)) {
    const m = S.months[k];
    const empty = !m.p && !(m.log && m.log.length) && isBlank(m.sal) && !m.memo && !Object.values(m.actual || {}).some((v) => !isBlank(v)) && !Object.values(m.chk || {}).some(Boolean);
    if (empty && k !== curMonth) delete S.months[k];
  }
  try { localStorage.setItem(SPEND_KEY, JSON.stringify(S)); }
  catch { toast("소비 계획을 폰에 저장하지 못했어요."); }
}

// 백업 파일용 (app.js의 백업 저장/불러오기가 이 두 함수를 불러요)
function spendBackup() { return S; }
function spendRestore(obj) { S = cleanSpend(obj); saveSpend(); renderSpend(); }

// ---------------------------------------------------------------------
// 2. 계산
// ---------------------------------------------------------------------
let curMonth = thisMonth();                                         // 지금 보고 있는 달 (맨 위 ‹ › 로 바꿔요)
const monthOf = (k) => S.months[k] || { sal: "", actual: {}, chk: {}, memo: "" };
function monthForEdit() {
  if (!S.months[curMonth]) S.months[curMonth] = { sal: "", actual: {}, chk: {}, memo: "" };
  const m = S.months[curMonth];
  if (!m.actual) m.actual = {};
  if (!m.chk) m.chk = {};
  return m;
}

// 달 글자 계산: addMonth("2026-12", 1) → "2027-01"
function addMonth(k, d) {
  const [y, m] = k.split("-").map(Number);
  const t = y * 12 + (m - 1) + d;
  return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0");
}
const monthName = (k) => { const [y, m] = k.split("-").map(Number); return `${y}년 ${m}월`; };

// --- 달별 계획 찾기 ---
// 그 달(k)에 쓸 계획이 어느 달에 저장돼 있는지: k와 같거나 앞선 달 중 p가 있는 가장 늦은 달. 없으면 null(처음 계획)
function planKeyFor(k) {
  return Object.keys(S.months).filter((x) => x <= k && S.months[x].p).sort().pop() || null;
}
// 처음 계획: 달별 기능이 생기기 전에 쓰던 값(S.salary, S.items)을 달별 계획 모양으로 보여줘요
function basePlan() {
  const items = {};
  for (const i of S.items) items[i.id] = { v: i.v };
  return { salary: S.salary, gross: num(S.gross), goal: num(S.goal), items };
}
// 그 달에 쓸 계획 (읽기용)
function planFor(k) { const pk = planKeyFor(k); return pk ? S.months[pk].p : basePlan(); }
// 지금 달의 계획을 고치기 직전에 불러요: 이 달에 따로 정한 계획이 없으면, 이어 쓰던 계획을 복사해서 만들어요
function planForEdit() {
  const m = monthForEdit();
  if (!m.p) m.p = cleanPlan(JSON.parse(JSON.stringify(planFor(curMonth))));
  return m.p;
}
// 계획 pl에서 항목 i의 금액
const amt = (i, pl) => num(((pl.items || {})[i.id] || {}).v);
const activeIn = () => S.items;   // 화면에 보일 항목 (지금은 전부)

function spCalc() {
  const pl = planFor(curMonth);
  const sal = num(pl.salary);
  const its = activeIn(pl);
  const sum = its.reduce((a, i) => a + amt(i, pl), 0);
  const left = sal - sum;                                         // 남는 돈 = 월급 − 항목 합계
  const raise = Math.max(0, Math.min(left, sal - num(S.base)));   // 인상분: 기준 월급보다 늘어난 남는 돈
  // 저축 = 저축 항목(청약·고금리) + 남는 돈(남으면 전부 모은다고 봐요)
  const save = its.filter((i) => i.save).reduce((a, i) => a + amt(i, pl), 0) + Math.max(0, left);
  return { pl, sal, its, sum, left, raise, save };
}

// --- 지출 내역 계산 ---
const ETC = { id: "etc", name: "기타", v: 0 };                       // 계획 항목에 없는 지출
const itemName = (id) => (S.items.find((i) => i.id === id) || ETC).name;
const logOf = (k) => (S.months[k] && Array.isArray(S.months[k].log)) ? S.months[k].log : [];
// 그 달(k) 항목(id)의 지출 내역 합계 (원)
const logSum = (k, id) => logOf(k).filter((e) => e.item === id).reduce((a, e) => a + num(e.w), 0);
// 그 달 항목의 "실제" 금액 (원). 점검표에 직접 적은 값이 먼저, 비어 있으면 지출 내역 합계, 둘 다 없으면 ""
function actualRaw(k, id) {
  const raw = ((S.months[k] || {}).actual || {})[id];
  if (!isBlank(raw)) return raw;
  const w = logSum(k, id);
  return w || "";
}
// 점검표·기록표에 보일 항목: 계획 항목 전부 + (그 달에 기타 지출이 있으면) 기타
const checkItems = (k) => logSum(k, "etc") ? [...activeIn(), ETC] : activeIn();

// 청약 잔액(추정) = 시작 잔액 + 시작 달부터 점검표에 적은(또는 지출 내역에 적은) '청약통장' 실제 납입액
function subBalance() {
  return num(S.sub.start) + Object.keys(S.months)
    .filter((m) => m >= (S.sub.from || "0000-00"))
    .reduce((a, m) => a + num(actualRaw(m, "sub")), 0);
}

// --- 금액 칸 수식 계산 ---
// 금액 칸에 "3500+1200*2" 같은 수식을 적으면, 칸을 벗어날 때(완료·다른 칸 누르기) 계산한 숫자로 바꿔요.
//   쓸 수 있는 것: 숫자, + - * /, 괄호, x·×(곱하기), ÷(나누기), 쉼표·"원"(무시), 만·천(예: 350만 → 3500000, 3만5천 → 35000)
//   eval(글자를 코드로 실행)은 위험해서 쓰지 않고, 아래에서 글자를 한 칸씩 직접 읽어요.
//   읽을 수 없는 수식이면 null → 칸은 원래 값으로 돌아가요.
function calcExpr(str) {
  const t = String(str ?? "").replace(/[,\s원]/g, "").replace(/[xX×]/g, "*").replace(/÷/g, "/");
  if (!t) return null;
  let i = 0;
  // 숫자 하나 (+ 만·천 붙이기)
  function number() {
    const j = i;
    while (i < t.length && /[\d.]/.test(t[i])) i++;
    if (i === j) throw 0;
    let v = parseFloat(t.slice(j, i));
    if (!isFinite(v)) throw 0;
    if (t[i] === "만") { v *= 10000; i++; if (/\d/.test(t[i] || "")) v += number(); }   // 3만5천 = 30000 + 5000
    else if (t[i] === "천") { v *= 1000; i++; if (/\d/.test(t[i] || "")) v += number(); }
    return v;
  }
  // 숫자, 괄호, 앞에 붙은 부호
  function factor() {
    if (t[i] === "-") { i++; return -factor(); }
    if (t[i] === "+") { i++; return factor(); }
    if (t[i] === "(") { i++; const v = expr(); if (t[i] !== ")") throw 0; i++; return v; }
    return number();
  }
  // 곱하기·나누기를 먼저 (수학 규칙 그대로)
  function term() {
    let v = factor();
    while (t[i] === "*" || t[i] === "/") { const op = t[i++]; const r = factor(); v = op === "*" ? v * r : v / r; }
    return v;
  }
  // 그다음 더하기·빼기
  function expr() {
    let v = term();
    while (t[i] === "+" || t[i] === "-") { const op = t[i++]; const r = term(); v = op === "+" ? v + r : v - r; }
    return v;
  }
  try { const v = expr(); return i === t.length && isFinite(v) ? Math.round(v) : null; } catch { return null; }
}
// 그냥 숫자(또는 빈칸)인지: 수식을 적는 중에는 저장하지 않고 칸을 벗어날 때 계산해서 저장해요
const isPlainNum = (v) => /^\s*-?\d+(\.\d+)?\s*$/.test(String(v ?? "")) || String(v ?? "").trim() === "";

const CHECKS = [
  ["subpaid", "청약통장 납입"],
  ["hipaid", "고금리 상품 납입"],
  ["invest", "인상분 채권·금·주식 매입"],
  ["card", "카드·통장 명세 확인"],
  ["next", "다음 달 계획 조정 확인"],
];
// 띠 그래프 색 (밝은 화면·어두운 화면 둘 다 잘 보이는 색)
const SP_COL = ["#2f5d8a", "#4a7bb0", "#7a9cc4", "#8a94a6", "#b07a2a", "#cf9e55", "#1e6b47", "#3d9a6c", "#b4473a", "#d6786a", "#6b7489", "#9aa3b6"];

// 금액 입력 칸 하나 (원). 수식을 적을 수 있게 글자 칸이고, class "calc"가 붙어 있어요.
//   (숫자 칸 type="number"는 + * 같은 글자를 받지 않아서 글자 칸으로 했어요)
function wonIn(attr, val, label, ph = "") {
  return `<input class="num calc" type="text" autocomplete="off" enterkeyhint="done" ${attr} value="${isBlank(val) || val === 0 ? "" : esc(val)}" placeholder="${esc(ph)}" aria-label="${esc(label)}">`;
}

// ---------------------------------------------------------------------
// 3. 화면 만들기 (입력 칸이 있는 뼈대). 보는 달을 바꿀 때 다시 만들어요.
// ---------------------------------------------------------------------
function renderSpend() {
  const box = $("spendView");
  const m = monthOf(curMonth);
  const pl = planFor(curMonth);
  const its = activeIn(pl);
  const now = thisMonth();
  const tag = curMonth === now ? "이번 달" : curMonth === addMonth(now, -1) ? "지난달" : curMonth === addMonth(now, 1) ? "다음 달" : "";
  // 금액 칸: 수식을 적을 수 있게 글자 칸(type="text")이에요. 칸을 벗어나면 calcExpr로 계산돼요.
  const numIn = (attr, val, label) => wonIn(attr, val, label);
  // 비율(%) 칸: 수식 없이 숫자 칸
  const pctIn = (attr, val, label) =>
    `<input class="num" type="number" inputmode="decimal" step="5" ${attr} value="${isBlank(val) ? "" : esc(val)}" aria-label="${esc(label)}">`;

  box.innerHTML = `
  <section class="sp-monthbar" aria-label="달 고르기">
    <button type="button" class="iconbtn" data-mstep="-1" aria-label="이전 달">‹</button>
    <div class="sp-mlabel"><b>${monthName(curMonth)}</b>${tag ? `<small>${tag}</small>` : ""}</div>
    <button type="button" class="iconbtn" data-mstep="1" aria-label="다음 달">›</button>
    ${curMonth === now ? "" : '<button type="button" class="todaybtn" data-mnow="1">이번 달로</button>'}
  </section>

  <section class="sp-card" aria-labelledby="spLogTitle">
    <h2 id="spLogTitle">${monthName(curMonth).split(" ")[1]} 지출 내역 <small>쓸 때마다 바로 적어요</small></h2>
    <div class="sp-lsum">
      <div><span>이 달 쓴 돈 (내역 합계)</span><b class="num" id="sp-lt"></b></div>
      <div><span>쓰는 항목 계획에서 남은 돈</span><b class="num" id="sp-lleft"></b></div>
    </div>
    <div class="sp-goal" id="sp-goal"></div>
    <div class="sp-quick" id="sp-quick"></div>
    <div class="form sp-lform">
      <label>날짜<input type="date" id="sp-ld" min="${curMonth}-01" max="${monthEnd(curMonth)}" value="${esc(logDate())}"></label>
      <label>금액 (원)<input type="text" class="calc" autocomplete="off" enterkeyhint="done" id="sp-lw" placeholder="예: 8500 또는 4500*2" aria-label="쓴 금액 원"></label>
      <label>항목<select id="sp-li">${[...S.items, ETC].map((i) => `<option value="${i.id}"${i.id === logItem ? " selected" : ""}>${esc(i.name)}</option>`).join("")}</select></label>
      <label>메모<input type="text" id="sp-lm" maxlength="40" placeholder="예: 점심 김밥" autocomplete="off"></label>
    </div>
    <div class="row"><button type="button" class="btn primary" id="sp-ladd">+ 적기</button><button type="button" class="btn" id="sp-lcancel" hidden>고치기 취소</button></div>
    <h3>항목별 계획 대비</h3>
    <div class="sp-bars" id="sp-lbars"></div>
    <h3>내역</h3>
    <div class="sp-llist" id="sp-llist"></div>
  </section>

  <section class="sp-card sp-stats" aria-label="요약">
    <div><b id="sp-rate">–</b><span>저축률</span></div>
    <div><b id="sp-subbal">–</b><span>청약 잔액(추정)</span></div>
    <div><b id="sp-subleft">–</b><span>청약 목표까지</span></div>
  </section>

  <section class="sp-card" aria-labelledby="spCalcTitle">
    <h2 id="spCalcTitle">${monthName(curMonth).split(" ")[1]} 월급 계산판 <small>단위 원</small></h2>
    <div class="sp-src" id="sp-src"><span id="sp-srctxt"></span><button type="button" class="addmini" id="sp-unown" hidden>따로 정한 것 지우기</button></div>
    <button type="button" class="sp-salshow" data-spset="1" aria-label="월급 바꾸기 (소비 설정 열기)">
      <span><small>이 달 월급 (세후)</small><b class="num" id="sp-salv"></b></span>
      <span class="sp-gross"><small>세전 (참고용)</small><b class="num" id="sp-grossv"></b></span>
      <span class="sp-salgo">⚙ 소비 설정에서 바꿔요</span>
    </button>
    <p class="hint" id="sp-tax" hidden></p>
    <p class="hint">금액 칸에 <b>3500+1200*2</b> 처럼 수식을 적으면, 칸을 벗어날 때 계산해서 넣어 줘요. <b>350만</b>, <b>3만5천</b>도 돼요.</p>
    <table class="sp-table">
      <thead><tr><th>항목</th><th class="n">계획</th><th class="n">비율</th></tr></thead>
      <tbody>${its.map((i) => `<tr><td>${esc(i.name)}${i.inv ? '<span class="chip-s ok">투자</span>' : i.save ? '<span class="chip-s ok">저축</span>' : ""}${i.car ? '<span class="chip-s low">차</span>' : ""}</td>
        <td class="n">${numIn(`data-item="${i.id}"`, amt(i, pl), i.name + " 계획")}</td><td class="n" id="sp-pct-${i.id}"></td></tr>`).join("")}</tbody>
      <tfoot><tr><td>항목 합계</td><td class="n" id="sp-sum"></td><td class="n" id="sp-sumpct"></td></tr></tfoot>
    </table>

    <div class="sp-result" id="sp-result">
      <span class="label">남는 돈 (월급 − 항목 합계)</span>
      <span class="sp-left num" id="sp-left">0</span>
      <p class="err" id="sp-warn" hidden>계획 항목이 월급보다 많아요. 항목 금액을 줄여 보세요.</p>
      <div class="sp-strip" id="sp-strip" aria-hidden="true"></div>
      <div class="sp-key" id="sp-key"></div>
    </div>
    <div class="sp-minis">
      <div><span>저축 (저축 항목 + 남는 돈)</span><b class="num" id="sp-save"></b></div>
      <div><span>기준 월급 대비 인상분</span><b class="num" id="sp-raise"></b></div>
      <div><span>쓰는 돈</span><b class="num" id="sp-spend"></b></div>
    </div>
    <p class="hint" id="sp-goalplan" hidden></p>

    <h3>인상분 배분 <small>합계 <span id="sp-ratiosum"></span>%</small></h3>
    <p class="sp-inline">기준 월급 <b class="num">${won(num(S.base))}</b>보다 늘어난 남는 돈을 나눠요 <button type="button" class="addmini" data-spset="1">⚙ 기준 월급 바꾸기</button></p>
    <div class="sp-alloc">${[["bond", "채권"], ["gold", "금"], ["stock", "주식"]].map(([k, n]) =>
      `<label>${n} 비율(%)${pctIn(`data-ratio="${k}"`, num(S.ratios[k]) || "", n + " 비율")}<span>매달 <b class="num" id="sp-al-${k}"></b>원</span></label>`).join("")}</div>
    <p class="hint">여기서 나온 금액을 위 표의 채권·금·주식 칸에 넣으면, 매달 점검에서 실제로 산 금액과 비교할 수 있어요.</p>
  </section>

  <section class="sp-card" aria-labelledby="spMonthTitle">
    <h2 id="spMonthTitle">${monthName(curMonth).split(" ")[1]} 점검 <small>월말에 실제 쓴 돈을 넣고 계획과 비교</small></h2>
    <p class="hint">"실제" 칸을 비워 두면 위 지출 내역 합계(흐린 숫자)로 계산해요. 월세·보험처럼 한 번에 나가는 돈은 직접 적어도 돼요.</p>
    <!-- 월급은 ⚙ 소비 설정에서만 바꿔요 (KY 요청). 여기서는 보여주기만 해요. -->
    <button type="button" class="sp-salshow sp-actshow" data-spset="1" aria-label="실제 받은 월급 바꾸기 (소비 설정 열기)">
      <span><small>실제 받은 월급</small><b class="num">${isBlank(m.sal) ? "아직 안 적음" : won(num(m.sal))}</b></span>
      <span class="sp-salgo">⚙ 소비 설정에서 바꿔요</span>
    </button>
    <table class="sp-table">
      <thead><tr><th>항목</th><th class="n">계획</th><th class="n">실제</th><th class="n">차이</th></tr></thead>
      <tbody>${checkItems(curMonth).map((i) => `<tr><td>${esc(i.name)}</td><td class="n num">${wn(amt(i, pl))}</td>
        <td class="n">${i.id === "etc" ? `<span class="num">${wn(logSum(curMonth, "etc"))}</span>` : numIn(`data-act="${i.id}"`, (m.actual || {})[i.id], i.name + " 실제").replace("<input", `<input placeholder="${logSum(curMonth, i.id) ? wn(logSum(curMonth, i.id)) : ""}"`)}</td><td class="n num" id="sp-diff-${i.id}"></td></tr>`).join("")}</tbody>
      <tfoot><tr><td>합계</td><td class="n num" id="sp-mplan"></td><td class="n num" id="sp-mact"></td><td class="n num" id="sp-mdiff"></td></tr></tfoot>
    </table>
    <div class="sp-checks">${CHECKS.map(([k, n]) =>
      `<label class="${(m.chk || {})[k] ? "on" : ""}"><input type="checkbox" data-chk="${k}" ${(m.chk || {})[k] ? "checked" : ""}>${n}</label>`).join("")}</div>
    <div class="form"><label class="full">메모 (초과 이유, 다음 달 조정 등)<textarea id="sp-mmemo" rows="2">${esc(m.memo || "")}</textarea></label></div>
  </section>

  <section class="sp-card" aria-labelledby="spHistTitle">
    <h2 id="spHistTitle">지난 점검 기록 <small>달을 누르면 그 달로 넘어가요</small></h2>
    <div class="sp-scroll"><table class="sp-table sp-hist">
      <thead><tr><th>달</th><th class="n">월급</th><th class="n">지출</th><th class="n">계획 대비</th><th class="n">청약</th><th class="n">체크</th></tr></thead>
      <tbody id="sp-hist"></tbody>
    </table></div>
  </section>

  <section class="sp-card" aria-labelledby="spSubTitle">
    <h2 id="spSubTitle">내 메모</h2>
    <p class="hint">청약통장 시작 잔액·목표는 <button type="button" class="addmini" data-spset="1">⚙ 소비 설정</button>에서 정해요.</p>
    <div class="form">
      <label class="full">내 메모 (목표, 가정, 내 규칙 등)<textarea id="sp-memo" rows="4" placeholder="예: 합격 후 첫 월급부터 적용">${esc(S.memo || "")}</textarea></label>
    </div>
    <p class="hint">여기 적은 숫자와 메모는 모두 이 폰 안에만 저장돼요. ⚙ 소비 설정 → 백업 파일에는 식단 기록과 함께 이 금액도 들어가니, 백업 파일은 다른 사람에게 보내거나 인터넷에 올리지 마세요.</p>
  </section>`;
  updateSpend();
  renderLog();
}

// ---------------------------------------------------------------------
// 3-2. 소비 설정 창 (소비 탭의 ⚙). app.js의 renderSheet가 이 글자를 아래에서 올라오는 창에 넣어요.
//      식단·운동의 "내 기준"과 저장 칸이 완전히 따로예요(이건 kkini-note.spend.v1 안에만 저장).
//      고칠 때마다 바로 저장돼요. 저장 버튼은 없어요(소비 탭과 같은 방식).
// ---------------------------------------------------------------------
function spendSettingsView() {
  const pl = planFor(curMonth);
  return `<p class="hint">여기 적은 금액은 소비 탭에서만 쓰고, 이 폰 안에만 저장돼요. 식단·운동의 ⚙ 내 기준과는 따로예요.</p>
    <form class="form" id="spendSetForm" onsubmit="return false">
      <p class="hint full" style="grid-column:1/-1"><b>${monthName(curMonth)}</b> 기준이에요. 고치면 이 달부터 바뀌고, 다음 달들도 따로 안 정하면 이어 써요.</p>
      <label>월급 (세후, 원)${wonIn('id="ss-salary"', pl.salary, "월급 세후 원", "예: 2500000")}</label>
      <label>세전 (참고용, 원)${wonIn('id="ss-gross"', pl.gross, "월급 세전 원")}</label>
      <label class="full">이 달 실제 받은 월급 (원, 월말 점검용)${wonIn('id="ss-actsal"', monthOf(curMonth).sal, "이 달 실제 받은 월급 원", "통장에 들어온 금액")}</label>
      <label class="full">한 달 목표 소비 (원, 비우면 안 씀)${wonIn('id="ss-goal"', pl.goal, "한 달 목표 소비 원", "저축·투자 빼고 쓰는 돈 상한")}</label>
      <p class="hint full" style="grid-column:1/-1">목표 소비 = 저축·투자 항목을 뺀 "쓰는 돈"의 한 달 상한이에요. 지출 내역 칸에 얼마나 썼는지 막대로 보여요.</p>
      <label class="full">기준 월급 (원) — 이보다 늘어난 남는 돈을 채권·금·주식에 나눠요${wonIn('id="ss-base"', S.base, "기준 월급 원")}</label>
      <label>청약 시작 잔액 (원)${wonIn('id="ss-substart"', S.sub.start, "청약 시작 잔액 원")}</label>
      <label>그 잔액 기준 달<input type="month" id="ss-subfrom" value="${esc(S.sub.from || "")}"></label>
      <label class="full">청약 목표 잔액 (원, 비우면 안 씀)${wonIn('id="ss-subgoal"', S.sub.goal, "청약 목표 잔액 원")}</label>
      <p class="hint full" style="grid-column:1/-1">금액 칸에 <b>3500+1200*2</b>, <b>350만</b> 같은 수식을 적으면 칸을 벗어날 때 계산돼요.</p>
    </form>
    <button class="btn primary" data-act="close">다 됐어요</button>
    <div class="panel">
      <h4>백업</h4>
      <p class="hint">백업 파일 하나에 식단·운동·소비가 함께 들어가요. <b>소비 금액과 메모도 들어가니</b> 다른 사람에게 보내거나 인터넷·공개 저장소에 올리지 마세요.</p>
      ${isInstallable
        ? `<div class="row"><button class="btn" data-act="export">백업 파일 저장</button><button class="btn" data-act="import">백업 불러오기</button></div>`
        : `<p class="hint">백업은 홈 화면에 설치한 앱에서 쓸 수 있어요.</p>`}
      ${sh.error ? `<p class="err">${esc(sh.error)}</p>` : ""}
    </div>`;
}
// 소비 설정 창 입력 → 바로 저장하고 뒤의 소비 화면도 새로 그려요
$("sheet").addEventListener("input", (ev) => {
  const t = ev.target;
  if (!t.closest("#spendSetForm")) return;
  if (t.classList.contains("calc") && !isPlainNum(t.value)) return;   // 수식 적는 중
  const v = num(t.value);
  if (t.id === "ss-salary") planForEdit().salary = v;
  else if (t.id === "ss-gross") planForEdit().gross = v;     // 세전은 보여주기만 하고 계산엔 안 써요
  else if (t.id === "ss-goal") planForEdit().goal = v;
  else if (t.id === "ss-actsal") monthForEdit().sal = t.value.trim();   // 점검표용 (예전처럼 글자로 저장, 빈칸이면 "아직 안 적음")
  else if (t.id === "ss-base") S.base = v;
  else if (t.id === "ss-substart") S.sub.start = v;
  else if (t.id === "ss-subgoal") S.sub.goal = v;
  else if (t.id === "ss-subfrom") S.sub.from = t.value;
  else return;
  saveSpend(); renderSpend();
});

// --- 금액 칸 수식 처리 (소비 화면 + 소비 설정 창 공통) ---
// 칸에 들어갈 때 원래 값을 기억해 두고, 칸을 벗어날 때(change) 수식을 계산해서 숫자로 바꿔요.
// 계산이 되면 input 이벤트를 다시 보내서 위의 저장 코드가 그대로 저장하게 해요.
document.addEventListener("focusin", (ev) => {
  const t = ev.target;
  if (t.classList && t.classList.contains("calc")) t.dataset.prev = t.value;
});
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (!t.classList || !t.classList.contains("calc") || isPlainNum(t.value)) return;
  const v = calcExpr(t.value);
  if (v === null) {
    toast("수식을 읽지 못했어요. 원래 값으로 돌렸어요.");
    t.value = t.dataset.prev || "";
    return;
  }
  t.value = String(v);
  t.dataset.prev = t.value;
  t.dispatchEvent(new Event("input", { bubbles: true }));
}, true);

// ---------------------------------------------------------------------
// 4. 숫자만 다시 채우기 (입력 칸은 그대로 두고, 계산 결과 글자만 바꿔요)
//    입력할 때마다 화면 전체를 다시 만들면 키보드가 내려가서 이렇게 나눴어요.
// ---------------------------------------------------------------------
function setText(id, txt, cls) { const el = $(id); if (!el) return; el.textContent = txt; if (cls !== undefined) el.className = cls; }

function updateSpend() {
  if (!$("sp-sum")) return;
  const c = spCalc(), pl = c.pl;
  // (0) 이 달 계획이 어디서 왔는지 알려줘요
  const pk = planKeyFor(curMonth);
  setText("sp-srctxt", pk === curMonth ? "이 달 계획은 따로 정했어요. 다음 달들도 따로 안 정하면 이 계획을 이어 써요."
    : (pk ? `${monthName(pk)} 계획을 이어 쓰는 중이에요.` : "처음 계획을 쓰는 중이에요.") + " 여기서 고치면 이 달부터 바뀌어요.");
  $("sp-unown").hidden = pk !== curMonth;
  // (1) 계산판
  // 세전과 세후가 둘 다 있으면 빠지는 돈(세금·4대보험 등)을 알려줘요
  setText("sp-salv", c.sal ? won(c.sal) : "⚙에서 넣기");
  setText("sp-grossv", num(pl.gross) ? won(num(pl.gross)) : "–");
  const gross = num(pl.gross), tax = $("sp-tax");
  tax.hidden = !(gross > 0 && c.sal > 0 && gross >= c.sal);
  if (!tax.hidden) tax.textContent = `세금·공제로 빠지는 돈 ${won(gross - c.sal)} (세전의 ${fm((gross - c.sal) / gross * 100)}%) · 아래 계산은 세후 기준이에요.`;
  for (const i of c.its) setText("sp-pct-" + i.id, c.sal ? fm(amt(i, pl) / c.sal * 100) + "%" : "–");
  setText("sp-sum", wn(c.sum));
  setText("sp-sumpct", c.sal ? fm(c.sum / c.sal * 100) + "%" : "–");
  setText("sp-left", won(c.left));
  $("sp-result").classList.toggle("neg", c.left < 0);
  $("sp-warn").hidden = !(c.left < 0);
  // 띠 그래프: 항목마다 월급에서 차지하는 만큼 칸을 나눠요
  const tot = Math.max(c.sal, c.sum) || 1;
  const segs = c.its.map((i, k) => ({ n: i.name, v: amt(i, pl), c: SP_COL[k % SP_COL.length] }));
  if (c.left > 0) segs.push({ n: "남는 돈", v: c.left, c: "var(--accent)" });
  const shown = segs.filter((s) => s.v > 0);
  $("sp-strip").innerHTML = shown.map((s) => `<div style="flex:0 0 ${s.v / tot * 100}%;background:${s.c}">${s.v / tot > 0.1 ? Math.round(s.v / tot * 100) + "%" : ""}</div>`).join("");
  $("sp-key").innerHTML = shown.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join("");
  setText("sp-save", won(c.save));
  setText("sp-raise", won(c.sal - num(S.base)));
  setText("sp-spend", won(c.sal - c.save));
  // 목표 소비와 계획 비교: 쓰는 항목(저축·투자 아닌 것) 계획 합계가 목표 소비를 넘으면 알려줘요
  const sGoal = num(pl.goal), planSpend = c.its.filter((i) => !i.save).reduce((a, i) => a + amt(i, pl), 0);
  const gw = $("sp-goalplan");
  gw.hidden = !sGoal;
  if (sGoal) { gw.className = "hint" + (planSpend > sGoal ? " sp-bad" : ""); gw.textContent = `쓰는 항목 계획 합계 ${won(planSpend)} · 목표 소비 ${won(sGoal)}` + (planSpend > sGoal ? ` → 목표보다 ${won(planSpend - sGoal)} 많아요` : " → 목표 안이에요"); }
  const R = S.ratios, rs = num(R.bond) + num(R.gold) + num(R.stock);
  setText("sp-ratiosum", fm(rs), rs === 100 || rs === 0 ? "" : "sp-bad");
  for (const k of ["bond", "gold", "stock"]) setText("sp-al-" + k, rs ? wn(c.raise * num(R[k]) / rs) : "0");

  // (2) 맨 위 요약
  setText("sp-rate", c.sal ? fm(c.save / c.sal * 100) + "%" : "–");
  const bal = subBalance(), goal = num(S.sub.goal);
  const perMonth = num(amt(S.items.find((i) => i.id === "sub"), pl));
  setText("sp-subbal", won(bal));
  setText("sp-subleft", !goal ? "–" : bal >= goal ? "달성" : perMonth > 0 ? Math.ceil((goal - bal) / perMonth) + "개월" : "–");

  // (3) 매달 점검: 실제를 적은 항목만 계획과 비교해요
  let P = 0, A = 0, PF = 0, has = false;
  for (const i of checkItems(curMonth)) {
    const p = amt(i, pl), raw = actualRaw(curMonth, i.id);
    P += p;
    if (isBlank(raw)) { setText("sp-diff-" + i.id, "–", "n num"); continue; }
    const a = num(raw), d = a - p;
    A += a; PF += p; has = true;
    const bad = i.save ? d < 0 : d > 0;   // 저축 항목은 덜 넣으면, 쓰는 항목은 더 쓰면 빨간색
    setText("sp-diff-" + i.id, (d > 0 ? "+" : "") + wn(d), "n num " + (bad ? "sp-bad" : "sp-good"));
  }
  setText("sp-mplan", wn(P));
  setText("sp-mact", has ? wn(A) : "–");
  const D = A - PF;
  setText("sp-mdiff", has ? (D > 0 ? "+" : "") + wn(D) : "–", "n num " + (has ? (D > 0 ? "sp-bad" : "sp-good") : ""));

  // (4) 지난 점검 기록
  //     그 달의 계획과 비교해요 (달마다 계획이 다를 수 있어서)
  const ks = Object.keys(S.months).sort().reverse();
  $("sp-hist").innerHTML = ks.length ? ks.map((k) => {
    const mm = S.months[k], kp = planFor(k);
    const filled = checkItems(k).filter((i) => !isBlank(actualRaw(k, i.id)));
    const AA = filled.reduce((x, i) => x + num(actualRaw(k, i.id)), 0), PP = filled.reduce((x, i) => x + amt(i, kp), 0);
    const done = CHECKS.filter(([ck]) => (mm.chk || {})[ck]).length;
    return `<tr${k === curMonth ? ' class="sp-cur"' : ""}><td><button class="addmini" data-goto="${esc(k)}">${esc(k)}</button></td>
      <td class="n num">${isBlank(mm.sal) ? "–" : wn(num(mm.sal))}</td>
      <td class="n num">${filled.length ? wn(AA) : "–"}</td>
      <td class="n num ${filled.length ? (AA > PP ? "sp-bad" : "sp-good") : ""}">${filled.length ? (AA - PP > 0 ? "+" : "") + wn(AA - PP) : "–"}</td>
      <td class="n num">${isBlank(actualRaw(k, "sub")) ? "–" : wn(num(actualRaw(k, "sub")))}</td><td class="n num">${done}/${CHECKS.length}</td></tr>`;
  }).join("") : `<tr><td colspan="6" class="hint">아직 점검 기록이 없어요. 이번 달부터 위 점검표를 채워 보세요.</td></tr>`;
}

// ---------------------------------------------------------------------
// 4-2. 지출 내역 (적기 · 자주 쓰는 지출 · 항목별 막대 · 날짜별 목록)
// ---------------------------------------------------------------------
let logItem = "food";      // 마지막으로 고른 항목 (다음에 적을 때 그대로 골라져 있게)
let logDay = "";           // 마지막으로 고른 날짜
let logEdit = null;        // 고치는 중인 내역 { k: 달, id } (없으면 새로 적기)
const WD = ["일", "월", "화", "수", "목", "금", "토"];

// 그 달의 마지막 날 글자: "2026-02" → "2026-02-28"
function monthEnd(k) { const [y, m] = k.split("-").map(Number); return `${k}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`; }
// 날짜 칸 처음 값: 이번 달이면 오늘, 아니면 마지막으로 고른 날짜(그 달이면) 또는 그 달 1일
function logDate() {
  if (logDay.slice(0, 7) === curMonth) return logDay;
  return curMonth === thisMonth() ? ymd(new Date()) : curMonth + "-01";
}

// 자주 쓰는 지출: 모든 달 내역에서 (항목·메모·금액)이 같은 것이 2번 넘게 나온 것, 많이 쓴 순 최대 6개
function quickList() {
  const map = new Map();
  for (const k of Object.keys(S.months)) for (const e of logOf(k)) {
    const key = e.item + "|" + e.memo + "|" + e.w;
    const q = map.get(key) || { item: e.item, memo: e.memo, w: e.w, n: 0, last: "" };
    q.n++; if (e.d > q.last) q.last = e.d;
    map.set(key, q);
  }
  return [...map.values()].filter((q) => q.n >= 2)
    .sort((a, b) => b.n - a.n || (b.last > a.last ? 1 : -1)).slice(0, 6);
}

function renderLog() {
  if (!$("sp-llist")) return;
  const k = curMonth, log = logOf(k), pl = planFor(k);
  // (1) 합계: 이 달 쓴 돈, 쓰는 항목(저축 아닌 항목) 계획에서 남은 돈
  const total = log.reduce((a, e) => a + num(e.w), 0);
  setText("sp-lt", won(total));
  const spendIts = activeIn().filter((i) => !i.save);
  const planW = spendIts.reduce((a, i) => a + amt(i, pl), 0);
  const usedW = spendIts.reduce((a, i) => a + num(actualRaw(k, i.id)), 0) + logSum(k, "etc");
  setText("sp-lleft", planW ? (planW - usedW < 0 ? "초과 " + won(usedW - planW) : won(planW - usedW)) : "–", "num " + (planW && usedW > planW ? "sp-bad" : ""));
  // 목표 소비 막대: 이 달 쓴 돈(쓰는 항목 실제 + 기타)이 목표 소비의 몇 %인지
  const goal = num(pl.goal);
  $("sp-goal").innerHTML = goal
    ? `<div class="sp-bar${usedW > goal ? " over" : ""}"><div class="sp-bartop"><span>목표 소비 <small class="num">${won(usedW)} / ${won(goal)}</small></span><span class="num">${usedW > goal ? `<b class="sp-bad">초과 ${won(usedW - goal)}</b>` : `남음 <b>${won(goal - usedW)}</b>`}</span></div>
       <div class="bar"><i style="width:${Math.min(100, usedW / goal * 100)}%"></i></div></div>`
    : `<p class="hint">⚙ 소비 설정에서 <b>한 달 목표 소비</b>를 정하면, 여기서 얼마나 썼는지 막대로 보여요. <button type="button" class="addmini" data-spset="1">⚙ 소비 설정</button></p>`;

  // (2) 자주 쓰는 지출 버튼
  const qs = quickList();
  $("sp-quick").innerHTML = qs.length
    ? `<span class="hint">자주 쓰는 지출 (누르면 칸이 채워져요)</span><div>${qs.map((q, n) =>
        `<button type="button" class="addmini" data-q="${n}">${esc(q.memo || itemName(q.item))} ${Math.round(q.w).toLocaleString("ko-KR")}</button>`).join("")}</div>`
    : `<span class="hint">같은 지출(항목·메모·금액)을 2번 넘게 적으면 여기에 버튼으로 떠요.</span>`;
  $("sp-quick").qs = qs;   // 버튼 누를 때 꺼내 쓰려고 붙여 둬요

  // (3) 항목별 계획 대비 막대: 계획이 있거나 쓴 돈이 있는 항목만
  const rows = checkItems(k).map((i) => ({ i, p: amt(i, pl), u: num(actualRaw(k, i.id)) }))
    .filter((r) => r.p > 0 || r.u > 0);
  $("sp-lbars").innerHTML = rows.length ? rows.map(({ i, p, u }) => {
    const over = !i.save && p > 0 && u > p;
    const right = i.save ? `넣음 ${won(u)}${p ? " / " + won(p) : ""}`
      : p ? (over ? `<b class="sp-bad">초과 ${won(u - p)}</b>` : `남음 <b>${won(p - u)}</b>`) : `계획 없음`;
    return `<div class="sp-bar${over ? " over" : ""}">
      <div class="sp-bartop"><span>${esc(i.name)} <small class="num">${won(u)}${p ? " / " + won(p) : ""}</small></span><span class="num">${right}</span></div>
      <div class="bar"><i style="width:${p ? Math.min(100, u / p * 100) : 100}%"></i></div></div>`;
  }).join("") : `<p class="hint">아래 월급 계산판에 항목 계획을 넣으면, 항목마다 남은 돈이 여기에 보여요.</p>`;

  // (4) 날짜별 목록 (최근 날짜가 위, 같은 날은 나중에 적은 게 위)
  const days = {};
  log.forEach((e, n) => { (days[e.d] = days[e.d] || []).push({ e, n }); });
  const ds = Object.keys(days).sort().reverse();
  $("sp-llist").innerHTML = ds.length ? ds.map((d) => {
    const es = days[d].sort((a, b) => b.n - a.n).map((x) => x.e);
    const [, mo, da] = d.split("-").map(Number);
    return `<div class="sp-day"><div class="sp-dayhead"><b>${mo}월 ${da}일 (${WD[new Date(d + "T00:00").getDay()]})</b><span class="num">${won(es.reduce((a, e) => a + e.w, 0))}</span></div>
      ${es.map((e) => `<div class="sp-lrow${logEdit && logEdit.id === e.id ? " editing" : ""}">
        <span class="sp-lmemo">${esc(e.memo || itemName(e.item))}<span class="chip-s ok">${esc(itemName(e.item))}</span></span>
        <span class="num">${won(e.w)}</span>
        <button type="button" class="iconbtn" data-ledit="${esc(e.id)}" aria-label="고치기">✎</button>
        <button type="button" class="iconbtn" data-ldel="${esc(e.id)}" aria-label="지우기">✕</button></div>`).join("")}</div>`;
  }).join("") : `<p class="hint">아직 이 달 지출 내역이 없어요. 위 칸에 금액을 넣고 [+ 적기]를 눌러 보세요.</p>`;
}

// [+ 적기] (고치는 중이면 [고친 것 저장])
function addLog() {
  const d = $("sp-ld").value, w = num(calcExpr($("sp-lw").value)), item = $("sp-li").value, memo = $("sp-lm").value.trim().slice(0, 40);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast("날짜를 골라 주세요."); return; }
  if (!(w > 0)) { toast("금액(원)을 넣어 주세요."); $("sp-lw").focus(); return; }
  logItem = item; logDay = d;
  const k = d.slice(0, 7);                      // 날짜가 속한 달에 저장해요
  let id = newLogId();
  if (logEdit) {                                // 고치기: 예전 줄을 지우고 같은 id로 다시 넣어요(날짜를 다른 달로 바꿔도 돼요)
    const old = S.months[logEdit.k];
    if (old && old.log) old.log = old.log.filter((e) => e.id !== logEdit.id);
    id = logEdit.id; logEdit = null;
  }
  if (!S.months[k]) S.months[k] = { sal: "", actual: {}, chk: {}, memo: "" };
  (S.months[k].log = S.months[k].log || []).push({ id, d, w, item, memo });
  saveSpend();
  if (k !== curMonth) toast(`${monthName(k)} 내역에 적었어요.`);
  renderSpend();                                // 점검표 흐린 숫자·막대까지 새로 그려요
  $("sp-lw").focus();                           // 이어서 바로 다음 것을 적을 수 있게
}
function startEdit(id) {
  const e = logOf(curMonth).find((x) => x.id === id);
  if (!e) return;
  logEdit = { k: curMonth, id };
  $("sp-ld").value = e.d; $("sp-lw").value = e.w; $("sp-li").value = e.item; $("sp-lm").value = e.memo;
  $("sp-ladd").textContent = "고친 것 저장"; $("sp-lcancel").hidden = false;
  renderLog();
  $("sp-lw").scrollIntoView({ block: "center" });
}

// ---------------------------------------------------------------------
// 5. 입력 처리 (고칠 때마다 바로 저장해요. 저장 버튼은 없어요)
// ---------------------------------------------------------------------
$("spendView").addEventListener("input", (ev) => {
  const t = ev.target, d = t.dataset;
  // 수식을 적는 중(예: "3500+")이면 아직 저장하지 않아요. 칸을 벗어날 때 계산해서 저장돼요(아래 calc 부분).
  if (t.classList.contains("calc") && !isPlainNum(t.value)) return;
  // 항목 금액은 "이 달 계획"에 저장해요 (planForEdit가 필요하면 이 달 전용 계획을 만들어요)
  if (d.item) planForEdit().items[d.item].v = num(t.value);
  else if (d.ratio) S.ratios[d.ratio] = num(t.value);
  else if (d.act) monthForEdit().actual[d.act] = t.value;
  else if (t.id === "sp-mmemo") monthForEdit().memo = t.value;
  else if (t.id === "sp-memo") S.memo = t.value;
  else return;
  saveSpend(); updateSpend();
});
$("spendView").addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.dataset.chk) {
    monthForEdit().chk[t.dataset.chk] = t.checked;
    t.parentElement.classList.toggle("on", t.checked);
    saveSpend(); updateSpend();
  }
});
$("spendView").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  if (b.dataset.spset) openSheet({ step: "spend-settings" });   // 월급·기준 월급·청약 → ⚙ 소비 설정 창
  // 달 넘기기: ‹ 이전 달, › 다음 달, "이번 달로"
  if (b.dataset.mstep) goMonth(addMonth(curMonth, Number(b.dataset.mstep)));
  if (b.dataset.mnow) goMonth(thisMonth());
  if (b.dataset.goto) goMonth(b.dataset.goto);
  // 지출 내역 버튼들
  if (b.id === "sp-ladd") addLog();
  if (b.id === "sp-lcancel") { logEdit = null; renderSpend(); }
  if (b.dataset.ledit) startEdit(b.dataset.ledit);
  if (b.dataset.ldel) {
    const m = S.months[curMonth], e = logOf(curMonth).find((x) => x.id === b.dataset.ldel);
    if (!e || !confirm(`이 지출을 지울까요?\n${e.d} · ${e.memo || itemName(e.item)} · ${won(e.w)}`)) return;
    m.log = m.log.filter((x) => x.id !== e.id);
    if (logEdit && logEdit.id === e.id) logEdit = null;
    saveSpend(); renderSpend(); toast("지웠어요.");
  }
  if (b.dataset.q !== undefined) {              // 자주 쓰는 지출: 항목·금액·메모를 채워요 (날짜는 그대로)
    const q = ($("sp-quick").qs || [])[Number(b.dataset.q)];
    if (q) { $("sp-li").value = q.item; $("sp-lw").value = q.w; $("sp-lm").value = q.memo; $("sp-ladd").focus(); }
  }
  // 이 달에 따로 정한 계획 지우기 → 다시 이전 달 계획을 이어 써요 (실제 쓴 돈·체크·메모는 그대로)
  if (b.id === "sp-unown" && S.months[curMonth] && S.months[curMonth].p) {
    if (!confirm(`${monthName(curMonth)}에 따로 정한 계획(월급·항목 금액)을 지울까요?\n실제 쓴 돈과 체크, 메모는 그대로 남아요.`)) return;
    delete S.months[curMonth].p; saveSpend(); renderSpend(); toast("이전 계획을 이어 쓰도록 바꿨어요.");
  }
});

// 금액·메모 칸에서 키보드 [완료/Enter]를 누르면 바로 적어요
$("spendView").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && (ev.target.id === "sp-lw" || ev.target.id === "sp-lm")) { ev.preventDefault(); addLog(); }
});

// 다른 달로 넘어가요. 화면 전체를 그 달 것으로 다시 만들고 맨 위로 올려요.
function goMonth(k) {
  curMonth = k;
  logEdit = null;       // 고치던 지출 내역이 있으면 그만둬요
  saveSpend();          // 방금 떠난 달이 비어 있으면 정리해요
  renderSpend();
  $("spendView").scrollIntoView({ block: "start" });
}

// ---------------------------------------------------------------------
// 탭 바꾸기 (식단 / 운동 / 소비)
//   body에 "tab-spend" 표시를 붙이면 style.css가 날짜 넘기기와 "+ 먹은 것 기록" 버튼을 숨겨요.
//   운동 탭은 "tab-exercise" 표시: 날짜 넘기기는 그대로 두고, 버튼만 "+ 운동 기록"으로 바뀌어요 (exercise.css).
// ---------------------------------------------------------------------
const TAB_VIEWS = { food: "foodView", exercise: "exView", spend: "spendView" };
function showTab(tab) {
  if (!TAB_VIEWS[tab]) tab = "food";
  for (const [t, id] of Object.entries(TAB_VIEWS)) $(id).hidden = t !== tab;
  document.body.classList.toggle("tab-spend", tab === "spend");
  document.body.classList.toggle("tab-exercise", tab === "exercise");
  // ⚙ 버튼: 소비 탭에서는 "⚙ 소비 설정"(글자까지 보여서 식단 설정과 헷갈리지 않게), 나머지 탭은 "⚙"(내 기준)
  const sb = $("settingsBtn");
  sb.textContent = tab === "spend" ? "⚙ 소비 설정" : "⚙";
  sb.classList.toggle("wide", tab === "spend");
  sb.setAttribute("aria-label", tab === "spend" ? "소비 설정" : "내 기준 설정");
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  if (tab === "spend") renderSpend();
  if (tab === "exercise") renderExercise();
  try { localStorage.setItem(TAB_KEY, tab); } catch {}
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { showTab(b.dataset.tab); window.scrollTo(0, 0); }));
let startTab = "food";
try { startTab = localStorage.getItem(TAB_KEY) || "food"; } catch {}
showTab(startTab);
