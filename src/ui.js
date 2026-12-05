// HUD 与弹窗（纯 DOM）
import { LEVELS } from './levels.js';
import { TIERS, TIER_LEVELS, PARS, tierIndexOf, tierRange } from './tiers.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

class Odometer {
  constructor(el, digits, suffix = '') {
    this.el = el;
    this.digits = digits;
    this.suffix = suffix;
    this.value = -1;
    this.build();
  }

  build() {
    this.el.innerHTML = '';
    this.cells = [];
    for (let i = 0; i < this.digits; i++) {
      const d = document.createElement('span');
      d.className = 'd';
      const strip = document.createElement('span');
      strip.className = 'strip';
      strip.textContent = '0123456789';
      d.appendChild(strip);
      this.el.appendChild(d);
      this.cells.push({ d, strip, cur: -1, timer: 0 });
    }
    if (this.suffix) {
      const s = document.createElement('span');
      s.className = 'suf';
      s.textContent = this.suffix;
      this.el.appendChild(s);
    }
  }

  setSuffix(s) {
    if (s === this.suffix) return;
    this.suffix = s;
    this.build();
    this.value = -1;
  }

  set(v) {
    v = Math.max(0, v | 0);
    let str = String(v);
    if (str.length > this.digits) {
      this.digits = str.length;
      this.build();
    }
    str = str.padStart(this.digits, '0');
    for (let i = 0; i < this.digits; i++) {
      const n = +str[i];
      const c = this.cells[i];
      if (c.cur === n) continue;
      c.cur = n;
      c.strip.style.transform = `translateY(${-n * 1.62}em)`;
      c.d.classList.add('pop');
      clearTimeout(c.timer);
      c.timer = setTimeout(() => c.d.classList.remove('pop'), 240);
    }
    this.value = v;
  }
}

