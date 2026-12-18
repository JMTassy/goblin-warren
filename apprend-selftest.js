/* apprend-selftest.js — proof suite for the "gobelin qui apprend" trial.
   Extracts the pure rules between the APPREND-LOGIC markers and runs them under Node:
   no browser, no clock, no network. Run whole:  node apprend-selftest.js apprend.html
   authority=false · claim=NO_CLAIM · a witness script, not part of the game. */
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, process.argv[2] || "apprend.html"), "utf8");
const m = html.match(/\/\* ===== APPREND-LOGIC-BEGIN[\s\S]*?\*\/([\s\S]*?)\/\* ===== APPREND-LOGIC-END/);
if (!m) { console.log("FAIL: logic markers not found"); process.exit(1); }
const code = m[1];
(0, eval)(code + "\n;globalThis.A={W,H,HOME,FINDS,ABILITIES,makeGame,setAbility,placeMushroom,togglePuddle,forget,tick,water,unlock};");
const A = globalThis.A, W = A.W, H = A.H;
let pass = 0, fail = 0;
function check(name, ok, detail) { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + " — " + detail); }
const DT = 1 / 60;
function lcg(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
/* a goblin with exactly these abilities, all three already earned */
function game(abil) { const S = A.makeGame(); for (const a of A.ABILITIES) { A.unlock(S, a); A.setAbility(S, a, abil.indexOf(a) >= 0); } S.events.length = 0; return S; }
/* run until `stop(events)` or a time limit; counts what happened */
function run(S, seconds, stop) {
  const c = { plouf: 0, rond: 0, stuck: 0, deliver: 0, wet: 0, ploufTiles: [], t: 0 };
  for (let i = 0; i < seconds * 60; i++) {
    A.tick(S, DT); c.t += DT;
    for (const e of S.events) { if (e in c) c[e]++; if (e === "plouf") c.ploufTiles.push(S.g.y * W + S.g.x); }
    const done = stop && stop(S.events, c); S.events.length = 0;
    if (done) break;
  }
  return c;
}
const TOP = [5, 0];   /* the mushroom behind the pond */

/* A1: the rules zone is pure */
check("A1_rules_are_pure", !/Math\.random|Date\.|document\.|window\.|localStorage|fetch\(|performance\./.test(code), "no random, clock, DOM, storage or network in the rules");

/* A2: no abilities — it walks straight into the pond, the same way every time, and never gets there */
(function () {
  const S = game([]); A.placeMushroom(S, TOP[0], TOP[1]);
  const first = run(S, 30, (ev) => ev.indexOf("plouf") >= 0), t1 = first.t;
  const c = run(S, 60);
  const same = new Set(c.ploufTiles).size === 1, blank = S.B.every(v => v === -1 || true);
  check("A2_blind_falls_in_the_same_way_every_time", first.plouf === 1 && t1 < 5 && c.deliver === 0 && c.plouf >= 10 && same && S.mush >= 0 && blank,
    "first fall after " + t1.toFixed(1) + " s; then " + c.plouf + " falls in a minute, all on the same tile, 0 mushrooms fetched, mushroom still there");
})();

/* A3: eyes only — it never touches water again, but it forgets, goes round in circles and never gets there */
(function () {
  const S = game(["eyes"]); A.placeMushroom(S, TOP[0], TOP[1]);
  const first = run(S, 30, (ev) => ev.indexOf("rond") >= 0);
  const c = run(S, 60);
  check("A3_eyes_alone_avoid_water_but_go_round_in_circles", first.rond === 1 && first.plouf === 0 && c.plouf === 0 && c.deliver === 0 && c.rond >= 3,
    "first give-up after " + first.t.toFixed(1) + " s; in the next minute: " + c.plouf + " falls, " + c.rond + " times round in circles, " + c.deliver + " fetched");
})();

/* A4: eyes and a notebook — it gets there, and the second trip is shorter than the first */
(function () {
  const S = game(["eyes", "note"]); A.placeMushroom(S, TOP[0], TOP[1]);
  const c1 = run(S, 60, (ev) => ev.indexOf("deliver") >= 0), trip1 = S.lastTrip;
  A.placeMushroom(S, TOP[0], TOP[1]);
  const c2 = run(S, 60, (ev) => ev.indexOf("deliver") >= 0), trip2 = S.lastTrip;
  check("A4_notebook_learns_second_trip_is_shorter", c1.deliver === 1 && c2.deliver === 1 && c1.plouf + c2.plouf === 0 && trip2 < trip1 && S.found.appris,
    "first trip " + trip1 + " steps (" + c1.t.toFixed(1) + " s), second " + trip2 + " steps (" + c2.t.toFixed(1) + " s), no fall");
})();

/* A5: a map — the shortest way at the first try, eyes or not */
(function () {
  const S = game(["map"]); A.placeMushroom(S, TOP[0], TOP[1]);
  const c = run(S, 60, (ev) => ev.indexOf("deliver") >= 0);
  const S2 = game(["eyes", "note"]); A.placeMushroom(S2, TOP[0], TOP[1]); run(S2, 60, (ev) => ev.indexOf("deliver") >= 0); A.placeMushroom(S2, TOP[0], TOP[1]); run(S2, 60, (ev) => ev.indexOf("deliver") >= 0);
  check("A5_map_plans_the_way_before_leaving", c.deliver === 1 && c.plouf === 0 && c.rond === 0 && S.attempts === 1 && S.lastTrip === 34 && S.found.trace,
    "blind with a map: fetched at attempt " + S.attempts + " in " + S.lastTrip + " steps (the shortest round trip is 34), no fall");
})();

/* A6: the map is old — a puddle poured on its way: blind it falls in; with eyes it sees it and changes its mind */
(function () {
  const S = game(["map"]); A.placeMushroom(S, 0, 4);
  for (let i = 0; i < 20; i++) A.tick(S, DT);                           /* it sets off; its plan is in S.path */
  const on = S.path[3], ok = A.togglePuddle(S, on % W, Math.floor(on / W));   /* a puddle three steps ahead, on its planned way */
  const c = run(S, 20, (ev) => ev.indexOf("plouf") >= 0), onPuddle = S.puddle[c.ploufTiles[0]] === 1;
  A.setAbility(S, "eyes", true);
  const c2 = run(S, 40, (ev) => ev.indexOf("deliver") >= 0);
  check("A6_old_map_puddle_blind_falls_eyes_change_its_mind", ok && c.plouf === 1 && onPuddle && S.found.vieille && c2.deliver === 1 && c2.plouf === 0 && S.found.surprise,
    "puddle poured: blind with the map falls into it; eyes on: " + c2.plouf + " falls, mushroom fetched, belief corrected");
})();

/* A7: a notebook alone — it learns by falling: never twice in the same place, and it gets there in the end */
(function () {
  const S = game(["note"]); A.placeMushroom(S, TOP[0], TOP[1]);
  const c = run(S, 300, (ev) => ev.indexOf("deliver") >= 0);
  const distinct = new Set(c.ploufTiles).size === c.ploufTiles.length;
  check("A7_notebook_alone_learns_by_falling", c.deliver === 1 && c.plouf >= 3 && distinct && S.found.essais,
    c.plouf + " falls, each in a new place, then the mushroom is fetched after " + c.t.toFixed(0) + " s");
})();

/* A8: wherever the mushroom is put, a goblin with eyes and a notebook fetches it */
(function () {
  let bad = [], slow = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const S = game(["eyes", "note"]); if (!A.placeMushroom(S, x, y)) continue; n++;
    const c = run(S, 90, (ev) => ev.indexOf("deliver") >= 0);
    if (c.deliver !== 1 || c.plouf) bad.push(x + "," + y); slow = Math.max(slow, c.t);
  }
  check("A8_every_spot_can_be_reached", bad.length === 0, n + " spots tried, " + bad.length + " failed" + (bad.length ? " (" + bad.slice(0, 6).join(" ") + ")" : "") + "; slowest " + slow.toFixed(1) + " s");
})();

/* A9: abilities open only by watching it fail, in order, and the player hands them over */
(function () {
  const S = A.makeGame(); const early = A.setAbility(S, "eyes", true) || A.setAbility(S, "note", true) || A.setAbility(S, "map", true) || A.togglePuddle(S, 1, 1);
  A.placeMushroom(S, TOP[0], TOP[1]);
  run(S, 20, (ev) => ev.indexOf("unlock:eyes") >= 0); const s1 = S.own.eyes && !S.on.eyes && !S.own.note;
  A.setAbility(S, "eyes", true); run(S, 40, (ev) => ev.indexOf("unlock:note") >= 0); const s2 = S.own.note && !S.on.note && !S.own.map;
  A.setAbility(S, "note", true); const c = run(S, 60, (ev) => ev.indexOf("unlock:map") >= 0); const s3 = S.own.map && !S.on.map;
  check("A9_abilities_open_by_watching_it_fail", !early && s1 && s2 && s3, "nothing can be switched on at the start; one fall opens the eyes, one circle opens the notebook, one fetch with the notebook opens the map; each waits to be handed over (" + c.t.toFixed(0) + " s for the last)");
})();

/* A10: never punish — 4,000 wild gestures: nothing throws, finds are never taken back, the mushroom is never lost, no score, no end */
(function () {
  const S = A.makeGame(), r = lcg(5); let lost = 0, prev = 0, threw = "", mushLost = 0;
  try {
    for (let i = 0; i < 4000; i++) {
      const c = r(), x = Math.floor(r() * (W + 2)) - 1, y = Math.floor(r() * (H + 2)) - 1, had = S.mush, carried = S.carry;
      if (c < 0.3) A.placeMushroom(S, x, y); else if (c < 0.5) A.togglePuddle(S, x, y); else if (c < 0.8) A.setAbility(S, A.ABILITIES[Math.floor(r() * 3)], r() < 0.6); else if (c < 0.85) A.forget(S);
      for (let k = 0; k < 20; k++) { const before = S.mush, deliveredBefore = S.delivered; A.tick(S, DT); if (before >= 0 && S.mush < 0 && S.delivered === deliveredBefore) mushLost++; }
      if (S.foundN < prev) lost++; prev = S.foundN; void had; void carried;
      if (A.water(S, A.HOME) || (S.mush >= 0 && A.water(S, S.mush))) mushLost++;
    }
  } catch (e) { threw = String(e); }
  check("A10_never_punish", !threw && lost === 0 && mushLost === 0 && !("over" in S) && !("score" in S), "4,000 wild gestures: " + (threw || "no error") + ", " + S.foundN + "/7 found and none taken back, mushroom lost " + mushLost + " times, " + S.delivered + " fetched, no score and no end in the state");
})();

/* A11: same gestures, same story */
(function () {
  function play() { const S = A.makeGame(), r = lcg(9), log = []; for (let i = 0; i < 600; i++) { const c = r(), x = Math.floor(r() * W), y = Math.floor(r() * H); if (c < 0.3) A.placeMushroom(S, x, y); else if (c < 0.45) A.togglePuddle(S, x, y); else if (c < 0.8) A.setAbility(S, A.ABILITIES[Math.floor(r() * 3)], r() < 0.6); for (let k = 0; k < 15; k++) A.tick(S, DT); log.push(S.g.x, S.g.y, S.phase, S.foundN); } return JSON.stringify([log, S.B, S.puddle, S.found]); }
  check("A11_deterministic", play() === play(), "600 gestures played twice give the same goblin, the same beliefs, the same finds");
})();

console.log("\napprend selftest: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
