// 难度分级：关卡已按最优步数升序排列，这里按「最优步数」把它们划成四档。
import { LEVELS } from './levels.js';
import { SOLUTIONS } from './solutions.js';

export const TIERS = [
  { id: 'apprentice', name: '学徒', sub: '熟悉操作', maxPar: 17, hue: '#35ff7e', rgb: '53,255,126' },
  { id: 'mechanic', name: '技工', sub: '学会绕路', maxPar: 24, hue: '#38d8ff', rgb: '56,216,255' },
  { id: 'engineer', name: '工程师', sub: '考验规划', maxPar: 37, hue: '#ff9a1f', rgb: '255,154,31' },
  { id: 'master', name: '总师', sub: '一格一格算', maxPar: Infinity, hue: '#ff5a4a', rgb: '255,90,74' },
];

export const PARS = SOLUTIONS.map((s) => s.length);

export function tierIndexOf(level) {
  const par = PARS[level] ?? 0;
  const i = TIERS.findIndex((t) => par <= t.maxPar);
  return i < 0 ? TIERS.length - 1 : i;
}

// 每档包含的关卡下标
export const TIER_LEVELS = TIERS.map((_, t) => LEVELS.map((_, i) => i).filter((i) => tierIndexOf(i) === t));

export function tierRange(t) {
  const list = TIER_LEVELS[t];
  if (!list.length) return '';
  const a = PARS[list[0]], b = PARS[list[list.length - 1]];
  return a === b ? `最优 ${a} 步` : `最优 ${a}–${b} 步`;
}

export function starsFor(moves, par) {
  return moves <= par ? 3 : moves <= Math.ceil(par * 1.4) ? 2 : 1;
}
