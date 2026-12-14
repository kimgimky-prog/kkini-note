// =====================================================================
// exercise.js : 운동 탭 (운동 기록 + 소모 칼로리)
// ---------------------------------------------------------------------
// 이 파일 하나에 운동 탭이 다 들어 있어요.
//   1. 운동 목록 (운동마다 "강도" MET 값)
//   2. 저장 (새 칸 kkini-note.exercise.v1, 이 폰 안에만)
//   3. 칼로리 계산 (MET × 몸무게 × 시간)
//   4. 화면 그리기 (오늘 요약 · 자주 하는 운동 · 오늘 한 운동)
//   5. 기록 창 (운동 고르기 → 시간 입력 → 저장)
//
// app.js에 있는 $, esc, ymd, toast, state(보고 있는 날짜), data(내 기준), weights(체중 기록)를 같이 써요.
// 그래서 index.html에서 app.js 다음, spend.js 앞에 불러와요. (spend.js의 탭 바꾸기가 여기 renderExercise를 불러요)
// =====================================================================

// ---------------------------------------------------------------------
// 1. 운동 목록
//   MET = 가만히 앉아 있을 때의 몇 배로 힘을 쓰는지. (1 MET ≈ 몸무게 1kg당 1시간에 1kcal)
//   값은 공개 자료 "2024 Adult Compendium of Physical Activities"(pacompendium.com)에서 가져왔어요.
//   괄호 안 숫자는 그 자료의 활동 번호예요. 값을 바꾸고 싶으면 met 숫자만 고치면 돼요.
//   세 번째 숫자 1 → 세트·횟수 칸을 보여줘요 (근력 운동)
// ---------------------------------------------------------------------
const EX_ROWS = [
  ["걷기·달리기", [
    ["걷기 (보통, 4km/h)", 3.0],            // 17170
    ["빠르게 걷기 (5.6km/h)", 4.8],         // 17200
    ["아주 빠르게 걷기 (6.4km/h)", 5.5],    // 17220
    ["조깅 (편한 속도)", 7.5],              // 12020
    ["달리기 (8km/h)", 8.5],                // 12030
    ["달리기 (10km/h)", 9.3],               // 12050
    ["달리기 (11km/h)", 11.0],              // 12070
    ["등산", 6.0],                          // 17080
    ["계단 오르기 (천천히)", 4.5],          // 17133
    ["계단 오르기 (빠르게)", 9.3],          // 17134
    ["천국의 계단 (스텝밀)", 9.3],          // 02065
  ]],
  ["자전거·기구", [
    ["자전거 (보통)", 7.0],                 // 01014
    ["자전거 (천천히, 16~19km/h)", 6.8],    // 01020
    ["실내 자전거 (보통)", 6.8],            // 01200
    ["실내 자전거 (가볍게)", 4.0],          // 01214
    ["일립티컬 (보통)", 5.0],               // 02048
    ["로잉머신 (보통)", 5.0],               // 02071
    ["줄넘기", 11.0],                       // 02068
    ["에어로빅", 7.3],                      // 02000
  ]],
  ["근력", [
    ["웨이트 (보통)", 3.5, 1],              // 02054
    ["웨이트 (힘들게)", 6.0, 1],            // 02050
    ["맨몸운동 (팔굽혀펴기·스쿼트 등)", 3.8, 1],  // 02022
    ["맨몸운동 (힘들게, 버피 등)", 7.5, 1], // 02020
    ["서킷 트레이닝", 5.0, 1],              // 02035
  ]],
  ["요가·스트레칭", [
    ["요가", 2.3],                          // 02150
    ["필라테스", 2.8],                      // 02105
    ["스트레칭", 2.3],                      // 02101
  ]],
  ["수영", [
    ["수영 자유형 (천천히)", 5.8],          // 18240
    ["수영 (가볍게 놀기)", 6.0],            // 18310
    ["아쿠아로빅", 5.5],                    // 18355
  ]],
  ["구기·운동경기", [
    ["축구", 7.0],                          // 15610
    ["농구", 7.5],                          // 15055
    ["배드민턴", 5.5],                      // 15030
    ["탁구", 4.0],                          // 15660
    ["테니스", 6.8],                        // 15675
    ["배구 (친선)", 3.0],                   // 15720
    ["야구·소프트볼", 5.0],                 // 15620
    ["볼링", 3.8],                          // 15092
    ["골프 (걸으며)", 4.3],                 // 15265
  ]],
];
const EX_BUILTIN = EX_ROWS.flatMap(([cat, rows]) => rows.map(([name, met, st], i) => ({ id: `b-${cat}-${i}`, cat, name, met, strength: !!st })));
// 직접 등록할 때 고르는 강도
const EX_LEVELS = [["가볍게 (산책 정도)", 3.0], ["보통 (숨이 조금 참)", 5.0], ["힘들게 (말하기 힘듦)", 7.0], ["아주 힘들게 (전력)", 10.0]];
const EX_SET_MIN = 2;   // 시간을 안 적고 세트만 적으면 "세트당 2분(쉬는 시간 포함)"으로 계산해요

