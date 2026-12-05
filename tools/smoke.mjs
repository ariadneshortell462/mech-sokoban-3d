// 自动化冒烟测试：用系统 Chrome 无头加载游戏，执行若干操作并截图。
// 用法：node tools/smoke.mjs [输出目录]
import puppeteer from 'puppeteer-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, process.argv[2] || 'shots');
mkdirSync(outDir, { recursive: true });
const url = pathToFileURL(resolve(root, 'dist/index.html')).href + '#hq'; // #hq：锁定最高画质，便于截图

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--window-size=1280,800'],
  defaultViewport: { width: 1280, height: 800, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => {
  await page.screenshot({ path: resolve(outDir, name + '.png') });
  console.log('截图', name);
};
const ready = (timeout = 90000) =>
  page.waitForFunction(
    () => {
      const g = window.__game;
      return g && g.mode !== 'intro' && !g.busy && !g.transitioning && !g.anim;
    },
    { timeout, polling: 80 }
  );
const key = async (k, n = 1) => {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press(k);
    await sleep(60);
    await ready();
  }
};
const state = () =>
  page.evaluate(() => {
    const g = window.__game;
    return {
      mode: g.mode, level: g.levelIndex + 1, moves: g.moves, pushes: g.pushes, path: g.path,
      boxes: g.boxes, player: g.player,
      filled: g.boxes.filter((b) => g.level.target[b]).length + '/' + g.level.targets.length,
      stars: g.progress.stars,
    };
  });

await page.goto(url, { waitUntil: 'load' });
await sleep(700);
await shot('01-intro');
await page.keyboard.press('ArrowUp'); // 跳过入场动画（这次输入会被保留执行）
await ready();
await page.keyboard.press('KeyR'); // 重置回初始局面
await ready();
await sleep(600);
await shot('02-level1');
console.log('初始', JSON.stringify(await state()));

// 帧率
const fps = await page.evaluate(
  () =>
    new Promise((res) => {
      let n = 0;
      const t0 = performance.now();
      const f = () => {
        n++;
        if (performance.now() - t0 > 2000) res((n / (performance.now() - t0)) * 1000);
        else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    })
);
console.log('无头软件渲染帧率 ≈', fps.toFixed(1), 'fps');

// 第 1 关：向右推一步即通关
await key('ArrowRight');
await sleep(700);
await shot('03-win-anim');
await page.waitForFunction(() => !document.getElementById('win').classList.contains('hidden'), { timeout: 60000 });
await sleep(500);
await shot('04-win-panel');
console.log('通关后', JSON.stringify(await state()));

// 下一关
await page.keyboard.press('Enter');
await sleep(1200);
await ready();
await page.keyboard.press('ArrowUp');
await ready();
await sleep(500);
await shot('05-level2');
console.log('第2关', JSON.stringify(await state()));

// 走几步并撤销
await key('ArrowLeft', 2);
await key('ArrowUp', 2);
await shot('06-level2-moved');
await key('KeyZ');
console.log('撤销后', JSON.stringify(await state()));
await key('KeyH');
await sleep(400);
await shot('07-hint');
await key('KeyR');
await sleep(300);
console.log('重置后', JSON.stringify(await state()));

// 演示：自动解第 2 关
await page.click('#btnDemo');
await page.waitForFunction(() => window.__game.mode === 'won', { timeout: 180000 });
await sleep(600);
console.log('演示通关', JSON.stringify(await state()));
await shot('08-level2-solved');
await key('KeyR');
await sleep(300);
console.log('通关后重置', JSON.stringify(await state()));

// 选关界面：按难度切换
await key('KeyL');
await sleep(700);
await shot('09-levels');
const tierInfo = () =>
  page.evaluate(() => ({
    tabs: [...document.querySelectorAll('#lvTabs .tab')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()),
    on: document.querySelector('#lvTabs .tab.on b')?.textContent,
    cards: [...document.querySelectorAll('#lvGrid .card .no')].map((c) => c.textContent),
    info: document.getElementById('lvTierInfo').textContent,
  }));
console.log('选关-默认', JSON.stringify(await tierInfo()));
await page.keyboard.press('ArrowRight');
await sleep(600);
console.log('选关-右切', JSON.stringify(await tierInfo()));
await shot('09b-levels-tier2');
await page.click('#lvTabs .tab:nth-child(4)');
await sleep(600);
console.log('选关-点总师', JSON.stringify(await tierInfo()));
await shot('09c-levels-tier4');
await page.click('#lvGrid .card:nth-child(2)');
await sleep(1400);
await ready();
await page.keyboard.press('ArrowUp');
await ready();
await sleep(500);
console.log('从选关进入', JSON.stringify(await state()));
await key('KeyL');
await sleep(400);
await page.keyboard.press('Escape');
await sleep(300);

// 跳到较大的关卡看场景
for (const [idx, name] of [[11, '10-level12'], [19, '11-level20']]) {
  await page.evaluate((i) => window.__game.goLevel(i), idx);
  await sleep(1300);
  await ready();
  await page.keyboard.press('ArrowUp');
  await ready();
  await sleep(900);
  await shot(name);
  console.log(name, JSON.stringify(await state()));
}

console.log(errors.length ? '\n控制台问题:\n' + errors.join('\n') : '\n控制台无错误');
await browser.close();
