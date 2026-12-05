// 逻辑回归：按 solutions.js 逐步重放（与游戏内 move() 使用同一套 tryMove），确认 24 关全部可通关。
// 用法：node tools/verify.mjs
import { LEVELS } from '../src/levels.js';
import { SOLUTIONS } from '../src/solutions.js';
import { parseLevel, tryMove, isSolved, solveFrom, DIRS } from '../src/logic.js';

const CHAR = { u: 'up', d: 'down', l: 'left', r: 'right' };
let bad = 0;
LEVELS.forEach((lv, i) => {
  const L = parseLevel(lv.map);
  let player = L.player;
  let boxes = L.boxes.slice();
  const sol = SOLUTIONS[i];
  let err = null;
  for (const ch of sol) {
    const [dx, dy] = DIRS[CHAR[ch]];
    const r = tryMove(L, player, boxes, dx, dy);
    if (r.blocked) { err = `第 ${sol.indexOf(ch)} 步被阻挡`; break; }
    player = r.to;
    if (r.pushed) boxes = boxes.map((b) => (b === r.boxFrom ? r.boxTo : b)).sort((a, b) => a - b);
  }
  if (!err && !isSolved(L, boxes)) err = '走完仍未通关';
  if (err) bad++;
  console.log(`#${String(i + 1).padStart(2)} ${lv.name.padEnd(6, '　')} ${err ? '失败: ' + err : `通过 (${sol.length} 步)`}`);
});

// 提示功能：从中途局面求解
const L = parseLevel(LEVELS[10].map);
const mid = solveFrom(L, L.player, L.boxes, 1500000);
console.log('\n第 11 关中途求解:', mid ? `${mid.length} 步` : '未找到');
if (bad) {
  console.log(`\n${bad} 关未通过`);
  process.exitCode = 1;
} else {
  console.log('\n全部关卡逻辑验证通过');
}