// ---------------------------------------------------------------------
// 2. 저장
//   모양: { logs: { "2026-12-14": [ {id, name, met, min, sets, reps, strength, bw, est} ] },
//          favs: [ {id, name, met, min, sets, reps, strength} ],    ← 자주 하는 운동
//          custom: [ {id, name, met, strength} ] }                   ← 직접 등록한 운동
//   strength = 근력 운동(세트·횟수 칸 보이기), est = 시간을 세트 수로 계산했음
//   bw = 그 기록을 계산할 때 쓴 몸무게(kg). 나중에 몸무게가 바뀌어도 지난 기록 칼로리는 그대로 남아요.
//   기존 식단 칸(kkini-note.v2)과 따로라서, 이 기능을 고치거나 지워도 식단 기록은 그대로예요.
// ---------------------------------------------------------------------
const EX_KEY = "kkini-note.exercise.v1";
function cleanEx(o) {
  const ok = (n) => Number.isFinite(Number(n)) && Number(n) > 0;
  const out = { logs: {}, favs: [], custom: [] };
  if (!o || typeof o !== "object") return out;
  for (const [k, list] of Object.entries(o.logs || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(list)) continue;
    const good = list.filter((e) => e && e.name && ok(e.met) && ok(e.min));
    if (good.length) out.logs[k] = good;
  }
  if (Array.isArray(o.favs)) out.favs = o.favs.filter((f) => f && f.name && ok(f.met));
  if (Array.isArray(o.custom)) out.custom = o.custom.filter((f) => f && f.name && ok(f.met));
  return out;
}
let EX = cleanEx(null);
try { EX = cleanEx(JSON.parse(localStorage.getItem(EX_KEY))); } catch {}
function saveEx() {
  try { localStorage.setItem(EX_KEY, JSON.stringify(EX)); }
  catch { toast("운동 기록을 폰에 저장하지 못했어요."); }
}
// 백업 파일용 (app.js의 백업 저장·불러오기가 불러요)
function exBackup() { return EX; }
function exRestore(o) { EX = cleanEx(o); saveEx(); renderExercise(); }

// ---------------------------------------------------------------------
// 3. 칼로리 계산
// ---------------------------------------------------------------------
// 그날 계산에 쓸 몸무게. app.js에 weightFor(체중 기록 반영)가 있으면 그걸 쓰고,
// 없으면 그날까지의 가장 최근 체중 기록 → ⚙ 설정 몸무게 → 키로 계산한 표준 체중 순서로 골라요.
function exWeight(date) {
  if (typeof weightFor === "function") return weightFor(date).kg;
  let last = null;
  for (const k of Object.keys(weights)) if (k <= date && (!last || k > last)) last = k;
  if (last) return weights[last];
  return data.profile.weight || guessWeight(data.profile);
}
// 소모 kcal = MET × 몸무게(kg) × 시간(시간 단위)
const exKcal = (met, kg, min) => Math.round(met * kg * (min / 60));
const exOf = (date) => EX.logs[date] || [];
const exTotal = (date) => exOf(date).reduce((s, e) => s + exKcal(e.met, e.bw, e.min), 0);
const exAll = () => [...EX.custom.map((f) => ({ ...f, cat: "내가 등록한 운동", custom: true })), ...EX_BUILTIN];

