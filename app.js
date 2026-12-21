// =====================================================================
// app.js : 앱의 "동작" (버튼을 누르면 무슨 일이 일어나는지)
// ---------------------------------------------------------------------
// 크게 6부분으로 나뉘어 있어요. 고치고 싶은 부분을 찾아가세요.
//   1. 작은 도우미 함수들 (숫자 모양, 날짜 계산)
//   2. 저장 (폰 안에 기록을 저장하고 불러오기)
//   3. 음식 찾기 (foods.js 목록 + 내가 등록한 음식에서 검색)
//   4. 메인 화면 그리기 (열량, 부족한 것, 충족도, 끼니별 기록)
//   5. 아래에서 올라오는 창 (음식 고르기 → 양 입력 → 기록, 내 기준 설정)
//   6. 앱 시작 + 홈 화면 설치
// =====================================================================

// ---------------------------------------------------------------------
// 1. 작은 도우미 함수들
// ---------------------------------------------------------------------
const MEALS = [
  { key: "breakfast", label: "아침" },
  { key: "lunch",     label: "점심" },
  { key: "dinner",    label: "저녁" },
  { key: "snack",     label: "간식" },
];
const $ = (id) => document.getElementById(id);                 // id로 화면의 칸 찾기
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const r1 = (n) => Math.round(n * 10) / 10;                      // 소수점 한 자리
const fmtInt = (n) => Math.round(n).toLocaleString("ko-KR");    // 1234 → "1,234"
const fmtNum = (n) => (Math.abs(n) >= 100 ? Math.round(n) : r1(n)).toLocaleString("ko-KR");
const fmtBy = (n, unit) => (unit === "g" ? fmtNum(n) : fmtInt(n));
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;   // 날짜 → "2026-11-01"
const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const mealLabel = (k) => MEALS.find((m) => m.key === k)?.label || "";

// 설치용 정보(manifest)가 있는 진짜 앱 주소인지, 홈 화면에 설치해서 열었는지
// (const는 쓰기 전에 먼저 만들어 둬야 해요. 아래에서 만들면 위쪽 코드가 쓸 때 오류가 나요!)
const isInstallable = !!document.querySelector('link[rel="manifest"]');
const isInstalled = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

// 100g당 값 × 먹은 g ÷ 100 = 실제로 먹은 양  ← 이 앱의 핵심 계산!
const amountOf = (per100, grams, key) => ((Number(per100?.[key]) || 0) * (Number(grams) || 0)) / 100;

// 기록에 보여줄 양: "2개 · 100g"처럼 단위로 딱 떨어지면 단위도 함께
function amountLabel(e) {
  const u = e.unit;
  // 무게를 모르고 "1인분 = 몇 kcal"로만 등록한 음식은 g을 보여주지 않아요 (g은 계산용 가짜 숫자라서)
  if (u && u.noWeight) return `${r1(e.grams / u.g)}${u.name}`;
  if (u && u.name !== "g") {
    const count = e.grams / u.g;
    if (Math.abs(count * 2 - Math.round(count * 2)) < 0.01) return `${r1(count)}${u.name} · ${fmtNum(e.grams)}g`;
  }
  return `${fmtNum(e.grams)}g`;
}

// 지금 시각으로 어느 끼니인지 짐작하기
function guessMeal() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  if (h >= 4 && h < 10.5) return "breakfast";
  if (h >= 10.5 && h < 15) return "lunch";
  if (h >= 17 && h < 21.5) return "dinner";
  return "snack";
}

let toastTimer;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2200);
}

// ---------------------------------------------------------------------
// 2. 저장 : 폰 브라우저 안의 작은 저장 공간(localStorage)에 글자로 저장해요.
//    인터넷이 없어도 되고, 내 폰 밖으로 나가지 않아요.
//    저장 모양:
//    { profile: {내 정보}, entries: {기록id: {date, meal, name, grams, per100}}, customFoods: [...], recent: [...] }
// ---------------------------------------------------------------------
const STORE_KEY = "kkini-note.v2";
let data = null;

function loadData() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch {}
  data = {
    profile: { ...DEFAULT_PROFILE, ...(saved?.profile || {}) },
    entries: saved?.entries || {},
    customFoods: saved?.customFoods || [],
    recent: saved?.recent || [],
    profileSet: !!saved?.profileSet,   // 내 정보를 한 번이라도 저장했는지
  };
}
function saveData() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }
  catch { toast("폰에 저장하지 못했어요. 저장 공간을 확인해 주세요."); }
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------------------------------------------------------------------
// 3. 음식 찾기
// ---------------------------------------------------------------------
// foods.js의 한 줄 [이름, 분류, 열량, ...]을 다루기 쉬운 모양 {name, per100: {...}}으로 바꿔요
const BUILTIN_FOODS = FOOD_ROWS.map((r) => ({
  id: "b:" + r[0], name: r[0], cat: r[1],
  per100: { kcal: r[2], carbs: r[3], protein: r[4], fat: r[5], sugar: r[6], fiber: r[7], sodium: r[8] },
  unit: { name: r[9], g: r[10] },
  alias: r[11] || "",
}));
const allFoods = () => [...data.customFoods.map((f) => ({ ...f, cat: "내가 등록한 음식", custom: true })), ...BUILTIN_FOODS];
const findFood = (id) => allFoods().find((f) => f.id === id);
const foodByName = (name) => BUILTIN_FOODS.find((f) => f.name === name);

// 초성 검색: "ㄷㄱㅅ"으로 "닭가슴살" 찾기
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const chosung = (s) => [...s].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join("");
const squash = (s) => s.toLowerCase().replace(/\s+/g, "");

function searchFoods(query) {
  const q = squash(query);
  if (!q) return [];
  const onlyCho = /^[ㄱ-ㅎ]+$/.test(q);
  return allFoods()
    .filter((f) => { const hay = squash(f.name + " " + f.alias); return onlyCho ? chosung(hay).includes(q) : hay.includes(q); })
    .sort((a, b) => (squash(b.name).startsWith(q) ? 1 : 0) - (squash(a.name).startsWith(q) ? 1 : 0))
    .slice(0, 40);
}

// --- 3-1. 빠른 기록 재료: 최근 먹은 음식 · 자주 먹는 음식 · 어제와 같은 식사 ---
//    전부 이미 저장된 기록(entries)에서 그때그때 계산해요.
//    그래서 새로 저장하는 칸이 없고, 기존 기록 구조(kkini-note.v2)도 그대로예요.
const QUICK_DAYS = 30;   // "자주 먹는 음식"은 최근 30일 기록에서 세요
const QUICK_MAX = 6;     // 각 칸에 최대 몇 개까지 보여줄지

function quickFoods() {
  const d = parseYmd(state.date); d.setDate(d.getDate() - QUICK_DAYS);
  const since = ymd(d);
  // 최근에 기록한 것부터 (createdAt = 기록 버튼을 누른 시각)
  const list = Object.values(data.entries).filter((e) => e.foodId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const last = new Map();    // 음식 id → 가장 최근 기록 (지난번에 먹은 양을 알려고)
  const count = new Map();   // 음식 id → 최근 30일 동안 몇 번 먹었는지
  for (const e of list) {
    if (!last.has(e.foodId)) last.set(e.foodId, e);
    if (e.date >= since) count.set(e.foodId, (count.get(e.foodId) || 0) + 1);
  }
  // 목록에서 지운 음식은 빼요 (findFood가 못 찾으면 null)
  const pack = (id) => { const f = findFood(id); return f ? { f, g: last.get(id).grams, n: count.get(id) || 0 } : null; };
  const recent = [...last.keys()].map(pack).filter(Boolean).slice(0, QUICK_MAX);
  const shown = new Set(recent.map((x) => x.f.id));   // 최근 칸에 있는 건 자주 칸에서 빼요 (같은 게 두 번 안 보이게)
  const often = [...count.entries()]
    .filter(([id, n]) => n >= 2 && !shown.has(id))
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => pack(id)).filter(Boolean).slice(0, QUICK_MAX);
  return { recent, often };
}

// 보고 있는 날짜의 전날, 같은 끼니 기록
const prevDayOf = (date) => { const d = parseYmd(date); d.setDate(d.getDate() - 1); return ymd(d); };
const yesterdayMeal = (meal) => entriesOf(prevDayOf(state.date)).filter((e) => e.meal === meal);
const dayWord = () => (state.date === ymd(new Date()) ? "어제" : "전날");   // 지난 날짜를 보고 있으면 "전날"
// "김밥 외 2개 · 820kcal" 같은 짧은 요약
function mealSummary(items) {
  const kcal = items.reduce((s, e) => s + amountOf(e.per100, e.grams, "kcal"), 0);
  return `${items[0].name}${items.length > 1 ? ` 외 ${items.length - 1}개` : ""} · ${fmtInt(kcal)}kcal`;
}
// 전날 같은 끼니를 그대로 복사해요. 먹은 양·성분도 전날 기록 그대로예요.
function copyYesterday(meal) {
  const src = yesterdayMeal(meal);
  if (!src.length) return;
  const now = Date.now();
  src.forEach(({ id, ...e }, i) => {
    data.entries[newId()] = { ...e, date: state.date, meal, createdAt: now + i };   // +i: 원래 순서대로 보이게
  });
  for (const e of src) bumpRecent(e.foodId);
  saveData(); render();
  toast(`${dayWord()} ${mealLabel(meal)} ${src.length}개를 그대로 넣었어요. 다른 게 있으면 눌러서 고치세요.`);
}
// 최근 먹은 음식 목록(data.recent)도 예전처럼 계속 채워 둬요 (기존 구조 유지)
function bumpRecent(id) { if (id) data.recent = [id, ...data.recent.filter((x) => x !== id)].slice(0, 12); }

// ---------------------------------------------------------------------
// 4. 메인 화면 그리기
// ---------------------------------------------------------------------
const state = { date: ymd(new Date()) };

