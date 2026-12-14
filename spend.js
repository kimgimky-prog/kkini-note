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

// 항목 목록. v = 계획 금액 (만원).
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
    salary: 0,            // 이번 월급 (세후, 만원)
    base: 0,              // 기준 월급: 이보다 늘어난 만큼을 "인상분"으로 봐요
    ratios: { bond: 0, gold: 0, stock: 0 },   // 인상분 배분 비율(%)
    items: defaultItems(),
    sub: { start: 0, from: thisMonth(), goal: 0 },   // 청약통장: 시작 잔액, 그 잔액 기준 달, 목표 잔액
    memo: "",             // 내 메모 (목표, 가정, 규칙 등)
    months: {},           // 달별 점검 { "2026-12": { sal, actual: {항목id: 금액}, chk: {}, memo, p } }
                          //   p (있을 때만) = 그 달에 따로 정한 계획 { salary, gross, items: {항목id: {v}} }
                          //   gross = 세전 월급(참고용). 계산은 전부 세후(salary) 기준이에요. 없으면 빈칸.
  };
}

const num = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const fm = (n) => (Math.round(n * 10) / 10).toLocaleString("ko-KR");   // 소수점 한 자리 + 쉼표
const isBlank = (v) => v === undefined || v === null || v === "";

// 저장된 값을 읽되, 모양이 이상해도 앱이 멈추지 않게 기본값과 합쳐요
function cleanSpend(s) {
  const d = defaultSpend();
  if (!s || typeof s !== "object") return d;
  const out = { ...d, ...s };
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
  }
  return out;
}
// 달별 계획 하나 정리: 금액은 숫자로, 빠진 항목은 0으로 채워요
function cleanPlan(p) {
  if (!p || typeof p !== "object") return null;
  const items = {};
  for (const it of defaultItems()) items[it.id] = { v: migrateV(it.id, p.items && p.items[it.id], p.plan) };
  return { salary: num(p.salary), gross: num(p.gross), items };
}
let S = defaultSpend();
try { S = cleanSpend(JSON.parse(localStorage.getItem(SPEND_KEY))); } catch {}