// ---------------------------------------------------------------------
// 4. 화면 그리기
// ---------------------------------------------------------------------
// 운동 탭 칸과 "+ 운동 기록" 버튼, 기록 창을 만들어 붙여요 (index.html은 칸 자리만 있어요)
document.body.insertAdjacentHTML("beforeend",
  `<button class="fab" id="exFab">+ 운동 기록</button>
   <div class="scrim" id="exScrim" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="exTitle" id="exSheet"></div></div>`);

function exDetail(e) {
  const bits = [`${e.min}분${e.est ? "(세트로 계산)" : ""}`];
  if (e.sets) bits.push(`${e.sets}세트${e.reps ? ` × ${e.reps}회` : ""}`);
  return bits.join(" · ");
}
function renderExercise() {
  if ($("exView").hidden) return;
  const date = state.date;
  const burned = exTotal(date);
  const eaten = totalsOf(entriesOf(date)).kcal;
  const goal = (typeof goalFor === "function" ? goalFor(date) : calcTargets(data.profile)).kcal;
  // 이번 주(월~일) 합계
  const d = parseYmd(date); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  let weekKcal = 0, weekDays = 0;
  for (let i = 0; i < 7; i++) {
    const k = ymd(d); const t = exTotal(k);
    if (exOf(k).length) { weekKcal += t; weekDays++; }
    d.setDate(d.getDate() + 1);
  }
  const list = exOf(date);
  $("exView").innerHTML = `
    <section class="readout" aria-label="운동 소모 칼로리">
      <div class="kcalrow">
        <div><div class="label">운동으로 쓴 열량</div><div class="kcalbig">${fmtInt(burned)}<small>kcal</small></div></div>
        <div class="kcalgoal">먹은 열량 <b>${fmtInt(eaten)}</b> kcal<br>먹을 목표 <b>${fmtInt(goal)}</b> kcal</div>
      </div>
      <p class="remain">이번 주 ${weekDays}일 운동 · 모두 ${fmtInt(weekKcal)} kcal</p>
    </section>
    <section class="panel">
      <h4>자주 하는 운동 · <span style="font-weight:400">누르면 바로 기록돼요</span></h4>
      ${EX.favs.length ? `<div class="exfavs">${EX.favs.map((f) => `
        <div class="exfav"><button class="exfav-go" data-exfav="${esc(f.id)}"><b>${esc(f.name)}</b><span>${f.min}분${f.sets ? ` · ${f.sets}세트` : ""}</span></button>
        <button class="del" data-exfav-edit="${esc(f.id)}" aria-label="${esc(f.name)} 고치기">✎</button></div>`).join("")}</div>`
        : `<p class="hint">운동을 기록할 때 "자주 하는 운동에 넣기"를 켜면 여기에 생겨요.</p>`}
    </section>
    <section class="meal">
      <div class="mealhead"><div><h2>${date === ymd(new Date()) ? "오늘" : "이날"} 한 운동</h2><span class="sub num">${list.length ? fmtInt(burned) + " kcal" : ""}</span></div>
        <button class="addmini" data-exadd>+ 운동</button></div>
      ${list.length ? `<ul class="items">${list.map((e) => `
        <li class="item">
          <button class="open" data-exedit="${esc(e.id)}"><b>${esc(e.name)}</b><span class="num">${exDetail(e)}</span></button>
          <div class="kc">${fmtInt(exKcal(e.met, e.bw, e.min))}<small> kcal</small></div>
          <button class="del" data-exdel="${esc(e.id)}" aria-label="${esc(e.name)} 지우기">×</button>
        </li>`).join("")}</ul>` : `<p class="empty">아직 기록이 없어요.</p>`}
    </section>
    <p class="hint">계산: 운동 강도(MET) × 몸무게 ${r1(exWeight(date))}kg × 시간. 사람마다 실제와 차이가 있어요.
      ⚙ 설정의 '운동량'에 평소 운동이 이미 들어 있어서, 먹을 목표에는 더하지 않고 나란히 보여만 줘요.</p>`;
}