function entriesOf(date) {
  return Object.entries(data.entries)
    .filter(([, e]) => e.date === date)
    .map(([id, e]) => ({ id, ...e }))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
function totalsOf(list) {
  const t = {};
  for (const n of NUTRIENTS) t[n.key] = list.reduce((sum, e) => sum + amountOf(e.per100, e.grams, n.key), 0);
  return t;
}

// 영양소 하나가 지금 "부족 / 충족 / 초과" 중 어디인지 판단
function statusOf(n, eaten, goal) {
  const pct = goal ? eaten / goal : 0;
  if (n.kind === "limit") {
    return eaten > goal
      ? { s: "over", tag: "초과", text: `${fmtBy(eaten - goal, n.unit)}${n.unit} 초과` }
      : { s: "ok", tag: "괜찮음", text: `${fmtBy(goal - eaten, n.unit)}${n.unit} 여유` };
  }
  // 열량·탄수화물·지방은 너무 많이 먹어도 알려줘요 (단백질·식이섬유는 넘쳐도 괜찮음)
  if (pct > 1.1 && ["kcal", "carbs", "fat"].includes(n.key)) return { s: "over", tag: "초과", text: `${fmtBy(eaten - goal, n.unit)}${n.unit} 초과` };
  if (pct >= 0.9) return { s: "ok", tag: "충족", text: "충족" };
  return { s: "low", tag: "부족", text: `${fmtBy(goal - eaten, n.unit)}${n.unit} 부족` };
}

// 부족한 양을 채우려면 추천 음식을 얼마나 먹으면 되는지
function suggestionText(key, missing) {
  const picks = (SUGGEST[key] || []).map(foodByName).filter(Boolean);
  const parts = [];
  for (const f of picks) {
    const per = f.per100[key];
    if (!per) continue;
    const grams = (missing / per) * 100;
    let howMuch = `${fmtInt(grams)}g`;
    if (f.unit.name !== "g") {
      const count = Math.max(0.5, Math.round((grams / f.unit.g) * 2) / 2);  // 0.5 단위로
      if (count > 4) continue;                        // 4개 넘게 먹어야 하면 추천 안 함
      howMuch = `${count}${f.unit.name}(${fmtInt(grams)}g)`;
    }
    if (grams > 600) continue;                        // 너무 많이 먹어야 하면 추천 안 함
    parts.push(`${f.name} ${howMuch}`);
    if (parts.length === 2) break;
  }
  if (parts.length) return `${parts.join(" 또는 ")}이면 채워져요.`;
  // 한 가지로 다 채우기 어려우면, 한 번 먹을 때 얼마나 채워지는지 알려줘요
  const f = picks[0];
  if (!f) return "";
  const unit = NUTRIENTS.find((n) => n.key === key).unit;
  return `${f.name} 1${f.unit.name}에 ${fmtNum(amountOf(f.per100, f.unit.g, key))}${unit}이 들어 있어요. 여러 가지를 나눠 먹어 보세요.`;
}

const TIPS = {
  sodium: "국·찌개 국물을 남기고, 김치·가공식품을 줄이면 도움이 돼요.",
  sugar: "단 음료와 과자를 줄여 보세요.",
  kcal: "남은 끼니는 가볍게 먹는 게 좋아요.",
  fat: "튀김·삼겹살 같은 기름진 음식은 다음 끼니에 줄여 보세요.",
  carbs: "다음 끼니는 밥이나 면 양을 조금 줄여 보세요.",
};

function render() {
  const goal = goalFor(state.date);   // 보고 있는 날짜의 몸무게로 목표 계산 (5-5 weightFor)
  const today = ymd(new Date());
  const d = parseYmd(state.date);
  const label = `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAY[d.getDay()]})`;
  $("dateLabel").textContent = state.date === today ? `오늘 · ${label}` : label;
  $("todayBtn").hidden = state.date === today;

  const list = entriesOf(state.date);
  const eaten = totalsOf(list);

  // (1) 열량 계기판
  $("totalKcal").innerHTML = `${fmtInt(eaten.kcal)}<small>kcal</small>`;
  $("kcalGoal").innerHTML = `목표 <b>${fmtInt(goal.kcal)}</b> kcal<br>${goalLabel(deltaOf(data.profile))} 기준`;
  const pct = Math.min(100, (eaten.kcal / goal.kcal) * 100);
  $("meter").querySelector("i").style.width = pct + "%";
  $("meter").classList.toggle("over", eaten.kcal > goal.kcal * 1.1);
  const left = goal.kcal - eaten.kcal;
  $("remain").textContent = left >= 0 ? `앞으로 ${fmtInt(left)} kcal 더 먹을 수 있어요.` : `목표보다 ${fmtInt(-left)} kcal 더 먹었어요.`;

  // (2) 오늘 부족한 것: 부족한 영양소를 덜 채운 순서대로, 넘친 것은 경고로
  const rows = NUTRIENTS.map((n) => ({ n, eaten: eaten[n.key], goal: goal[n.key], st: statusOf(n, eaten[n.key], goal[n.key]) }));
  const lows = rows.filter((r) => r.st.s === "low" && r.n.key !== "kcal").sort((a, b) => a.eaten / a.goal - b.eaten / b.goal);
  const overs = rows.filter((r) => r.st.s === "over");
  let needsHtml = "";
  for (const r of overs) {
    needsHtml += `<div class="need over"><b>${r.n.label} ${r.st.text}</b><span>${TIPS[r.n.key] || ""}</span></div>`;
  }
  for (const r of lows.slice(0, 3)) {
    const missing = r.goal - r.eaten;
    needsHtml += `<div class="need"><b>${r.n.label} ${r.st.text}</b><span class="num">${fmtBy(r.eaten, r.n.unit)} / ${fmtBy(r.goal, r.n.unit)}${r.n.unit} (${Math.round((r.eaten / r.goal) * 100)}%)</span><span>${suggestionText(r.n.key, missing)}</span></div>`;
  }
  if (!list.length) {
    needsHtml = `<p class="hint">${state.date === today ? "아직 오늘 기록이 없어요." : "이날은 기록이 없어요."} 먹은 것을 적으면 무엇이 부족한지 바로 알려드려요.<br>오늘 목표: 단백질 ${goal.protein}g · 탄수화물 ${goal.carbs}g · 지방 ${goal.fat}g · 식이섬유 ${goal.fiber}g</p>`;
  } else if (!needsHtml) {
    needsHtml = `<div class="need good"><b>모든 영양소를 채웠어요</b><span>오늘 식단 잘 챙겼어요.</span></div>`;
  }
  $("needs").innerHTML = needsHtml;
  renderMiniGoals(rows, list, state.date === today);   // 맨 위 "오늘의 목표" (아래 5-6번 부분)

  // (3) 영양소 충족도 막대
  $("factRows").innerHTML = rows.map((r) => `
    <div class="factrow ${r.st.s}">
      <span class="nm">${r.n.label}</span>
      <span class="bar"><i style="width:${Math.min(100, (r.eaten / r.goal) * 100)}%"></i></span>
      <span class="val">${fmtBy(r.eaten, r.n.unit)}<small>/${fmtBy(r.goal, r.n.unit)}${r.n.unit}</small><span class="chip-s ${r.st.s}">${r.n.kind === "limit" ? (r.st.s === "over" ? "초과" : "상한") : r.st.tag}</span></span>
    </div>`).join("");
  const p = data.profile;
  $("basis").innerHTML = `만 ${p.age}세 ${p.sex === "f" ? "여성" : "남성"} · ${p.height}cm · ${weightLabel(weightFor(state.date))} · ${activityLabel(p.activity)} · ${goalLabel(deltaOf(p))} 기준. <button class="linkbtn" data-open-settings>기준 바꾸기</button>`;

  // (4) 끼니별 기록
  $("meals").innerHTML = MEALS.map((m) => {
    const items = list.filter((e) => e.meal === m.key);
    const sub = items.reduce((s, e) => s + amountOf(e.per100, e.grams, "kcal"), 0);
    return `<section class="meal" style="margin-bottom:12px">
      <div class="mealhead">
        <div><h2>${m.label}</h2><span class="sub num">${items.length ? fmtInt(sub) + " kcal" : ""}</span></div>
        <button class="addmini" data-add="${m.key}">+ ${m.label}</button>
      </div>
      ${items.length ? `<ul class="items">${items.map((e) => `
        <li class="item">
          <button class="open" data-edit="${esc(e.id)}"><b>${esc(e.name)}</b><span class="num">${amountLabel(e)} · 단백질 ${fmtNum(amountOf(e.per100, e.grams, "protein"))}g</span></button>
          <div class="kc">${fmtInt(amountOf(e.per100, e.grams, "kcal"))}<small> kcal</small></div>
          <button class="del" data-del="${esc(e.id)}" aria-label="${esc(e.name)} 지우기">×</button>
        </li>`).join("")}</ul>` : emptyMeal(m)}
    </section>`;
  }).join("");
  renderWeight();   // (5) 체중 칸 (아래 6번 부분)
}

// 비어 있는 끼니: 전날 같은 끼니 기록이 있으면 "그대로 넣기" 버튼 (한 번 누르면 끝)
function emptyMeal(m) {
  const yd = yesterdayMeal(m.key);
  if (!yd.length) return `<p class="empty">아직 기록이 없어요.</p>`;
  return `<button class="copyday" data-copy="${m.key}">↺ ${dayWord()} ${m.label} 그대로 넣기<span>${esc(mealSummary(yd))}</span></button>`;
}

// 메인 화면 버튼들
$("prevDay").onclick = () => moveDay(-1);
$("nextDay").onclick = () => moveDay(1);
$("todayBtn").onclick = () => { state.date = ymd(new Date()); render(); };
function moveDay(n) { const d = parseYmd(state.date); d.setDate(d.getDate() + n); state.date = ymd(d); render(); }
$("fab").onclick = () => openSheet({ step: "search", meal: guessMeal() });
// ⚙ 버튼: 소비 탭에서는 "소비 설정"(월급·목표 소비), 식단·운동 탭에서는 "내 기준"(몸·영양 목표)을 열어요.
//   두 설정은 서로 다른 칸에 저장돼서 한쪽을 바꿔도 다른 쪽은 그대로예요.
$("settingsBtn").onclick = () => openSheet({ step: document.body.classList.contains("tab-spend") ? "spend-settings" : "settings" });
document.addEventListener("click", (ev) => {
  if (ev.target.closest("[data-open-settings]")) openSheet({ step: "settings" });
});
$("meals").addEventListener("click", (ev) => {
  const copy = ev.target.closest("[data-copy]");
  if (copy) return copyYesterday(copy.dataset.copy);
  const add = ev.target.closest("[data-add]");
  if (add) return openSheet({ step: "search", meal: add.dataset.add });
  const edit = ev.target.closest("[data-edit]");
  if (edit) {
    const e = data.entries[edit.dataset.edit];
    if (!e) return;
    const food = { id: e.foodId, name: e.name, per100: e.per100, unit: e.unit || { name: "g", g: 100 } };
    // 무게 모르는 음식(1인분당 칼로리만 등록)은 g으로 보여줄 수 없어서 항상 단위로 열어요 (qtyFor)
    return openSheet({ step: "amount", meal: e.meal, food, editId: edit.dataset.edit, ...qtyFor(food, e.grams) });
  }
  const del = ev.target.closest("[data-del]");
  if (del) {
    // 실수로 지우지 않게 한 번 더 눌러야 지워져요
    if (!del.classList.contains("armed")) {
      del.classList.add("armed"); del.textContent = "지우기";
      setTimeout(() => { if (del.isConnected) { del.classList.remove("armed"); del.textContent = "×"; } }, 3000);
      return;
    }
    delete data.entries[del.dataset.del];
    saveData(); render(); toast("지웠어요.");
  }
});

// ---------------------------------------------------------------------
// 5. 아래에서 올라오는 창(시트)
//    step: "search"(음식 고르기) → "amount"(양 입력) / "custom"(음식 등록) / "settings"(내 기준)
//          "spend-settings"(소비 설정: 소비 탭 ⚙. 내용은 spend.js의 spendSettingsView가 만들어요)
// ---------------------------------------------------------------------
let sh = {};

function openSheet(opts) {
  sh = { step: "search", meal: guessMeal(), query: "", food: null, mode: "unit", qty: "1", editId: null, error: "", ...opts };
  $("scrim").hidden = false;
  document.body.classList.add("locked");
  renderSheet();
  // 최근 먹은 음식이 있으면 검색 칸에 바로 커서를 두지 않아요.
  // (폰 자판이 올라와서 최근·자주 먹는 음식 목록을 가려 버리니까요. 검색하고 싶으면 검색 칸을 누르면 돼요)
  if (sh.step === "search" && !Object.keys(data.entries).length) setTimeout(() => $("searchQ")?.focus(), 50);
}
function closeSheet() { $("scrim").hidden = true; document.body.classList.remove("locked"); }
$("scrim").addEventListener("click", (ev) => { if (ev.target === $("scrim")) closeSheet(); });
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !$("scrim").hidden) closeSheet(); });