function saveSpend() {
  // 아무것도 안 적힌 달은 지워서 기록 목록이 지저분해지지 않게 해요
  for (const k of Object.keys(S.months)) {
    const m = S.months[k];
    const empty = !m.p && isBlank(m.sal) && !m.memo && !Object.values(m.actual || {}).some((v) => !isBlank(v)) && !Object.values(m.chk || {}).some(Boolean);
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
  return { salary: S.salary, gross: num(S.gross), items };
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

// 청약 잔액(추정) = 시작 잔액 + 시작 달부터 점검표에 적은 '청약통장' 실제 납입액
function subBalance() {
  return num(S.sub.start) + Object.keys(S.months)
    .filter((m) => m >= (S.sub.from || "0000-00"))
    .reduce((a, m) => a + num((S.months[m].actual || {}).sub), 0);
}

const CHECKS = [
  ["subpaid", "청약통장 납입"],
  ["hipaid", "고금리 상품 납입"],
  ["invest", "인상분 채권·금·주식 매입"],
  ["card", "카드·통장 명세 확인"],
  ["next", "다음 달 계획 조정 확인"],
];
// 띠 그래프 색 (밝은 화면·어두운 화면 둘 다 잘 보이는 색)
const SP_COL = ["#2f5d8a", "#4a7bb0", "#7a9cc4", "#8a94a6", "#b07a2a", "#cf9e55", "#1e6b47", "#3d9a6c", "#b4473a", "#d6786a", "#6b7489", "#9aa3b6"];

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
  const numIn = (attr, val, label, step = "1") =>
    `<input class="num" type="number" inputmode="decimal" step="${step}" ${attr} value="${isBlank(val) ? "" : esc(val)}" aria-label="${esc(label)}">`;

  box.innerHTML = `
  <section class="sp-monthbar" aria-label="달 고르기">
    <button type="button" class="iconbtn" data-mstep="-1" aria-label="이전 달">‹</button>
    <div class="sp-mlabel"><b>${monthName(curMonth)}</b>${tag ? `<small>${tag}</small>` : ""}</div>
    <button type="button" class="iconbtn" data-mstep="1" aria-label="다음 달">›</button>
    ${curMonth === now ? "" : '<button type="button" class="todaybtn" data-mnow="1">이번 달로</button>'}
  </section>

  <section class="sp-card sp-stats" aria-label="요약">
    <div><b id="sp-rate">–</b><span>저축률</span></div>
    <div><b id="sp-subbal">–</b><span>청약 잔액(추정)</span></div>
    <div><b id="sp-subleft">–</b><span>청약 목표까지</span></div>
  </section>

  <section class="sp-card" aria-labelledby="spCalcTitle">
    <h2 id="spCalcTitle">${monthName(curMonth).split(" ")[1]} 월급 계산판 <small>단위 만원</small></h2>
    <div class="sp-src" id="sp-src"><span id="sp-srctxt"></span><button type="button" class="addmini" id="sp-unown" hidden>따로 정한 것 지우기</button></div>
    <div class="sp-salrow">
      <label class="sp-salary">이 달 월급 (세후)${numIn('id="sp-salary"', pl.salary || "", "이 달 월급 세후")}</label>
      <label class="sp-salary sp-gross"><span>세전 <small>(참고용)</small></span>${numIn('id="sp-gross"', pl.gross || "", "이 달 월급 세전")}</label>
    </div>
    <p class="hint" id="sp-tax" hidden></p>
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

    <h3>인상분 배분 <small>합계 <span id="sp-ratiosum"></span>%</small></h3>
    <label class="sp-inline">기준 월급 ${numIn('id="sp-base"', S.base || "", "기준 월급")} 만원보다 늘어난 남는 돈을 나눠요</label>
    <div class="sp-alloc">${[["bond", "채권"], ["gold", "금"], ["stock", "주식"]].map(([k, n]) =>
      `<label>${n} 비율(%)${numIn(`data-ratio="${k}"`, num(S.ratios[k]) || "", n + " 비율", "5")}<span>매달 <b class="num" id="sp-al-${k}"></b>만원</span></label>`).join("")}</div>
    <p class="hint">여기서 나온 금액을 위 표의 채권·금·주식 칸에 넣으면, 매달 점검에서 실제로 산 금액과 비교할 수 있어요.</p>
  </section>

  <section class="sp-card" aria-labelledby="spMonthTitle">
    <h2 id="spMonthTitle">${monthName(curMonth).split(" ")[1]} 점검 <small>월말에 실제 쓴 돈을 넣고 계획과 비교</small></h2>
    <div class="form">
      <label class="full">실제 받은 월급${numIn('id="sp-actsal"', m.sal, "실제 받은 월급", "0.1")}</label>
    </div>
    <table class="sp-table">
      <thead><tr><th>항목</th><th class="n">계획</th><th class="n">실제</th><th class="n">차이</th></tr></thead>
      <tbody>${its.map((i) => `<tr><td>${esc(i.name)}</td><td class="n num">${fm(amt(i, pl))}</td>
        <td class="n">${numIn(`data-act="${i.id}"`, (m.actual || {})[i.id], i.name + " 실제", "0.1")}</td><td class="n num" id="sp-diff-${i.id}"></td></tr>`).join("")}</tbody>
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
    <h2 id="spSubTitle">청약통장과 내 메모</h2>
    <div class="form">
      <label>시작 잔액 (만원)${numIn('data-sub="start"', S.sub.start || "", "청약 시작 잔액")}</label>
      <label>그 잔액 기준 달<input type="month" data-sub="from" value="${esc(S.sub.from || "")}"></label>
      <label class="full">목표 잔액 (만원, 0이면 안 씀)${numIn('data-sub="goal"', S.sub.goal || "", "청약 목표 잔액")}</label>
      <label class="full">내 메모 (목표, 가정, 내 규칙 등)<textarea id="sp-memo" rows="4" placeholder="예: 합격 후 첫 월급부터 적용">${esc(S.memo || "")}</textarea></label>
    </div>
    <p class="hint">여기 적은 숫자와 메모는 모두 이 폰 안에만 저장돼요. ⚙ → 백업 파일에는 식단 기록과 함께 이 금액도 들어가니, 백업 파일은 다른 사람에게 보내거나 인터넷에 올리지 마세요.</p>
  </section>`;
  updateSpend();
}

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
  const gross = num(pl.gross), tax = $("sp-tax");
  tax.hidden = !(gross > 0 && c.sal > 0 && gross >= c.sal);
  if (!tax.hidden) tax.textContent = `세금·공제로 빠지는 돈 ${fm(gross - c.sal)}만원 (세전의 ${fm((gross - c.sal) / gross * 100)}%) · 아래 계산은 세후 기준이에요.`;
  for (const i of c.its) setText("sp-pct-" + i.id, c.sal ? fm(amt(i, pl) / c.sal * 100) + "%" : "–");
  setText("sp-sum", fm(c.sum));
  setText("sp-sumpct", c.sal ? fm(c.sum / c.sal * 100) + "%" : "–");
  setText("sp-left", fm(c.left) + "만원");
  $("sp-result").classList.toggle("neg", c.left < 0);
  $("sp-warn").hidden = !(c.left < 0);
  // 띠 그래프: 항목마다 월급에서 차지하는 만큼 칸을 나눠요
  const tot = Math.max(c.sal, c.sum) || 1;
  const segs = c.its.map((i, k) => ({ n: i.name, v: amt(i, pl), c: SP_COL[k % SP_COL.length] }));
  if (c.left > 0) segs.push({ n: "남는 돈", v: c.left, c: "var(--accent)" });
  const shown = segs.filter((s) => s.v > 0);
  $("sp-strip").innerHTML = shown.map((s) => `<div style="flex:0 0 ${s.v / tot * 100}%;background:${s.c}">${s.v / tot > 0.08 ? fm(s.v) : ""}</div>`).join("");
  $("sp-key").innerHTML = shown.map((s) => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join("");
  setText("sp-save", fm(c.save) + "만");
  setText("sp-raise", fm(c.sal - num(S.base)) + "만");
  setText("sp-spend", fm(c.sal - c.save) + "만");
  const R = S.ratios, rs = num(R.bond) + num(R.gold) + num(R.stock);
  setText("sp-ratiosum", fm(rs), rs === 100 || rs === 0 ? "" : "sp-bad");
  for (const k of ["bond", "gold", "stock"]) setText("sp-al-" + k, rs ? fm(c.raise * num(R[k]) / rs) : "0");

  // (2) 맨 위 요약
  setText("sp-rate", c.sal ? fm(c.save / c.sal * 100) + "%" : "–");
  const bal = subBalance(), goal = num(S.sub.goal);
  const perMonth = num(amt(S.items.find((i) => i.id === "sub"), pl));
  setText("sp-subbal", fm(bal) + "만");
  setText("sp-subleft", !goal ? "–" : bal >= goal ? "달성" : perMonth > 0 ? Math.ceil((goal - bal) / perMonth) + "개월" : "–");

  // (3) 매달 점검: 실제를 적은 항목만 계획과 비교해요
  const m = monthOf(curMonth);
  let P = 0, A = 0, PF = 0, has = false;
  for (const i of c.its) {
    const p = amt(i, pl), raw = (m.actual || {})[i.id];
    P += p;
    if (isBlank(raw)) { setText("sp-diff-" + i.id, "–", "n num"); continue; }
    const a = num(raw), d = a - p;
    A += a; PF += p; has = true;
    const bad = i.save ? d < 0 : d > 0;   // 저축 항목은 덜 넣으면, 쓰는 항목은 더 쓰면 빨간색
    setText("sp-diff-" + i.id, (d > 0 ? "+" : "") + fm(d), "n num " + (bad ? "sp-bad" : "sp-good"));
  }
  setText("sp-mplan", fm(P));
  setText("sp-mact", has ? fm(A) : "–");
  const D = A - PF;
  setText("sp-mdiff", has ? (D > 0 ? "+" : "") + fm(D) : "–", "n num " + (has ? (D > 0 ? "sp-bad" : "sp-good") : ""));

  // (4) 지난 점검 기록
  //     그 달의 계획과 비교해요 (달마다 계획이 다를 수 있어서)
  const ks = Object.keys(S.months).sort().reverse();
  $("sp-hist").innerHTML = ks.length ? ks.map((k) => {
    const mm = S.months[k], act = mm.actual || {}, kp = planFor(k);
    const filled = activeIn(kp).filter((i) => !isBlank(act[i.id]));
    const AA = filled.reduce((x, i) => x + num(act[i.id]), 0), PP = filled.reduce((x, i) => x + amt(i, kp), 0);
    const done = CHECKS.filter(([ck]) => (mm.chk || {})[ck]).length;
    return `<tr${k === curMonth ? ' class="sp-cur"' : ""}><td><button class="addmini" data-goto="${esc(k)}">${esc(k)}</button></td>
      <td class="n num">${isBlank(mm.sal) ? "–" : fm(num(mm.sal))}</td>
      <td class="n num">${filled.length ? fm(AA) : "–"}</td>
      <td class="n num ${filled.length ? (AA > PP ? "sp-bad" : "sp-good") : ""}">${filled.length ? (AA - PP > 0 ? "+" : "") + fm(AA - PP) : "–"}</td>
      <td class="n num">${isBlank(act.sub) ? "–" : fm(num(act.sub))}</td><td class="n num">${done}/${CHECKS.length}</td></tr>`;
  }).join("") : `<tr><td colspan="6" class="hint">아직 점검 기록이 없어요. 이번 달부터 위 점검표를 채워 보세요.</td></tr>`;
}

// ---------------------------------------------------------------------
// 5. 입력 처리 (고칠 때마다 바로 저장해요. 저장 버튼은 없어요)
// ---------------------------------------------------------------------
$("spendView").addEventListener("input", (ev) => {
  const t = ev.target, d = t.dataset;
  // 월급·항목 금액은 "이 달 계획"에 저장해요 (planForEdit가 필요하면 이 달 전용 계획을 만들어요)
  if (t.id === "sp-salary") planForEdit().salary = num(t.value);
  else if (t.id === "sp-gross") planForEdit().gross = num(t.value);   // 세전은 보여주기만 하고 계산엔 안 써요
  else if (t.id === "sp-base") S.base = num(t.value);
  else if (d.item) planForEdit().items[d.item].v = num(t.value);
  else if (d.ratio) S.ratios[d.ratio] = num(t.value);
  else if (d.act) monthForEdit().actual[d.act] = t.value;
  else if (t.id === "sp-actsal") monthForEdit().sal = t.value;
  else if (t.id === "sp-mmemo") monthForEdit().memo = t.value;
  else if (t.id === "sp-memo") S.memo = t.value;
  else if (d.sub === "start" || d.sub === "goal") S.sub[d.sub] = num(t.value);
  else return;
  saveSpend(); updateSpend();
});
$("spendView").addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.dataset.chk) {
    monthForEdit().chk[t.dataset.chk] = t.checked;
    t.parentElement.classList.toggle("on", t.checked);
    saveSpend(); updateSpend();
  } else if (t.dataset.sub === "from") {
    S.sub.from = t.value; saveSpend(); updateSpend();
  }
});
$("spendView").addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  // 달 넘기기: ‹ 이전 달, › 다음 달, "이번 달로"
  if (b.dataset.mstep) goMonth(addMonth(curMonth, Number(b.dataset.mstep)));
  if (b.dataset.mnow) goMonth(thisMonth());
  if (b.dataset.goto) goMonth(b.dataset.goto);
  // 이 달에 따로 정한 계획 지우기 → 다시 이전 달 계획을 이어 써요 (실제 쓴 돈·체크·메모는 그대로)
  if (b.id === "sp-unown" && S.months[curMonth] && S.months[curMonth].p) {
    if (!confirm(`${monthName(curMonth)}에 따로 정한 계획(월급·항목 금액)을 지울까요?\n실제 쓴 돈과 체크, 메모는 그대로 남아요.`)) return;
    delete S.months[curMonth].p; saveSpend(); renderSpend(); toast("이전 계획을 이어 쓰도록 바꿨어요.");
  }
});

// 다른 달로 넘어가요. 화면 전체를 그 달 것으로 다시 만들고 맨 위로 올려요.
function goMonth(k) {
  curMonth = k;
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
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  if (tab === "spend") renderSpend();
  if (tab === "exercise") renderExercise();
  try { localStorage.setItem(TAB_KEY, tab); } catch {}
}
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { showTab(b.dataset.tab); window.scrollTo(0, 0); }));
let startTab = "food";
try { startTab = localStorage.getItem(TAB_KEY) || "food"; } catch {}
showTab(startTab);
