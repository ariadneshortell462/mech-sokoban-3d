// 按最优解步数给关卡排序（开发期工具）：node tools/sort-levels.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { LEVELS } from '../src/levels.js';
import { SOLUTIONS } from '../src/solutions.js';
const src = readFileSync('src/levels.js', 'utf8');
const head = src.slice(0, src.indexOf('export const LEVELS = ['));
const body = src.slice(src.indexOf('export const LEVELS = [') + 'export const LEVELS = ['.length, src.lastIndexOf('];'));
// 按 "  {\n    name:" 切分条目
const entries = body.split(/\n(?=  \{\n)/).map((s) => s.replace(/^\s*\n/, '').replace(/,\s*$/, '')).filter((s) => s.includes('name:'));
if (entries.length !== LEVELS.length || entries.length !== SOLUTIONS.length) throw new Error('条目数不一致: ' + entries.length);
const order = LEVELS.map((lv, i) => ({ lv, len: SOLUTIONS[i].length, i })).sort((a, b) => a.len - b.len || a.i - b.i);
const out = head + 'export const LEVELS = [\n' + order.map((o) => '  ' + entries[o.i].trim().replace(/^/, '') + ',').join('\n') + '\n];\n';
writeFileSync('src/levels.js', out);
console.log(order.map((o, k) => `${k + 1}. ${o.lv.name} ${o.len}`).join('\n'));
