// 推箱子核心逻辑（纯函数，渲染层与求解器共用）
// 字符约定：# 墙  . 目标  $ 箱子  * 箱子在目标上  @ 玩家  + 玩家在目标上  空格 地板/虚空

export const DIRS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export function parseLevel(lines) {
  const h = lines.length;
  const w = Math.max(...lines.map((s) => s.length));
  const n = w * h;
  const wall = new Uint8Array(n);
  const target = new Uint8Array(n);
  const open = new Uint8Array(n);
  let player = -1;
  const boxes = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = lines[y][x] || ' ';
      const i = y * w + x;
      if (c === '#') { wall[i] = 1; continue; }
      open[i] = 1;
      if (c === '@') player = i;
      else if (c === '+') { player = i; target[i] = 1; }
      else if (c === '$') boxes.push(i);
      else if (c === '*') { boxes.push(i); target[i] = 1; }
      else if (c === '.') target[i] = 1;
    }
  }
  if (player < 0) throw new Error('关卡缺少玩家起点 @');
  // 从玩家出发洪泛，得到真正可玩的地板区域；不可达的空格视为虚空
  const floor = new Uint8Array(n);
  const stack = [player];
  floor[player] = 1;
  while (stack.length) {
    const i = stack.pop();
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (wall[j] || floor[j] || !open[j]) continue;
      floor[j] = 1;
      stack.push(j);
    }
  }
  // 只保留紧贴地板的墙（其余墙体在画面中省略）
  const visibleWall = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!wall[i]) continue;
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (floor[ny * w + nx]) { near = true; break; }
        }
      }
      if (near) visibleWall[i] = 1;
    }
  }
  const targets = [];
  for (let i = 0; i < n; i++) if (target[i] && floor[i]) targets.push(i);
  return { w, h, n, wall, visibleWall, target, floor, player, boxes: boxes.sort((a, b) => a - b), targets };
}

// 尝试移动。boxes 为已排序的索引数组（原地修改由调用方决定）
export function tryMove(level, player, boxes, dx, dy) {
  const { w, h, wall } = level;
  const x = player % w, y = (player / w) | 0;
  const nx = x + dx, ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= w || ny >= h) return { blocked: true, by: 'wall' };
  const ni = ny * w + nx;
  if (wall[ni]) return { blocked: true, by: 'wall' };
  const bi = boxes.indexOf(ni);
  if (bi < 0) return { pushed: false, from: player, to: ni };
  const bx = nx + dx, by = ny + dy;
  if (bx < 0 || by < 0 || bx >= w || by >= h) return { blocked: true, by: 'wall', box: ni };
  const bj = by * w + bx;
  if (wall[bj]) return { blocked: true, by: 'wall', box: ni };
  if (boxes.includes(bj)) return { blocked: true, by: 'box', box: ni };
  return { pushed: true, from: player, to: ni, boxFrom: ni, boxTo: bj };
}

export function isSolved(level, boxes) {
  for (const t of level.targets) if (!boxes.includes(t)) return false;
  return true;
}

// 从任意局面出发的广度优先求解，返回最优解字符串（u/d/l/r）。
// 步数最优（按玩家每一步计）。超出状态上限或无解时返回 null；
// 传入 info 对象时，超出上限会把 info.limit 置为 true，便于区分“无解”和“算不完”。
const ORDER = ['up', 'down', 'left', 'right'];
const CHAR = { up: 'u', down: 'd', left: 'l', right: 'r' };

export function solveFrom(level, player, boxes, maxStates = 150000, info = null) {
  const { w, h, n, wall, floor } = level;
  const nb = new Int32Array(n * 4).fill(-1);
  for (let i = 0; i < n; i++) {
    if (!floor[i]) continue;
    const x = i % w, y = (i / w) | 0;
    ORDER.forEach((k, d) => {
      const nx = x + DIRS[k][0], ny = y + DIRS[k][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
      const j = ny * w + nx;
      if (wall[j] || !floor[j]) return;
      nb[i * 4 + d] = j;
    });
  }
  const key = (p, bs) => p + '|' + bs.join(',');
  const start = { p: player, bs: boxes.slice().sort((a, b) => a - b) };
  const prev = new Map();
  prev.set(key(start.p, start.bs), null);
  let frontier = [start];
  let expanded = 0;
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      if (++expanded > maxStates) {
        if (info) info.limit = true;
        return null;
      }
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
          let path = '';
          let cur = k;
          while (prev.get(cur)) {
            path = prev.get(cur).move + path;
            cur = prev.get(cur).from;
          }
          return path;
        }
        next.push({ p: np, bs });
      }
    }
    frontier = next;
  }
  return null;
}

