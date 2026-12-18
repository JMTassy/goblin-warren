/* creuse-selftest.js — proof suite for the "creuse ton terrier" trial.
   Extracts the pure rules between the CREUSE-LOGIC markers and runs them under Node:
   no browser, no clock, no network. Run whole:  node creuse-selftest.js creuse.html
   authority=false · claim=NO_CLAIM · a witness script, not part of the game. */
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, process.argv[2] || "creuse.html"), "utf8");
const m = html.match(/\/\* ===== CREUSE-LOGIC-BEGIN[\s\S]*?\*\/([\s\S]*?)\/\* ===== CREUSE-LOGIC-END/);
if (!m) { console.log("FAIL: logic markers not found"); process.exit(1); }
const code = m[1];
(0, eval)(code + "\n;globalThis.C={W,H,EX,EY,EARTH,DUG,ROCK,GEM,KINDS,makeGame,dig,canDig,tick,route,at};");
const C = globalThis.C, W = C.W, H = C.H;
let pass = 0, fail = 0;
function check(name, ok, detail) { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + " — " + detail); }
const count = (S, v) => S.tile.filter(t => t === v).length;
/* dig a list of tiles, return the events */
function digs(S, list) { const ev = []; for (const [x, y] of list) { C.dig(S, x, y); ev.push(...S.events); S.events.length = 0; } return ev; }
/* dig everything that can be dug, in reading order, until nothing moves */
function digAll(S) { let moved = true; while (moved) { moved = false; for (let i = 0; i < W * H; i++) if (C.canDig(S, i % W, Math.floor(i / W))) { C.dig(S, i % W, Math.floor(i / W)); moved = true; } } S.events.length = 0; }

/* C1 boot */
let S = C.makeGame();
check("C1 boot", S.tile.length === W * H && C.at(S, C.EX, C.EY) === C.DUG && S.dug === 1 && S.rooms.length === 0 && S.gobs.length === 0,
  `${W}x${H} tiles, one dug tile at the entrance, no room, no goblin`);

/* C2 the first touch works: the tile under the arrow can be dug */
check("C2 first touch", C.canDig(S, C.EX, 1) || (C.canDig(S, C.EX - 1, 0) && C.canDig(S, C.EX + 1, 0)),
  `tile under the entrance is ${C.at(S, C.EX, 1)} (0 earth, 3 crystal), so the opening hint is true`);

/* C3 digging needs a neighbour tunnel; a refusal changes nothing */
S = C.makeGame(); let before = JSON.stringify(S.tile);
let ok = C.dig(S, 0, 9), ev = S.events.slice(); S.events.length = 0;
check("C3 far refusal", ok === false && ev.join() === "far" && JSON.stringify(S.tile) === before && S.dug === 1, `events=[${ev}], tiles unchanged`);

/* C4 rocks refuse, and cost nothing */
S = C.makeGame(); digAll(S);
const rocks = count(S, C.ROCK); before = JSON.stringify(S.tile);
let rockEv = []; for (let i = 0; i < W * H; i++) if (S.tile[i] === C.ROCK) { C.dig(S, i % W, Math.floor(i / W)); rockEv.push(...S.events); S.events.length = 0; }
check("C4 rocks", rocks > 0 && rockEv.every(e => e === "rock") && JSON.stringify(S.tile) === before, `${rocks} rocks, all refused, tiles unchanged`);

/* C5 no earth is ever walled off: everything that is not rock can be dug */
check("C5 all reachable", count(S, C.EARTH) === 0 && count(S, C.GEM) === 0 && count(S, C.DUG) === W * H - rocks, `dug ${count(S, C.DUG)} of ${W * H - rocks} non-rock tiles`);
let seedsOk = true; for (const seed of ["a", "b", "terrier2", "x9"]) { const T2 = C.makeGame(seed); digAll(T2); if (count(T2, C.EARTH) + count(T2, C.GEM) !== 0) seedsOk = false; }
check("C5b other seeds", seedsOk, "four more seeds dig out completely too");

