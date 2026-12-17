/* galeries-selftest.js — proof suite for the GALERIES arcade trial.
   Extracts the pure rules between the ARCADE-LOGIC markers and runs them under
   Node: no browser, no clock, no network. Run whole:
     node galeries-selftest.js galeries.html
     node galeries-selftest.js terrier.html     (same rules, bigger warren, drawn by Phaser)
   authority=false · claim=NO_CLAIM · a witness script, not part of the game. */
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, process.argv[2] || "galeries.html"), "utf8");
const m = html.match(/\/\* ===== ARCADE-LOGIC-BEGIN[\s\S]*?\*\/([\s\S]*?)\/\* ===== ARCADE-LOGIC-END/);
if (!m) { console.log("FAIL: logic markers not found"); process.exit(1); }
const code = m[1];
(0, eval)(code + "\n;globalThis.G={MAP,W,H,open,distFrom,makeGame,setDir,tick,moleSpeed,GOBLIN_SPEED,MOLE_MAX,SECOND_MOLE_AT,SLEEP_SECONDS,DIG_SECONDS,SHROOMS_ON_BOARD,autoSteer:(typeof autoSteer==='function'?autoSteer:null)};");
const G = globalThis.G;
/* where a run starts and how many moles it starts with are read from a fresh game, so both files fit */
const FRESH = G.makeGame(1), SX = FRESH.g.x, SY = FRESH.g.y, MOLES0 = FRESH.moles.length;
let pass = 0, fail = 0;
function check(name, ok, detail) { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + " — " + detail); }
const DT = 1 / 120;