// 탭 버튼·날짜 넘기기를 누르면 운동 탭도 다시 그려요 (app.js의 처리 다음에 실행돼요)
["prevDay", "nextDay", "todayBtn"].forEach((id) => $(id).addEventListener("click", renderExercise));
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") renderExercise(); });
// ⚙ 내 기준 창에서 몸무게 등을 바꾸면 계산도 바뀌니까, 그 창에서 버튼을 누른 뒤에도 다시 그려요
$("sheet").addEventListener("click", () => setTimeout(renderExercise, 0));

// 운동 탭 안의 버튼들
let exArmed = null;   // 지우기 버튼은 두 번 눌러야 지워져요 (실수 방지)
$("exView").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.exadd !== undefined) return openEx({ step: "pick" });
  if (b.dataset.exedit) { const e = exOf(state.date).find((x) => x.id === b.dataset.exedit); if (e) openEx({ step: "form", item: e, editId: e.id }); return; }
  if (b.dataset.exfavEdit) { const f = EX.favs.find((x) => x.id === b.dataset.exfavEdit); if (f) openEx({ step: "form", item: f, favId: f.id }); return; }
  if (b.dataset.exfav) {
    const f = EX.favs.find((x) => x.id === b.dataset.exfav); if (!f) return;
    addLog({ name: f.name, met: f.met, min: f.min, sets: f.sets || null, reps: f.reps || null, strength: !!f.strength, est: !!f.est });
    toast(`${f.name} ${f.min}분 기록했어요.`); return;
  }
  if (b.dataset.exdel) {
    if (exArmed !== b.dataset.exdel) { exArmed = b.dataset.exdel; b.textContent = "지우기"; b.classList.add("armed"); return; }
    EX.logs[state.date] = exOf(state.date).filter((e) => e.id !== b.dataset.exdel);
    if (!EX.logs[state.date].length) delete EX.logs[state.date];
    exArmed = null; saveEx(); renderExercise(); toast("운동 기록을 지웠어요.");
  }
});
$("exFab").addEventListener("click", () => openEx({ step: "pick" }));

function addLog(e) {
  const list = EX.logs[state.date] || (EX.logs[state.date] = []);
  list.push({ id: newId(), ...e, bw: r1(exWeight(state.date)) });
  saveEx(); renderExercise();
}

// ---------------------------------------------------------------------
// 5. 기록 창
//   step "pick"(운동 고르기) → "form"(시간·세트 입력) / "custom"(목록에 없는 운동 등록)
// ---------------------------------------------------------------------
let ex = {};
function openEx(o) {
  ex = { query: "", ...o };
  $("exScrim").hidden = false; document.body.classList.add("locked");
  drawEx();
  if (ex.step === "pick") setTimeout(() => $("exQ")?.focus(), 50);
}
function closeEx() { $("exScrim").hidden = true; document.body.classList.remove("locked"); }
$("exScrim").addEventListener("click", (ev) => { if (ev.target === $("exScrim")) closeEx(); });

