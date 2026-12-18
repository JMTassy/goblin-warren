/* ile-selftest.js — proof suite for the ÎLE sandbox trial.
   Extracts the pure rules between the ILE-LOGIC markers and runs them under Node:
   no browser, no clock, no network. Run whole:  node ile-selftest.js ile.html
   authority=false · claim=NO_CLAIM · a witness script, not part of the game. */
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, process.argv[2] || "ile.html"), "utf8");
const m = html.match(/\/\* ===== ILE-LOGIC-BEGIN[\s\S]*?\*\/([\s\S]*?)\/\* ===== ILE-LOGIC-END/);
if (!m) { console.log("FAIL: logic markers not found"); process.exit(1); }
const code = m[1];
(0, eval)(code + "\n;globalThis.I={W,H,MAXH,DAY,NIGHT,POP_MAX,FINDS,PIECES,unlocked,makeIsland,tap,tick,replay,walkable,isLand,isNight,doors};");
const I = globalThis.I, W = I.W, H = I.H;
let pass = 0, fail = 0;
function check(name, ok, detail) { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + " — " + detail); }
const DT = 1 / 60;
function run(S, seconds) { for (let i = 0; i < seconds * 60; i++) I.tick(S, DT); }
function lcg(seed) { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const land = (S, x, y) => I.isLand(S, x, y);
/* places on an island where each thing can be built */
function spots(S) {
  const o = {};
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const l = (a, b) => land(S, x + a, y + b);
    if (!o.square && l(0, 0) && l(1, 0) && l(0, 1) && l(1, 1)) o.square = [x, y];
    if (!o.row && l(0, 0) && l(1, 0) && l(2, 0)) o.row = [x, y];
    if (!o.plus && l(0, 0) && l(1, 0) && l(-1, 0) && l(0, 1) && l(0, -1)) o.plus = [x, y];
    if (!o.shore && l(0, 0) && NB.some(k => !l(k[0], k[1]))) o.shore = [x, y];
    if (!o.inland && l(0, 0) && NB.every(k => l(k[0], k[1]))) o.inland = [x, y];
    if (!o.sea && !l(0, 0) && NB.some(k => l(k[0], k[1]))) o.sea = [x, y];
  }
  return o;
}

/* I1: the rules zone is pure */
check("I1_rules_are_pure", !/Math\.random|Date\.|document\.|window\.|localStorage|fetch\(|performance\./.test(code), "no random, clock, DOM, storage or network in the rules");

/* I2: every island is one piece of land with sea all around, big enough to build on */
(function () {
  let bad = 0, min = 999, max = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const S = I.makeIsland(seed); let n = 0, edge = 0, seen = new Set(), q = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (land(S, x, y)) { n++; if (!q.length) q.push([x, y]); if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge++; }
    seen.add(q[0][1] * W + q[0][0]);
    for (let i = 0; i < q.length; i++) for (const k of NB) { const a = q[i][0] + k[0], b = q[i][1] + k[1]; if (land(S, a, b) && !seen.has(b * W + a)) { seen.add(b * W + a); q.push([a, b]); } }
    min = Math.min(min, n); max = Math.max(max, n);
    if (edge || q.length !== n || n < 60) bad++;
  }
  check("I2_island_is_one_piece_in_the_sea", bad === 0, "60 islands: " + min + " to " + max + " land tiles, " + bad + " broken");
})();

/* I3: same seed and same taps give the same island, goblins included */
(function () {
  function play(seed) { const S = I.makeIsland(seed), r = lcg(99); for (let i = 0; i < 400; i++) { I.tap(S, Math.floor(r() * W), Math.floor(r() * H), r() < 0.85 ? "put" : "del"); run(S, 0.5); } return S; }
  const key = S => JSON.stringify([S.h, S.plank, S.kind, S.foundN, S.t.toFixed(2), S.gob.map(g => [g.home, g.x, g.y, g.inside])]);
  const a = play(3), b = play(3), c = play(4);
  check("I3_replay_is_deterministic", key(a) === key(b) && key(a) !== key(c), "seed 3 twice identical after 400 taps and 200 s; seed 4 differs");
})();

/* I4: each of the eight things can be grown, on every island, by its own small recipe */
(function () {
  let islands = 0, missing = [];
  for (let seed = 1; seed <= 30; seed++) {
    const S = I.makeIsland(seed), o = spots(S), put = (x, y) => I.tap(S, x, y, "put");
    if (!o.square || !o.row || !o.plus || !o.shore || !o.inland || !o.sea) { missing.push(seed + ":no room"); continue; }
    const T = (recipe) => { const Z = I.makeIsland(seed); recipe((x, y) => I.tap(Z, x, y, "put")); return Z.found; };
    const got = {
      hutte: T(p => p(o.inland[0], o.inland[1])).hutte,
      maison: T(p => { p(o.row[0], o.row[1]); p(o.row[0] + 1, o.row[1]); }).maison,
      salle: T(p => { p(o.square[0], o.square[1]); p(o.square[0] + 1, o.square[1]); p(o.square[0], o.square[1] + 1); p(o.square[0] + 1, o.square[1] + 1); }).salle,
      tour: T(p => { for (let k = 0; k < 3; k++) p(o.inland[0], o.inland[1]); }).tour,
      ponton: T(p => p(o.sea[0], o.sea[1])).ponton,
      phare: T(p => { for (let k = 0; k < 3; k++) p(o.shore[0], o.shore[1]); }).phare,
      marche: T(p => { for (let k = 0; k < 3; k++) p(o.row[0] + k, o.row[1]); }).marche,
      jardin: T(p => { for (const k of NB) p(o.plus[0] + k[0], o.plus[1] + k[1]); }).jardin
    };
    void put;
    const lacks = I.FINDS.filter(f => !got[f]);
    if (lacks.length) missing.push(seed + ":" + lacks.join("+")); else islands++;
  }
  check("I4_all_eight_can_be_grown", missing.length === 0, islands + " of 30 islands grow all eight" + (missing.length ? "; missing " + missing.slice(0, 5).join(" ") : ""));
})();