function sheetHead(title) {
  return `<div class="sheethead"><h3 id="sheetTitle">${title}</h3><button class="iconbtn" data-act="close" aria-label="닫기">×</button></div>`;
}
function mealChips() {
  return `<div class="chips" role="group" aria-label="끼니">${MEALS.map((m) => `<button class="chip" data-meal="${m.key}" aria-pressed="${sh.meal === m.key}">${m.label}</button>`).join("")}</div>`;
}
function foodButton(f) {
  // 내가 등록한 음식은 등록할 때 적은 기준(1인분·1개 등)으로 보여줘요. 그래야 적은 숫자 그대로 보여서 헷갈리지 않아요.
  if (f.custom && f.unit && f.unit.name !== "g") {
    return `<button class="food" data-food="${esc(f.id)}"><b>${esc(f.name)}</b><span>${fmtInt(amountOf(f.per100, f.unit.g, "kcal"))}kcal /1${esc(f.unit.name)}</span></button>`;
  }
  return `<button class="food" data-food="${esc(f.id)}"><b>${esc(f.name)}</b><span>${fmtInt(f.per100.kcal)}kcal·단${fmtNum(f.per100.protein)}g /100g</span></button>`;
}
// 내가 등록한 음식 한 줄: 누르면 바로 양 입력, 오른쪽 ✎를 누르면 고치기·지우기
function myFoodRow(f) {
  return `<div class="myfood">${foodButton(f)}<button class="iconbtn" data-editfood="${esc(f.id)}" aria-label="${esc(f.name)} 고치기·지우기">✎</button></div>`;
}

function renderSheet() {
  const s = $("sheet");
  if (sh.step === "search") s.innerHTML = sheetHead(`${mealLabel(sh.meal)}에 먹은 것`) + mealChips() + searchView();
  else if (sh.step === "amount") s.innerHTML = sheetHead(sh.editId ? "기록 고치기" : `${mealLabel(sh.meal)}에 기록`) + (sh.editId ? mealChips() : "") + amountView();
  else if (sh.step === "custom") s.innerHTML = sheetHead(sh.editFood ? "등록한 음식 고치기" : "목록에 없는 음식 등록") + customView();
  else if (sh.step === "settings") s.innerHTML = sheetHead("내 기준") + settingsView();
  else if (sh.step === "spend-settings") s.innerHTML = sheetHead("소비 설정") + spendSettingsView();
  else if (sh.step === "backup") s.innerHTML = sheetHead("백업할 때가 됐어요") + backupRemindView();   // backup.js
  if (sh.step === "amount") updateCalc();
  if (sh.step === "settings") updateSettingsPreview();
}

// --- 5-1. 음식 고르기 ---
function searchView() {
  return `<input class="search" id="searchQ" type="search" placeholder="음식 이름 (예: 닭가슴살, ㄷㄱㅅ)" value="${esc(sh.query)}" aria-label="음식 이름 검색" autocomplete="off">
    <div id="results">${resultsHtml()}</div>
    <button class="linkbtn" data-act="custom">+ 목록에 없는 음식 직접 등록하기 (이름·칼로리만 적어도 돼요)</button>`;
}
const foodRow = (f) => (f.custom ? myFoodRow(f) : foodButton(f));
function resultsHtml() {
  if (sh.query.trim()) {
    const found = searchFoods(sh.query);
    // 검색해도 없으면 바로 등록할 수 있게 큰 버튼을 보여줘요 (검색한 이름이 그대로 채워져요)
    const addBtn = `<button class="btn quickadd" data-act="custom">+ "${esc(sh.query.trim())}" 직접 등록하기</button>`;
    return found.length
      ? `<div class="foodlist">${found.map(foodRow).join("")}</div>`
      : `<p class="hint">"${esc(sh.query)}"에 맞는 음식이 없어요. 이름과 칼로리만 적으면 바로 등록돼요.</p>${addBtn}`;
  }
  // 검색어가 없으면 맨 위부터: 방금 넣은 것 → 어제와 같은 식사 → 최근 먹은 음식 → 자주 먹는 음식
  //                         → 내가 등록한 음식(펼쳐서) → 분류별 전체 목록
  let html = "";
  if (sh.added?.length) {
    html += `<p class="added">✓ 방금 넣음: ${sh.added.map(esc).join(", ")} <button class="linkbtn" data-act="close">다 됐어요</button></p>`;
  }
  const yd = yesterdayMeal(sh.meal);
  const mealEmpty = !entriesOf(state.date).some((e) => e.meal === sh.meal);   // 이미 적은 끼니엔 안 보여요 (두 번 들어가지 않게)
  if (yd.length && mealEmpty) {
    html += `<button class="copyday" data-copy="${sh.meal}">↺ ${dayWord()} ${mealLabel(sh.meal)} 그대로 넣기<span>${esc(mealSummary(yd))}</span></button>`;
  }
  const { recent, often } = quickFoods();
  html += recent.length ? `<p class="grouplabel">최근 먹은 음식 <span class="hint">· + 누르면 지난번 양으로 바로 기록</span></p><div class="foodlist">${recent.map(quickRow).join("")}</div>` : "";
  html += often.length ? `<p class="grouplabel">자주 먹는 음식 <span class="hint">· 최근 ${QUICK_DAYS}일</span></p><div class="foodlist">${often.map(quickRow).join("")}</div>` : "";
  const mine = allFoods().filter((f) => f.custom);
  html += mine.length ? `<p class="grouplabel">내가 등록한 음식 <span class="hint">· ✎로 고치기·지우기</span></p><div class="foodlist">${mine.map(myFoodRow).join("")}</div>` : "";
  // 음식이 많아서 분류별로 접어두고, 누르면 펼쳐져요 (내가 등록한 음식은 위에 이미 있어서 빼요)
  html += `<p class="grouplabel">분류별로 보기</p>`;
  const cats = [...new Set(BUILTIN_FOODS.map((f) => f.cat))];
  for (const c of cats) {
    const list = allFoods().filter((f) => f.cat === c);
    html += `<details class="group"><summary>${esc(c)} <span>${list.length}</span></summary><div class="foodlist">${list.map(foodButton).join("")}</div></details>`;
  }
  return html;
}

// 빠른 기록 한 줄: 이름을 누르면 지난번 양이 채워진 채로 양 입력,
//                 오른쪽 "+"를 누르면 지난번 양 그대로 바로 기록 (창은 열린 채로 다음 음식을 고를 수 있어요)
function quickRow(x) {
  const lab = amountLabel({ grams: x.g, unit: x.f.unit });
  const kcal = fmtInt(amountOf(x.f.per100, x.g, "kcal"));
  return `<div class="qrow">
    <button class="qopen" data-qopen="${esc(x.f.id)}" data-g="${x.g}"><b>${esc(x.f.name)}</b><span>지난번 ${esc(lab)} · ${kcal}kcal${x.n >= 2 ? ` · ${x.n}번` : ""}</span></button>
    <button class="qadd" data-qadd="${esc(x.f.id)}" data-g="${x.g}" aria-label="${esc(x.f.name)} ${esc(lab)} 바로 기록">+</button>
  </div>`;
}
// 양 입력 화면을 열 때 숫자 칸 모양 정하기: 단위로 딱 떨어지면 "1.5개", 아니면 "g"
function qtyFor(f, g) {
  const useUnit = f.unit && f.unit.name !== "g" && (f.unit.noWeight || Number.isInteger((g / f.unit.g) * 2));
  return { mode: useUnit ? "unit" : "g", qty: String(useUnit ? r1(g / f.unit.g) : g) };
}
// "+" 버튼: 지난번 양 그대로 지금 고른 끼니에 바로 기록
function quickAdd(id, g) {
  const f = findFood(id);
  if (!f || !(g > 0)) return;
  data.entries[newId()] = { date: state.date, meal: sh.meal, foodId: f.id, name: f.name, grams: g, per100: { ...f.per100 }, unit: f.unit, createdAt: Date.now() };
  bumpRecent(f.id);
  saveData(); render();
  sh.added = [...(sh.added || []), f.name];
  $("results").innerHTML = resultsHtml();   // 검색 칸은 그대로 두고 목록만 다시 그려요
  toast(`${mealLabel(sh.meal)}에 ${f.name} ${amountLabel({ grams: g, unit: f.unit })} 기록했어요.`);
}