/* C6 three side by side make a room, with one goblin, exactly on the third */
S = C.makeGame(); ev = digs(S, [[4, 0]]);
const r1 = S.rooms.length; ev = digs(S, [[3, 0]]);
check("C6 room on the third", r1 === 0 && S.rooms.length === 1 && ev.includes("room:nid") && S.gobs.length === 1 && S.room[3] === 0 && S.room[4] === 0 && S.room[5] === 0,
  `after 2 tiles: ${r1} rooms; after 3: ${S.rooms.length} room (${S.rooms[0] && S.rooms[0].kind}), ${S.gobs.length} goblin`);

/* C7 a tile belongs to one room at most; six in a row make two rooms */
ev = digs(S, [[6, 0], [7, 0], [8, 0]]);
const owned = S.room.filter(r => r >= 0).length;
check("C7 two rooms in a row", S.rooms.length === 2 && owned === 6 && S.rooms[1].kind === "cuisine" && S.rooms[1].x === 6, `rooms=${S.rooms.length}, tiles in rooms=${owned}, second=${S.rooms[1].kind} at x=${S.rooms[1].x}`);

/* C8 a column is not a room */
S = C.makeGame("col2"); S.tile = S.tile.map(() => C.EARTH); S.tile[C.EX] = C.DUG; let col = 0;
for (let y = 1; y < H; y++) if (C.dig(S, C.EX, y)) col++;
S.events.length = 0;
check("C8 column", col === H - 1 && S.rooms.length === 0, `dug ${col} tiles straight down in plain earth, rooms=${S.rooms.length}`);

/* C9 the six kinds come in order, then start again */
S = C.makeGame(); digAll(S);
const kinds = S.rooms.map(r => r.kind);
check("C9 kinds", S.rooms.length >= 7 && C.KINDS.every((k, i) => kinds[i] === k) && kinds[6] === C.KINDS[0] && S.gobs.length === S.rooms.length,
  `${S.rooms.length} rooms, first six = ${kinds.slice(0, 6).join(",")}, seventh = ${kinds[6]}, goblins = ${S.gobs.length}`);

/* C10 goblins only ever stand on dug tiles, one step at a time, and they do move */
let bad = 0, jumps = 0, moved = 0; const start = S.gobs.map(g => g.y * W + g.x);
for (let i = 0; i < 6000; i++) {
  const prev = S.gobs.map(g => [g.x, g.y]); C.tick(S);
  S.gobs.forEach((g, k) => { if (C.at(S, g.x, g.y) !== C.DUG) bad++; const d = Math.abs(g.x - prev[k][0]) + Math.abs(g.y - prev[k][1]); if (d > 1) jumps++; if (d === 1) moved++; });
}
check("C10 goblins walk the tunnels", bad === 0 && jumps === 0 && moved > 50, `6000 ticks: ${moved} steps, ${bad} off-tunnel, ${jumps} jumps`);

/* C11 crystals: each one is counted once */
S = C.makeGame(); const gemsThere = count(S, C.GEM); digAll(S);
check("C11 crystals", gemsThere > 0 && S.gems === gemsThere, `${gemsThere} crystals in the earth, ${S.gems} found after digging everything`);

/* C12 same hand, same warren */
function play(seed) { const T2 = C.makeGame(seed); digAll(T2); for (let i = 0; i < 900; i++) C.tick(T2); return JSON.stringify(T2); }
check("C12 determinism", play("z") === play("z") && play("z") !== play("y"), "same seed and same moves give the same state; another seed differs");

/* C13 the rules zone is pure */
const banned = ["Math.random", "Date", "document", "window", "localStorage", "fetch", "setTimeout", "performance"].filter(w => code.indexOf(w) >= 0);
check("C13 pure rules", banned.length === 0, banned.length ? "found: " + banned.join(",") : "no clock, no random, no DOM, no network, no storage");

/* C14 never punish: nothing in the whole file stores, sends or ends */
const whole = ["localStorage", "sessionStorage", "document.cookie", "fetch(", "XMLHttpRequest", "GAME_OVER", "game over"].filter(w => html.indexOf(w) >= 0);
check("C14 no storage, no network, no end", whole.length === 0, whole.length ? "found: " + whole.join(",") : "none found in the file");

console.log(`creuse selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