/* I5: never punish — through 2,000 wild taps nothing is ever lost that was found, nothing throws, there is no end */
(function () {
  const S = I.makeIsland(11), r = lcg(5); let lostFind = 0, prev = 0, threw = "";
  try {
    for (let i = 0; i < 2000; i++) { I.tap(S, Math.floor(r() * (W + 2)) - 1, Math.floor(r() * (H + 2)) - 1, r() < 0.7 ? "put" : "del"); run(S, 0.2); if (S.foundN < prev) lostFind++; prev = S.foundN; }
  } catch (e) { threw = String(e); }
  check("I5_never_punish", !threw && lostFind === 0 && !("over" in S) && !("score" in S), "2,000 wild taps: " + (threw || "no error") + ", finds never taken back (" + S.foundN + "/8 found), no end and no score in the state");
})();

/* I6: goblins move in — as many as the homes hold — and never stand on a block, a garden or open sea */
(function () {
  const S = I.makeIsland(7), o = spots(S); let badStand = 0;
  I.tap(S, o.inland[0], o.inland[1], "put");
  run(S, 5); const one = S.gob.length;
  I.tap(S, o.square[0], o.square[1], "put"); I.tap(S, o.square[0] + 1, o.square[1], "put");
  const r = lcg(8);
  for (let i = 0; i < 300; i++) {
    I.tap(S, Math.floor(r() * W), Math.floor(r() * H), r() < 0.8 ? "put" : "del");
    for (let k = 0; k < 30; k++) { I.tick(S, DT); for (const g of S.gob) if (!g.inside && !I.walkable(S, g.x, g.y)) badStand++; }
  }
  const cap = S.cap.reduce((a, b) => a + b, 0), over = S.gob.filter(g => S.cap[g.home] === 0).length;
  check("I6_goblins_move_in_and_stay_on_the_ground", one === 1 && badStand === 0 && over === 0 && S.gob.length <= Math.min(cap, I.POP_MAX),
    "1 hut → " + one + " goblin; after 300 taps: " + S.gob.length + " goblins for " + cap + " beds, " + badStand + " standing where they cannot, " + over + " without a home");
})();

/* I7: at night everyone is indoors; in the morning they come back out */
(function () {
  const S = I.makeIsland(7), o = spots(S);
  for (let k = 0; k < 3; k++) I.tap(S, o.row[0] + k, o.row[1], "put");
  I.tap(S, o.sea[0], o.sea[1], "put");
  run(S, 30); const outDay = S.gob.filter(g => !g.inside).length;
  run(S, I.DAY - 30 + 10); const outNight = S.gob.filter(g => !g.inside).length, night = I.isNight(S);
  run(S, I.NIGHT - 10 + 8); const outMorning = S.gob.filter(g => !g.inside).length;
  check("I7_home_at_night_out_in_the_morning", outDay > 0 && night && outNight === 0 && outMorning > 0, outDay + " out by day, " + outNight + " out ten seconds into the night, " + outMorning + " out the next morning");
})();

/* I8: taking a home away hurts nobody — its goblin moves to a free bed, or sails off */
(function () {
  const S = I.makeIsland(7), o = spots(S);
  I.tap(S, o.inland[0], o.inland[1], "put"); run(S, 4);
  I.tap(S, o.inland[0], o.inland[1], "del"); const gone = S.gob.length;
  I.tap(S, o.inland[0], o.inland[1], "put"); I.tap(S, o.inland[0], o.inland[1], "put"); run(S, 6);
  const two = S.gob.length; I.tap(S, o.inland[0], o.inland[1], "del");
  check("I8_removing_a_home_hurts_nobody", gone === 0 && two === 2 && S.gob.length === 1 && S.gob[0].home === o.inland[1] * W + o.inland[0], "hut removed → 0 goblins; two floors → " + two + "; one floor less → " + S.gob.length + ", still housed");
})();

