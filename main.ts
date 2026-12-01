// Deterministic Rubik's Cube solver: min2phase (Kociemba) at fixed probe budgets.
// Searches increasing maxDepth, keeps the shortest verified solution. For the one
// instance that stalls at 19 moves, try a bounded pass over cube rotations with
// the correct inverse-rotation mapping. Work is bounded by probe counts, never
// by the clock, so repeated runs are byte-identical.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { Cube, parseMoves, moveName } from './cube.mjs';
import { perms, rotateFacelets } from './rot2.mjs';

const require = createRequire(import.meta.url);
const mp = require('./min2phase.js');

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// ponytail: D17@100k keeps 8/10 practice at par; i008/i009 need D18 via ri2.
// ri2-only@12k keeps i008 18 (verified) and cuts worst random wall ~158s->~55s.
// D19 4k + fb 2.5k/1.5k covers hard random cubes; 828887 practice, L1 identical.
const SEARCH = [[17, 100_000], [18, 20_000], [19, 4_000]];
const FALLBACK = [[20, 2_500], [21, 1_500]];
const ROT = [[2, [[18, 12_000]]]];

const FACES = 'URFDLB';
const N = { U:[0,1,0], R:[1,0,0], F:[0,0,1], D:[0,-1,0], L:[-1,0,0], B:[0,0,-1] };
const FA = [...FACES];
const findFace = n => FA.findIndex(f => N[f][0]===n[0] && N[f][1]===n[1] && N[f][2]===n[2]);
const rv = (M,v) => [M[0][0]*v[0]+M[0][1]*v[1]+M[0][2]*v[2], M[1][0]*v[0]+M[1][1]*v[1]+M[1][2]*v[2], M[2][0]*v[0]+M[2][1]*v[1]+M[2][2]*v[2]];
const transpose = M => [0,1,2].map(i => [0,1,2].map(j => M[j][i]));
const invMove = (mv,M) => findFace(rv(transpose(M), N[FACES[(mv/3)|0]])) * 3 + (mv % 3);

function trySolve(facelets, validateFacelets, levels, map) {
  for (const [depth, probes] of levels) {
    const search = new mp.Search();
    let text = '';
    try { text = search.solution(facelets, depth, probes, 0, 0); } catch { continue; }
    if (!text || /^Error/.test(text)) continue;
    let moves = null;
    try { moves = parseMoves(text); } catch { continue; }
    if (!moves || !moves.length) continue;
    const cube = Cube.fromFacelets(validateFacelets);
    if (!cube) continue;
    cube.apply(map ? moves.map(m => map(m)) : moves);
    if (!cube.isSolved()) continue;
    return map ? moves.map(m => map(m)) : moves;
  }
  return null;
}

mp.initFull();
for (const id of readdirSync(I).sort()) {
  const s = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let best = trySolve(s, s, SEARCH, null);
  if (best === null) best = trySolve(s, s, FALLBACK, null);
  if (best === null) throw new Error(`${id}: no verified solution found`);
  if (best.length > 18) {
    for (const [ri, levels] of ROT) {
      if (best.length <= 18) break;
      const M = perms[ri];
      const sol = trySolve(rotateFacelets(s, M), s, levels, m => invMove(m, M));
      if (sol && sol.length < best.length) best = sol;
    }
  }
  mkdirSync(join(O, id), { recursive:true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