// --- 5-2. 양 입력 ---
function gramsNow() {
  const q = Number(sh.qty) || 0;
  return sh.mode === "unit" ? q * sh.food.unit.g : q;
}
function amountView() {
  const f = sh.food;
  const noW = !!f.unit?.noWeight;   // 무게 모르고 "1인분당 칼로리"로만 등록한 음식
  const hasUnit = f.unit && f.unit.name !== "g" && !noW;   // 단위↔g 바꾸기 버튼은 무게를 알 때만
  const quick = sh.mode === "unit" ? [0.5, 1, 1.5, 2, 3] : [50, 100, 150, 200, 300];
  // 성분 한 줄: 무게 모르는 음식은 "1인분당", 나머지는 "100g당"으로 보여줘요. 비워 둔 성분은 "-"로.
  const p = f.per100;
  const onlyKcal = CUSTOM_FIELDS.slice(1).every(([k]) => !p[k]);   // 칼로리만 적은 음식
  const perLine = `${noW ? `1${esc(f.unit.name)}당` : "100g당"} ${fmtInt(p.kcal)}kcal` + (f.custom && onlyKcal
    ? " (다른 성분은 안 적음)"
    : ` · 탄 ${fmtNum(p.carbs)}g · 단 ${fmtNum(p.protein)}g · 지 ${fmtNum(p.fat)}g · 당 ${fmtNum(p.sugar)}g · 섬유 ${fmtNum(p.fiber)}g · 나트륨 ${fmtInt(p.sodium)}mg`);
  return `<div class="panel">
    <p class="foodtitle">${esc(f.name)}</p>
    <p class="per100">${perLine}</p>
    ${hasUnit ? `<div class="unitswitch" role="group" aria-label="단위"><button data-mode="unit" aria-pressed="${sh.mode === "unit"}">${esc(f.unit.name)} (${f.unit.g}g)</button><button data-mode="g" aria-pressed="${sh.mode === "g"}">g</button></div>` : ""}
    <div class="qtyrow">
      <div class="qtyin"><input id="qty" type="number" inputmode="decimal" min="0" step="any" value="${esc(sh.qty)}" aria-label="먹은 양"><span>${sh.mode === "unit" ? esc(f.unit.name) : "g"}</span></div>
      <div class="quick">${quick.map((v) => `<button data-q="${v}">${v}</button>`).join("")}</div>
    </div>
    <div class="calc" id="calc"></div>
    ${f.custom && !sh.editId ? `<div class="row"><button class="btn" data-act="edit-food">성분 고치기</button><button class="btn danger" data-act="delete-food">${sh.confirmDelete ? "한 번 더 누르면 지워요" : "목록에서 지우기"}</button></div>` : ""}
    <div class="row">
      ${sh.editId ? `<button class="btn danger" data-act="delete-entry">지우기</button>` : `<button class="btn" data-act="back">← 다른 음식</button>`}
      <button class="btn primary" id="saveBtn" data-act="save">${sh.editId ? "고친 내용 저장" : `${mealLabel(sh.meal)}에 기록`}</button>
    </div>
  </div>`;
}
// 양을 바꿀 때마다 계산 결과를 다시 보여줘요. "이걸 먹으면 부족한 게 어떻게 바뀌는지"까지
function updateCalc() {
  const g = gramsNow();
  const f = sh.food;
  const calc = $("calc");
  $("saveBtn").disabled = g <= 0;
  if (g <= 0) { calc.innerHTML = `<span class="line">먹은 양을 적으면 계산해 드려요.</span>`; return; }
  const goal = goalFor(state.date);
  const others = entriesOf(state.date).filter((e) => e.id !== sh.editId);
  const before = totalsOf(others);
  const after = (k) => before[k] + amountOf(f.per100, g, k);
  const change = ["protein", "carbs", "fat", "fiber"].map((k) => {
    const n = NUTRIENTS.find((x) => x.key === k);
    return `${n.label} ${Math.round((after(k) / goal[k]) * 100)}%`;
  }).join(" · ");
  calc.innerHTML = `<span class="big">${fmtInt(amountOf(f.per100, g, "kcal"))}<small> kcal</small></span>
    <span class="line num">탄수화물 ${fmtNum(amountOf(f.per100, g, "carbs"))}g · 단백질 ${fmtNum(amountOf(f.per100, g, "protein"))}g · 지방 ${fmtNum(amountOf(f.per100, g, "fat"))}g · 나트륨 ${fmtInt(amountOf(f.per100, g, "sodium"))}mg</span>
    <span class="line">먹고 나면 오늘 ${change}</span>
    <span class="formula">${f.unit?.noWeight ? `${fmtNum(f.per100.kcal)}kcal × ${fmtNum(g / 100)}${esc(f.unit.name)}` : `${fmtNum(f.per100.kcal)}kcal × ${fmtNum(g)}g ÷ 100`}</span>`;
}
function saveEntry() {
  const g = r1(gramsNow());
  if (g <= 0) return;
  const f = sh.food;
  const entry = { date: state.date, meal: sh.meal, foodId: f.id, name: f.name, grams: g, per100: { ...f.per100 }, unit: f.unit, createdAt: Date.now() };
  if (sh.editId) {
    entry.createdAt = data.entries[sh.editId]?.createdAt || entry.createdAt;
    entry.date = data.entries[sh.editId]?.date || entry.date;
    data.entries[sh.editId] = entry;
  } else {
    data.entries[newId()] = entry;
  }
  // 최근 먹은 음식 맨 앞으로
  bumpRecent(f.id);
  saveData(); render(); closeSheet();
  toast(sh.editId ? "고쳤어요." : `${mealLabel(sh.meal)}에 ${f.name} ${f.unit?.noWeight ? amountLabel(entry) : fmtNum(g) + "g"} 기록했어요.`);
}

// --- 5-3. 목록에 없는 음식 등록 (과자 봉지 뒤 영양성분표 보고 입력) ---
const CUSTOM_FIELDS = [
  ["kcal", "열량 (kcal)"], ["carbs", "탄수화물 (g)"], ["protein", "단백질 (g)"], ["fat", "지방 (g)"],
  ["sugar", "당류 (g)"], ["fiber", "식이섬유 (g)"], ["sodium", "나트륨 (mg)"],
];
// "얼마 기준이에요?" 고르는 칸. "g"은 100g 기준(포장지 영양성분표가 100g당일 때)
const UNIT_CHOICES = [["인분", "1인분"], ["개", "1개"], ["봉지", "1봉지"], ["잔", "1잔"], ["g", "100g"]];
const kcalLabel = (u) => `${u === "g" ? "100g" : "1" + u} 열량 (kcal)`;