function exHead(t) { return `<div class="sheethead"><h3 id="exTitle">${t}</h3><button class="iconbtn" data-x="close" aria-label="닫기">×</button></div>`; }
function exResults() {
  const q = squash(ex.query);
  const hit = (f) => !q || squash(f.name).includes(q) || chosung(f.name).includes(q);
  const cats = [...new Set(exAll().map((f) => f.cat))];
  const html = cats.map((c) => {
    const rows = exAll().filter((f) => f.cat === c && hit(f));
    return rows.length ? `<h4 class="excat">${esc(c)}</h4><div class="foodlist">${rows.map((f) =>
      `<button class="food" data-expick="${esc(f.id)}"><b>${esc(f.name)}</b><span>MET ${f.met}</span></button>`).join("")}</div>` : "";
  }).join("");
  return html || `<p class="hint">찾는 운동이 없어요. 아래에서 직접 등록해 보세요.</p>`;
}
function drawEx() {
  const s = $("exSheet");
  if (ex.step === "pick") {
    s.innerHTML = exHead("어떤 운동을 했나요?") +
      `<input class="search" id="exQ" type="search" placeholder="운동 이름 (예: 달리기, ㄷㄹㄱ)" value="${esc(ex.query)}" aria-label="운동 이름 검색" autocomplete="off">
       <div id="exResults">${exResults()}</div>
       <button class="linkbtn" data-x="custom">+ 목록에 없는 운동 직접 등록하기</button>`;
  } else if (ex.step === "custom") {
    s.innerHTML = exHead("목록에 없는 운동 등록") + `<form class="form" id="exCustomForm">
      <label class="full">운동 이름<input id="exc-name" maxlength="30" required placeholder="예: 클라이밍"></label>
      <label class="full">강도<select id="exc-lv">${EX_LEVELS.map(([t, m], i) => `<option value="${m}" ${i === 1 ? "selected" : ""}>${t} · MET ${m}</option>`).join("")}</select></label>
      <label class="full"><span><input type="checkbox" id="exc-sets"> 세트·횟수로 하는 운동이에요</span></label>
      <div class="row full"><button type="button" class="btn" data-x="back">← 목록</button><button class="btn primary">등록하고 기록하기</button></div>
    </form>`;
  } else {
    const it = ex.item;
    const title = ex.editId ? "운동 기록 고치기" : ex.favId ? "자주 하는 운동 고치기" : "운동 기록";
    s.innerHTML = exHead(title) + `<div class="panel">
      <p class="foodtitle">${esc(it.name)} <span class="hint">MET ${it.met}</span></p>
      <div class="qtyrow"><div class="qtyin"><input id="exMin" type="number" inputmode="numeric" min="0" step="1" value="${it.est ? "" : it.min ?? ""}" placeholder="30" aria-label="운동한 시간"><span>분</span></div>
        <div class="quick">${[10, 20, 30, 45, 60].map((v) => `<button data-exmin="${v}">${v}</button>`).join("")}</div></div>
      ${it.strength ? `<div class="form"><label>세트<input class="mono" id="exSets" type="number" inputmode="numeric" min="0" value="${it.sets ?? ""}"></label>
        <label>횟수 (한 세트)<input class="mono" id="exReps" type="number" inputmode="numeric" min="0" value="${it.reps ?? ""}"></label>
        <p class="hint full">시간을 비우고 세트만 적으면 세트당 ${EX_SET_MIN}분(쉬는 시간 포함)으로 계산해요.</p></div>` : ""}
      <div class="calc" id="exCalc"></div>
      ${ex.favId ? "" : `<label class="exfavchk"><input type="checkbox" id="exFavChk" ${EX.favs.some((f) => f.name === it.name) ? "checked disabled" : ""}> 자주 하는 운동에 넣기${EX.favs.some((f) => f.name === it.name) ? " (이미 있어요)" : ""}</label>`}
      ${it.custom && !ex.editId ? `<button class="btn danger" data-x="del-custom">${ex.armCustom ? "한 번 더 누르면 목록에서 지워요" : "내가 등록한 운동 목록에서 지우기"}</button>` : ""}
      <div class="row">
        ${ex.editId ? `<button class="btn danger" data-x="del-log">지우기</button>` : ex.favId ? `<button class="btn danger" data-x="del-fav">${ex.armFav ? "한 번 더 누르면 지워요" : "목록에서 빼기"}</button>` : `<button class="btn" data-x="back">← 다른 운동</button>`}
        <button class="btn primary" id="exSave" data-x="save">${ex.editId || ex.favId ? "고친 내용 저장" : "기록하기"}</button>
      </div></div>`;
    exCalc();
  }
}
// 입력 칸에서 시간·세트를 읽어요. 시간이 비면 세트 × 2분
function exInputs() {
  const min = Math.round(Number($("exMin").value) || 0);
  const sets = Math.round(Number($("exSets")?.value) || 0) || null;
  const reps = Math.round(Number($("exReps")?.value) || 0) || null;
  if (min > 0) return { min, sets, reps, est: false };
  if (sets) return { min: sets * EX_SET_MIN, sets, reps, est: true };
  return { min: 0, sets, reps, est: false };
}
function exCalc() {
  const v = exInputs();
  const kg = ex.editId ? ex.item.bw : r1(exWeight(state.date));
  $("exSave").disabled = v.min <= 0;
  $("exCalc").innerHTML = v.min > 0
    ? `<span class="big">${fmtInt(exKcal(ex.item.met, kg, v.min))}<small> kcal</small></span>
       <span class="formula">MET ${ex.item.met} × ${kg}kg × ${v.min}분 ÷ 60</span>`
    : `<span class="line">운동한 시간을 적으면 계산해 드려요.</span>`;
}

