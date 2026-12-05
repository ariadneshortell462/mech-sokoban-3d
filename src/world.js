// 关卡场景：平台、地板、墙体、基座、箱子、机器人，以及四周的工厂环境（齿轮组、活塞、传送带、管道、蒸汽）
import * as THREE from 'three';
import { MAT, createdGeos, box, cyl, sphere, mesh, gear, gearTrain, pipe, piston, rivets, ease, clamp01 } from './parts.js';
import { createCrate, createTarget } from './entities.js';
import { createRobot } from './robot.js';
import { createDustMotes } from './effects.js';

const GROUND_Y = -0.72;
const WALL_LOW = 0.5;
const WALL_TALL = 1.0;

let bigWallMat = null;
function getBigWallMat() {
  if (!bigWallMat) {
    const m = MAT.wall.clone();
    m.map = MAT.wall.map.clone();
    m.bumpMap = MAT.wall.bumpMap.clone();
    for (const t of [m.map, m.bumpMap]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(14, 4);
      t.needsUpdate = true;
    }
    m.color.set(0x8f98a6);
    bigWallMat = m;
  }
  return bigWallMat;
}

const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function buildLevelScene(level, fx) {
  const { w, h, n } = level;
  const group = new THREE.Group();
  const cx = (x) => x - (w - 1) / 2;
  const cz = (y) => y - (h - 1) / 2;
  const X = (i) => cx(i % w);
  const Z = (i) => cz((i / w) | 0);

  const spinners = []; // { obj, speed }
  const gearTrains = [];
  const pistons = [];
  const lamps = [];
  const vents = [];
  const ingots = [];
  const rollers = [];
  const introWalls = [];
  const introTargets = [];
  const introCrates = [];

  // ---------- 平台与外围地面 ----------
  mesh(box(w + 0.5, 0.6, h + 0.5), MAT.dark, group, 0, -0.42, 0);
  const hx = (w + 0.5) / 2, hz = (h + 0.5) / 2;
  mesh(box(w + 0.64, 0.08, 0.08), MAT.brass, group, 0, -0.1, hz + 0.02);
  mesh(box(w + 0.64, 0.08, 0.08), MAT.brass, group, 0, -0.1, -hz - 0.02);
  mesh(box(0.08, 0.08, h + 0.64), MAT.brass, group, hx + 0.02, -0.1, 0);
  mesh(box(0.08, 0.08, h + 0.64), MAT.brass, group, -hx - 0.02, -0.1, 0);
  mesh(box(w + 0.52, 0.16, 0.02), MAT.hazard, group, 0, -0.34, hz + 0.006, false);
  mesh(box(0.02, 0.16, h + 0.52), MAT.hazard, group, hx + 0.006, -0.34, 0, false);
  mesh(box(0.02, 0.16, h + 0.52), MAT.hazard, group, -hx - 0.006, -0.34, 0, false);
  const ground = mesh(new THREE.PlaneGeometry(90, 90), MAT.ground, group, 0, GROUND_Y, 0, false);
  ground.rotation.x = -Math.PI / 2;

  // ---------- 地板（实例化） ----------
  const floorIdx = [];
  for (let i = 0; i < n; i++) if (level.floor[i]) floorIdx.push(i);
  const floorIM = new THREE.InstancedMesh(box(1, 0.12, 1), MAT.floor, floorIdx.length);
  floorIM.receiveShadow = true;
  const floorData = floorIdx.map((i) => {
    const x = cx(i % w), z = cz((i / w) | 0);
    const r = hash(i % w, (i / w) | 0);
    return { x, z, tint: 0.82 + r * 0.3, delay: 0.05 + Math.hypot(x, z) * 0.045 };
  });
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const setFloor = (k, y) => {
    const f = floorData[k];
    m4.makeTranslation(f.x, y, f.z);
    floorIM.setMatrixAt(k, m4);
  };
  floorData.forEach((f, k) => {
    setFloor(k, -0.06);
    col.setScalar(f.tint);
    floorIM.setColorAt(k, col);
  });
  floorIM.instanceMatrix.needsUpdate = true;
  if (floorIM.instanceColor) floorIM.instanceColor.needsUpdate = true;
  group.add(floorIM);

  // ---------- 墙体 ----------
  const rivetPos = [];
  for (let i = 0; i < n; i++) {
    if (!level.visibleWall[i]) continue;
    const x = cx(i % w), y = (i / w) | 0, z = cz(y);
    const r = hash(i % w + 3.1, y + 7.7);
    // 北侧紧邻地板的墙做矮墙，避免遮挡后方格子
    const tall = !(y > 0 && level.floor[i - w]);
    const H = tall ? WALL_TALL : WALL_LOW;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    mesh(box(1, H + 0.12, 1), r > 0.82 ? MAT.wallHazard : MAT.wall, g, 0, (H - 0.12) / 2, 0);
    mesh(box(0.84, 0.03, 0.84), MAT.plate, g, 0, H + 0.015, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rivetPos.push(new THREE.Vector3(x + sx * 0.36, H + 0.03, z + sz * 0.36));
    if (r < 0.2 && tall) {
      // 墙顶嵌齿轮
      const gg = gear({ teeth: 14, r: 0.3, depth: 0.05, thick: 0.05, hole: 0.06, spokes: 5 }, MAT.brass);
      gg.rotation.x = -Math.PI / 2;
      gg.position.y = H + 0.06;
      g.add(gg);
      mesh(cyl(0.05, 0.05, 0.09, 10), MAT.steel, g, 0, H + 0.06, 0);
      spinners.push({ obj: gg, speed: (r < 0.1 ? 1 : -1) * 1.4 });
    } else if (r >= 0.2 && r < 0.36) {
      // 通风槽（间歇喷汽）
      for (let k = -1; k <= 1; k++) mesh(box(0.5, 0.02, 0.06), MAT.rubber, g, 0, H + 0.035, k * 0.13, false);
      vents.push({ pos: new THREE.Vector3(x, H + 0.06, z), timer: 1 + r * 20, period: 3.2 + r * 12, power: 0.7 });
    } else if (r >= 0.36 && r < 0.5 && tall) {
      // 警示灯
      const lamp = mesh(sphere(0.07, 12), r > 0.43 ? MAT.lampAmber : MAT.lampRed, g, 0, H + 0.09, 0, false);
      mesh(cyl(0.09, 0.1, 0.04, 12), MAT.brass, g, 0, H + 0.04, 0);
      lamps.push({ obj: lamp, phase: r * 40, base: 1 });
    }
    group.add(g);
    introWalls.push({ g, delay: 0.25 + Math.hypot(x, z) * 0.06 });
  }
  rivets(rivetPos, 0.035, MAT.brass, group);

  // ---------- 基座 / 箱子 / 机器人 ----------
  const targets = [];
  for (const ti of level.targets) {
    const t = createTarget();
    t.group.position.set(X(ti), 0, Z(ti));
    group.add(t.group);
    targets.push({ ...t, index: ti, x: X(ti), z: Z(ti) });
    introTargets.push({ obj: t.group, delay: 0.55 + Math.hypot(X(ti), Z(ti)) * 0.05 });
  }
  const crates = [];
  const crateAt = new Map();
  level.boxes.forEach((bi, k) => {
    const c = createCrate();
    c.root.position.set(X(bi), 0, Z(bi));
    group.add(c.root);
    const entry = { ...c, index: bi };
    crates.push(entry);
    crateAt.set(bi, entry);
    introCrates.push({ obj: c.root, crate: c, delay: 0.8 + k * 0.09, landed: false });
  });
  const robot = createRobot();
  group.add(robot.root);

  // ---------- 背景墙 ----------
  const wallZ = -(h / 2) - 1.5;
  const BW = w + 11, BH = 4.6;
  mesh(box(BW, BH, 0.5), getBigWallMat(), group, 0, GROUND_Y + BH / 2, wallZ - 0.25);
  mesh(box(BW, 0.26, 0.06), MAT.hazard, group, 0, GROUND_Y + 0.5, wallZ + 0.03, false);
  mesh(box(BW, 0.18, 0.3), MAT.iron, group, 0, GROUND_Y + BH - 0.09, wallZ + 0.12);
  // 齿轮组（相互啮合）
  const specs = [];
  const radii = [0.9, 0.6, 0.75, 0.45, 0.6, 0.75];
  let gx = -w / 2 - 1.6;
  const gy = GROUND_Y + 1.95;
  radii.forEach((r, i) => {
    if (i > 0) gx += (radii[i - 1] + r) * 0.93;
    specs.push({
      x: gx, y: gy + (i % 2 === 0 ? 0 : 0.0), z: wallZ + 0.12,
      r, teeth: Math.round(r / 0.0375), thick: 0.14, hole: r * 0.16, spokes: r > 0.5 ? 6 : 4,
      mat: i % 3 === 1 ? MAT.copper : MAT.brass, speed: 0.9,
    });
  });
  const train = gearTrain(specs);
  group.add(train.group);
  gearTrains.push(train);
  // 右上角第二组
  const train2 = gearTrain([
    { x: w / 2 + 1.2, y: GROUND_Y + 2.75, z: wallZ + 0.1, r: 0.52, teeth: 14, thick: 0.12, spokes: 5, mat: MAT.steel, speed: 1.6 },
    { x: w / 2 + 1.2 + 0.52 * 0.93 + 0.9 * 0.93, y: GROUND_Y + 2.75, z: wallZ + 0.1, r: 0.9, teeth: 24, thick: 0.12, spokes: 6, mat: MAT.brass, speed: 1.6 },
    { x: w / 2 + 1.2 + 0.52 * 0.93 + 0.9 * 0.93 + 0.9 * 0.93 + 0.45 * 0.93, y: GROUND_Y + 2.75, z: wallZ + 0.1, r: 0.45, teeth: 12, thick: 0.12, spokes: 4, mat: MAT.copper, speed: 1.6 },
  ]);
  group.add(train2.group);
  gearTrains.push(train2);

  // 墙面管道
  pipe(
    [
      new THREE.Vector3(-BW / 2 + 0.4, GROUND_Y + 0.95, wallZ + 0.16),
      new THREE.Vector3(BW / 2 - 0.4, GROUND_Y + 0.95, wallZ + 0.16),
    ],
    0.09, MAT.copper, group
  );
  pipe(
    [
      new THREE.Vector3(-BW / 2 + 0.4, GROUND_Y + 4.15, wallZ + 0.2),
      new THREE.Vector3(-w / 2 - 2.6, GROUND_Y + 4.15, wallZ + 0.2),
      new THREE.Vector3(-w / 2 - 2.6, GROUND_Y + 1.0, wallZ + 0.2),
    ],
    0.12, MAT.steel, group
  );
  pipe(
    [
      new THREE.Vector3(BW / 2 - 0.4, GROUND_Y + 1.25, wallZ + 0.16),
      new THREE.Vector3(w / 2 + 2.4, GROUND_Y + 1.25, wallZ + 0.16),
      new THREE.Vector3(w / 2 + 2.4, GROUND_Y + 4.1, wallZ + 0.16),
    ],
    0.1, MAT.copper, group
  );
  // 跑马灯
  const lampCount = Math.max(4, Math.round(BW / 1.6));
  for (let i = 0; i < lampCount; i++) {
    const lx = -BW / 2 + 0.9 + (i * (BW - 1.8)) / (lampCount - 1);
    const lamp = mesh(sphere(0.09, 12), MAT.lampAmber, group, lx, GROUND_Y + 1.6, wallZ + 0.1, false);
    mesh(cyl(0.12, 0.12, 0.05, 12), MAT.brass, group, lx, GROUND_Y + 1.6, wallZ + 0.04).rotation.x = Math.PI / 2;
    lamps.push({ obj: lamp, phase: i * 0.7, base: 1 });
  }
  // 两侧储气罐
  for (const sx of [-1, 1]) {
    const tx = sx * (w / 2 + 3.6), tz = wallZ + 0.9;
    mesh(cyl(0.62, 0.62, 2.6, 24), MAT.paintTeal, group, tx, GROUND_Y + 1.3, tz);
    mesh(sphere(0.62, 24), MAT.paintTeal, group, tx, GROUND_Y + 2.6, tz).scale.y = 0.5;
    for (const y of [0.35, 1.3, 2.25]) mesh(cyl(0.645, 0.645, 0.08, 24), MAT.brass, group, tx, GROUND_Y + y, tz);
    const gm = mesh(cyl(0.17, 0.17, 0.04, 18), MAT.gauge, group, tx - sx * 0.2, GROUND_Y + 1.75, tz + 0.62, false);
    gm.rotation.x = Math.PI / 2;
    gm.rotation.z = sx * 0.3;
    vents.push({ pos: new THREE.Vector3(tx, GROUND_Y + 3.0, tz), timer: sx > 0 ? 1.2 : 2.6, period: 4.5, power: 1.3 });
    pipe(
      [new THREE.Vector3(tx, GROUND_Y + 2.9, tz), new THREE.Vector3(tx, GROUND_Y + 3.5, tz), new THREE.Vector3(tx, GROUND_Y + 3.5, wallZ + 0.2)],
      0.08, MAT.copper, group
    );
  }

  // ---------- 活塞塔 ----------
  const pistonSpots = [
    [-(w / 2 + 1.7), -h / 4],
    [-(w / 2 + 1.7), h / 4 - 0.4],
    [w / 2 + 1.7, -h / 4],
  ];
  pistonSpots.forEach(([px, pz], i) => {
    const p = piston({ height: 1.25 + (i % 2) * 0.3, radius: 0.22, stroke: 0.42, speed: 1.6 + i * 0.35, phase: i * 2.1 });
    p.group.position.set(px, GROUND_Y, pz);
    group.add(p.group);
    pistons.push(p);
  });

  // ---------- 传送带 ----------
  const convX = w / 2 + 3.1;
  const convL = h + 3.2;
  const convY = GROUND_Y + 0.62;
  const belt = mesh(box(0.9, 0.08, convL), MAT.belt, group, convX, convY, 0.2);
  for (const s of [-1, 1]) mesh(box(0.08, 0.16, convL + 0.1), MAT.steel, group, convX + s * 0.5, convY - 0.02, 0.2);
  for (let k = 0; k < 4; k++) {
    const lz = 0.2 - convL / 2 + 0.3 + (k * (convL - 0.6)) / 3;
    for (const s of [-1, 1]) mesh(box(0.08, 0.62, 0.08), MAT.iron, group, convX + s * 0.44, GROUND_Y + 0.31, lz);
  }
  for (const s of [-1, 1]) {
    const r = mesh(cyl(0.17, 0.17, 0.94, 18), MAT.steel, group, convX, convY - 0.03, 0.2 + s * (convL / 2));
    r.rotation.z = Math.PI / 2;
    rollers.push(r);
  }
  for (let k = 0; k < 3; k++) {
    const ing = new THREE.Group();
    mesh(box(0.36, 0.16, 0.56), k === 1 ? MAT.copper : MAT.brass, ing, 0, 0.08, 0);
    mesh(box(0.3, 0.03, 0.5), MAT.steel, ing, 0, 0.175, 0);
    ing.position.set(convX, convY + 0.04, 0);
    group.add(ing);
    ingots.push({ obj: ing, u: k / 3 });
  }

  // ---------- 油桶 ----------
  const barrelSpots = [
    [-(w / 2 + 1.5), h / 2 + 0.2],
    [-(w / 2 + 2.2), h / 2 - 0.3],
    [-(w / 2 + 1.7), h / 2 - 0.7],
  ];
  barrelSpots.forEach(([bx, bz], i) => {
    const by = GROUND_Y + 0.36;
    mesh(cyl(0.3, 0.3, 0.72, 20), i === 1 ? MAT.paint : MAT.paintTeal, group, bx, by, bz);
    for (const y of [0.14, 0.36, 0.58]) mesh(cyl(0.315, 0.315, 0.04, 20), MAT.brass, group, bx, GROUND_Y + y, bz);
  });
  // 地面蒸汽阀
  vents.push({ pos: new THREE.Vector3(w / 2 + 1.3, GROUND_Y + 0.32, h / 2 + 0.7), timer: 0.8, period: 5.2, power: 1 });
  pipe(
    [new THREE.Vector3(w / 2 + 1.3, GROUND_Y, h / 2 + 0.7), new THREE.Vector3(w / 2 + 1.3, GROUND_Y + 0.3, h / 2 + 0.7)],
    0.11, MAT.copper, group
  );

  const motes = createDustMotes(w, h, 150);
  group.add(motes.points);

  // ---------- 入场动画数据 ----------
  const robotDelay = 0.95 + crates.length * 0.09;
  const introEnd = robotDelay + 1.0;
  let robotLanded = false;
  const robotPos = new THREE.Vector3(X(level.player), 0, Z(level.player));
  robot.root.position.copy(robotPos);

  const scene = {
    group,
    level,
    w,
    h,
    X,
    Z,
    cx,
    cz,
    targets,
    crates,
    crateAt,
    robot,
    robotState: { moving: false, pushing: false },
    introT: 0,
    introDone: false,
    introEnd,
    onEvent: null, // (type, position) => void
    update(dt, t, boost = 1) {
      for (const g of gearTrains) g.update(dt, boost);
      for (const p of pistons) p.update(t, boost);
      for (const s of spinners) s.obj.rotation.z += dt * s.speed * boost;
      for (const l of lamps) {
        const v = 0.5 + 0.5 * Math.sin(t * 3.2 * (0.6 + boost * 0.4) - l.phase);
        l.obj.scale.setScalar(l.base * (0.75 + v * 0.55));
      }
      // 传送带
      MAT.belt.map.offset.y -= dt * 0.55 * boost;
      for (const r of rollers) r.rotation.x += dt * 3.2 * boost;
      for (const ing of ingots) {
        ing.u = (ing.u + (dt * 0.32 * boost) / convL) % 1;
        ing.obj.position.z = 0.2 - convL / 2 + 0.4 + ing.u * (convL - 0.8);
        ing.obj.rotation.y = Math.sin(t * 2 + ing.u * 20) * 0.03;
      }
      // 蒸汽
      for (const v of vents) {
        v.timer -= dt * (0.7 + boost * 0.3);
        if (v.timer <= 0) {
          v.timer = v.period * (0.7 + Math.random() * 0.6);
          fx.puff(v.pos, 7, 0.35 * v.power, 1.2 * v.power, 0.8 * v.power, 0.26);
          if (scene.onEvent) scene.onEvent('vent', v.pos);
        }
      }
      motes.material.uniforms.uTime.value = t;
      for (const tg of targets) tg.update(dt, t);
      for (const c of crates) c.update(dt, t);
      robot.update(dt, t, scene.robotState);

      // 入场：地板升起 → 墙体升起 → 基座弹出 → 箱子与机器人落下
      if (!scene.introDone) {
        scene.introT += dt;
        const T = scene.introT;
        floorData.forEach((f, k) => {
          const u = clamp01((T - f.delay) / 0.5);
          setFloor(k, -0.06 - (1 - ease.outBack(u)) * 0.85);
        });
        floorIM.instanceMatrix.needsUpdate = true;
        for (const wl of introWalls) {
          const u = clamp01((T - wl.delay) / 0.55);
          wl.g.position.y = -(1 - ease.outBack(u)) * 1.4;
        }
        for (const tg of introTargets) {
          const u = clamp01((T - tg.delay) / 0.45);
          tg.obj.scale.setScalar(Math.max(0.001, ease.outBack(u)));
        }
        for (const c of introCrates) {
          const u = clamp01((T - c.delay) / 0.6);
          c.obj.position.y = (1 - ease.outBounce(u)) * 3.4;
          if (u >= 1 && !c.landed) {
            c.landed = true;
            c.crate.land(1);
            fx.dust(c.obj.position, 10, 1.3);
            fx.shockwave(c.obj.position, { color: [1.5, 0.9, 0.3], from: 0.3, to: 1.25, dur: 0.5 });
            fx.shake(0.03);
            if (scene.onEvent) scene.onEvent('land', c.obj.position);
          }
        }
        const ru = clamp01((T - robotDelay) / 0.65);
        robot.root.position.y = (1 - ease.outBounce(ru)) * 3.2;
        if (ru >= 1 && !robotLanded) {
          robotLanded = true;
          robot.land(1);
          fx.dust(robotPos, 12, 1.4);
          fx.shockwave(robotPos, { color: [0.4, 1.4, 1.8], from: 0.3, to: 1.7, dur: 0.65 });
          fx.shake(0.05);
          if (scene.onEvent) scene.onEvent('land', robotPos);
        }
        if (T > introEnd) {
          scene.introDone = true;
          robot.root.position.y = 0;
          floorData.forEach((f, k) => setFloor(k, -0.06));
          floorIM.instanceMatrix.needsUpdate = true;
        }
      }
    },
    setViewport(heightPx, fovDeg) {
      motes.material.uniforms.uScale.value = (heightPx * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
    },
    dispose() {
      group.removeFromParent();
      floorIM.dispose();
      const shared = new Set(Object.values(MAT));
      group.traverse((o) => {
        if (o.material && !shared.has(o.material)) o.material.dispose();
      });
      for (const g of createdGeos) g.dispose();
      createdGeos.length = 0;
    },
  };
  return scene;
}