function customView() {
  // 간단 등록: 이름 + 기준(1인분·1개 등) + 칼로리만 적으면 끝. 나머지 성분은 "더 적기"를 펼쳐서 (선택)
  // 등록한 음식을 고칠 때는 원래 값을 미리 채워둬요
  const ef = sh.editFood;
  const u = ef ? ef.unit.name : "인분";
  const noW = !!ef?.unit?.noWeight;
  const base = ef ? (u !== "g" ? ef.unit.g : 100) : 100;   // 무게 모르는 음식은 1인분 = 100(계산용)이라 그대로 나와요
  const val = (k) => (ef ? r1((ef.per100[k] * base) / 100) : "");
  const choices = UNIT_CHOICES.some(([k]) => k === u) ? UNIT_CHOICES : [...UNIT_CHOICES, [u, "1" + u]];   // 예전에 직접 적은 단위도 고를 수 있게
  const hasMore = ef && CUSTOM_FIELDS.slice(1).some(([k]) => ef.per100[k]);   // 성분을 적어 둔 음식이면 "더 적기"를 펼쳐서 보여줘요
  return `<p class="hint">${ef ? "고친 내용은 이 음식으로 남긴 지난 기록에도 반영돼요." : "이름과 칼로리만 적으면 등록돼요. 다음부터는 목록 맨 위 '내가 등록한 음식'에서 누르기만 하면 돼요."}</p>
    <form class="form" id="customForm">
      <label class="full">음식 이름<input id="c-name" required maxlength="40" value="${esc(ef ? ef.name : sh.query.trim())}" placeholder="예: 학식 돈까스, 엄마 김치찌개"></label>
      <div class="full fgroup"><span class="flabel">얼마 기준이에요?</span>
        <div class="chips" role="radiogroup" aria-label="기준">${choices.map(([k, l]) => `<label class="rchip"><input type="radio" name="c-u" value="${esc(k)}" ${k === u ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>
      </div>
      <label><span id="c-klabel">${kcalLabel(u)}</span><input class="mono" id="c-kcal" type="number" inputmode="decimal" min="0" step="any" required placeholder="예: 650" value="${val("kcal")}"></label>
      <label id="c-wlabel" ${u === "g" ? "hidden" : ""}>무게 (g, 몰라도 돼요)<input class="mono" id="c-weight" type="number" inputmode="decimal" min="1" step="any" placeholder="모르면 비우기" value="${ef && u !== "g" && !noW ? ef.unit.g : ""}"></label>
      <details class="more full" ${hasMore ? "open" : ""}>
        <summary>탄수화물·단백질 등도 적기 (선택)</summary>
        <div class="form">
          <p class="hint full">비워 둔 칸은 0으로 계산돼요. 위에서 고른 기준(1인분 등)에 들어 있는 양을 적어요.</p>
          ${CUSTOM_FIELDS.slice(1).map(([k, l]) => `<label>${l}<input class="mono" id="c-${k}" type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="${val(k)}"></label>`).join("")}
          <div class="panel ai full">
            <h4>성분을 모르면 AI에게 물어보기 (무료)</h4>
            <p class="hint">① 질문 복사 → ② 챗GPT나 제미나이에 붙여넣기 → ③ AI 답을 통째로 복사해 아래 칸에 붙여넣으면 숫자가 채워져요. AI 값은 추정치라 저장 전에 한 번 확인하세요.</p>
            <div class="row"><button type="button" class="btn" data-act="ai-copy">① 질문 복사</button></div>
            <div class="row"><a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener">챗GPT 열기</a><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">제미나이 열기</a></div>
            <textarea id="c-prompt" readonly rows="4" hidden aria-label="복사할 질문"></textarea>
            <textarea id="c-paste" rows="3" placeholder="③ AI 답을 여기에 붙여넣기" aria-label="AI 답 붙여넣기"></textarea>
            <div class="row"><button type="button" class="btn" data-act="ai-fill">④ 붙여넣은 답으로 숫자 채우기</button></div>
            <p class="hint" id="c-aistatus" role="status"></p>
          </div>
        </div>
      </details>
      <div class="row full"><button type="button" class="btn" data-act="back">← 돌아가기</button><button class="btn primary">${ef ? "고친 내용 저장" : "등록하고 양 입력"}</button></div>
      ${ef ? `<div class="row full"><button type="button" class="btn danger" data-act="delete-food">${sh.confirmDelete ? "한 번 더 누르면 지워요" : "이 음식 목록에서 지우기"}</button></div>` : ""}
    </form>`;
}
// AI에게 보낼 질문. 답 형식을 정해두면 앱이 숫자를 읽기 쉬워요.
function aiPrompt(name) {
  return `"${name}" 1인분(또는 1개)의 영양성분을 알려줘. 정확한 값을 모르면 일반적인 평균값으로 추정해줘.
다른 설명 없이 아래 형식 그대로, 0 자리에 숫자만 넣어서 답해줘.
1인분무게: 0g
열량: 0kcal
탄수화물: 0g
단백질: 0g
지방: 0g
당류: 0g
식이섬유: 0g
나트륨: 0mg`;
}
// AI 답에서 "열량: 450kcal" 같은 줄을 찾아 숫자를 꺼내요.
// AI마다 답 모양이 달라서 넉넉하게 읽어요: "열량: 450kcal", "**열량** 450 kcal", 표("| 열량 | 450kcal |"),
// 이름과 숫자가 다른 줄에 있는 경우까지. 이름이 줄 맨 앞에 있어야 해서 "포화지방"은 지방으로 읽지 않아요.
const AI_LABELS = [
  ["weight", "1인분\\s*(?:무게|중량|기준\\s*무게)|1회\\s*제공량|제공량|총\\s*내용량|내용량|무게|중량"],
  ["kcal", "열량|칼로리|에너지"], ["carbs", "탄수화물"], ["protein", "단백질"], ["fat", "지방|총\\s*지방"],
  ["sugar", "당류|총\\s*당류|당"], ["fiber", "식이섬유"], ["sodium", "나트륨"],
];
const NUM_RE = /^(?:약|대략|~)?\s*([\d,]+(?:\.\d+)?)(?:\s*[~\-–]\s*([\d,]+(?:\.\d+)?))?\s*(mg|㎎|g|ｇ|kcal|㎉)?/i;
function parseAiAnswer(text) {
  const ALL = AI_LABELS.map(([, n]) => n).join("|");
  const lines = text
    .replace(/[：]/g, ":").replace(/[*_`#|>\t]/g, " ").replace(/\u00a0/g, " ")
    // 폰에서 복사하면 줄바꿈이 사라져 "열량: 350kcal 탄수화물: 15g ..."처럼 한 줄이 되기도 해요.
    // 그래서 "음식 성분 이름 + 숫자"가 시작되는 곳마다 줄을 다시 나눠요.
    .replace(new RegExp(`[\\s,;]+(?=(?:${ALL})\\s*(?:\\([^)]*\\)\\s*)*[:=]?\\s*(?:약|대략)?\\s*\\d)`, "g"), "\n")
    .split(/\r?\n/).map((l) => l.replace(/^[\s\-•·▶◦‣]+/, "").trim()).filter(Boolean);
  const out = {};
  lines.forEach((line, i) => {
    for (const [key, names] of AI_LABELS) {
      if (key in out) continue;
      const m = line.match(new RegExp(`^(?:${names})`));
      if (!m) continue;
      // 이름 뒤의 "(kcal)", "(1인분 기준)" 같은 괄호와 ":" "=" 를 건너뛰고 숫자를 찾아요
      let rest = line.slice(m[0].length).replace(/^\s*(?:\([^)]*\)\s*)*[:=]?\s*/, "");
      let n = rest.match(NUM_RE);
      if (!n && i + 1 < lines.length) n = lines[i + 1].match(NUM_RE);   // 숫자가 다음 줄에 있는 경우
      if (!n) break;
      let v = Number(n[1].replace(/,/g, ""));
      if (n[2]) v = (v + Number(n[2].replace(/,/g, ""))) / 2;   // "450~500"처럼 범위면 가운데 값
      if (key === "sodium" && /^[gｇ]$/i.test(n[3] || "")) v *= 1000;   // 나트륨 1.2g → 1200mg
      out[key] = r1(v);
      break;
    }
  });
  return out;
}
function fillFromAi(text, fromButton) {
  const status = $("c-aistatus");
  if (!text.trim()) { status.textContent = "먼저 위 칸에 AI 답을 붙여넣어 주세요."; return; }
  const got = parseAiAnswer(text);
  const found = CUSTOM_FIELDS.filter(([k]) => k in got);
  if (!found.length) {
    status.textContent = "답에서 숫자를 못 찾았어요. AI 답을 통째로 복사했는지 확인하거나, 아래 칸에 직접 적어 주세요.";
    if (fromButton) toast("숫자를 못 찾았어요.");
    return;
  }
  for (const [k] of found) $("c-" + k).value = got[k];
  // AI 답은 "1인분(또는 1개)" 기준이라, 100g이 골라져 있으면 1인분으로 바꿔요
  const cur = document.querySelector('input[name="c-u"]:checked');
  if (!cur || cur.value === "g") setUnitChoice("인분");
  if (got.weight > 0) $("c-weight").value = got.weight;
  status.textContent = `${found.map(([, l]) => l.split(" ")[0]).join(", ")} 칸을 채웠어요.` +
    (got.weight > 0 ? ` 1인분 무게 ${got.weight}g.` : " 1인분 무게는 못 찾았어요 (비워 둬도 괜찮아요).");
  toast(`${found.length}칸을 채웠어요. 확인하고 저장하세요.`);
}
// "얼마 기준이에요?" 칩을 바꾸면 칼로리 칸 이름도 바꾸고, 100g이면 무게 칸은 숨겨요
function setUnitChoice(u) {
  const r = document.querySelector(`input[name="c-u"][value="${u}"]`);
  if (r) r.checked = true;
  $("c-klabel").textContent = kcalLabel(u);
  $("c-wlabel").hidden = u === "g";
}
async function copyAiPrompt() {
  const name = $("c-name").value.trim();
  if (!name) { toast("음식 이름부터 적어 주세요."); $("c-name").focus(); return; }
  const text = aiPrompt(name);
  try { await navigator.clipboard.writeText(text); toast("질문을 복사했어요. AI 앱에 붙여넣으세요."); }
  catch {   // 복사가 막힌 폰이면 질문을 보여주고 직접 길게 눌러 복사하게 해요
    const box = $("c-prompt"); box.value = text; box.hidden = false; box.select();
    toast("자동 복사가 안 돼요. 보이는 질문을 길게 눌러 복사하세요.");
  }
}

function saveCustom() {
  const name = $("c-name").value.trim();
  const u = document.querySelector('input[name="c-u"]:checked')?.value || "인분";
  const w = Number($("c-weight").value);
  if (!name) return toast("음식 이름을 적어 주세요.");
  if ($("c-kcal").value.trim() === "") return toast("칼로리를 적어 주세요.");
  // 앱은 모든 음식을 "100g당"으로 계산해요. 그래서 적은 기준을 100g당으로 바꿔서 저장해요.
  //  - 100g 기준: 그대로
  //  - 1인분/1개 + 무게를 앎: 그 무게 기준 → 100g당으로 환산
  //  - 1인분/1개 + 무게 모름: "1인분 = 100(계산용 가짜 g)"으로 두고 noWeight 표시 (화면엔 g을 안 보여줘요)
  let base, unit;
  if (u === "g") { base = 100; unit = { name: "g", g: 100 }; }
  else if (w > 0) { base = w; unit = { name: u, g: w }; }
  else { base = 100; unit = { name: u, g: 100, noWeight: true }; }
  const per100 = {};
  for (const [k] of CUSTOM_FIELDS) per100[k] = r1(((Number($("c-" + k).value) || 0) * 100) / base);   // 기준량 → 100g당으로 바꾸기
  // 성분이 전부 0이면 실수일 가능성이 커서 한 번 확인해요 (물·제로음료면 한 번 더 누르면 저장돼요)
  if (Object.values(per100).every((v) => !v) && !sh.zeroOk) {
    sh.zeroOk = true;
    return toast("성분이 전부 0이에요. 맞으면 한 번 더 누르세요.");
  }
  let food;
  if (sh.editFood) {
    // 고치기: 같은 id를 그대로 쓰고, 이 음식으로 남긴 지난 기록도 새 성분으로 바꿔요
    const old = sh.editFood;
    food = { ...old, name, per100, unit };
    delete food.custom; delete food.cat;
    data.customFoods = data.customFoods.map((f) => (f.id === food.id ? food : f));
    for (const e of Object.values(data.entries)) {
      if (e.foodId !== food.id) continue;
      // "무게 모름"이 끼어 있으면 g이 가짜 숫자라서, 먹은 g 대신 "몇 인분"을 그대로 지켜요 (2인분은 계속 2인분)
      const eu = e.unit || old.unit;
      if (eu?.noWeight || unit.noWeight) e.grams = r1((e.grams / eu.g) * unit.g);
      Object.assign(e, { name, per100: { ...per100 }, unit });
    }
    saveData(); render();
    toast("고쳤어요. 이 음식으로 남긴 기록도 새 성분으로 바뀌었어요.");
    food = findFood(food.id);
  } else {
    food = { id: "c:" + newId(), name, per100, unit };
    data.customFoods.push(food);
    saveData();
    toast("등록했어요. 다음부터 '내가 등록한 음식'에서 바로 고를 수 있어요.");
    food = findFood(food.id);
  }
  const fromList = sh.editFrom === "list";
  sh.editFood = null; sh.editFrom = null; sh.zeroOk = false; sh.confirmDelete = false;
  // 목록의 ✎에서 고쳤으면 목록으로, 아니면 바로 양 입력으로 넘어가요
  if (fromList) sh = { ...sh, step: "search", food: null };
  else sh = { ...sh, step: "amount", food, mode: food.unit.name !== "g" ? "unit" : "g", qty: food.unit.name !== "g" ? "1" : "100" };
  renderSheet();
}

