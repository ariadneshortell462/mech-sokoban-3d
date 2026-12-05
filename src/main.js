// 齿轮推箱 —— 3D 机械风推箱子主程序
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LEVELS } from './levels.js';
import { SOLUTIONS } from './solutions.js';
import { parseLevel, tryMove, isSolved, solveFrom, DIRS } from './logic.js';
import { TIERS, TIER_LEVELS, PARS, tierIndexOf, starsFor } from './tiers.js';
import { initMaterials, ease, clamp01 } from './parts.js';
import { buildLevelScene } from './world.js';
import { Effects } from './effects.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';

const STORE_KEY = 'mech-sokoban-v1';
const EL0 = 1.02; // 默认俯角（弧度，约 58°）
const FOV = 38;
const CHAR = { up: 'u', down: 'd', left: 'l', right: 'r' };
const DIR_OF = { u: 'up', d: 'down', l: 'left', r: 'right' };
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

class Game {
  constructor() {
    this.canvas = document.getElementById('stage');
    this.progress = this.loadProgress();
    this.sfx = new Sfx();
    this.muted = false;
    this.queue = [];
    this.timers = [];
    this.anim = null;
    this.time = 0;
    this.last = 0;
    this.boost = 1;
    this.celebrate = 0;
    this.celebTimer = 0;
    this.ventCooldown = 0;
    this.idlePuff = 2.5;
    this.demo = null;
    this.transitioning = false;
    this.hintDir = null;
    this.mode = 'intro';
    this.perf = { acc: 0, n: 0, level: 0, lock: /[#&?]hq\b/.test(location.href) };

    initMaterials();
    this.initRenderer();
    this.fx = new Effects(this.scene);
    this.initLights();
    this.initHintArrow();

    this.ui = new UI({
      move: (d) => this.input(d),
      undo: () => this.undo(),
      reset: () => this.reset(),
      hint: () => this.hint(),
      demo: () => this.toggleDemo(),
      prev: () => this.goLevel(this.levelIndex - 1),
      next: () => this.goLevel(this.levelIndex + 1),
      levels: () => this.openLevels(),
      goto: (i) => this.goLevel(i),
      tierSwitch: () => this.sfx.ui(),
      mute: () => this.toggleMute(),
    });
    this.ui.setMuted(false);

    this.cam = { az: 0, el: EL0, dist: 14, azT: 0, elT: EL0, zoom: 1, punch: 0, target: new THREE.Vector3(0, 0.1, 0.4), introT: 0 };
    this.bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());

    // 从第一个未通关的关卡开始
    let start = 0;
    for (let i = 0; i < LEVELS.length; i++) {
      if (!this.progress.best[i]) { start = i; break; }
    }
    this.loadLevel(start);
    this._frame = (t) => this.frame(t);
    requestAnimationFrame(this._frame);
    setTimeout(() => this.ui.hideLoading(), 350);
  }

  // ---------- 基础设施 ----------
  loadProgress() {
    try {
      const p = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      const best = p.best || {};
      const stars = p.stars || {};
      // 旧存档只有最佳步数：按最佳步数补算星级
      for (const k of Object.keys(best)) {
        const i = +k;
        if (!stars[k] && PARS[i]) stars[k] = starsFor(best[k], PARS[i]);
      }
      return { best, stars };
    } catch {
      return { best: {}, stars: {} };
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.progress));
    } catch {
      /* 隐私模式下忽略 */
    }
  }

  initRenderer() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    this.renderer = r;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d10);
    scene.fog = new THREE.FogExp2(0x0b0d10, 0.03);
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.7, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  initLights() {
    this.scene.add(new THREE.HemisphereLight(0xa8c0ff, 0x3a2616, 0.6));
    const key = new THREE.DirectionalLight(0xffe2b8, 2.7);
    key.position.set(6, 12, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.035;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 45;
    this.scene.add(key, key.target);
    this.key = key;
    const rim = new THREE.DirectionalLight(0x6aa4ff, 1.1);
    rim.position.set(-8, 7, -9);
    this.scene.add(rim);
    const glow = new THREE.PointLight(0xff8a3c, 9, 20, 2);
    this.scene.add(glow);
    this.backGlow = glow;
    const flash = new THREE.PointLight(0x35ff7e, 0, 7, 2);
    this.scene.add(flash);
    this.flashLight = flash;
  }

  initHintArrow() {
    const s = new THREE.Shape();
    s.moveTo(0, 0.2);
    s.lineTo(0.19, 0);
    s.lineTo(0.19, -0.12);
    s.lineTo(0, 0.07);
    s.lineTo(-0.19, -0.12);
    s.lineTo(-0.19, 0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false });
    geo.rotateX(Math.PI / 2); // 让箭头指向 +Z
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 1.5, 2.1), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
    });
    const g = new THREE.Group();
    for (const z of [0, -0.2]) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0, 0.09, z);
      g.add(m);
    }
    g.scale.setScalar(1.6);
    g.renderOrder = 20;
    g.visible = false;
    this.scene.add(g);
    this.hintArrow = g;
    this.hintMat = mat;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.maxPR || 2);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const bufH = h * pr;
    this.fx.setViewport(bufH, FOV);
    if (this.sceneL) {
      this.sceneL.setViewport(bufH, FOV);
      this.fitCamera(false);
    }
  }

  fitCamera(reset) {
    const { w, h } = this.level;
    const tanV = Math.tan((FOV * Math.PI) / 360);
    const tanH = tanV * this.camera.aspect;
    const el = this.cam.elT;
    const halfW = w / 2 + 1.5;
    const halfD = (h / 2) * Math.sin(el) + 1.75;
    const dist = Math.max(halfW / tanH, halfD / tanV) * 1.05;
    this.cam.baseDist = dist;
    if (reset) {
      this.cam.zoom = 1;
      this.cam.azT = 0;
      this.cam.elT = EL0;
      this.cam.az = 0;
      this.cam.el = EL0;
      this.cam.dist = dist;
      this.cam.introT = 0;
    }
    // 阴影相机范围随关卡尺寸调整
    const R = Math.max(w, h) / 2 + 3.2;
    const sc = this.key.shadow.camera;
    sc.left = -R;
    sc.right = R;
    sc.top = R;
    sc.bottom = -R;
    sc.updateProjectionMatrix();
  }

  // ---------- 关卡装载 ----------
  loadLevel(i) {
    this.stopDemo();
    this.hideHint();
    this.ui.hideWin();
    if (this.sceneL) this.sceneL.dispose();
    this.timers.length = 0;
    this.queue.length = 0;
    this.anim = null;
    this.busy = false;
    this.celebrate = 0;
    this.boost = 1.6;

    this.levelIndex = i;
    const def = LEVELS[i];
    const L = (this.level = parseLevel(def.map));
    this.boxes = L.boxes.slice();
    this.player = L.player;
    this.history = [];
    this.path = '';
    this.moves = 0;
    this.pushes = 0;
    this.mode = 'intro';

    const S = (this.sceneL = buildLevelScene(L, this.fx));
    S.onEvent = (type, pos) => this.onSceneEvent(type, pos);
    this.scene.add(S.group);
    for (const c of S.crates) {
      c.home = c.index;
      c.setLocked(!!L.target[c.index], true);
    }
    for (const t of S.targets) t.setLocked(this.boxes.includes(t.index), true);
    S.robot.setFacing(0, true);
    S.robot.reset();
    this.backGlow.position.set(0, 3.4, -(L.h / 2) - 1.1);
    this.fitCamera(true);
    const bufH = window.innerHeight * this.renderer.getPixelRatio();
    S.setViewport(bufH, FOV);

    this.ui.setLevel({ index: i, total: LEVELS.length, name: def.name, hint: def.hint, tier: tierIndexOf(i) });
    this.refreshCounters();
    this.sfx.intro();
  }

  onSceneEvent(type, pos) {
    if (type === 'land') {
      this.sfx.land();
    } else if (type === 'vent' && this.ventCooldown <= 0) {
      this.ventCooldown = 1.2;
      this.sfx.vent();
    }
  }

  cellPos(i, out = new THREE.Vector3()) {
    return out.set(this.sceneL.X(i), 0, this.sceneL.Z(i));
  }

  refreshCounters() {
    let filled = 0;
    for (const b of this.boxes) if (this.level.target[b]) filled++;
    this.ui.setCounters(this.moves, this.pushes, filled, this.level.targets.length, this.progress.best[this.levelIndex]);
  }

  after(t, fn) {
    const tm = { t, fn };
    this.timers.push(tm);
    return tm;
  }

  // ---------- 输入 ----------
  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.sfx.ensure();
      if (this.ui.modalOpen) {
        if (e.code === 'Escape') this.ui.closeLevels();
        else if (e.code === 'Enter' && this.mode === 'won') this.goLevel(this.levelIndex + 1);
        else if (this.ui.levelsOpen) {
          if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.ui.shiftTier(-1);
          else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.ui.shiftTier(1);
        }
        return;
      }
      const dir = KEYMAP[e.code];
      if (dir) {
        e.preventDefault();
        if (!e.repeat) this.ui.flash('move');
        this.input(dir);
        return;
      }
      if (e.repeat) return;
      switch (e.code) {
        case 'KeyZ': case 'KeyU': case 'Backspace': this.ui.flash('undo'); this.undo(); break;
        case 'KeyR': this.ui.flash('reset'); this.reset(); break;
        case 'KeyH': this.ui.flash('hint'); this.hint(); break;
        case 'KeyN': case 'BracketRight': this.ui.flash('next'); this.goLevel(this.levelIndex + 1); break;
        case 'KeyP': case 'BracketLeft': this.ui.flash('prev'); this.goLevel(this.levelIndex - 1); break;
        case 'KeyM': this.toggleMute(); break;
        case 'KeyL': this.openLevels(); break;
        case 'Enter': if (this.mode === 'won') this.goLevel(this.levelIndex + 1); break;
        default:
      }
    });

    // 鼠标拖动旋转视角；触屏滑动 = 移动
    let drag = null;
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      this.sfx.ensure();
      drag = { x: e.clientX, y: e.clientY, az: this.cam.azT, el: this.cam.elT, t: performance.now(), mouse: e.pointerType === 'mouse' };
      try { c.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag || !drag.mouse) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      this.cam.azT = clamp(drag.az - dx * 0.006, -1.15, 1.15);
      this.cam.elT = clamp(drag.el + dy * 0.005, 0.5, 1.45);
    });
    const end = (e) => {
      if (!drag) return;
      if (!drag.mouse) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        const adx = Math.abs(dx), ady = Math.abs(dy);
        if (Math.max(adx, ady) > 26 && performance.now() - drag.t < 700 && Math.max(adx, ady) > Math.min(adx, ady) * 1.2) {
          this.input(adx > ady ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        }
      }
      drag = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', () => { drag = null; });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cam.zoom = clamp(this.cam.zoom * (1 + Math.sign(e.deltaY) * 0.08), 0.6, 1.5);
    }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  input(dir, fromDemo = false) {
    this.sfx.ensure();
    if (!fromDemo && this.demo) this.stopDemo();
    if (this.transitioning) return;
    if (this.mode === 'intro') {
      // 入场动画中按键：直接快进，并保留这次输入
      this.sceneL.introT = Math.max(this.sceneL.introT, this.sceneL.introEnd - 0.02);
      if (this.queue.length < 2) this.queue.push(dir);
      return;
    }
    if (this.mode !== 'play') return;
    if (this.busy) {
      if (this.queue.length < 2) this.queue.push(dir);
      return;
    }
    this.move(dir, fromDemo);
  }

  pump() {
    if (this.mode === 'play' && !this.busy && this.queue.length) this.move(this.queue.shift(), false);
  }

  // ---------- 移动 / 推箱 ----------
  move(dirName) {
    const [dx, dy] = DIRS[dirName];
    const L = this.level, S = this.sceneL, robot = S.robot, fx = this.fx, sfx = this.sfx;
    robot.setFacing(Math.atan2(dx, dy));
    this.hideHint();
    const res = tryMove(L, this.player, this.boxes, dx, dy);

    if (res.blocked) {
      this.busy = true;
      robot.bump();
      sfx.bump();
      const p = this.cellPos(this.player);
      p.x += dx * 0.42;
      p.z += dy * 0.42;
      p.y = 0.28;
      fx.sparkBurst(p, new THREE.Vector3(-dx, 0, -dy), 12, 0.8);
      fx.shake(res.by === 'box' ? 0.07 : 0.04);
      if (res.box !== undefined) S.crateAt.get(res.box)?.jolt(1, dx !== 0 ? 0 : 1);
      this.cam.punch = Math.max(this.cam.punch, 0.012);
      this.anim = { t: 0, dur: 0.25, step() {}, end: () => { this.busy = false; this.pump(); } };
      return;
    }

    this.history.push({ player: this.player, boxes: this.boxes.slice(), moves: this.moves, pushes: this.pushes });
    this.path += CHAR[dirName];
    this.player = res.to;
    this.moves++;

    const from = this.cellPos(res.from), to = this.cellPos(res.to);
    let crate = null, cFrom = null, cTo = null, arrived = null;
    if (res.pushed) {
      this.pushes++;
      crate = S.crateAt.get(res.boxFrom);
      S.crateAt.delete(res.boxFrom);
      S.crateAt.set(res.boxTo, crate);
      crate.index = res.boxTo;
      this.boxes = this.boxes.map((b) => (b === res.boxFrom ? res.boxTo : b)).sort((a, b) => a - b);
      cFrom = crate.root.position.clone();
      cTo = this.cellPos(res.boxTo);
      arrived = S.targets.find((t) => t.index === res.boxTo) || null;
      if (L.target[res.boxFrom]) {
        crate.setLocked(false);
        S.targets.find((t) => t.index === res.boxFrom)?.setLocked(false);
        sfx.unlock();
      }
    }

    this.busy = true;
    S.robotState.moving = true;
    S.robotState.pushing = !!res.pushed;
    sfx.step();
    if (res.pushed) {
      sfx.push();
      fx.shake(0.035);
      fx.sparkBurst(new THREE.Vector3(to.x - dx * 0.4, 0.12, to.z - dy * 0.4), new THREE.Vector3(dx, 0, dy), 14, 0.9);
      fx.dust(cFrom, 7, 1.1);
      fx.puff(robot.exhaustPos(new THREE.Vector3()), 5, 0.35, 1.3, 0.6, 0.3);
      this.cam.punch = Math.max(this.cam.punch, 0.03);
    } else {
      fx.dust(from, 3, 0.6);
      this.cam.punch = Math.max(this.cam.punch, 0.008);
    }

    const axis = new THREE.Vector3(dy, 0, -dx).normalize();
    let mid = false;
    this.anim = {
      t: 0,
      dur: res.pushed ? 0.23 : 0.16,
      step: (u) => {
        const e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
        robot.root.position.lerpVectors(from, to, e);
        robot.root.position.y = Math.sin(Math.PI * u) * 0.035;
        if (crate) {
          crate.root.position.lerpVectors(cFrom, cTo, e);
          crate.tilt.quaternion.setFromAxisAngle(axis, Math.sin(Math.PI * u) * 0.06);
          if (u > 0.55 && !mid) {
            mid = true;
            fx.dust(cTo, 4, 0.8);
          }
        }
      },
      end: () => {
        robot.root.position.copy(to);
        S.robotState.moving = false;
        S.robotState.pushing = false;
        if (crate) {
          crate.root.position.copy(cTo);
          crate.tilt.quaternion.identity();
          crate.land(0.9);
          if (arrived) {
            crate.setLocked(true);
            arrived.setLocked(true);
            fx.ringBurst(new THREE.Vector3(cTo.x, 0.12, cTo.z), 28, 1);
            fx.puff(new THREE.Vector3(cTo.x, 0.55, cTo.z), 9, 0.9, 1, 0.85, 0.3);
            fx.shockwave(cTo, { color: [0.35, 1.8, 0.85], from: 0.4, to: 1.5, dur: 0.55 });
            fx.shockwave(cTo, { color: [0.3, 1.4, 0.7], from: 0.3, to: 2.2, dur: 0.8, delay: 0.12 });
            fx.shake(0.05);
            sfx.lock();
            this.boost = 2.4;
            this.flashLight.position.set(cTo.x, 0.9, cTo.z);
            this.flashLight.intensity = 10;
          }
        }
        this.refreshCounters();
        this.busy = false;
        if (isSolved(L, this.boxes)) this.onWin();
        else this.pump();
      },
    };
  }

  undo() {
    this.sfx.ensure();
    if (this.mode !== 'play' || this.busy || !this.history.length || this.transitioning) return;
    this.stopDemo();
    this.hideHint();
    const L = this.level, S = this.sceneL, robot = S.robot;
    const h = this.history.pop();
    this.path = this.path.slice(0, -1);
    const from = this.cellPos(this.player), to = this.cellPos(h.player);
    let crate = null, cFrom = null, cTo = null, arrived = null;
    const removed = this.boxes.find((b) => !h.boxes.includes(b));
    const added = h.boxes.find((b) => !this.boxes.includes(b));
    if (removed !== undefined) {
      crate = S.crateAt.get(removed);
      S.crateAt.delete(removed);
      S.crateAt.set(added, crate);
      crate.index = added;
      cFrom = crate.root.position.clone();
      cTo = this.cellPos(added);
      arrived = S.targets.find((t) => t.index === added) || null;
      if (L.target[removed]) {
        crate.setLocked(false);
        S.targets.find((t) => t.index === removed)?.setLocked(false);
      }
    }
    this.player = h.player;
    this.boxes = h.boxes.slice();
    this.moves = h.moves;
    this.pushes = h.pushes;
    robot.setFacing(Math.atan2(to.x - from.x, to.z - from.z));
    this.sfx.undo();
    this.busy = true;
    S.robotState.moving = true;
    this.anim = {
      t: 0,
      dur: 0.14,
      step: (u) => {
        const e = ease.inOutCubic(u);
        robot.root.position.lerpVectors(from, to, e);
        robot.root.position.y = Math.sin(Math.PI * u) * 0.05;
        if (crate) crate.root.position.lerpVectors(cFrom, cTo, e);
      },
      end: () => {
        robot.root.position.copy(to);
        S.robotState.moving = false;
        if (crate) {
          crate.root.position.copy(cTo);
          crate.land(0.6);
          if (arrived) {
            crate.setLocked(true);
            arrived.setLocked(true);
          }
        }
        this.refreshCounters();
        this.busy = false;
        this.pump();
      },
    };
  }

  reset() {
    this.sfx.ensure();
    if (this.mode === 'intro' || this.transitioning || this.anim) return;
    this.stopDemo();
    this.hideHint();
    this.ui.hideWin();
    this.timers = this.timers.filter((tm) => tm !== this.winTimer);
    const L = this.level, S = this.sceneL;
    const wasWon = this.mode === 'won';
    this.mode = 'play';
    this.queue.length = 0;
    S.robot.reset();
    S.robotState.moving = false;
    S.robotState.pushing = false;
    if (wasWon) {
      this.celebrate = 0;
      this.cam.zoom = 1;
      this.cam.azT = 0;
      this.cam.elT = EL0;
    }
    const flights = [];
    const rTo = this.cellPos(L.player);
    if (S.robot.root.position.distanceToSquared(rTo) > 1e-4) flights.push({ obj: S.robot.root, from: S.robot.root.position.clone(), to: rTo });
    S.crateAt.clear();
    for (const c of S.crates) {
      const to = this.cellPos(c.home);
      if (c.root.position.distanceToSquared(to) > 1e-4) flights.push({ obj: c.root, from: c.root.position.clone(), to });
      c.index = c.home;
      S.crateAt.set(c.home, c);
      c.setLocked(!!L.target[c.home], true);
    }
    for (const t of S.targets) t.setLocked(L.boxes.includes(t.index), true);
    this.boxes = L.boxes.slice();
    this.player = L.player;
    this.history = [];
    this.path = '';
    this.moves = 0;
    this.pushes = 0;
    if (flights.length) {
      this.busy = true;
      this.sfx.reset();
      this.boost = 2.8;
      this.anim = {
        t: 0,
        dur: 0.45,
        step: (u) => {
          const e = ease.inOutCubic(u);
          for (const f of flights) {
            f.obj.position.lerpVectors(f.from, f.to, e);
            f.obj.position.y = Math.sin(Math.PI * u) * 0.9;
          }
        },
        end: () => {
          for (const f of flights) f.obj.position.copy(f.to);
          this.fx.dust(rTo, 8, 1);
          this.fx.shockwave(rTo, { color: [1.5, 0.9, 0.3], from: 0.3, to: 1.5, dur: 0.5 });
          for (const c of S.crates) if (c.root.position.distanceToSquared(this.cellPos(c.home)) < 1e-4) c.land(0.7);
          this.sfx.land();
          this.busy = false;
          this.refreshCounters();
          this.pump();
        },
      };
    } else {
      this.refreshCounters();
    }
  }

  // ---------- 提示 / 演示 ----------
  hint() {
    this.sfx.ensure();
    if (this.mode !== 'play' || this.busy) return;
    const sol = SOLUTIONS[this.levelIndex];
    if (sol.startsWith(this.path)) {
      this.showHint(sol[this.path.length]);
      return;
    }
    // 偏离了预设解：从当前局面现场搜索（可能需要一点时间）
    this.ui.toast('正在推演局面……', 900);
    setTimeout(() => {
      if (this.mode !== 'play' || this.busy) return;
      const info = {};
      const p = solveFrom(this.level, this.player, this.boxes, 500000, info);
      if (p) this.showHint(p[0]);
      else {
        this.ui.toast(info.limit ? '局面太复杂，提示算不出来：撤销几步，或按 R 重置' : '这个局面已经走不通了：撤销几步，或按 R 重置');
        this.sfx.bump();
      }
    }, 40);
  }

  showHint(next) {
    this.hintDir = DIR_OF[next];
    const [dx, dy] = DIRS[this.hintDir];
    const p = this.cellPos(this.player);
    this.hintArrow.position.set(p.x + dx * 0.62, 0.42, p.z + dy * 0.62);
    this.hintArrow.rotation.y = Math.atan2(dx, dy);
    this.hintArrow.visible = true;
    this.sfx.ui();
  }

  hideHint() {
    this.hintDir = null;
    if (this.hintArrow) this.hintArrow.visible = false;
  }

  toggleDemo() {
    this.sfx.ensure();
    if (this.demo) {
      this.stopDemo();
      return;
    }
    if (this.mode !== 'play' || this.busy) return;
    const sol = SOLUTIONS[this.levelIndex];
    if (!sol.startsWith(this.path)) {
      this.reset();
      this.after(0.6, () => this.startDemo());
    } else {
      this.startDemo();
    }
  }

  startDemo() {
    if (this.mode !== 'play') return;
    this.demo = { wait: 0.35 };
    this.ui.setDemo(true);
    this.ui.toast('自动演示中 · 按方向键可随时接管');
  }

  stopDemo() {
    if (!this.demo) return;
    this.demo = null;
    this.ui.setDemo(false);
  }

  // ---------- 通关 ----------
  onWin() {
    this.mode = 'won';
    this.stopDemo();
    this.hideHint();
    const S = this.sceneL;
    S.robot.win(true);
    for (const t of S.targets) t.flash();
    this.celebrate = 3.6;
    this.boost = 4.2;
    this.sfx.win();
    this.cam.zoom = 0.95;
    this.cam.elT = 0.95;
    const par = PARS[this.levelIndex];
    const best = this.progress.best[this.levelIndex];
    const isBest = !best || this.moves < best;
    if (isBest) this.progress.best[this.levelIndex] = this.moves;
    const stars = starsFor(this.moves, par);
    if (stars > (this.progress.stars[this.levelIndex] || 0)) this.progress.stars[this.levelIndex] = stars;
    this.saveProgress();
    S.targets.forEach((tg, k) => {
      this.fx.shockwave(tg, { color: [0.35, 1.8, 0.85], from: 0.4, to: 1.9, dur: 0.9, delay: k * 0.09 });
    });
    this.cam.punch = 0.05;
    this.refreshCounters();
    this.winTimer = this.after(2.0, () => {
      this.ui.showWin({
        moves: this.moves, pushes: this.pushes, par, stars,
        best: isBest ? this.moves : best,
        last: this.levelIndex === LEVELS.length - 1,
        tier: tierIndexOf(this.levelIndex),
      });
    });
  }

  // ---------- 导航 ----------
  goLevel(i) {
    this.sfx.ensure();
    if (this.transitioning) return;
    i = ((i % LEVELS.length) + LEVELS.length) % LEVELS.length;
    this.transitioning = true;
    this.ui.hideWin();
    this.ui.closeLevels();
    this.sfx.ui();
    this.ui.shutter(() => {
      this.loadLevel(i);
      this.transitioning = false;
    });
  }

  openLevels() {
    this.sfx.ensure();
    this.sfx.ui();
    this.ui.openLevels({ current: this.levelIndex, progress: this.progress });
  }

  toggleMute() {
    this.sfx.ensure();
    this.muted = !this.muted;
    this.sfx.setMuted(this.muted);
    this.ui.setMuted(this.muted);
    this.ui.toast(this.muted ? '音效已关闭' : '音效已开启', 1200);
  }

  // ---------- 主循环 ----------
  frame(now) {
    requestAnimationFrame(this._frame);
    const raw = this.last ? (now - this.last) / 1000 : 0.016;
    const dt = Math.min(0.05, raw);
    this.last = now;
    this.watchPerf(raw);
    this.time += dt;
    const t = this.time;
    const S = this.sceneL;

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      tm.t -= dt;
      if (tm.t <= 0) {
        this.timers.splice(i, 1);
        tm.fn();
      }
    }

    if (this.demo && this.mode === 'play' && !this.busy && S.introDone) {
      this.demo.wait -= dt;
      if (this.demo.wait <= 0) {
        const ch = SOLUTIONS[this.levelIndex][this.path.length];
        if (!ch) this.stopDemo();
        else {
          this.demo.wait = 0.2;
          this.input(DIR_OF[ch], true);
        }
      }
    }

    if (this.anim) {
      const a = this.anim;
      a.t += dt;
      const u = clamp01(a.t / a.dur);
      a.step(u);
      if (u >= 1) {
        this.anim = null;
        if (a.end) a.end();
      }
    }

    if (this.mode === 'intro' && S.introDone) {
      this.mode = 'play';
      this.pump();
    }

    this.boost += (1 - this.boost) * Math.min(1, dt * 1.3);
    this.flashLight.intensity *= Math.max(0, 1 - dt * 5.5);
    this.ventCooldown -= dt;

    if (this.celebrate > 0) {
      this.celebrate -= dt;
      this.celebTimer -= dt;
      if (this.celebTimer <= 0) {
        this.celebTimer = 0.12;
        const tg = S.targets[(Math.random() * S.targets.length) | 0];
        const green = Math.random() < 0.5;
        this.fx.fountain(new THREE.Vector3(tg.x, 0.8, tg.z), 18, green ? [1.0, 3.2, 1.5] : [3.4, 2.1, 0.5]);
        this.flashLight.position.set(tg.x, 0.9, tg.z);
        this.flashLight.intensity = 6;
        if (Math.random() < 0.45) this.fx.fountain(new THREE.Vector3(S.robot.root.position.x, 1.0, S.robot.root.position.z), 10);
        if (Math.random() < 0.3) this.fx.puff(new THREE.Vector3(tg.x, 0.3, tg.z), 5, 1.2, 1.4, 1, 0.25);
      }
    }

    S.update(dt, t, this.boost);
    this.fx.update(dt, t);
    // 待机时机器人偶尔冒一小股汽
    this.idlePuff -= dt;
    if (this.idlePuff <= 0 && this.mode === 'play' && !this.busy) {
      this.idlePuff = 2.2 + Math.random() * 2.8;
      this.fx.puff(S.robot.exhaustPos(new THREE.Vector3()), 2, 0.1, 0.9, 0.32, 0.16);
    }

    // 提示箭头：沿方向滑动并闪烁
    if (this.hintArrow.visible) {
      const [dx, dy] = DIRS[this.hintDir];
      const ph = (t * 1.4) % 1;
      const base = this.cellPos(this.player);
      this.hintArrow.position.set(base.x + dx * (0.62 + ph * 0.3), 0.42, base.z + dy * (0.62 + ph * 0.3));
      this.hintMat.opacity = 0.45 + Math.sin(ph * Math.PI) * 0.55;
    }

    this.updateCamera(dt);
    this.composer.render(dt);
  }

  // 帧率过低时自动降低画质（先降分辨率，再关阴影）
  watchPerf(raw) {
    const p = this.perf;
    if (p.lock || p.level >= 2 || raw > 0.5) return;
    p.acc += raw;
    if (++p.n < 45) return;
    const avg = p.acc / p.n;
    p.acc = 0;
    p.n = 0;
    if (avg < 0.042) return;
    p.level++;
    if (p.level === 1) {
      this.maxPR = 1;
      this.resize();
    } else {
      this.key.castShadow = false;
      this.bloom.strength = 0.3;
    }
  }

  updateCamera(dt) {
    const c = this.cam;
    let kDist = 1, kEl = 0, kAz = 0;
    const INTRO = 1.7;
    if (c.introT < INTRO) {
      c.introT += dt;
      const u = 1 - ease.outCubic(clamp01(c.introT / INTRO));
      kDist = 1 + u * 0.85;
      kEl = u * 0.42;
      kAz = -u * 0.75;
    }
    if (this.mode === 'won') c.azT += dt * 0.22;
    const k = Math.min(1, dt * 7);
    c.az += (c.azT - c.az) * k;
    c.el += (c.elT - c.el) * k;
    c.dist += (c.baseDist * c.zoom - c.dist) * k;
    c.punch += (0 - c.punch) * Math.min(1, dt * 6.5);
    // 轻微摇曳，让静止画面也有呼吸感
    const swayAz = Math.sin(this.time * 0.23) * 0.016;
    const swayEl = Math.sin(this.time * 0.17 + 1.1) * 0.008;
    const el = c.el + kEl + swayEl, az = c.az + kAz + swayAz, d = c.dist * kDist * (1 - c.punch);
    const ce = Math.cos(el);
    this.camera.position.set(
      c.target.x + Math.sin(az) * ce * d,
      c.target.y + Math.sin(el) * d,
      c.target.z + Math.cos(az) * ce * d
    );
    this.camera.position.add(this.fx.shakeOffset);
    this.camera.lookAt(c.target);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    window.__game = new Game();
  } catch (err) {
    console.error(err);
    const l = document.getElementById('loading');
    if (l) l.querySelector('p').textContent = '启动失败：' + (err && err.message ? err.message : err);
  }
});
