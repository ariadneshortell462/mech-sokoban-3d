// 关卡求解器：广度优先搜索，输出最优步数解。
// 用法：node tools/solve.mjs  ->  生成 src/solutions.js
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { LEVELS } from '../src/levels.js';
import { parseLevel, solveFrom } from '../src/logic.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
let allOk = true;
LEVELS.forEach((lv, i) => {
  const t0 = Date.now();
  const level = parseLevel(lv.map);
  if (level.boxes.length !== level.targets.length) {
    console.log(`#${i + 1} ${lv.name}: 箱子数(${level.boxes.length}) 与目标数(${level.targets.length}) 不一致`);
    allOk = false;
    return;
  }
  const path = solveFrom(level, level.player, level.boxes, 6_000_000);
  const ok = !!path;
  if (!ok) allOk = false;
  console.log(`#${String(i + 1).padStart(2)} ${lv.name.padEnd(6, '　')} ${ok ? String(path.length).padStart(4) + ' 步' : ' 无解'}  ${Date.now() - t0}ms`);
  if (ok) out.push(path);
});

if (allOk) {
  const file = `// 由 tools/solve.mjs 自动生成：每关的最优解（u/d/l/r）。请勿手改。\nexport const SOLUTIONS = [\n${out
    .map((p) => `  '${p}',`)
    .join('\n')}\n];\n`;
  writeFileSync(resolve(here, '../src/solutions.js'), file);
  console.log(`\n已写入 src/solutions.js（${out.length} 关）`);
} else {
  console.log('\n存在无解关卡，未写入 solutions.js');
  process.exitCode = 1;
}