// --- 5-4. 내 기준 설정 ---
function settingsView() {
  const p = data.profile;
  return `<p class="hint">${data.profileSet ? "" : "처음 오셨네요. 내 정보를 넣으면 나에게 맞는 하루 목표를 계산해요. "}이 정보는 이 폰 안에만 저장되고 어디로도 보내지 않아요.</p>
    <form class="form" id="settingsForm">
      <label>몸무게 (kg)<input class="mono" id="s-weight" type="number" inputmode="decimal" min="30" max="200" step="0.1" value="${p.weight ?? ""}" placeholder="${guessWeight(p)} (미입력)"></label>
      ${weightNote()}
      <label>키 (cm)<input class="mono" id="s-height" type="number" inputmode="decimal" min="120" max="220" step="0.1" value="${p.height}"></label>
      <label>만 나이<input class="mono" id="s-age" type="number" inputmode="numeric" min="10" max="100" value="${p.age}"></label>
      <label>성별<select id="s-sex"><option value="m" ${p.sex === "m" ? "selected" : ""}>남성</option><option value="f" ${p.sex === "f" ? "selected" : ""}>여성</option></select></label>
      <label class="full">운동량<select id="s-activity">${ACTIVITY.map((a) => `<option value="${a.value}" ${a.label === activityLabel(p.activity) ? "selected" : ""}>${a.label}</option>`).join("")}</select></label>
      <label class="full">목표 열량 (하루 소비 열량 기준 ±)<select id="s-delta">${DELTA_STEPS.map((d) => `<option value="${d}" ${d === deltaOf(p) ? "selected" : ""}>${goalLabel(d)}</option>`).join("")}</select></label>
      <label class="full">단백질 목표 (몸무게 1kg당 하루)<select id="s-ppk">${PROTEIN_LEVELS.map((o) => `<option value="${o.value}" ${o.value === p.proteinPerKg ? "selected" : ""}>${o.label}</option>`).join("")}</select></label>
      <p class="hint full" style="grid-column:1/-1">단백질 목표는 "몸무게 1kg마다 하루에 단백질을 몇 g 먹을지"예요. 70kg이고 1.6g이면 70 × 1.6 = 하루 112g. 근력 운동을 하면 1.6~2.2g을 많이 권해요.</p>
    </form>
    <p class="explain" id="settingsExplain"></p>
    <button class="btn primary" data-act="save-settings">저장</button>
    <div class="panel">
      <h4>백업</h4>
      <p class="hint">기록은 이 폰 안에만 저장돼요. 폰을 바꾸거나 앱을 지우기 전에 백업 파일을 저장해 두세요.</p>
      <p class="hint"><b>백업 파일에는 소비 계획의 금액과 메모도 들어가요.</b> 다른 사람에게 보내거나 인터넷·공개 저장소에 올리지 마세요.</p>
      ${typeof backupStatusLine === "function" ? backupStatusLine() : ""}
      ${isInstallable
        ? `<div class="row"><button class="btn" data-act="export">백업 파일 저장</button><button class="btn" data-act="import">백업 불러오기</button></div>`
        : `<p class="hint">백업은 홈 화면에 설치한 앱에서 쓸 수 있어요.</p>`}
      ${sh.error ? `<p class="err">${esc(sh.error)}</p>` : ""}
    </div>
    <div class="panel">
      <h4>사용 안내</h4>
      <p class="hint">처음 켰을 때 나온 사용법(기록하는 법, 폰에만 저장, 홈 화면 설치)을 다시 볼 수 있어요.</p>
      <button class="btn" data-act="onboard">사용 안내 다시 보기</button>
    </div>`;
}
function readSettingsForm() {
  const w = Number($("s-weight").value);
  const weight = w >= 30 && w <= 200 ? r1(w) : null;
  return {
    weight,
    // 몸무게 숫자를 바꿨을 때만 "오늘 적음"으로 표시해요.
    // (운동량만 바꾸고 저장했는데 옛 몸무게가 최근 체중 기록을 이기면 안 되니까요)
    weightAt: weight !== data.profile.weight ? ymd(new Date()) : (data.profile.weightAt ?? null),
    height: Number($("s-height").value) || DEFAULT_PROFILE.height,
    age: Number($("s-age").value) || DEFAULT_PROFILE.age,
    sex: $("s-sex").value,
    activity: Number($("s-activity").value),
    calorieDelta: Number($("s-delta").value),
    proteinPerKg: Number($("s-ppk").value),
  };
}
function updateSettingsPreview() {
  const p = readSettingsForm();
  const t = calcTargets({ ...p, weight: weightFor(ymd(new Date()), p).kg });
  $("settingsExplain").innerHTML =
    `기초대사량 <b>${fmtInt(t.bmr)}</b> × 운동량 <b>${p.activity}</b> = 하루 소비 <b>${fmtInt(t.tdee)}</b>kcal<br>` +
    `${goalLabel(p.calorieDelta)} → 목표 <b>${fmtInt(t.kcal)}</b>kcal${p.calorieDelta ? ` (일주일에 약 ${Math.abs(weeklyKg(p.calorieDelta))}kg ${p.calorieDelta < 0 ? "감량" : "증량"} 속도)` : ""}<br>` +
    `단백질 <b>${t.protein}</b>g (${t.weightUsed}kg × ${p.proteinPerKg}) · 지방 <b>${t.fat}</b>g (열량의 25%) · 탄수화물 <b>${t.carbs}</b>g (나머지)<br>` +
    `식이섬유 <b>${t.fiber}</b>g 이상 · 당류 <b>${t.sugar}</b>g 이하 · 나트륨 <b>${fmtInt(t.sodium)}</b>mg 이하`;
}
function exportBackup() {
  // 체중 기록·소비 계획·운동 기록은 따로 저장하지만, 백업 파일에는 weights·spend·exercise 칸으로 함께 넣어요 (기존 칸은 그대로)
  const blob = new Blob([JSON.stringify({ ...data, weights, spend: spendBackup(), exercise: exBackup() }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Life-백업-${ymd(new Date())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  if (typeof markBackedUp === "function") markBackedUp();   // backup.js: 오늘부터 다시 1달 뒤에 알려요
  if (sh.step === "backup") { closeSheet(); toast("백업 파일을 다운로드 폴더에 저장했어요."); }
  else if (sh.step === "settings") renderSheet();   // "마지막 백업" 줄을 오늘로 바꿔 보여줘요
}
$("importInput").addEventListener("change", async (ev) => {
  const file = ev.target.files?.[0];
  ev.target.value = "";
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (!d || typeof d.entries !== "object") throw new Error("bad");
    // weights 칸(체중)은 따로 떼어서 체중 저장 칸에 넣어요. 옛 백업엔 이 칸이 없으니 지금 체중 기록을 그대로 둬요.
    // spend 칸(소비 계획)·exercise 칸(운동 기록)도 같은 방식이에요. 옛 백업엔 없으니 지금 것을 그대로 둬요.
    const { weights: w, spend: sp, exercise: ex, ...rest } = d;
    localStorage.setItem(STORE_KEY, JSON.stringify(rest));
    if (w && typeof w === "object") { weights = cleanWeights(w); saveWeights(); }
    if (sp && typeof sp === "object") spendRestore(sp);
    if (ex && typeof ex === "object") exRestore(ex);
    loadData(); render(); closeSheet(); toast("백업을 불러왔어요.");
  } catch {
    sh.error = "Life 앱 백업 파일이 아니에요."; renderSheet();
  }
});

// 시트 안의 버튼·입력 처리 (한 곳에서 모아서 처리해요)
$("sheet").addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.id === "searchQ") { sh.query = t.value; $("results").innerHTML = resultsHtml(); }
  if (t.id === "qty") { sh.qty = t.value; updateCalc(); }
  if (t.closest("#settingsForm")) updateSettingsPreview();
  if (t.id === "c-paste" && t.value.trim()) fillFromAi(t.value);
  if (t.closest("#customForm") && t.id !== "c-paste") sh.zeroOk = false;
  if (t.name === "c-u") setUnitChoice(t.value);
});
$("sheet").addEventListener("change", (ev) => { if (ev.target.closest("#settingsForm")) updateSettingsPreview(); });
$("sheet").addEventListener("submit", (ev) => {
  ev.preventDefault();
  if (ev.target.id === "customForm") saveCustom();
});
$("sheet").addEventListener("click", (ev) => {
  const meal = ev.target.closest("[data-meal]");
  if (meal) { sh.meal = meal.dataset.meal; renderSheet(); return; }
  const copy = ev.target.closest("[data-copy]");
  if (copy) { copyYesterday(copy.dataset.copy); closeSheet(); return; }
  const qadd = ev.target.closest("[data-qadd]");
  if (qadd) { quickAdd(qadd.dataset.qadd, Number(qadd.dataset.g)); return; }
  const qopen = ev.target.closest("[data-qopen]");
  if (qopen) {
    const f = findFood(qopen.dataset.qopen);
    if (!f) return;
    sh = { ...sh, step: "amount", food: f, ...qtyFor(f, Number(qopen.dataset.g)), confirmDelete: false };
    renderSheet(); $("qty")?.select(); return;
  }
  const food = ev.target.closest("[data-food]");
  if (food) {
    const f = findFood(food.dataset.food);
    const hasUnit = f.unit && f.unit.name !== "g";
    sh = { ...sh, step: "amount", food: f, mode: hasUnit ? "unit" : "g", qty: hasUnit ? "1" : "100", confirmDelete: false };
    renderSheet(); $("qty")?.select(); return;
  }
  const editBtn = ev.target.closest("[data-editfood]");
  if (editBtn) {   // 목록의 ✎ → 바로 고치기 화면 (고치기·지우기가 여기 다 있어요)
    const f = findFood(editBtn.dataset.editfood);
    sh = { ...sh, step: "custom", editFood: f, food: f, editFrom: "list", zeroOk: false, confirmDelete: false };
    renderSheet(); return;
  }
  const mode = ev.target.closest("[data-mode]");
  if (mode && mode.dataset.mode !== sh.mode) {
    // 단위를 바꿔도 같은 양이 되도록 숫자를 바꿔줘요 (1공기 → 210g)
    const g = gramsNow();
    sh.mode = mode.dataset.mode;
    sh.qty = String(sh.mode === "unit" ? r1(g / sh.food.unit.g) : r1(g));
    renderSheet(); return;
  }
  const q = ev.target.closest("[data-q]");
  if (q) { sh.qty = q.dataset.q; $("qty").value = sh.qty; updateCalc(); return; }

  const act = ev.target.closest("[data-act]")?.dataset.act;
  if (act === "close") closeSheet();
  else if (act === "back") {
    // 양 입력 화면에서 "성분 고치기"로 왔으면 양 입력으로, 그 밖에는 음식 고르기로 돌아가요
    const toAmount = sh.editFood && sh.editFrom !== "list";
    sh.step = toAmount ? "amount" : "search";
    if (toAmount) sh.food = findFood(sh.editFood.id) || sh.food;
    sh.editFood = null; sh.editFrom = null; sh.confirmDelete = false; renderSheet();
  }
  else if (act === "custom") { sh.step = "custom"; sh.editFood = null; sh.editFrom = null; sh.zeroOk = false; renderSheet(); (sh.query.trim() ? $("c-kcal") : $("c-name"))?.focus(); }
  else if (act === "save") saveEntry();
  else if (act === "delete-entry") { delete data.entries[sh.editId]; saveData(); render(); closeSheet(); toast("지웠어요."); }
  else if (act === "save-settings") { data.profile = readSettingsForm(); data.profileSet = true; saveData(); render(); closeSheet(); toast("내 기준을 저장했어요."); }
  else if (act === "ai-copy") copyAiPrompt();
  else if (act === "ai-fill") fillFromAi($("c-paste").value, true);
  else if (act === "edit-food") { sh.editFood = sh.food; sh.editFrom = "amount"; sh.zeroOk = false; sh.confirmDelete = false; sh.step = "custom"; renderSheet(); }
  else if (act === "delete-food") {
    const target = sh.editFood || sh.food;   // 고치기 화면에서도, 양 입력 화면에서도 지울 수 있어요
    if (!sh.confirmDelete) {
      sh.confirmDelete = true;
      // 고치기 화면은 다시 그리면 적던 내용이 사라져서 버튼 글자만 바꿔요
      if (sh.step === "custom") ev.target.closest("[data-act]").textContent = "한 번 더 누르면 지워요";
      else renderSheet();
      return;
    }
    data.customFoods = data.customFoods.filter((f) => f.id !== target.id);
    data.recent = data.recent.filter((id) => id !== target.id);
    saveData(); toast(`${target.name}을(를) 목록에서 지웠어요. 이미 남긴 기록은 그대로예요.`);
    sh = { ...sh, step: "search", food: null, editFood: null, editFrom: null, confirmDelete: false }; renderSheet();
  }
  else if (act === "export") exportBackup();
  else if (act === "import") $("importInput").click();
  else if (act === "onboard") openOnboard();   // onboard.js에 있어요
});

