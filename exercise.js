// =====================================================================
// exercise.js : 운동 탭 (운동 기록 + 소모 칼로리 + 웨이트 상세 기록)
// ---------------------------------------------------------------------
// 이 파일 하나에 운동 탭이 다 들어 있어요.
//   1. 운동 목록 (운동마다 "강도" MET 값, 웨이트는 부위별)
//   2. 저장 (칸 kkini-note.exercise.v1, 이 폰 안에만)
//   3. 칼로리 계산 (MET × 몸무게 × 시간)
//   4. 웨이트 계산 (지난 기록, 추정 1RM, 최고 기록)
//   5. 화면 그리기 (오늘 요약 · 루틴 · 자주 하는 운동 · 오늘 한 운동 · 최고 기록)
//   6. 기록 창 (운동 고르기 → 시간 입력 / 웨이트 세트 입력 → 저장)
//
// app.js에 있는 $, esc, ymd, toast, state(보고 있는 날짜), data(내 기준), weights(체중 기록)를 같이 써요.
// 그래서 index.html에서 app.js 다음, spend.js 앞에 불러와요. (spend.js의 탭 바꾸기가 여기 renderExercise를 불러요)
// =====================================================================

// ---------------------------------------------------------------------
// 1. 운동 목록
//   MET = 가만히 앉아 있을 때의 몇 배로 힘을 쓰는지. (1 MET ≈ 몸무게 1kg당 1시간에 1kcal)
//   값은 공개 자료 "2024 Adult Compendium of Physical Activities"(pacompendium.com)에서 가져왔어요.
//   괄호 안 숫자는 그 자료의 활동 번호예요. 값을 바꾸고 싶으면 met 숫자만 고치면 돼요.
//   세 번째 숫자 1 → 세트·횟수 칸을 보여줘요 (간단한 근력 운동)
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
  ["근력 (간단히: 세트·횟수만)", [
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

// 웨이트 운동 (세트마다 무게·횟수를 적는 운동). 부위별로 묶었어요.
//   칼로리는 운동마다 따로가 아니라, 기록할 때 고르는 강도로 계산해요:
//   보통 3.5 (02054 웨이트 보통) / 힘들게 6.0 (02050 웨이트 힘들게) — 위 근력 목록과 같은 값이에요.
//   맨몸으로 하는 운동(턱걸이·딥스 등)은 무게 칸에 "더 단 무게"를 적고, 맨몸이면 0을 적어요.
const EX_PARTS = ["가슴", "등", "하체", "어깨", "팔", "복근", "전신", "기타"];
const EX_LIFT_LEVELS = [["보통", 3.5], ["힘들게", 6.0]];
const EX_LIFT_ROWS = [
  ["가슴", ["벤치프레스", "인클라인 벤치프레스", "덤벨 벤치프레스", "인클라인 덤벨 프레스", "덤벨 플라이", "체스트 프레스 머신", "펙덱 플라이", "케이블 크로스오버", "딥스", "팔굽혀펴기"]],
  ["등", ["데드리프트", "랫풀다운", "턱걸이 (풀업)", "바벨 로우", "덤벨 로우", "시티드 케이블 로우", "티바 로우", "원암 머신 로우", "백 익스텐션"]],
  ["하체", ["스쿼트", "레그 프레스", "핵 스쿼트", "런지", "불가리안 스플릿 스쿼트", "루마니안 데드리프트", "레그 익스텐션", "레그 컬", "힙 쓰러스트", "카프 레이즈"]],
  ["어깨", ["오버헤드 프레스", "덤벨 숄더 프레스", "숄더 프레스 머신", "사이드 레터럴 레이즈", "프론트 레이즈", "리어 델트 플라이", "페이스 풀", "업라이트 로우", "슈러그"]],
  ["팔", ["바벨 컬", "덤벨 컬", "해머 컬", "프리처 컬", "케이블 푸시다운", "라잉 트라이셉스 익스텐션", "오버헤드 트라이셉스 익스텐션", "클로즈그립 벤치프레스"]],
  ["복근", ["크런치", "케이블 크런치", "행잉 레그 레이즈", "레그 레이즈", "앱 롤아웃"]],
];
// 웨이트는 이름으로 구별해요(id도 이름으로 만들어서, 목록 순서를 바꿔도 지난 기록과 이어져요)
const EX_LIFTS = EX_LIFT_ROWS.flatMap(([part, names]) => names.map((name) => ({
  id: `w-${name}`, cat: `웨이트 · ${part}`, name, part, met: EX_LIFT_LEVELS[0][1], strength: true, lift: true })));

const EX_BASIC = EX_ROWS.flatMap(([cat, rows]) => rows.map(([name, met, st], i) => ({ id: `b-${cat}-${i}`, cat, name, met, strength: !!st })));
// 고르는 목록 순서: 걷기·달리기, 자전거·기구 → 웨이트(부위별) → 나머지
const EX_BUILTIN = [...EX_BASIC.filter((f) => f.cat === EX_ROWS[0][0] || f.cat === EX_ROWS[1][0]), ...EX_LIFTS,
  ...EX_BASIC.filter((f) => f.cat !== EX_ROWS[0][0] && f.cat !== EX_ROWS[1][0])];
// 직접 등록할 때 고르는 강도 (웨이트가 아닌 운동)
const EX_LEVELS = [["가볍게 (산책 정도)", 3.0], ["보통 (숨이 조금 참)", 5.0], ["힘들게 (말하기 힘듦)", 7.0], ["아주 힘들게 (전력)", 10.0]];
const EX_SET_MIN = 2;   // 시간을 안 적고 세트만 적으면 "세트당 2분(쉬는 시간 포함)"으로 계산해요
const EX_1RM_MAX_REPS = 12;   // 추정 1RM은 12회 이하 세트로만 계산해요 (횟수가 많으면 오차가 커요)

// ---------------------------------------------------------------------
// 2. 저장
//   모양: { logs: { "2026-12-14": [ 기록, ... ] },
//          favs: [ {id, name, met, min, sets, reps, strength} ],    ← 자주 하는 운동
//          custom: [ {id, name, met, strength, lift, part} ],        ← 직접 등록한 운동
//          routines: [ {id, name, items: [ {name, part, cid, met} ]} ] }  ← 루틴 (웨이트 묶음)
//   기록 하나: {id, name, met, min, sets, reps, strength, bw, est}
//     + 웨이트면 lift:true, part(부위), wsets:[{kg, reps}] (세트마다 무게·횟수), cid(직접 등록한 운동이면 그 id)
//     + plan:true 는 루틴으로 불러와서 "할 차례"인 기록 (아직 안 한 것이라 칼로리·최고 기록에 안 들어가요)
//   strength = 세트·횟수 칸 보이기, est = 시간을 세트 수로 계산했음
//   bw = 그 기록을 계산할 때 쓴 몸무게(kg). 나중에 몸무게가 바뀌어도 지난 기록 칼로리는 그대로 남아요.
//
//   ▶ 옛 기록과의 호환: 새 칸(lift, part, wsets, cid, plan, routines)은 "있으면 쓰고, 없으면 기본값"이에요.
//     예전에 저장한 기록은 이 칸들이 없을 뿐 그대로 읽히고, 아래 cleanEx가 빈 routines 등을 채워 줘요.
//     저장 칸 이름(kkini-note.exercise.v1)은 바꾸지 않아요 (바꾸면 예전 기록이 안 보여요).
// ---------------------------------------------------------------------
const EX_KEY = "kkini-note.exercise.v1";
function cleanEx(o) {
  const ok = (n) => Number.isFinite(Number(n)) && Number(n) > 0;
  const out = { logs: {}, favs: [], custom: [], routines: [] };
  if (!o || typeof o !== "object") return out;
  for (const [k, list] of Object.entries(o.logs || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(list)) continue;
    // "할 차례"(plan) 기록은 아직 시간이 0일 수 있어서 시간 검사를 빼요
    const good = list.filter((e) => e && e.name && ok(e.met) && (ok(e.min) || e.plan)).map(cleanLog);
    if (good.length) out.logs[k] = good;
  }
  if (Array.isArray(o.favs)) out.favs = o.favs.filter((f) => f && f.name && ok(f.met));
  if (Array.isArray(o.custom)) out.custom = o.custom.filter((f) => f && f.name && ok(f.met))
    .map((f) => (f.lift ? { ...f, strength: true, part: EX_PARTS.includes(f.part) ? f.part : "기타" } : f));
  if (Array.isArray(o.routines)) out.routines = o.routines
    .filter((r) => r && r.id && r.name && Array.isArray(r.items))
    .map((r) => ({ id: r.id, name: String(r.name), items: r.items.filter((i) => i && i.name && ok(i.met)) }));
  return out;
}
// 웨이트 기록의 세트 목록을 정리해요 (무게는 0 이상, 횟수는 1 이상인 세트만)
function cleanLog(e) {
  if (!e.lift) return e;
  const wsets = (Array.isArray(e.wsets) ? e.wsets : [])
    .map((s) => ({ kg: r1(Math.max(0, Number(s?.kg) || 0)), reps: Math.round(Number(s?.reps) || 0) }))
    .filter((s) => s.reps > 0);
  return { ...e, strength: true, wsets };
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
const exDone = (date) => exOf(date).filter((e) => !e.plan);   // "할 차례"는 빼고 실제로 한 것만
const exTotal = (date) => exDone(date).reduce((s, e) => s + exKcal(e.met, e.bw, e.min), 0);
const exAll = () => [...EX.custom.map((f) => ({ ...f, cat: "내가 등록한 운동", custom: true, cid: f.id })), ...EX_BUILTIN];

// ---------------------------------------------------------------------
// 4. 웨이트 계산
// ---------------------------------------------------------------------
// 같은 운동인지: 직접 등록한 운동은 id(cid)로, 기본 운동은 이름으로 비교해요.
// (직접 등록한 운동은 이름을 고쳐도 지난 기록과 계속 이어지게 하려고 id를 같이 저장해요)
const sameEx = (a, b) => (a.cid && b.cid ? a.cid === b.cid : a.name === b.name);
const exKeyOf = (e) => (e.cid ? `c:${e.cid}` : `n:${e.name}`);
// 추정 1RM (한 번에 들 수 있는 최대 무게 추정). 많이 쓰는 Epley 공식: 무게 × (1 + 횟수 ÷ 30)
//   1회면 그 무게 그대로, 12회 넘는 세트는 오차가 커서 빼요. 무게 0(맨몸)도 빼요.
function e1rm(kg, reps) {
  if (!(kg > 0) || !(reps > 0) || reps > EX_1RM_MAX_REPS) return 0;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}
// 기록 한 번(세션)의 요약: 최대 무게, 가장 높은 추정 1RM, 볼륨(무게×횟수 합), 최다 횟수
function liftStats(wsets) {
  const s = { maxKg: 0, best1rm: 0, volume: 0, maxReps: 0, topSet: null };
  for (const w of wsets || []) {
    if (w.kg > s.maxKg || (w.kg === s.maxKg && (!s.topSet || w.reps > s.topSet.reps))) { s.maxKg = w.kg; s.topSet = w; }
    s.best1rm = Math.max(s.best1rm, e1rm(w.kg, w.reps));
    s.volume += w.kg * w.reps;
    s.maxReps = Math.max(s.maxReps, w.reps);
  }
  s.best1rm = r1(s.best1rm); s.volume = Math.round(s.volume);
  return s;
}
// 이 운동을 한 기록 전부 (최근 것이 앞). skipId = 지금 고치는 기록은 빼기, upTo = 그 날짜까지만
function liftHistory(item, { skipId = null, upTo = null } = {}) {
  const out = [];
  for (const [date, list] of Object.entries(EX.logs)) {
    if (upTo && date > upTo) continue;
    list.forEach((e, i) => {
      if (e.lift && !e.plan && e.id !== skipId && e.wsets?.length && sameEx(e, item)) out.push({ date, i, e });
    });
  }
  return out.sort((a, b) => (a.date === b.date ? b.i - a.i : a.date < b.date ? 1 : -1));
}
// 지금까지 최고 기록 (최대 무게, 최고 추정 1RM, 최다 횟수, 최고 볼륨과 그 날짜)
function liftBest(hist) {
  const b = { maxKg: 0, maxKgAt: null, best1rm: 0, best1rmAt: null, maxReps: 0, volume: 0, volumeAt: null };
  for (const { date, e } of hist) {
    const s = liftStats(e.wsets);
    if (s.maxKg > b.maxKg) { b.maxKg = s.maxKg; b.maxKgAt = date; }
    if (s.best1rm > b.best1rm) { b.best1rm = s.best1rm; b.best1rmAt = date; }
    if (s.volume > b.volume) { b.volume = s.volume; b.volumeAt = date; }
    b.maxReps = Math.max(b.maxReps, s.maxReps);
  }
  return b;
}
const fmtKg = (n) => `${r1(n)}`;
const setsText = (wsets) => wsets.map((w) => `${fmtKg(w.kg)}×${w.reps}`).join(", ");
const shortDate = (k) => { const d = parseYmd(k); return `${d.getMonth() + 1}/${d.getDate()}`; };
// 한 번이라도 기록한 웨이트 운동 목록 (최근에 한 순서)
function liftsDone() {
  const map = new Map();
  for (const [date, list] of Object.entries(EX.logs)) for (const e of list) {
    if (!e.lift || e.plan || !e.wsets?.length) continue;
    const k = exKeyOf(e), cur = map.get(k);
    if (!cur || date > cur.last) map.set(k, { key: k, name: e.name, part: e.part, cid: e.cid || null, last: date });
  }
  return [...map.values()].sort((a, b) => (a.last < b.last ? 1 : -1));
}

// ---------------------------------------------------------------------
// 5. 화면 그리기
// ---------------------------------------------------------------------
// 운동 탭 칸과 "+ 운동 기록" 버튼, 기록 창을 만들어 붙여요 (index.html은 칸 자리만 있어요)
document.body.insertAdjacentHTML("beforeend",
  `<button class="fab" id="exFab">+ 운동 기록</button>
   <div class="scrim" id="exScrim" hidden><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="exTitle" id="exSheet"></div></div>`);

function exDetail(e) {
  if (e.lift) {
    if (e.plan) {
      return e.wsets.length ? `할 차례 · 지난번 ${setsText(e.wsets)}` : "할 차례 · 눌러서 세트를 적어요";
    }
    const s = liftStats(e.wsets);
    const bits = [`${e.wsets.length}세트`];
    if (s.topSet) bits.push(`최고 ${fmtKg(s.topSet.kg)}kg×${s.topSet.reps}`);
    if (s.volume) bits.push(`볼륨 ${fmtInt(s.volume)}kg`);
    bits.push(`${e.min}분${e.est ? "(세트로 계산)" : ""}`);
    return bits.join(" · ");
  }
  const bits = [`${e.min}분${e.est ? "(세트로 계산)" : ""}`];
  if (e.sets) bits.push(`${e.sets}세트${e.reps ? ` × ${e.reps}회` : ""}`);
  return bits.join(" · ");
}
let exShowAllRec = false;   // 최고 기록 목록을 전부 펼쳤는지
function recordsHtml() {
  const done = liftsDone();
  if (!done.length) return `<p class="hint">웨이트를 세트마다 무게·횟수로 기록하면, 운동마다 최고 기록이 여기에 모여요.</p>`;
  const shown = exShowAllRec ? done : done.slice(0, 6);
  return `<div class="foodlist">${shown.map((d) => {
    const b = liftBest(liftHistory(d));
    const main = b.best1rm ? `추정 1RM ${fmtKg(b.best1rm)}kg` : `최다 ${b.maxReps}회`;
    return `<button class="food" data-exrec="${esc(d.key)}"><b>${esc(d.name)}<small class="expart">${esc(d.part || "")}</small></b>
      <span>${b.maxKg ? `최대 ${fmtKg(b.maxKg)}kg · ` : ""}${main}</span></button>`;
  }).join("")}</div>
  ${done.length > 6 ? `<button class="linkbtn" data-exrecall>${exShowAllRec ? "접기" : `모두 보기 (${done.length}개)`}</button>` : ""}`;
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
    if (exDone(k).length) { weekKcal += t; weekDays++; }
    d.setDate(d.getDate() + 1);
  }
  const list = exOf(date);
  const hasLift = list.some((e) => e.lift && (e.wsets.length || e.plan));
  $("exView").innerHTML = `
    <section class="readout" aria-label="운동 소모 칼로리">
      <div class="kcalrow">
        <div><div class="label">운동으로 쓴 열량</div><div class="kcalbig">${fmtInt(burned)}<small>kcal</small></div></div>
        <div class="kcalgoal">먹은 열량 <b>${fmtInt(eaten)}</b> kcal<br>먹을 목표 <b>${fmtInt(goal)}</b> kcal</div>
      </div>
      <p class="remain">이번 주 ${weekDays}일 운동 · 모두 ${fmtInt(weekKcal)} kcal</p>
    </section>
    <section class="panel">
      <div class="exhead"><h4>루틴 · <span style="font-weight:400">누르면 ${date === ymd(new Date()) ? "오늘" : "이날"}에 불러와요</span></h4>
        <button class="addmini" data-exrtnew>+ 새 루틴</button></div>
      ${EX.routines.length ? `<div class="exfavs">${EX.routines.map((r) => `
        <div class="exfav"><button class="exfav-go" data-exrt="${esc(r.id)}"><b>${esc(r.name)}</b><span>${r.items.length}개 운동</span></button>
        <button class="del" data-exrt-edit="${esc(r.id)}" aria-label="${esc(r.name)} 고치기">✎</button></div>`).join("")}</div>`
        : `<p class="hint">"가슴 날", "등 날"처럼 자주 하는 웨이트 묶음을 저장해 두면, 한 번에 불러와서 지난번 무게를 보며 기록할 수 있어요.</p>`}
    </section>
    <section class="panel">
      <h4>자주 하는 운동 · <span style="font-weight:400">누르면 바로 기록돼요</span></h4>
      ${EX.favs.length ? `<div class="exfavs">${EX.favs.map((f) => `
        <div class="exfav"><button class="exfav-go" data-exfav="${esc(f.id)}"><b>${esc(f.name)}</b><span>${f.min}분${f.sets ? ` · ${f.sets}세트` : ""}</span></button>
        <button class="del" data-exfav-edit="${esc(f.id)}" aria-label="${esc(f.name)} 고치기">✎</button></div>`).join("")}</div>`
        : `<p class="hint">운동을 기록할 때 "자주 하는 운동에 넣기"를 켜면 여기에 생겨요. (웨이트는 위 루틴을 써요)</p>`}
    </section>
    <section class="meal">
      <div class="mealhead"><div><h2>${date === ymd(new Date()) ? "오늘" : "이날"} 한 운동</h2><span class="sub num">${burned ? fmtInt(burned) + " kcal" : ""}</span></div>
        <button class="addmini" data-exadd>+ 운동</button></div>
      ${list.length ? `<ul class="items">${list.map((e) => `
        <li class="item${e.plan ? " explan" : ""}">
          <button class="open" data-exedit="${esc(e.id)}"><b>${esc(e.name)}</b><span class="num">${esc(exDetail(e))}</span></button>
          <div class="kc">${e.plan ? `<small>할 차례</small>` : `${fmtInt(exKcal(e.met, e.bw, e.min))}<small> kcal</small>`}</div>
          <button class="del" data-exdel="${esc(e.id)}" aria-label="${esc(e.name)} 지우기">×</button>
        </li>`).join("")}</ul>` : `<p class="empty">아직 기록이 없어요.</p>`}
      ${hasLift ? `<button class="linkbtn exsavert" data-exrtfromday>이날 웨이트를 루틴으로 저장</button>` : ""}
    </section>
    <section class="panel">
      <h4>웨이트 최고 기록 · <span style="font-weight:400">누르면 추세 그래프</span></h4>
      ${recordsHtml()}
    </section>
    <p class="hint">계산: 운동 강도(MET) × 몸무게 ${r1(exWeight(date))}kg × 시간. 사람마다 실제와 차이가 있어요.
      웨이트는 시간을 안 적으면 세트당 ${EX_SET_MIN}분(쉬는 시간 포함)으로 쳐요. 추정 1RM은 ${EX_1RM_MAX_REPS}회 이하 세트로 계산한 참고값이에요.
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
  if (b.dataset.exedit) {
    const e = exOf(state.date).find((x) => x.id === b.dataset.exedit); if (!e) return;
    if (e.lift) return openEx({ step: "lift", item: e, editId: e.id, rows: liftRowsFrom(e) });
    return openEx({ step: "form", item: e, editId: e.id });
  }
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
    return;
  }
  // 루틴
  if (b.dataset.exrt) return loadRoutine(b.dataset.exrt);
  if (b.dataset.exrtEdit) {
    const r = EX.routines.find((x) => x.id === b.dataset.exrtEdit);
    if (r) openEx({ step: "routine", rt: { id: r.id, name: r.name, items: r.items.map((i) => ({ ...i })) } });
    return;
  }
  if (b.dataset.exrtnew !== undefined) return openEx({ step: "routine", rt: { id: null, name: "", items: [] } });
  if (b.dataset.exrtfromday !== undefined) {
    // 이날 한(또는 할 차례인) 웨이트를 순서대로, 같은 운동은 한 번만
    const items = [];
    for (const e of exOf(state.date)) if (e.lift && !items.some((i) => sameEx(i, e))) items.push(rtItem(e));
    return openEx({ step: "routine", rt: { id: null, name: "", items } });
  }
  // 최고 기록
  if (b.dataset.exrec) { const d = liftsDone().find((x) => x.key === b.dataset.exrec); if (d) openEx({ step: "rec", item: d, metric: "1rm" }); return; }
  if (b.dataset.exrecall !== undefined) { exShowAllRec = !exShowAllRec; renderExercise(); }
});
$("exFab").addEventListener("click", () => openEx({ step: "pick" }));

function addLog(e) {
  const list = EX.logs[state.date] || (EX.logs[state.date] = []);
  const rec = { id: newId(), ...e, bw: r1(exWeight(state.date)) };
  list.push(rec);
  saveEx(); renderExercise();
  return rec;
}

// 루틴에 넣는 운동 한 줄 (이름·부위·강도, 직접 등록한 운동이면 그 id)
const rtItem = (e) => ({ name: e.name, part: e.part || "기타", met: e.met, ...(e.cid ? { cid: e.cid } : {}) });
// 루틴 불러오기: 운동마다 "할 차례" 기록을 만들고, 지난번 세트(무게·횟수)를 미리 채워요.
//   이날 이미 있는 운동은 또 만들지 않아요. 실제로 저장하기 전까지는 칼로리에 안 들어가요.
function loadRoutine(id) {
  const r = EX.routines.find((x) => x.id === id); if (!r) return;
  let added = 0;
  for (const it of r.items) {
    if (exOf(state.date).some((e) => e.lift && sameEx(e, it))) continue;
    const last = liftHistory(it, { upTo: state.date })[0];
    // 강도(met)는 지난번에 고른 강도를 이어 써요
    addLog({ ...rtItem(it), met: last ? last.e.met : it.met, lift: true, strength: true, plan: true, min: 0,
      sets: last ? last.e.wsets.length : null, reps: null, wsets: last ? last.e.wsets.map((w) => ({ ...w })) : [] });
    added++;
  }
  toast(added ? `${r.name} 운동 ${added}개를 불러왔어요. 하나씩 눌러서 기록해요.` : "이 루틴의 운동이 이미 다 있어요.");
}

// ---------------------------------------------------------------------
// 6. 기록 창
//   step "pick"(운동 고르기) → "form"(시간·세트 입력) / "lift"(웨이트 세트마다 무게·횟수)
//        "custom"(목록에 없는 운동 등록·고치기), "routine"(루틴 만들기·고치기), "rec"(최고 기록·그래프)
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
  const hit = (f) => !q || squash(f.name).includes(q) || chosung(f.name).includes(q) || squash(f.part || "").includes(q);
  // 루틴에 넣을 운동을 고를 때는 웨이트만 보여줘요
  const pool = exAll().filter((f) => !ex.rt || f.lift);
  const cats = [...new Set(pool.map((f) => f.cat))];
  const html = cats.map((c) => {
    const rows = pool.filter((f) => f.cat === c && hit(f));
    return rows.length ? `<h4 class="excat">${esc(c)}</h4><div class="foodlist">${rows.map((f) => f.custom
      ? `<div class="exrow"><button class="food" data-expick="${esc(f.id)}"><b>${esc(f.name)}</b><span>${f.lift ? esc(f.part) : `MET ${f.met}`}</span></button>
          <button class="del" data-excedit="${esc(f.id)}" aria-label="${esc(f.name)} 고치기">✎</button></div>`
      : `<button class="food" data-expick="${esc(f.id)}"><b>${esc(f.name)}</b><span>${f.lift ? "무게·횟수" : `MET ${f.met}`}</span></button>`).join("")}</div>` : "";
  }).join("");
  return html || `<p class="hint">찾는 운동이 없어요. 아래에서 직접 등록해 보세요.</p>`;
}

// 웨이트 입력 칸의 줄들(문자열로 들고 있어요: 빈칸도 그대로 두려고)
const liftRowsFrom = (e) => (e.wsets?.length ? e.wsets.map((w) => ({ kg: String(w.kg), reps: String(w.reps) })) : [{ kg: "", reps: "" }]);
function liftLastInfo() {
  return liftHistory(ex.item, { skipId: ex.editId, upTo: state.date })[0] || null;
}
function liftSetsHtml() {
  const last = ex.last;
  return ex.rows.map((r, i) => {
    const ph = last?.e.wsets[i];   // 지난번 같은 순서 세트를 흐린 글씨로 보여줘요
    return `<div class="setrow"><span class="setno">${i + 1}</span>
      <input class="setkg" data-row="${i}" data-f="kg" type="number" inputmode="decimal" min="0" step="0.5" value="${esc(r.kg)}" placeholder="${ph ? fmtKg(ph.kg) : "kg"}" aria-label="${i + 1}세트 무게 kg">
      <span class="setu">kg ×</span>
      <input class="setreps" data-row="${i}" data-f="reps" type="number" inputmode="numeric" min="0" step="1" value="${esc(r.reps)}" placeholder="${ph ? ph.reps : "회"}" aria-label="${i + 1}세트 횟수">
      <span class="setu">회</span>
      <button class="del" data-x="row-del" data-row="${i}" aria-label="${i + 1}세트 지우기" ${ex.rows.length < 2 ? "disabled" : ""}>×</button></div>`;
  }).join("");
}
function drawEx() {
  const s = $("exSheet");
  if (ex.step === "pick") {
    s.innerHTML = exHead(ex.rt ? "루틴에 넣을 웨이트 고르기" : "어떤 운동을 했나요?") +
      `<input class="search" id="exQ" type="search" placeholder="운동 이름·부위 (예: 벤치, 가슴, ㅅㅋㅌ)" value="${esc(ex.query)}" aria-label="운동 이름 검색" autocomplete="off">
       <div id="exResults">${exResults()}</div>
       <div class="row">
         ${ex.rt ? `<button class="btn" data-x="rt-back">← 루틴으로</button>` : ""}
         <button class="linkbtn" data-x="custom">+ 목록에 없는 운동 직접 등록하기</button>
       </div>`;
  } else if (ex.step === "custom") {
    // 직접 등록 / 고치기. ex.cd = 입력 중인 값 (종류를 바꾸면 화면을 다시 그려서 칸이 바뀌어요)
    const cd = ex.cd || (ex.cd = { name: "", kind: ex.rt ? "lift" : "time", part: "가슴", met: 5.0 });
    const levels = cd.kind === "lift" ? EX_LIFT_LEVELS.map(([t, m]) => [`${t} · MET ${m}`, m]) : EX_LEVELS.map(([t, m]) => [`${t} · MET ${m}`, m]);
    if (!levels.some(([, m]) => m === cd.met)) cd.met = levels[cd.kind === "lift" ? 0 : 1][1];
    s.innerHTML = exHead(ex.editCustom ? "내가 등록한 운동 고치기" : "목록에 없는 운동 등록") + `<form class="form" id="exCustomForm">
      <label class="full">운동 이름<input id="exc-name" maxlength="30" required placeholder="${cd.kind === "lift" ? "예: 스미스 머신 스쿼트" : "예: 클라이밍"}" value="${esc(cd.name)}"></label>
      <label class="full">어떻게 기록하나요?<select id="exc-kind">
        <option value="lift" ${cd.kind === "lift" ? "selected" : ""}>웨이트 (세트마다 무게·횟수)</option>
        <option value="sets" ${cd.kind === "sets" ? "selected" : ""}>세트·횟수만</option>
        <option value="time" ${cd.kind === "time" ? "selected" : ""}>시간만</option></select></label>
      ${cd.kind === "lift" ? `<label class="full">부위<select id="exc-part">${EX_PARTS.map((p) => `<option ${p === cd.part ? "selected" : ""}>${p}</option>`).join("")}</select></label>` : ""}
      <label class="full">${cd.kind === "lift" ? "기본 강도 (기록할 때 바꿀 수 있어요)" : "강도"}<select id="exc-lv">${levels.map(([t, m]) => `<option value="${m}" ${m === cd.met ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${ex.editCustom ? `<p class="hint full">이름을 고치면 이 운동의 지난 기록과 루틴 안의 이름도 같이 바뀌어요.</p>` : ""}
      <div class="row full">
        ${ex.editCustom ? `<button type="button" class="btn danger" data-x="del-custom">${ex.armCustom ? "한 번 더 누르면 지워요" : "목록에서 지우기"}</button>` : `<button type="button" class="btn" data-x="back">← 목록</button>`}
        <button class="btn primary">${ex.editCustom ? "고친 내용 저장" : ex.rt ? "등록하고 루틴에 넣기" : "등록하고 기록하기"}</button></div>
    </form>`;
  } else if (ex.step === "lift") {
    const it = ex.item;
    if (!ex.rows) ex.rows = [{ kg: "", reps: "" }];
    ex.last = liftLastInfo();
    if (!ex.lvl) ex.lvl = it.met;
    const best = liftBest(liftHistory(it, { skipId: ex.editId }));
    const title = ex.editId ? (it.plan ? "웨이트 기록" : "웨이트 기록 고치기") : "웨이트 기록";
    s.innerHTML = exHead(title) + `<div class="panel">
      <p class="foodtitle">${esc(it.name)} <span class="hint">${esc(it.part || "")}</span></p>
      <div class="exlast">${ex.last
        ? `<div><b>지난번 ${shortDate(ex.last.date)}</b> · ${esc(setsText(ex.last.e.wsets))}</div>
           <button class="btn small" data-x="fill-last">지난번처럼 채우기</button>`
        : `<div>처음 기록하는 운동이에요.</div>`}
        ${best.maxKg || best.maxReps ? `<div class="hint">최고: ${best.maxKg ? `최대 ${fmtKg(best.maxKg)}kg` : `최다 ${best.maxReps}회`}${best.best1rm ? ` · 추정 1RM ${fmtKg(best.best1rm)}kg` : ""}</div>` : ""}
      </div>
      <div id="exSets">${liftSetsHtml()}</div>
      <button class="btn" data-x="row-add">+ 세트 추가</button>
      <div class="qtyrow"><div class="qtyin"><input id="exMin" type="number" inputmode="numeric" min="0" step="1" value="${it.est || it.plan ? "" : it.min ?? ""}" placeholder="자동" aria-label="운동한 시간"><span>분</span></div>
        <p class="hint">시간은 비워도 돼요 (세트당 ${EX_SET_MIN}분으로 계산)</p></div>
      <div class="exlv">${EX_LIFT_LEVELS.map(([t, m]) => `<button class="chipbtn ${ex.lvl === m ? "on" : ""}" data-exlv="${m}">${t} <small>MET ${m}</small></button>`).join("")}</div>
      <div class="calc" id="exCalc"></div>
      <div class="row">
        ${ex.editId ? `<button class="btn danger" data-x="del-log">지우기</button>` : `<button class="btn" data-x="back">← 다른 운동</button>`}
        <button class="btn primary" id="exSave" data-x="save-lift">${ex.editId && !it.plan ? "고친 내용 저장" : "기록하기"}</button>
      </div></div>`;
    liftCalc();
  } else if (ex.step === "routine") {
    const rt = ex.rt;
    s.innerHTML = exHead(rt.id ? "루틴 고치기" : "새 루틴") + `<div class="panel">
      <div class="form"><label class="full">루틴 이름<input id="exRtName" maxlength="20" placeholder="예: 가슴 날" value="${esc(rt.name)}"></label></div>
      ${rt.items.length ? `<div class="foodlist">${rt.items.map((i, n) => `<div class="exrow"><div class="food static"><b>${n + 1}. ${esc(i.name)}</b><span>${esc(i.part || "")}</span></div>
          <button class="del" data-x="rt-up" data-n="${n}" aria-label="${esc(i.name)} 위로" ${n ? "" : "disabled"}>↑</button>
          <button class="del" data-x="rt-del" data-n="${n}" aria-label="${esc(i.name)} 빼기">×</button></div>`).join("")}</div>`
        : `<p class="hint">아래 버튼으로 웨이트 운동을 넣어 주세요.</p>`}
      <button class="btn" data-x="rt-add">+ 운동 넣기</button>
      <div class="row">
        ${rt.id ? `<button class="btn danger" data-x="rt-remove">${ex.armRt ? "한 번 더 누르면 지워요" : "루틴 지우기"}</button>` : ""}
        <button class="btn primary" data-x="rt-save" ${rt.items.length ? "" : "disabled"}>저장</button>
      </div></div>`;
  } else if (ex.step === "rec") {
    s.innerHTML = exHead("최고 기록") + recHtml();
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
      <div class="row">
        ${ex.editId ? `<button class="btn danger" data-x="del-log">지우기</button>` : ex.favId ? `<button class="btn danger" data-x="del-fav">${ex.armFav ? "한 번 더 누르면 지워요" : "목록에서 빼기"}</button>` : `<button class="btn" data-x="back">← 다른 운동</button>`}
        <button class="btn primary" id="exSave" data-x="save">${ex.editId || ex.favId ? "고친 내용 저장" : "기록하기"}</button>
      </div></div>`;
    exCalc();
  }
}

// --- 최고 기록 창: 요약 + 추세 그래프 + 최근 기록 ---
const REC_METRICS = [["1rm", "추정 1RM"], ["kg", "최대 무게"], ["vol", "볼륨"], ["reps", "최다 횟수"]];
function recHtml() {
  const it = ex.item;
  const hist = liftHistory(it);
  const b = liftBest(hist);
  // 그래프는 날짜마다 그날 가장 좋은 값 하나 (최근 12번)
  const byDay = new Map();
  for (const { date, e } of hist) {
    const s = liftStats(e.wsets), cur = byDay.get(date) || { "1rm": 0, kg: 0, vol: 0, reps: 0 };
    byDay.set(date, { "1rm": Math.max(cur["1rm"], s.best1rm), kg: Math.max(cur.kg, s.maxKg), vol: cur.vol + s.volume, reps: Math.max(cur.reps, s.maxReps) });
  }
  const days = [...byDay.keys()].sort().slice(-12);
  // 추정 1RM이 하나도 없으면(맨몸 운동 등) 최다 횟수로 보여줘요
  if (ex.metric === "1rm" && !b.best1rm) ex.metric = b.maxKg ? "kg" : "reps";
  const pts = days.map((k, i) => ({ k, i, v: byDay.get(k)[ex.metric] })).filter((p) => p.v > 0);
  const unit = ex.metric === "reps" ? "회" : "kg";
  return `<div class="panel">
    <p class="foodtitle">${esc(it.name)} <span class="hint">${esc(it.part || "")}</span></p>
    <div class="recgrid">
      <div><span>최대 무게</span><b>${b.maxKg ? `${fmtKg(b.maxKg)}kg` : "—"}</b><small>${b.maxKgAt ? shortDate(b.maxKgAt) : ""}</small></div>
      <div><span>추정 1RM</span><b>${b.best1rm ? `${fmtKg(b.best1rm)}kg` : "—"}</b><small>${b.best1rmAt ? shortDate(b.best1rmAt) : ""}</small></div>
      <div><span>최고 볼륨</span><b>${b.volume ? `${fmtInt(b.volume)}kg` : "—"}</b><small>${b.volumeAt ? shortDate(b.volumeAt) : ""}</small></div>
    </div>
    <div class="exlv">${REC_METRICS.map(([k, t]) => `<button class="chipbtn ${ex.metric === k ? "on" : ""}" data-exmetric="${k}">${t}</button>`).join("")}</div>
    ${pts.length ? exChart(pts, days.length, unit) : `<p class="hint">이 값으로 그릴 기록이 아직 없어요.</p>`}
    <p class="hint">날짜마다 그날 가장 좋은 값이에요 (최근 ${days.length}번).</p>
    <h4>최근 기록</h4>
    <div class="foodlist">${hist.slice(0, 10).map(({ date, e }) => `<div class="food static"><b>${shortDate(date)}</b><span class="wrap">${esc(setsText(e.wsets))}</span></div>`).join("")}</div>
  </div>`;
}
// 꺾은선 그래프 (식단 탭 체중 그래프와 같은 모양 · 같은 색)
function exChart(pts, n, unit) {
  const W = 320, H = 130, L = 10, R = 10, T = 20, B = 22;
  let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
  const x = (i) => (n < 2 ? W / 2 : L + (i * (W - L - R)) / (n - 1));
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const anchor = (i) => (n < 2 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle");
  const line = pts.map((p) => `${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  // 값 글씨는 점이 많으면 겹치니까 처음·마지막·최고만 적어요
  const top = Math.max(...pts.map((p) => p.v));
  const label = (p, j) => j === 0 || j === pts.length - 1 || p.v === top;
  return `<svg class="wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="날짜별 기록 그래프 (${unit})">
    <line class="grid" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    ${pts.length > 1 ? `<polyline class="ln" points="${line}"/>` : ""}
    ${pts.map((p, j) => `<circle class="pt" cx="${x(p.i)}" cy="${y(p.v)}" r="4"/>
      ${label(p, j) ? `<text class="v" x="${x(p.i)}" y="${y(p.v) - 8}" text-anchor="${anchor(p.i)}">${unit === "kg" && p.v >= 1000 ? fmtInt(p.v) : fmtKg(p.v)}</text>` : ""}`).join("")}
    ${pts.filter((p, j) => j === 0 || j === pts.length - 1 || pts.length <= 6).map((p) => `<text x="${x(p.i)}" y="${H - 6}" text-anchor="${anchor(p.i)}">${shortDate(p.k)}</text>`).join("")}
  </svg>`;
}

// --- 시간·세트 운동 (예전 방식) ---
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

// --- 웨이트 (세트마다 무게·횟수) ---
// 입력 칸에서 세트들을 읽어요. 횟수가 빈 줄은 빼요 (무게가 비면 0kg = 맨몸)
function liftInputs() {
  const wsets = ex.rows.map((r) => ({ kg: r1(Math.max(0, Number(r.kg) || 0)), reps: Math.round(Number(r.reps) || 0) })).filter((w) => w.reps > 0);
  const typed = Math.round(Number($("exMin").value) || 0);
  const min = typed > 0 ? typed : wsets.length * EX_SET_MIN;
  const same = wsets.length && wsets.every((w) => w.reps === wsets[0].reps);
  return { wsets, min, est: !(typed > 0), sets: wsets.length || null, reps: same ? wsets[0].reps : null };
}
function liftCalc() {
  const v = liftInputs();
  const kg = ex.editId && !ex.item.plan ? ex.item.bw : r1(exWeight(state.date));
  $("exSave").disabled = !v.wsets.length;
  if (!v.wsets.length) { $("exCalc").innerHTML = `<span class="line">세트마다 무게와 횟수를 적으면 계산해 드려요.</span>`; return; }
  const s = liftStats(v.wsets);
  const best = liftBest(liftHistory(ex.item, { skipId: ex.editId }));
  const pr = (s.best1rm && best.best1rm && s.best1rm > best.best1rm) || (s.maxKg && best.maxKg && s.maxKg > best.maxKg);
  $("exCalc").innerHTML = `<span class="big">${fmtInt(exKcal(ex.lvl, kg, v.min))}<small> kcal</small></span>
    <span class="line">${v.wsets.length}세트 · 볼륨 ${fmtInt(s.volume)}kg${s.best1rm ? ` · 추정 1RM ${fmtKg(s.best1rm)}kg` : ""}</span>
    ${pr ? `<span class="line"><b>🎉 최고 기록이에요!</b></span>` : ""}
    <span class="formula">MET ${ex.lvl} × ${kg}kg × ${v.min}분${v.est ? `(${v.wsets.length}세트 × ${EX_SET_MIN}분)` : ""} ÷ 60</span>`;
}

$("exSheet").addEventListener("input", (ev) => {
  const t = ev.target;
  if (t.id === "exQ") { ex.query = t.value; $("exResults").innerHTML = exResults(); }
  if (ex.step === "lift" && t.dataset.row !== undefined) { ex.rows[Number(t.dataset.row)][t.dataset.f] = t.value; liftCalc(); return; }
  if (ex.step === "lift" && t.id === "exMin") return liftCalc();
  if (["exMin", "exSets", "exReps"].includes(t.id)) exCalc();
  if (t.id === "exRtName") ex.rt.name = t.value;
  if (t.id === "exc-name") ex.cd.name = t.value;
});
$("exSheet").addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.id === "exc-kind") { ex.cd.kind = t.value; ex.cd.name = $("exc-name").value; drawEx(); }
  if (t.id === "exc-part") ex.cd.part = t.value;
  if (t.id === "exc-lv") ex.cd.met = Number(t.value);
});
// 직접 등록 / 고치기 저장
$("exSheet").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const name = $("exc-name").value.trim();
  if (!name) return;
  const cd = ex.cd;
  const f = { name, met: Number($("exc-lv").value), strength: cd.kind !== "time",
    ...(cd.kind === "lift" ? { lift: true, part: $("exc-part").value } : {}) };
  if (ex.editCustom) {
    const old = EX.custom.find((x) => x.id === ex.editCustom); if (!old) return;
    // 고친 이름·부위를 이 운동의 지난 기록과 루틴에도 똑같이 바꿔요 (그래서 최고 기록·그래프가 계속 이어져요)
    //   id(cid)가 있는 기록은 id로, 예전 기록(id 없음)은 옛 이름으로 찾아요
    const mine = (e) => (e.cid ? e.cid === old.id : e.name === old.name && !!e.lift === !!old.lift);
    const fix = (e) => { if (mine(e)) { e.name = f.name; e.cid = old.id; if (f.lift) e.part = f.part; } };
    Object.values(EX.logs).forEach((list) => list.forEach(fix));
    EX.routines.forEach((r) => r.items.forEach(fix));
    for (const k of Object.keys(f)) old[k] = f[k];
    if (!f.lift) { delete old.lift; delete old.part; }
    saveEx(); renderExercise(); toast("등록한 운동을 고쳤어요.");
    ex = { step: "pick", query: "", rt: ex.rt }; drawEx(); return;
  }
  const nf = { id: newId(), ...f };
  EX.custom.unshift(nf); saveEx();
  const item = { ...nf, custom: true, cid: nf.id, cat: "내가 등록한 운동" };
  if (ex.rt) {
    if (nf.lift) { ex.rt.items.push(rtItem(item)); ex = { step: "routine", rt: ex.rt }; return drawEx(); }
    toast("등록했어요. 루틴에는 웨이트(무게·횟수)만 넣을 수 있어요.");
    ex = { step: "pick", query: "", rt: ex.rt }; return drawEx();
  }
  ex = nf.lift ? { step: "lift", item } : { step: "form", item }; drawEx();
});
$("exSheet").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.expick) {
    const f = exAll().find((x) => x.id === b.dataset.expick); if (!f) return;
    if (ex.rt) {   // 루틴에 넣기
      if (!ex.rt.items.some((i) => sameEx(i, f))) ex.rt.items.push(rtItem(f));
      ex = { step: "routine", rt: ex.rt }; return drawEx();
    }
    if (f.lift) {
      // 처음 줄 수: 지난번 세트 수만큼 빈 줄(지난번 값은 흐린 글씨로 보여요), 처음이면 1줄. 강도는 지난번 것 그대로
      const last = liftHistory(f, { upTo: state.date })[0];
      ex = { step: "lift", item: f, rows: last ? last.e.wsets.map(() => ({ kg: "", reps: "" })) : null, lvl: last ? last.e.met : f.met };
    } else ex = { step: "form", item: f };
    return drawEx();
  }
  if (b.dataset.excedit) {
    const c = EX.custom.find((x) => x.id === b.dataset.excedit); if (!c) return;
    ex = { step: "custom", editCustom: c.id, rt: ex.rt, cd: { name: c.name, kind: c.lift ? "lift" : c.strength ? "sets" : "time", part: c.part || "가슴", met: c.met } };
    return drawEx();
  }
  if (b.dataset.exmin) { $("exMin").value = b.dataset.exmin; exCalc(); return; }
  if (b.dataset.exlv) { ex.lvl = Number(b.dataset.exlv); document.querySelectorAll("[data-exlv]").forEach((x) => x.classList.toggle("on", x === b)); liftCalc(); return; }
  if (b.dataset.exmetric) { ex.metric = b.dataset.exmetric; drawEx(); return; }
  const act = b.dataset.x;
  if (act === "close") closeEx();
  else if (act === "back") { ex = { step: "pick", query: "", rt: ex.rt }; drawEx(); }
  else if (act === "custom") { ex = { step: "custom", rt: ex.rt }; drawEx(); }
  // 웨이트 세트 줄
  else if (act === "row-add") {
    const last = ex.rows[ex.rows.length - 1];
    ex.rows.push({ kg: last?.kg || "", reps: last?.reps || "" });   // 바로 위 세트 값을 복사해요
    $("exSets").innerHTML = liftSetsHtml(); liftCalc();
    $("exSets").querySelector(".setrow:last-child .setreps")?.focus();
  } else if (act === "row-del") {
    if (ex.rows.length < 2) return;
    ex.rows.splice(Number(b.dataset.row), 1);
    $("exSets").innerHTML = liftSetsHtml(); liftCalc();
  } else if (act === "fill-last") {
    if (!ex.last) return;
    ex.rows = ex.last.e.wsets.map((w) => ({ kg: String(w.kg), reps: String(w.reps) }));
    ex.lvl = ex.last.e.met;
    drawEx();
  } else if (act === "save-lift") {
    const v = liftInputs(); if (!v.wsets.length) return;
    const it = ex.item;
    const best = liftBest(liftHistory(it, { skipId: ex.editId }));
    const s = liftStats(v.wsets);
    if (ex.editId) {
      const e = exOf(state.date).find((x) => x.id === ex.editId); if (!e) return;
      const wasPlan = e.plan;
      Object.assign(e, v, { met: ex.lvl });
      if (wasPlan) { delete e.plan; e.bw = r1(exWeight(state.date)); }   // 할 차례 → 실제로 한 기록
      toast(wasPlan ? `${it.name} ${v.wsets.length}세트 기록했어요.` : "고친 내용을 저장했어요.");
    } else {
      addLog({ name: it.name, part: it.part || "기타", met: ex.lvl, strength: true, lift: true, ...(it.cid ? { cid: it.cid } : {}), ...v });
      toast(`${it.name} ${v.wsets.length}세트 · ${fmtInt(exKcal(ex.lvl, r1(exWeight(state.date)), v.min))}kcal 기록했어요.`);
    }
    if ((s.best1rm && best.best1rm && s.best1rm > best.best1rm) || (s.maxKg && best.maxKg && s.maxKg > best.maxKg)) toast(`🎉 ${it.name} 최고 기록! ${s.best1rm ? `추정 1RM ${fmtKg(s.best1rm)}kg` : `${fmtKg(s.maxKg)}kg`}`);
    saveEx(); closeEx(); renderExercise();
  }
  // 루틴 만들기·고치기
  else if (act === "rt-add") { ex = { step: "pick", query: "", rt: ex.rt }; drawEx(); setTimeout(() => $("exQ")?.focus(), 50); }
  else if (act === "rt-back") { ex = { step: "routine", rt: ex.rt }; drawEx(); }
  else if (act === "rt-del") { ex.rt.items.splice(Number(b.dataset.n), 1); drawEx(); }
  else if (act === "rt-up") { const n = Number(b.dataset.n); if (n > 0) { const a = ex.rt.items; [a[n - 1], a[n]] = [a[n], a[n - 1]]; drawEx(); } }
  else if (act === "rt-save") {
    const rt = ex.rt; if (!rt.items.length) return;
    const name = (rt.name || "").trim() || `루틴 ${EX.routines.length + 1}`;
    const cur = rt.id && EX.routines.find((r) => r.id === rt.id);
    if (cur) { cur.name = name; cur.items = rt.items; } else EX.routines.push({ id: newId(), name, items: rt.items });
    saveEx(); closeEx(); renderExercise(); toast(`루틴 "${name}"을 저장했어요.`);
  } else if (act === "rt-remove") {
    if (!ex.armRt) { ex.armRt = true; drawEx(); return; }
    EX.routines = EX.routines.filter((r) => r.id !== ex.rt.id); saveEx(); closeEx(); renderExercise(); toast("루틴을 지웠어요. 지난 기록은 그대로예요.");
  }
  // 예전 방식 기록
  else if (act === "del-custom") {
    if (!ex.armCustom) { ex.armCustom = true; ex.cd.name = $("exc-name").value; drawEx(); return; }
    EX.custom = EX.custom.filter((f) => f.id !== ex.editCustom); saveEx();
    ex = { step: "pick", query: "", rt: ex.rt }; drawEx(); toast("등록한 운동을 지웠어요. 지난 기록은 그대로예요.");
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
      addLog({ name: it.name, met: it.met, strength: !!it.strength, ...(it.cid ? { cid: it.cid } : {}), ...v });
      if ($("exFavChk")?.checked && !EX.favs.some((f) => f.name === it.name)) EX.favs.push({ id: newId(), name: it.name, met: it.met, strength: !!it.strength, ...v });
      toast(`${it.name} ${v.min}분 · ${fmtInt(exKcal(it.met, r1(exWeight(state.date)), v.min))}kcal 기록했어요.`);
    }
    saveEx(); closeEx(); renderExercise();
  }
});