/* I9: the island is its seed and its taps — replaying the saved list rebuilds it exactly */
(function () {
  const S = I.makeIsland(21), r = lcg(77);
  for (let i = 0; i < 300; i++) { I.tap(S, Math.floor(r() * W), Math.floor(r() * H), r() < 0.8 ? "put" : "del"); run(S, 0.1); }
  const R = I.replay(21, JSON.parse(JSON.stringify(S.log)));
  check("I9_island_is_seed_plus_taps", JSON.stringify([S.h, S.plank, S.kind, S.found]) === JSON.stringify([R.h, R.plank, R.kind, R.found]), S.log.length + " taps replayed: same blocks, same buildings, same finds");
})();

/* grows all eight things on an island, by the same small recipes as I4 */
function growAll(S) {
  const o = spots(S), p = (x, y) => I.tap(S, x, y, "put"), d = (x, y) => I.tap(S, x, y, "del");
  const clear = () => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) while (d(x, y)) {} };
  p(o.inland[0], o.inland[1]); clear();
  for (let k = 0; k < 3; k++) p(o.row[0] + k, o.row[1]); clear();
  p(o.square[0], o.square[1]); p(o.square[0] + 1, o.square[1]); p(o.square[0], o.square[1] + 1); p(o.square[0] + 1, o.square[1] + 1); clear();
  for (let k = 0; k < 3; k++) p(o.inland[0], o.inland[1]); clear();
  for (let k = 0; k < 3; k++) p(o.shore[0], o.shore[1]); clear();
  for (const k of NB) p(o.plus[0] + k[0], o.plus[1] + k[1]); clear();
  p(o.sea[0], o.sea[1]); clear();
  return o;
}

/* I10: pieces open by finding things — shut before, open at the exact count, never shut again */
(function () {
  const S = I.makeIsland(7), o = spots(S); let early = 0, late = 0, reshut = 0;
  const seen = {};
  const probe = () => { for (const [name, need] of I.PIECES) { const open = I.unlocked(S, name); if (open && S.foundN < need) early++; if (!open && S.foundN >= need) late++; if (seen[name] && !open) reshut++; if (open) seen[name] = true; } };
  const refused = I.tap(S, o.inland[0], o.inland[1], "arbre") === false && S.deco.every(v => v === 0) && S.log.length === 0;
  probe(); growAll(S); probe();
  const r = lcg(3);
  for (let i = 0; i < 600; i++) { I.tap(S, Math.floor(r() * W), Math.floor(r() * H), r() < 0.5 ? "del" : "put"); probe(); }
  const all = I.PIECES.every(q => I.unlocked(S, q[0]));
  check("I10_pieces_open_by_finding_and_stay_open", refused && all && !early && !late && !reshut, "tree refused at 0 finds; all four open at " + S.foundN + "/8; " + early + " opened early, " + late + " opened late, " + reshut + " shut again in 600 wild taps");
})();

/* I11: each piece goes only where it belongs, nobody stands on one, and a saved island with pieces replays exactly */
(function () {
  const S = I.makeIsland(7), o = growAll(S); let wrong = 0, badStand = 0;
  const names = I.PIECES.map(q => q[0]);
  if (I.tap(S, o.sea[0], o.sea[1], "arbre") || I.tap(S, o.inland[0], o.inland[1], "barque")) wrong++;
  const okTree = I.tap(S, o.inland[0], o.inland[1], "arbre"), twice = I.tap(S, o.inland[0], o.inland[1], "statue");
  const okBoat = I.tap(S, o.sea[0], o.sea[1], "barque");
  const gone = I.tap(S, o.inland[0], o.inland[1], "del") && S.deco[o.inland[1] * W + o.inland[0]] === 0 && S.h[o.inland[1] * W + o.inland[0]] === 0;
  const r = lcg(41);
  for (let i = 0; i < 500; i++) {
    const x = Math.floor(r() * W), y = Math.floor(r() * H), c = r();
    I.tap(S, x, y, c < 0.4 ? "put" : c < 0.5 ? "del" : names[Math.floor(r() * 4)]);
    for (let k = 0; k < 20; k++) { I.tick(S, DT); for (const g of S.gob) if (!g.inside && (!I.walkable(S, g.x, g.y) || S.deco[g.y * W + g.x])) badStand++; }
    for (let j = 0; j < W * H; j++) { const d = S.deco[j]; if (d && (S.h[j] > 0 || S.plank[j] || (d === 3) === (S.land[j] === 1))) wrong++; }
  }
  const placed = S.deco.filter(v => v).length, R = I.replay(7, JSON.parse(JSON.stringify(S.log)));
  const same = JSON.stringify([S.h, S.plank, S.deco, S.kind, S.found]) === JSON.stringify([R.h, R.plank, R.deco, R.kind, R.found]);
  const old = I.replay(7, [[1, o.inland[0], o.inland[1]], [0, o.inland[0], o.inland[1]], [1, o.sea[0], o.sea[1]]]);
  check("I11_pieces_sit_where_they_belong_and_replay", okTree && !twice && okBoat && gone && wrong === 0 && badStand === 0 && same && placed > 0 && old.deco.every(v => v === 0) && old.foundN === 2,
    placed + " pieces standing after 500 mixed taps: " + wrong + " misplaced, " + badStand + " goblins standing on one; " + S.log.length + " taps replayed " + (same ? "identical" : "DIFFERENT") + "; an older save without pieces still loads");
})();

console.log("\nile selftest: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