// ---------------------------------------------------------------------
// 5-5. 체중 기록 + 최근 7일 그래프
//    - 체중은 식단 기록(kkini-note.v2)과 "다른 칸"(kkini-note.weight.v1)에 저장해요.
//      그래서 체중 기능을 고치거나 지워도 기존 식단 기록은 전혀 영향을 받지 않아요.
//    - 저장 모양: { "2026-11-22": 70.5, "2026-11-23": 70.3, ... }  (날짜: kg)
//    - 목표 계산(열량·단백질)에는 "가장 최근에 적은 몸무게"를 써요. (아래 weightFor)
//      ⚙ 설정의 '몸무게' 숫자 자체는 자동으로 덮어쓰지 않아요. 직접 적은 값은 그대로 남아요.
// ---------------------------------------------------------------------
const WEIGHT_KEY = "kkini-note.weight.v1";
// 30~250kg 사이의 숫자만 남겨요 (잘못된 값이 들어와도 그래프가 깨지지 않게)
function cleanWeights(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const n = Number(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && n >= 30 && n <= 250) out[k] = r1(n);
  }
  return out;
}
let weights = {};
try { weights = cleanWeights(JSON.parse(localStorage.getItem(WEIGHT_KEY))); } catch {}
function saveWeights() {
  try { localStorage.setItem(WEIGHT_KEY, JSON.stringify(weights)); }
  catch { toast("체중을 폰에 저장하지 못했어요."); }
}

// 목표 계산에 쓸 몸무게 고르기 → { kg, from, date }
//   후보 ① 체중 기록: date(보고 있는 날짜) 이전 기록 중 가장 최근 것
//   후보 ② ⚙ 설정 몸무게: 적은 날(weightAt). 예전에 저장한 값은 날짜가 없어서 "가장 오래된 값"으로 봐요
//   → 둘 중 더 최근에 적은 쪽을 써요. 둘 다 없으면 키로 계산한 표준 체중(guessWeight).
//   예) 설정 70kg(11월) + 체중 기록 68.5kg(12/13) → 12/13부터는 68.5kg로 계산
//   지난 날짜를 보면 그날까지의 기록만 봐서, 살이 빠진 뒤에도 옛날 목표는 그때 몸무게 기준 그대로예요.
function weightFor(date, p = data.profile) {
  let logDate = null;
  for (const k of Object.keys(weights)) if (k <= date && (!logDate || k > logDate)) logDate = k;
  const setAt = p.weightAt || "";   // "" 는 어떤 날짜보다도 앞(오래됨)으로 비교돼요
  const settingOk = !!p.weight && setAt <= date;
  if (logDate && !(settingOk && setAt >= logDate)) return { kg: weights[logDate], from: "log", date: logDate };
  if (p.weight) return { kg: p.weight, from: "setting", date: setAt || null };
  return { kg: guessWeight(p), from: "guess", date: null };
}
// 그날 목표 = 그날 쓸 몸무게를 넣어서 calcTargets(nutrition.js) 계산
const goalFor = (date) => calcTargets({ ...data.profile, weight: weightFor(date).kg });
// 기준 줄에 보여줄 몸무게 글자
function weightLabel(w) {
  if (w.from === "log") { const d = parseYmd(w.date); return `${w.kg}kg(${d.getMonth() + 1}/${d.getDate()} 체중 기록)`; }
  if (w.from === "setting") return `${w.kg}kg`;
  return `몸무게 미입력(${w.kg}kg로 계산 중)`;
}
// ⚙ 설정 화면 몸무게 칸 아래 안내: 체중 기록 값으로 계산 중이면 알려줘요
function weightNote() {
  const w = weightFor(ymd(new Date()));
  if (w.from !== "log") return "";
  const d = parseYmd(w.date);
  return `<p class="hint full" style="grid-column:1/-1">지금 목표는 <b>체중 기록의 최근 값 ${w.kg}kg</b>(${d.getMonth() + 1}월 ${d.getDate()}일)으로 계산하고 있어요. 체중을 새로 적으면 목표도 따라 바뀌어요. 위 칸 숫자를 바꿔서 저장하면 그 값을 써요.</p>`;
}