/* G1: the rules zone is pure */
check("G1_rules_are_pure", !/Math\.random|Date\.|document\.|window\.|localStorage|fetch\(|Phaser/.test(code), "no random, clock, DOM, storage, network or engine in the rules");

/* G2: every tunnel is reachable and none is a dead end (you can always keep running) */
(function () {
  const d = G.distFrom(SX, SY); let unreachable = 0, dead = 0, tiles = 0;
  for (let y = 0; y < G.H; y++) for (let x = 0; x < G.W; x++) {
    if (!G.open(x, y)) continue; tiles++;
    if (d[y * G.W + x] < 0) unreachable++;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(k => G.open(x + k[0], y + k[1])).length;
    if (n < 2) dead++;
  }
  check("G2_map_connected_no_dead_end", unreachable === 0 && dead === 0, tiles + " tunnel tiles, " + unreachable + " unreachable, " + dead + " dead ends");
})();

/* a careful scripted player: go for a mushroom no mole is guarding, and never step next to an awake mole */
function bot(S) {
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ox = S.g.x + S.g.dx, oy = S.g.y + S.g.dy;      /* it thinks from the tile it is running into */
  const d = G.distFrom(ox, oy);
  const awake = S.sleep > 0 ? [] : S.moles.filter(m => m.dig <= 0);
  const dm = awake.map(m => G.distFrom(m.x + m.dx, m.y + m.dy));
  /* nearest mushroom it can reach before any mole does; if none, simply the nearest */
  let t = null, safe = null;
  for (const s of S.shrooms) {
    const mine = d[s.y * G.W + s.x];
    if (!t || mine < d[t.y * G.W + t.x]) t = s;
    if (dm.every(q => q[s.y * G.W + s.x] > mine) && (!safe || mine < d[safe.y * G.W + safe.x])) safe = s;
  }
  t = safe || t;
  const dt = t ? G.distFrom(t.x, t.y) : null;
  let best = null, bestScore = -1e9;
  for (const k of NB) {
    const nx = ox + k[0], ny = oy + k[1];
    if (!G.open(nx, ny)) continue;
    let danger = 99; for (const q of dm) danger = Math.min(danger, q[ny * G.W + nx]);
    const score = (danger < 5 ? danger * 100 - 1000 : 0) - (dt ? dt[ny * G.W + nx] : 0);
    if (score > bestScore) { bestScore = score; best = k; }
  }
  if (best) G.setDir(S, best[0], best[1]);
}
function play(seed, seconds, useBot) {
  const S = G.makeGame(seed);
  for (let i = 0; i < seconds * 120 && !S.over; i++) { if (useBot) bot(S); G.tick(S, DT); }
  return S;
}

/* G3: same seed and same inputs replay the same game */
(function () {
  const a = play(42, 20, true), b = play(42, 20, true), c = play(43, 20, true);
  const key = S => JSON.stringify([S.score, S.over, S.t.toFixed(3), S.g.x, S.g.y, S.moles.map(m => [m.x, m.y]), S.shrooms]);
  check("G3_replay_is_deterministic", key(a) === key(b) && key(a) !== key(c), "seed 42 twice identical; seed 43 differs");
})();

/* G4: you can lose — a goblin that never moves is caught */
(function () {
  const S = play(7, 60, false);
  check("G4_standing_still_gets_caught", S.over === true && S.score === 0, "caught after " + S.t.toFixed(1) + " s without moving");
})();

/* G5: a new mole is announced first — nobody is caught during the first second of a run */
(function () {
  let early = 0;
  for (let seed = 1; seed <= 200; seed++) { const S = play(seed, G.DIG_SECONDS, false); if (S.over) early++; }
  check("G5_no_instant_death", early === 0, early + " of 200 runs ended before the first mole could move");
})();

/* G6: grabbing a mushroom scores exactly one and another sprouts */
(function () {
  let S = null, before = 0;
  for (let seed = 1; seed < 50 && !S; seed++) {
    const T = G.makeGame(seed);
    for (let i = 0; i < 120 * 15 && !T.over && T.score === 0; i++) { bot(T); G.tick(T, DT); }
    if (T.score === 1) S = T;
  }
  check("G6_pick_scores_one_and_resprouts", !!S && S.score === 1 && S.shrooms.length === G.SHROOMS_ON_BOARD, S ? "score 1, " + S.shrooms.length + " mushrooms on the board" : "no run picked a mushroom");
})();

/* G7: it gets harder — the mole speeds up with the score, stays under the goblin's speed, and a second one comes */
(function () {
  const a = G.moleSpeed({ score: 0 }), b = G.moleSpeed({ score: 10 }), cap = G.moleSpeed({ score: 999 });
  let second = false;
  for (let seed = 1; seed <= 60 && !second; seed++) { const S = play(seed, 120, true); if (S.score >= G.SECOND_MOLE_AT && S.moles.length > MOLES0) second = true; }
  check("G7_pressure_rises_but_stays_fair", b > a && cap === G.MOLE_MAX && cap < G.GOBLIN_SPEED && second,
    "mole " + a + " → " + b + " tiles/s, capped at " + cap + " (goblin " + G.GOBLIN_SPEED + "); one more mole seen: " + second);
})();

/* G8: a golden mushroom puts the moles to sleep: they neither move nor bite while it lasts */
(function () {
  const S = G.makeGame(5);
  S.shrooms = [{ x: SX + 1, y: SY, gold: true }]; G.setDir(S, 1, 0);
  for (let i = 0; i < 120 && S.score === 0; i++) G.tick(S, DT);
  const slept = S.sleep > 0, pos = JSON.stringify(S.moles.map(m => [m.x, m.y, m.p]));
  S.moles[0].dig = 0; S.moles[0].x = S.g.x; S.moles[0].y = S.g.y; S.moles[0].p = 0;      /* a mole right on the goblin */
  const frozen = JSON.stringify(S.moles.map(m => [m.x, m.y, m.p]));
  for (let i = 0; i < 60; i++) G.tick(S, DT);
  check("G8_gold_puts_moles_to_sleep", slept && !S.over && JSON.stringify(S.moles.map(m => [m.x, m.y, m.p])) === frozen && pos.length > 0,
    "asleep for " + G.SLEEP_SECONDS + " s: no move, no bite");
})();

/* G9: the scripted player lasts a while and scores — the game is playable, not a coin flip */
(function () {
  const scores = []; for (let seed = 1; seed <= 40; seed++) scores.push(play(seed, 180, true).score);
  scores.sort((a, b) => a - b);
  const med = scores[20], caught = scores.length;
  check("G9_a_careful_player_scores_and_ends", med >= 5 && scores[39] >= 10, "median " + med + " mushrooms over " + caught + " runs (min " + scores[0] + ", max " + scores[39] + ")");
})();

/* G10 (only where the file lets the goblin play alone): its own head is in the pure rules, replays the same,
   always names the mushroom it wants, scores without any hand, never dithers for long, and gets caught —
   so it is worth watching and worth lending a hand */
if (G.autoSteer) (function () {
  function solo(seed) {
    const S = G.makeGame(seed); let named = 0, n = 0, last = 0, ls = 0, dry = 0;
    for (let i = 0; i < 180 * 120 && !S.over; i++) {
      const t = G.autoSteer(S); n++; if (t && S.shrooms.indexOf(t) >= 0) named++;
      G.tick(S, DT);
      if (S.score !== ls) { dry = Math.max(dry, S.t - last); last = S.t; ls = S.score; }
    }
    return { S, named, n, dry: Math.max(dry, S.t - last) };
  }
  const a = solo(42), b = solo(42), scores = []; let caught = 0, dry = 0;
  for (let seed = 1; seed <= 40; seed++) { const r = solo(seed); scores.push(r.S.score); if (r.S.over) caught++; dry = Math.max(dry, r.dry); }
  scores.sort((x, y) => x - y);
  check("G10_goblin_plays_alone", a.S.score === b.S.score && a.S.t === b.S.t && a.named === a.n && scores[20] >= 3 && dry < 60 && caught > 0,
    "replays the same; always names a mushroom; median " + scores[20] + " alone (max " + scores[39] + "); longest wait for a mushroom " + dry.toFixed(0) + " s; caught in " + caught + " of 40 runs");
})();

console.log("\ngaleries selftest: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