$("exSheet").addEventListener("input", (ev) => {
  if (ev.target.id === "exQ") { ex.query = ev.target.value; $("exResults").innerHTML = exResults(); }
  if (["exMin", "exSets", "exReps"].includes(ev.target.id)) exCalc();
});
$("exSheet").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const name = $("exc-name").value.trim();
  if (!name) return;
  const f = { id: newId(), name, met: Number($("exc-lv").value), strength: $("exc-sets").checked };
  EX.custom.unshift(f); saveEx();
  ex = { step: "form", item: { ...f, custom: true } }; drawEx();
});
$("exSheet").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.expick) { const f = exAll().find((x) => x.id === b.dataset.expick); if (f) { ex = { step: "form", item: f }; drawEx(); } return; }
  if (b.dataset.exmin) { $("exMin").value = b.dataset.exmin; exCalc(); return; }
  const act = b.dataset.x;
  if (act === "close") closeEx();
  else if (act === "back") { ex = { step: "pick", query: "" }; drawEx(); }
  else if (act === "custom") { ex = { step: "custom" }; drawEx(); }
  else if (act === "del-custom") {
    if (!ex.armCustom) { ex.armCustom = true; drawEx(); return; }
    EX.custom = EX.custom.filter((f) => f.id !== ex.item.id); saveEx();
    ex = { step: "pick", query: "" }; drawEx(); toast("등록한 운동을 지웠어요. 지난 기록은 그대로예요.");
  } else if (act === "del-log") {
    EX.logs[state.date] = exOf(state.date).filter((e) => e.id !== ex.editId);
    if (!EX.logs[state.date].length) delete EX.logs[state.date];
    saveEx(); closeEx(); renderExercise(); toast("운동 기록을 지웠어요.");
  } else if (act === "del-fav") {
    if (!ex.armFav) { ex.armFav = true; drawEx(); return; }
    EX.favs = EX.favs.filter((f) => f.id !== ex.favId); saveEx(); closeEx(); renderExercise(); toast("자주 하는 운동에서 뺐어요.");
  } else if (act === "save") {
    const v = exInputs(); if (v.min <= 0) return;
    const it = ex.item;
    if (ex.editId) {
      Object.assign(exOf(state.date).find((e) => e.id === ex.editId), v);
      toast("고친 내용을 저장했어요.");
    } else if (ex.favId) {
      Object.assign(EX.favs.find((f) => f.id === ex.favId), v);
      toast("자주 하는 운동을 고쳤어요.");
    } else {
      addLog({ name: it.name, met: it.met, strength: !!it.strength, ...v });
      if ($("exFavChk")?.checked && !EX.favs.some((f) => f.name === it.name)) EX.favs.push({ id: newId(), name: it.name, met: it.met, strength: !!it.strength, ...v });
      toast(`${it.name} ${v.min}분 · ${fmtInt(exKcal(it.met, r1(exWeight(state.date)), v.min))}kcal 기록했어요.`);
    }
    saveEx(); closeEx(); renderExercise();
  }
});