// 보고 있는 날짜(state.date)를 끝으로 7일짜리 그래프를 그려요
function renderWeight() {
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = parseYmd(state.date); d.setDate(d.getDate() - i); days.push(ymd(d)); }
  const pts = days.map((k, i) => ({ k, i, v: weights[k] })).filter((p) => p.v != null);
  const cur = weights[state.date];

  // 입력 칸: 이날 체중이 있으면 그 값을 보여주고, 비우고 저장하면 지워져요
  let html = `<form class="wform" id="weightForm">
      <input id="w-in" type="number" inputmode="decimal" min="30" max="250" step="0.1" value="${cur ?? ""}" placeholder="이날 체중 (kg)" aria-label="이날 체중 kg">
      <button class="btn primary" type="submit">${cur != null ? "고치기" : "저장"}</button>
    </form>`;

  if (!pts.length) {
    html += `<p class="hint">체중을 적으면 최근 7일 그래프가 여기에 나와요. 기록은 이 폰 안에만 저장돼요.</p>`;
  } else {
    // 그래프 크기(SVG 좌표). 위아래 여유를 두고, 변화가 작아도 보이게 최소 1kg 폭을 줘요
    const W = 320, H = 120, L = 8, R = 8, T = 18, B = 22;
    let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
    if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
    const x = (i) => L + (i * (W - L - R)) / 6;
    const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
    const line = pts.map((p) => `${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
    html += `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 7일 체중 그래프">
      <line class="grid" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
      ${pts.length > 1 ? `<polyline class="ln" points="${line}"/>` : ""}
      ${pts.map((p) => `<circle class="pt ${p.k === state.date ? "sel" : ""}" cx="${x(p.i)}" cy="${y(p.v)}" r="4"/>
        <text class="v" x="${x(p.i)}" y="${y(p.v) - 8}" text-anchor="${p.i === 0 ? "start" : p.i === 6 ? "end" : "middle"}">${p.v}</text>`).join("")}
      ${days.map((k, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === 6 ? "end" : "middle"}">${parseYmd(k).getDate()}일</text>`).join("")}
    </svg>`;
    // 7일 안 처음 기록과 마지막 기록의 차이
    if (pts.length > 1) {
      const diff = r1(pts[pts.length - 1].v - pts[0].v);
      html += `<p class="hint">이 7일 동안 ${diff === 0 ? "변화 없음" : `${diff > 0 ? "+" : ""}${diff}kg`} (기록 ${pts.length}일)</p>`;
    }
  }
  html += weeklyHtml();   // 주마다 몇 kg 변했는지 (아래 weeklyHtml)
  $("weightBox").innerHTML = html;
}

// ---------------------------------------------------------------------
// 주별 체중 변화: "이번 주 지난주보다 0.6kg 빠짐" 같은 줄을 주마다 보여줘요.
//    - 한 주 = 월요일 ~ 일요일.
//    - 하루하루 체중은 물·음식 때문에 0.5~1kg씩 오르내려서, 하루 값끼리 비교하면 헷갈려요.
//      그래서 "그 주에 적은 체중들의 평균"끼리 비교해요. (하루만 적은 주는 그 값이 평균이에요)
//    - 새로 저장하는 데이터는 없어요. 체중 칸(kkini-note.weight.v1)을 읽기만 해요.
//    - 보고 있는 날짜(state.date)가 든 주부터 거꾸로, 기록이 있는 주를 최대 WEEK_ROWS개 보여줘요.
// ---------------------------------------------------------------------
const WEEK_ROWS = 8;   // 몇 주까지 보여줄지. 숫자를 바꾸면 줄 수가 바뀌어요.

// 날짜 문자열 → 그 주 월요일 날짜 문자열  예) "2026-12-17"(목) → "2026-12-14"
function weekStart(k) {
  const d = parseYmd(k);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));   // getDay(): 일0 월1 … 토6 → 월요일까지 며칠 뒤로 갈지
  return ymd(d);
}

function weeklyHtml() {
  const end = weekStart(state.date);
  // 1) 주별로 묶기: { "월요일 날짜": [그 주 체중들] }  (보고 있는 주보다 뒤의 주는 빼요)
  const groups = {};
  for (const [k, v] of Object.entries(weights)) {
    const w = weekStart(k);
    if (w <= end) (groups[w] ||= []).push(v);
  }
  // 2) 오래된 주 → 최근 주 순서로 평균 내기
  const weeks = Object.keys(groups).sort().map((w) => ({
    w, n: groups[w].length, avg: r1(groups[w].reduce((a, b) => a + b, 0) / groups[w].length),
  }));
  if (!weeks.length) return "";

  // 3) 바로 앞에 기록이 있는 주와 비교해서 변화량 구하기
  weeks.forEach((x, i) => {
    if (i === 0) return;
    const prev = weeks[i - 1];
    x.diff = r1(x.avg - prev.avg);
    // 주 사이가 비어 있으면(그 사이 기록 없음) 몇 주 전과 비교했는지 알려줘요
    x.gap = Math.round((parseYmd(x.w) - parseYmd(prev.w)) / (7 * 864e5));
  });

  const md = (k) => { const d = parseYmd(k); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const sunday = (w) => { const d = parseYmd(w); d.setDate(d.getDate() + 6); return ymd(d); };
  // 변화량 글자: 빠지면 "−0.6kg 빠짐", 늘면 "+0.4kg 늘어남"
  const change = (x) => {
    if (x.diff == null) return `<span class="wk-none">첫 기록 주</span>`;
    if (x.diff === 0) return `<span class="wk-same">변화 없음</span>`;
    return x.diff < 0
      ? `<span class="wk-down">−${Math.abs(x.diff)}kg 빠짐</span>`
      : `<span class="wk-up">+${x.diff}kg 늘어남</span>`;
  };

  const shown = weeks.slice(-WEEK_ROWS).reverse();   // 최근 주가 맨 위
  let h = `<h3 class="wk-title">주별 변화 <small>주 평균끼리 비교</small></h3><ul class="wk-list">`;
  for (const x of shown) {
    h += `<li${x.w === end ? ' class="cur"' : ""}>
        <span class="wk-range">${md(x.w)}~${md(sunday(x.w))}${x.w === end ? "<small>이번 주</small>" : ""}${x.gap > 1 ? `<small>${x.gap}주 전과 비교</small>` : ""}</span>
        <span class="wk-avg">${x.avg}kg <small>${x.n}일</small></span>
        <span class="wk-chg">${change(x)}</span>
      </li>`;
  }
  h += `</ul>`;
  // 맨 처음 기록한 주부터 지금 주까지 합친 변화
  if (weeks.length > 1) {
    const total = r1(weeks[weeks.length - 1].avg - weeks[0].avg);
    h += `<p class="hint">${md(weeks[0].w)} 주부터 지금까지 ${total === 0 ? "변화 없음" : total < 0 ? `총 ${Math.abs(total)}kg 빠졌어요` : `총 ${total}kg 늘었어요`}</p>`;
  } else {
    h += `<p class="hint">다음 주에도 체중을 적으면 지난주보다 몇 kg 변했는지 여기에 나와요.</p>`;
  }
  return h;
}
$("weightBox").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const raw = $("w-in").value.trim();
  // 체중이 바뀌면 목표(열량·단백질)도 바뀌니까 화면 전체를 다시 그려요 (render 안에서 renderWeight도 불러요)
  if (raw === "") { delete weights[state.date]; saveWeights(); render(); toast("이날 체중을 지웠어요."); return; }
  const n = Number(raw);
  if (!(n >= 30 && n <= 250)) { toast("30~250kg 사이로 적어 주세요."); return; }
  weights[state.date] = r1(n); saveWeights();
  // 설정 몸무게를 적은 날과 같거나 더 뒤의 체중을 적었으면, 이제 체중 기록이 "더 최근 값"이에요.
  // 설정의 몸무게 숫자는 그대로 두고, '적은 날' 표시만 지워서 오래된 값으로 돌려요.
  if (data.profile.weightAt && state.date >= data.profile.weightAt) { data.profile.weightAt = null; saveData(); }
  render(); toast("체중을 저장했어요. 목표 계산에도 반영돼요.");
});

// ---------------------------------------------------------------------
// 5-6. 오늘의 목표
//    - '오늘 부족한 것'과 같은 계산(rows)을 써요. 새로 저장하는 데이터는 없어요.
//    - 부족한 양이 크면 한 번에 다 채우라고 하지 않고, 한 끼에 채울 만한 "작은 양"만 목표로 보여줘요.
//      예) 단백질이 60g 부족해도 목표는 "단백질 20g 더". 먹고 나면 다음 목표로 바뀌어요.
//    - 오늘 날짜를 볼 때만 보여요 (지난 날짜에는 숨김).
// ---------------------------------------------------------------------
// 영양소별 "한 끼에 채울 만한 양"과 반올림 단위. 숫자를 바꾸면 목표 크기가 바뀌어요.
const MINI_STEP = {
  protein: { chunk: 20, round: 5 },   // 단백질 20g
  fiber:   { chunk: 5,  round: 1 },   // 식이섬유 5g
  carbs:   { chunk: 50, round: 10 },  // 탄수화물 50g
  fat:     { chunk: 15, round: 5 },   // 지방 15g
};
function renderMiniGoals(rows, list, isToday) {
  const box = $("miniGoals");
  if (!isToday) { box.hidden = true; return; }
  // 부족한 영양소를 전부(최대 4개), 덜 채운 순서대로 보여줘요
  //   (예전에는 2개까지만 보여줬는데, 부족한 걸 한눈에 다 보이게 바꿨어요)
  const lows = rows
    .filter((r) => r.st.s === "low" && MINI_STEP[r.n.key])
    .sort((a, b) => a.eaten / a.goal - b.eaten / b.goal);
  let html = `<h2>오늘의 목표</h2>`;
  if (!lows.length) {
    // 기록이 있는데 부족한 게 없으면 칭찬, 기록이 아예 없으면 숨김
    if (!list.length) { box.hidden = true; return; }
    html += `<div class="mgoal"><b>오늘 목표를 다 채웠어요</b><span>내일도 이렇게 챙겨 봐요.</span></div>`;
  } else {
    for (const r of lows) {
      const step = MINI_STEP[r.n.key];
      const missing = r.goal - r.eaten;
      // 부족한 양과 한 끼 양 중 작은 쪽을 고르고, 보기 좋게 올림 (예: 17.3g → 20g)
      const amount = Math.max(step.round, Math.ceil(Math.min(missing, step.chunk) / step.round) * step.round);
      const tip = suggestionText(r.n.key, amount);
      // 한 줄 = 왼쪽 "단백질 +20g", 오른쪽 추천 음식 (4개가 떠도 화면이 너무 길어지지 않게)
      html += `<div class="mgoal row2"><b>${r.n.label} <em>+${amount}${r.n.unit}</em></b>${tip ? `<span>${tip}</span>` : ""}</div>`;
    }
  }
  box.innerHTML = html;
  box.hidden = false;
}

// ---------------------------------------------------------------------
// 6. 앱 시작 + 홈 화면 설치
// ---------------------------------------------------------------------
loadData();
render();
// 처음 연 날에는 내 정보부터 입력하게 "내 기준" 창을 열어줘요
if (!data.profileSet) openSheet({ step: "settings" });

// 날짜가 바뀌었는데 앱을 켜둔 채였으면, 다시 볼 때 오늘로 맞춰줘요
let lastToday = ymd(new Date());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  const now = ymd(new Date());
  if (now !== lastToday) { if (state.date === lastToday) state.date = now; lastToday = now; render(); }
});

// 서비스 워커는 진짜 앱 주소에서만 켜요
if (isInstallable && "serviceWorker" in navigator) {
  // 서비스 워커: 앱 파일을 폰에 보관해서 인터넷 없이도 열리게 해줘요 (sw.js 참고)
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
if (isInstallable) navigator.storage?.persist?.().catch(() => {});   // 폰이 기록을 함부로 지우지 않게 요청

let installEvent = null;
function showInstallBanner() {
  if (!isInstallable || isInstalled) return;
  try { if (localStorage.getItem("kkini-hide-install")) return; } catch {}
  const b = $("installBanner");
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  b.innerHTML = installEvent
    ? `<span>홈 화면에 설치하면 앱처럼 쓸 수 있어요.</span><button id="installBtn">설치</button><button class="x" id="hideInstall" aria-label="닫기">×</button>`
    : `<span>${isIOS ? "Safari 아래쪽 공유 버튼 → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요." : "브라우저 메뉴(⋮) → <b>홈 화면에 추가</b>(또는 앱 설치)를 누르면 앱처럼 쓸 수 있어요."}</span><button class="x" id="hideInstall" aria-label="닫기">×</button>`;
  b.hidden = false;
  $("installBtn")?.addEventListener("click", async () => { installEvent.prompt(); await installEvent.userChoice.catch(() => {}); installEvent = null; b.hidden = true; });
  $("hideInstall").onclick = () => { b.hidden = true; try { localStorage.setItem("kkini-hide-install", "1"); } catch {} };
}
// 안드로이드 크롬은 "설치할 수 있어요" 신호를 보내줘요 → 설치 버튼으로 연결
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; showInstallBanner(); });
showInstallBanner();