export class UI {
  constructor(h) {
    this.h = h;
    this.odoMoves = new Odometer($('odoMoves'), 3);
    this.odoPushes = new Odometer($('odoPushes'), 3);
    this.odoFilled = new Odometer($('odoFilled'), 1, '/0');
    this.toastTimer = 0;
    this.countTimers = [];
    this.buttons = {
      undo: $('btnUndo'), reset: $('btnReset'), hint: $('btnHint'), demo: $('btnDemo'),
      prev: $('btnPrev'), next: $('btnNext'), levels: $('btnLevels'), mute: $('btnMute'),
    };
    const on = (id, fn) =>
      $(id).addEventListener('click', (e) => {
        e.currentTarget.blur();
        fn();
      });
    on('btnUndo', h.undo);
    on('btnReset', h.reset);
    on('btnHint', h.hint);
    on('btnDemo', h.demo);
    on('btnPrev', h.prev);
    on('btnNext', h.next);
    on('btnLevels', h.levels);
    on('btnMute', h.mute);
    on('winNext', h.next);
    on('winRetry', h.reset);
    on('winLevels', h.levels);
    on('lvClose', () => this.closeLevels());
    $('levels').addEventListener('click', (e) => {
      if (e.target.id === 'levels') this.closeLevels();
    });
    document.querySelectorAll('.dpad [data-dir]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        h.move(b.dataset.dir);
      });
    });
  }

  get modalOpen() {
    return !$('levels').classList.contains('hidden') || !$('win').classList.contains('hidden');
  }

  get levelsOpen() {
    return !$('levels').classList.contains('hidden');
  }

  setLevel({ index, total, name, hint, tier }) {
    $('lvIndex').textContent = String(index + 1).padStart(2, '0');
    $('lvTotal').textContent = String(total).padStart(2, '0');
    const el2 = $('lvName');
    el2.textContent = name;
    el2.classList.remove('in');
    void el2.offsetWidth;
    el2.classList.add('in');
    $('lvHint').textContent = hint || '';
    const badge = $('lvTier');
    const t = TIERS[tier];
    badge.textContent = t.name;
    badge.style.setProperty('--hue', t.hue);
    badge.style.setProperty('--rgb', t.rgb);
    badge.classList.remove('in');
    void badge.offsetWidth;
    badge.classList.add('in');
  }

  setCounters(moves, pushes, filled, total, best) {
    this.odoMoves.set(moves);
    this.odoPushes.set(pushes);
    this.odoFilled.setSuffix('/' + total);
    this.odoFilled.set(filled);
    $('odoFilled').classList.toggle('ok', filled === total);
    $('bestVal').textContent = best ? best : '—';
  }

  toast(msg, ms = 2200) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  flash(name) {
    const b = this.buttons[name];
    if (!b) return;
    b.classList.add('down');
    setTimeout(() => b.classList.remove('down'), 110);
  }

  // ---------- 通关面板 ----------
  countUp(node, to, delay = 260, dur = 620) {
    const t0 = performance.now() + delay;
    const step = (now) => {
      const u = Math.max(0, Math.min(1, (now - t0) / dur));
      const e = 1 - Math.pow(1 - u, 3);
      node.textContent = Math.round(to * e);
      if (u < 1) this.countTimers.push(requestAnimationFrame(step));
    };
    this.countTimers.push(requestAnimationFrame(step));
  }

  showWin({ moves, pushes, par, best, stars, last }) {
    this.countTimers.forEach((id) => cancelAnimationFrame(id));
    this.countTimers = [];
    $('winSub').textContent = !best ? '全部基座已锁定' : moves <= best ? '刷新个人最佳！' : `个人最佳 ${best} 步`;
    $('winNext').textContent = last ? '回到第一关' : '下一关';
    // 星星逐颗点亮
    const box = $('winStars');
    box.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const s = el('i', i < stars ? 'on' : '', i < stars ? '★' : '☆');
      s.style.animationDelay = 320 + i * 190 + 'ms';
      box.appendChild(s);
    }
    this.countUp($('winMoves'), moves);
    this.countUp($('winPushes'), pushes);
    this.countUp($('winPar'), par);
    const w = $('win');
    w.classList.remove('hidden');
    // 重新触发面板入场
    const panel = w.querySelector('.panel');
    panel.classList.remove('in');
    void panel.offsetWidth;
    panel.classList.add('in');
  }

  hideWin() {
    $('win').classList.add('hidden');
  }

  // ---------- 选关面板（按难度分档）----------
  openLevels({ current, progress }) {
    this.lvProgress = progress;
    this.lvCurrent = current;
    this.lvTier = tierIndexOf(current);
    this.renderTabs();
    this.renderGrid();
    this.showDetail(current);
    const m = $('levels');
    m.classList.remove('hidden');
    const panel = m.querySelector('.panel');
    panel.classList.remove('in');
    void panel.offsetWidth;
    panel.classList.add('in');
  }

  closeLevels() {
    $('levels').classList.add('hidden');
  }

  shiftTier(d) {
    const n = TIERS.length;
    const t = ((this.lvTier + d) % n + n) % n;
    if (t === this.lvTier) return;
    this.lvTier = t;
    this.renderTabs();
    this.renderGrid();
    this.showDetail(TIER_LEVELS[t][0]);
    this.h.tierSwitch && this.h.tierSwitch();
  }

  renderTabs() {
    const box = $('lvTabs');
    box.innerHTML = '';
    const prog = this.lvProgress;
    TIERS.forEach((t, i) => {
      const list = TIER_LEVELS[i];
      const done = list.filter((lv) => prog.best[lv]).length;
      const stars = list.reduce((a, lv) => a + (prog.stars[lv] || 0), 0);
      const b = el('button', 'tab' + (i === this.lvTier ? ' on' : ''));
      b.style.setProperty('--hue', t.hue);
      b.style.setProperty('--rgb', t.rgb);
      b.appendChild(el('b', '', t.name));
      b.appendChild(el('small', '', `${done}/${list.length}`));
      const bar = el('i', 'bar');
      const fill = el('i', 'fill');
      fill.style.width = (list.length ? (done / list.length) * 100 : 0) + '%';
      bar.appendChild(fill);
      b.appendChild(bar);
      b.appendChild(el('span', 'st', '★ ' + stars + '/' + list.length * 3));
      b.title = `${t.name} · ${t.sub} · ${tierRange(i)}`;
      b.addEventListener('click', () => {
        b.blur();
        if (this.lvTier === i) return;
        this.lvTier = i;
        this.renderTabs();
        this.renderGrid();
        this.showDetail(TIER_LEVELS[i][0]);
        this.h.tierSwitch && this.h.tierSwitch();
      });
      box.appendChild(b);
    });
  }

  renderGrid() {
    const g = $('lvGrid');
    const t = TIERS[this.lvTier];
    g.innerHTML = '';
    g.style.setProperty('--hue', t.hue);
    g.style.setProperty('--rgb', t.rgb);
    $('lvTierInfo').textContent = `${t.name} · ${t.sub} · ${tierRange(this.lvTier)}`;
    TIER_LEVELS[this.lvTier].forEach((lv, k) => {
      const def = LEVELS[lv];
      const best = this.lvProgress.best[lv];
      const stars = this.lvProgress.stars[lv] || 0;
      const b = el('button', 'card' + (best ? ' done' : '') + (lv === this.lvCurrent ? ' cur' : ''));
      b.style.setProperty('--i', k);
      b.appendChild(el('span', 'no', String(lv + 1).padStart(2, '0')));
      b.appendChild(el('span', 'nm', def.name));
      const st = el('span', 'st');
      for (let i = 0; i < 3; i++) st.appendChild(el('i', i < stars ? 'on' : '', i < stars ? '★' : '☆'));
      b.appendChild(st);
      b.appendChild(el('span', 'par', '最优 ' + PARS[lv]));
      if (best) b.appendChild(el('em', '', best));
      b.addEventListener('pointerenter', () => this.showDetail(lv));
      b.addEventListener('focus', () => this.showDetail(lv));
      b.addEventListener('click', () => {
        this.closeLevels();
        this.h.goto(lv);
      });
      g.appendChild(b);
    });
  }

  showDetail(lv) {
    const def = LEVELS[lv];
    const best = this.lvProgress.best[lv];
    $('lvDetail').innerHTML =
      `<b>第 ${lv + 1} 关 · ${def.name}</b><span>${def.hint}</span>` +
      `<i>最优 ${PARS[lv]} 步${best ? ` · 你的最佳 ${best} 步` : ' · 尚未通关'}</i>`;
  }

  shutter(cb) {
    const s = $('shutter');
    s.classList.add('closed');
    setTimeout(() => {
      cb();
      setTimeout(() => s.classList.remove('closed'), 140);
    }, 450);
  }

  setMuted(m) {
    this.buttons.mute.classList.toggle('on', !m);
    this.buttons.mute.querySelector('small').textContent = m ? '关' : '开';
  }

  setDemo(on) {
    this.buttons.demo.classList.toggle('on', on);
  }

  hideLoading() {
    $('loading').classList.add('done');
    setTimeout(() => $('loading').remove(), 700);
  }
}
