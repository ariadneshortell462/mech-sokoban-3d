// 箱子与目标基座
import * as THREE from 'three';
import { MAT, box, cyl, mesh, gear, makeLampMaterial, lerp, clamp01 } from './parts.js';

const AMBER = new THREE.Color(0xff9418);
const GREEN = new THREE.Color(0x35ff7e);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createCrate() {
  const root = new THREE.Group(); // 网格位置
  const tilt = new THREE.Group(); // 推动时的倾斜 / 弹跳
  root.add(tilt);
  const lampMat = makeLampMaterial();

  const S = 0.78, H = 0.74, y0 = 0.02;
  mesh(box(S, H, S), MAT.crate, tilt, 0, y0 + H / 2, 0);
  const e = S / 2 - 0.015;
  // 四根立柱 + 上下边框（黄铜包边）
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(box(0.085, H + 0.02, 0.085), MAT.brass, tilt, sx * e, y0 + H / 2, sz * e);
  for (const y of [y0 + 0.035, y0 + H - 0.035]) {
    for (const s of [-1, 1]) {
      mesh(box(S - 0.1, 0.06, 0.07), MAT.brass, tilt, 0, y, s * e);
      mesh(box(0.07, 0.06, S - 0.1), MAT.brass, tilt, s * e, y, 0);
    }
  }
  // 顶部：舱盖 + 锁止齿轮 + 灯环 + 四个锁爪
  const topY = y0 + H;
  mesh(cyl(0.27, 0.27, 0.03, 24), MAT.iron, tilt, 0, topY + 0.015, 0);
  const lockGear = gear({ teeth: 12, r: 0.2, depth: 0.04, thick: 0.04, hole: 0.05, spokes: 4 }, MAT.brass);
  lockGear.rotation.x = -Math.PI / 2;
  lockGear.position.y = topY + 0.05;
  tilt.add(lockGear);
  mesh(cyl(0.05, 0.05, 0.07, 12), MAT.steel, tilt, 0, topY + 0.06, 0);
  const ring = mesh(new THREE.TorusGeometry(0.3, 0.022, 8, 32), lampMat, tilt, 0, topY + 0.03, 0, false);
  ring.rotation.x = Math.PI / 2;
  const clamps = [];
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + Math.PI / 4;
    const holder = new THREE.Group();
    holder.rotation.y = -a;
    tilt.add(holder);
    const c = mesh(box(0.16, 0.05, 0.08), MAT.steel, holder, 0.36, topY + 0.035, 0);
    clamps.push(c);
  }
  // 四侧指示灯
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2);
    const m = mesh(box(0.2, 0.05, 0.02), lampMat, tilt, Math.sin(a) * (S / 2 + 0.005), y0 + H * 0.5, Math.cos(a) * (S / 2 + 0.005), false);
    m.rotation.y = a;
  }

  let locked = false, lockB = 0, pulse = 0, lockAngle = 0;
  let sq = 0, sqV = 0; // 落地 / 到位时的挤压弹簧
  let shakeT = 0, shakeAxis = 0; // 被撞时的抖动
  const col = AMBER.clone();

  return {
    root,
    tilt,
    lampMat,
    get locked() { return locked; },
    setLocked(v, instant = false) {
      if (v === locked && !instant) return;
      locked = v;
      if (instant) { lockB = v ? 1 : 0; lockAngle = v ? Math.PI : 0; }
      else pulse = 1;
    },
    // 推到位 / 落下时的挤压回弹
    land(strength = 1) { sqV = -2.4 * strength; },
    // 撞到这只箱子时的抖动（axis：0 = 沿 X，1 = 沿 Z）
    jolt(strength = 1, axis = 0) { shakeT = 0.32; shakeAxis = axis; sqV = -1.1 * strength; },
    update(dt, t) {
      lockB += ((locked ? 1 : 0) - lockB) * Math.min(1, dt * 9);
      pulse = Math.max(0, pulse - dt * 3.2);
      // 锁止齿轮：咔哒咔哒地转到位
      const targetAngle = locked ? Math.PI : 0;
      const step = (targetAngle - lockAngle) * Math.min(1, dt * 14);
      lockAngle += step;
      lockGear.rotation.z = lockAngle + (1 - lockB) * Math.sin(t * 1.3) * 0.05;
      const r = lerp(0.36, 0.285, lockB);
      for (const c of clamps) c.position.x = r;
      col.copy(AMBER).lerp(GREEN, lockB);
      lampMat.emissive.copy(col);
      lampMat.emissiveIntensity = lerp(1.5 + Math.sin(t * 3) * 0.35, 3.2 + Math.sin(t * 6) * 0.5, lockB);
      // 弹簧挤压 + 锁定瞬间的弹跳
      sqV += (-sq * 240 - sqV * 15) * dt;
      sq += sqV * dt;
      const s = clamp(1 + Math.sin(pulse * Math.PI) * 0.07 - sq * 0.22, 0.86, 1.2);
      tilt.scale.set(s, 1 / s, s);
      // 抖动
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt);
        const k = (shakeT / 0.32) * Math.sin(shakeT * 70) * 0.045;
        tilt.position.x = shakeAxis === 0 ? k : 0;
        tilt.position.z = shakeAxis === 1 ? k : 0;
        tilt.rotation.z = shakeAxis === 0 ? -k * 1.6 : 0;
        tilt.rotation.x = shakeAxis === 1 ? k * 1.6 : 0;
      } else if (tilt.position.x || tilt.position.z || tilt.rotation.x || tilt.rotation.z) {
        tilt.position.x = tilt.position.z = 0;
        tilt.rotation.x = tilt.rotation.z = 0;
      }
    },
  };
}

