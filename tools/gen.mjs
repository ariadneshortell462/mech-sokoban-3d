// 随机关卡生成 + 求解筛选，用于补充中等难度关卡（开发期工具）
import { parseLevel, isSolved, DIRS } from '../src/logic.js';
import { writeFileSync } from 'node:fs';

const ORDER = ['up', 'down', 'left', 'right'];
const CHAR = { up: 'u', down: 'd', left: 'l', right: 'r' };

function solve(level, maxStates = 400000) {
  const { w, n, wall, floor } = level;
  const nb = new Int32Array(n * 4).fill(-1);
  for (let i = 0; i < n; i++) {
    if (!floor[i]) continue;
    const x = i % w, y = (i / w) | 0;
    ORDER.forEach((k, d) => {
      const nx = x + DIRS[k][0], ny = y + DIRS[k][1];
      if (nx < 0 || ny < 0 || nx >= w) return;
      const j = ny * w + nx;
      if (wall[j] || !floor[j]) return;
      nb[i * 4 + d] = j;
    });
  }
  const key = (p, bs) => p + '|' + bs.join(',');
  const prev = new Map();
  prev.set(key(level.player, level.boxes), null);
  let frontier = [{ p: level.player, bs: level.boxes }];
  let expanded = 0;
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      expanded++;
      if (expanded > maxStates) return null;
      for (let d = 0; d < 4; d++) {
        const np = nb[s.p * 4 + d];
        if (np < 0) continue;
        let bs = s.bs;
        const bi = s.bs.indexOf(np);
        if (bi >= 0) {
          const bj = nb[np * 4 + d];
          if (bj < 0 || s.bs.includes(bj)) continue;
          bs = s.bs.slice();
          bs[bi] = bj;
          bs.sort((a, b) => a - b);
        }
        const k = key(np, bs);
        if (prev.has(k)) continue;
        prev.set(k, { from: key(s.p, s.bs), move: CHAR[ORDER[d]] });
        if (isSolved(level, bs)) {
          let path = '', cur = k;
          while (prev.get(cur)) { path = prev.get(cur).move + path; cur = prev.get(cur).from; }
          return { path, expanded };
        }
        next.push({ p: np, bs });
      }
    }
    frontier = next;
  }
  return null;
}

let seed = Number(process.argv[2] || 12345);
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (arr) => arr[(rand() * arr.length) | 0];

const want = Number(process.argv[3] || 6);
const found = [];
const seen = new Set();
for (let attempt = 0; attempt < 60000 && found.length < want; attempt++) {
  const w = 9 + ((rand() * 3) | 0);
  const h = 7 + ((rand() * 2) | 0);
  const g = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      const border = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      row.push(border ? '#' : ' ');
    }
    g.push(row);
  }
  // 左右对称的内部墙体
  const pWall = 0.14 + rand() * 0.1;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < Math.ceil(w / 2); x++) {
      if (rand() < pWall) { g[y][x] = '#'; g[y][w - 1 - x] = '#'; }
    }
  }
  const free = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (g[y][x] === ' ') free.push([x, y]);
  const nb = Number(process.argv[4] || 3);
  if (free.length < nb * 2 + 3) continue;
  // 连通性检查
  const cells = free.map(([x, y]) => y * w + x);
  const set = new Set(cells);
  const seenC = new Set([cells[0]]);
  const st = [cells[0]];
  while (st.length) {
    const i = st.pop(); const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of Object.values(DIRS)) {
      const j = (y + dy) * w + (x + dx);
      if (set.has(j) && !seenC.has(j)) { seenC.add(j); st.push(j); }
    }
  }
  if (seenC.size !== cells.length) continue;
  const pool = cells.slice();
  const take = () => pool.splice((rand() * pool.length) | 0, 1)[0];
  const targets = [];
  for (let k = 0; k < nb; k++) targets.push(take());
  const boxes = [];
  for (let k = 0; k < nb; k++) {
    let b;
    do { b = take(); } while (targets.includes(b));
    boxes.push(b);
  }
  const player = take();
  const ch = (i, c) => { g[(i / w) | 0][i % w] = c; };
  targets.forEach((t) => ch(t, '.'));
  boxes.forEach((b) => ch(b, '$'));
  ch(player, '@');
  const lines = g.map((r) => r.join(''));
  const sig = lines.join('\n');
  if (seen.has(sig)) continue;
  seen.add(sig);
  let level;
  try { level = parseLevel(lines); } catch { continue; }
  if (level.boxes.length !== nb || level.targets.length !== nb) continue;
  const r = solve(level);
  if (!r) continue;
  const len = r.path.length;
  if (len < 35 || len > 95) continue;
  // 偏好：解的长度长、状态空间大（说明有思考量）
  found.push({ lines, len, expanded: r.expanded, score: len + Math.min(r.expanded, 60000) / 1500 });
}
found.sort((a, b) => b.score - a.score);
found.slice(0, want).forEach((f) => {
  console.log(`// 步数=${f.len} 状态=${f.expanded}`);
  console.log(f.lines.map((l) => `      '${l}',`).join('\n'));
  console.log('');
});