export function createTarget() {
  const g = new THREE.Group();
  const lampMat = makeLampMaterial();
  mesh(cyl(0.47, 0.47, 0.02, 32), MAT.dark, g, 0, 0.011, 0);
  const ringGear = gear({ teeth: 22, r: 0.43, depth: 0.05, thick: 0.035, hole: 0.27, spokes: 0 }, MAT.brass);
  ringGear.rotation.x = -Math.PI / 2;
  ringGear.position.y = 0.04;
  g.add(ringGear);
  mesh(cyl(0.2, 0.2, 0.03, 28), lampMat, g, 0, 0.03, 0, false);
  const inner = mesh(new THREE.TorusGeometry(0.27, 0.02, 8, 32), MAT.iron, g, 0, 0.05, 0);
  inner.rotation.x = Math.PI / 2;
  const clamps = [];
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2);
    const holder = new THREE.Group();
    holder.rotation.y = -a;
    g.add(holder);
    const c = mesh(box(0.1, 0.09, 0.2), MAT.brass, holder, 0.49, 0.05, 0);
    clamps.push(c);
  }
  // 锁定后的光柱：以底部为支点向上生长，并缓慢旋转
  const beamMat = new THREE.MeshBasicMaterial({
    map: MAT.beamTex,
    color: 0x35ff7e,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 0.03;
  g.add(beamPivot);
  const beam = mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.9, 28, 1, true), beamMat, beamPivot, 0, 0.95, 0, false);
  beam.renderOrder = 5;
  const coreMat = beamMat.clone();
  coreMat.opacity = 0;
  const core = mesh(new THREE.CylinderGeometry(0.2, 0.34, 1.9, 20, 1, true), coreMat, beamPivot, 0, 0.95, 0, false);
  core.renderOrder = 5;

  let locked = false, lockB = 0, spinBoost = 0, flash = 0, grow = 0;
  const col = AMBER.clone();

  return {
    group: g,
    lampMat,
    beamMat,
    get locked() { return locked; },
    setLocked(v, instant = false) {
      if (v === locked && !instant) return;
      locked = v;
      if (instant) { lockB = v ? 1 : 0; grow = v ? 1 : 0; }
      else if (v) spinBoost = 1;
    },
    flash() { flash = 1; },
    update(dt, t) {
      lockB += ((locked ? 1 : 0) - lockB) * Math.min(1, dt * 8);
      // 光柱生长：锁定时冲上去再回落一点，解锁时收回
      grow += ((locked ? 1 : 0) - grow) * Math.min(1, dt * (locked ? 6 : 12));
      spinBoost = Math.max(0, spinBoost - dt * 0.9);
      flash = Math.max(0, flash - dt * 1.2);
      ringGear.rotation.z += dt * (0.7 + lockB * 1.6 + spinBoost * 14);
      const r = lerp(0.5, 0.42, lockB);
      for (const c of clamps) c.position.x = r;
      col.copy(AMBER).lerp(GREEN, lockB);
      lampMat.emissive.copy(col);
      lampMat.emissiveIntensity = lerp(1.15 + Math.sin(t * 2.6) * 0.45, 2.6 + Math.sin(t * 6) * 0.4, lockB) + flash * 6;
      const overshoot = grow + Math.sin(clamp01(grow) * Math.PI) * 0.22;
      beamPivot.scale.set(1 + spinBoost * 0.25, Math.max(0.001, overshoot), 1 + spinBoost * 0.25);
      beamPivot.rotation.y += dt * (0.5 + spinBoost * 6);
      beamMat.opacity = lockB * (0.32 + Math.sin(t * 5) * 0.06) + flash * 0.5;
      coreMat.opacity = beamMat.opacity * 0.45;
      beamPivot.visible = beamMat.opacity > 0.005;
    },
  };
}
