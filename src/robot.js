// 玩家：小型蒸汽动力机器人
import * as THREE from 'three';
import { MAT, box, cyl, sphere, mesh, gear, makeLampMaterial, lerp, clamp01 } from './parts.js';

const AMBER = new THREE.Color(0xff9418);
const CYAN = new THREE.Color(0x38d8ff);
const GREEN = new THREE.Color(0x35ff7e);
const BUMP = 0.26;

export function createRobot() {
  const root = new THREE.Group();
  const lunge = new THREE.Group();
  root.add(lunge);
  const lift = new THREE.Group();
  lunge.add(lift);
  const yaw = new THREE.Group();
  lift.add(yaw);

  const eyeMat = makeLampMaterial();
  const beaconMat = makeLampMaterial();

  // ---- 躯干（绕髋部俯仰）----
  const body = new THREE.Group();
  body.position.y = 0.36;
  yaw.add(body);
  const bi = new THREE.Group();
  bi.position.y = -0.36;
  body.add(bi);

  mesh(box(0.46, 0.3, 0.38), MAT.paint, bi, 0, 0.51, 0);
  mesh(box(0.48, 0.05, 0.4), MAT.brass, bi, 0, 0.385, 0);
  mesh(box(0.48, 0.04, 0.4), MAT.brass, bi, 0, 0.645, 0);
  // 侧板
  for (const sx of [-1, 1]) mesh(box(0.02, 0.18, 0.26), MAT.iron, bi, sx * 0.235, 0.515, 0);

  // 胸前压力表
  const gauge = mesh(cyl(0.075, 0.075, 0.02, 20), MAT.gauge, bi, 0, 0.52, 0.196);
  gauge.rotation.x = Math.PI / 2;
  const rim = mesh(new THREE.TorusGeometry(0.078, 0.012, 8, 22), MAT.brass, bi, 0, 0.52, 0.202);
  const needle = new THREE.Group();
  needle.position.set(0, 0.52, 0.212);
  bi.add(needle);
  mesh(box(0.012, 0.062, 0.008), MAT.dark, needle, 0, 0.024, 0, false);

  // 背部锅炉 + 排气管 + 飞轮
  mesh(cyl(0.12, 0.12, 0.28, 18), MAT.copper, bi, 0, 0.52, -0.24);
  mesh(cyl(0.127, 0.127, 0.03, 18), MAT.brass, bi, 0, 0.66, -0.24);
  mesh(cyl(0.127, 0.127, 0.03, 18), MAT.brass, bi, 0, 0.38, -0.24);
  for (const sx of [-1, 1]) {
    mesh(cyl(0.028, 0.028, 0.22, 10), MAT.steel, bi, sx * 0.07, 0.77, -0.26);
    mesh(cyl(0.04, 0.032, 0.04, 10), MAT.brass, bi, sx * 0.07, 0.885, -0.26);
  }
  const exhaustAnchor = new THREE.Object3D();
  exhaustAnchor.position.set(0, 0.92, -0.26);
  bi.add(exhaustAnchor);
  const fly = gear({ teeth: 14, r: 0.16, depth: 0.035, thick: 0.04, hole: 0.03, spokes: 4 }, MAT.brass);
  fly.position.set(0, 0.5, -0.38);
  bi.add(fly);

  // 肩部齿轮
  const shoulderGears = [];
  for (const sx of [-1, 1]) {
    const sg = gear({ teeth: 10, r: 0.105, depth: 0.03, thick: 0.035, hole: 0.025, spokes: 0 }, MAT.brass);
    sg.rotation.y = Math.PI / 2;
    sg.position.set(sx * 0.262, 0.585, 0);
    bi.add(sg);
    shoulderGears.push(sg);
  }

  // ---- 头 ----
  mesh(cyl(0.06, 0.075, 0.06, 12), MAT.iron, bi, 0, 0.69, 0);
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  bi.add(head);
  mesh(box(0.3, 0.17, 0.26), MAT.iron, head, 0, 0.085, 0);
  mesh(box(0.32, 0.03, 0.28), MAT.brass, head, 0, 0.178, 0);
  const eye = mesh(box(0.22, 0.06, 0.02), eyeMat, head, 0, 0.09, 0.135, false);
  for (const sx of [-1, 1]) {
    const ear = mesh(cyl(0.048, 0.048, 0.04, 12), MAT.brass, head, sx * 0.165, 0.085, 0);
    ear.rotation.z = Math.PI / 2;
  }
  const antenna = new THREE.Group();
  antenna.position.set(0.09, 0.19, -0.05);
  head.add(antenna);
  mesh(cyl(0.008, 0.008, 0.2, 6), MAT.steel, antenna, 0, 0.1, 0);
  mesh(sphere(0.028, 10), beaconMat, antenna, 0, 0.21, 0, false);
  mesh(cyl(0.05, 0.062, 0.03, 12), MAT.brass, head, -0.03, 0.2, 0.02);
  mesh(sphere(0.046, 12), beaconMat, head, -0.03, 0.225, 0.02, false);

  // ---- 手臂（前端带推板）----
  function makeArm(sx) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.31, 0.58, 0);
    bi.add(arm);
    mesh(cyl(0.045, 0.045, 0.2, 10), MAT.iron, arm, 0, -0.1, 0);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.2, 0);
    arm.add(elbow);
    mesh(sphere(0.052, 10), MAT.brass, elbow);
    mesh(cyl(0.035, 0.035, 0.16, 10), MAT.steel, elbow, 0, -0.08, 0);
    mesh(box(0.15, 0.15, 0.035), MAT.brass, elbow, 0, -0.19, 0);
    mesh(box(0.11, 0.11, 0.012), MAT.rubber, elbow, 0, -0.19, -0.02);
    return { arm, elbow };
  }
  const armL = makeArm(-1), armR = makeArm(1);

  // ---- 腿 ----
  function makeLeg(sx) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.13, 0.36, 0);
    yaw.add(leg);
    mesh(box(0.12, 0.18, 0.14), MAT.iron, leg, 0, -0.09, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.18, 0);
    leg.add(knee);
    const joint = mesh(cyl(0.055, 0.055, 0.15, 10), MAT.brass, knee);
    joint.rotation.z = Math.PI / 2;
    mesh(box(0.1, 0.14, 0.12), MAT.steel, knee, 0, -0.07, 0);
    mesh(box(0.16, 0.06, 0.26), MAT.iron, knee, 0, -0.15, 0.03);
    mesh(box(0.165, 0.022, 0.1), MAT.brass, knee, 0, -0.13, 0.115);
    return { leg, knee };
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  // ---- 状态 ----
  let facing = 0, targetFacing = 0;
  let walk = 0, push = 0, winB = 0, phase = 0, bumpT = 0, winOn = false, winSpin = 0;
  let squash = 0, squashV = 0;
  let blinkT = 2.2, blink = 0; // 眨眼
  const eyeColor = AMBER.clone();
  const tmpColor = new THREE.Color();

  const api = {
    root,
    get facing() { return facing; },
    setFacing(a, immediate = false) {
      targetFacing = a;
      if (immediate) { facing = a; yaw.rotation.y = a; }
    },
    bump() { bumpT = BUMP; },
    win(on = true) { winOn = on; if (on) winSpin = Math.PI * 4; },
    reset() {
      winOn = false; winB = 0; winSpin = 0; push = 0; walk = 0; bumpT = 0;
      lift.position.y = 0; lift.scale.set(1, 1, 1);
    },
    land(strength = 1) { squashV = -3.2 * strength; },
    exhaustPos(out) { return exhaustAnchor.getWorldPosition(out); },
    update(dt, t, { moving = false, pushing = false } = {}) {
      walk += ((moving ? 1 : 0) - walk) * Math.min(1, dt * 12);
      push += ((pushing ? 1 : 0) - push) * Math.min(1, dt * 16);
      winB += ((winOn ? 1 : 0) - winB) * Math.min(1, dt * 6);
      phase += dt * 17 * walk;

      // 朝向：走最短弧
      let d = targetFacing - facing;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      facing += d * Math.min(1, dt * 18);

      // 撞击：前冲再弹回
      let bumpAmt = 0;
      if (bumpT > 0) {
        bumpT -= dt;
        bumpAmt = Math.sin(Math.PI * clamp01(1 - bumpT / BUMP));
      }
      lunge.position.set(Math.sin(facing) * bumpAmt * 0.13, 0, Math.cos(facing) * bumpAmt * 0.13);

      // 胜利：跳跃 + 自转
      if (winSpin > 0) {
        const step = Math.min(winSpin, dt * Math.PI * 3.4);
        winSpin -= step;
        facing += step;
      }
      yaw.rotation.y = facing;
      lift.position.y = winB * Math.abs(Math.sin(t * 7)) * 0.32;

      // 落地挤压回弹（弹簧）
      squashV += (-squash * 260 - squashV * 16) * dt;
      squash += squashV * dt;
      const sy = 1 + squash * 0.35;
      lift.scale.set(1 - squash * 0.18, sy, 1 - squash * 0.18);

      const sw = Math.sin(phase), cw = Math.cos(phase);
      const idle = (1 - walk) * (1 - winB);
      // 腿
      legL.leg.rotation.x = sw * 0.75 * walk;
      legR.leg.rotation.x = -sw * 0.75 * walk;
      legL.knee.rotation.x = Math.max(0, Math.sin(phase + 1.1)) * 1.0 * walk + push * 0.25;
      legR.knee.rotation.x = Math.max(0, Math.sin(phase + 1.1 + Math.PI)) * 1.0 * walk + push * 0.25;
      // 躯干：行走起伏 + 待机呼吸
      const breathe = Math.sin(t * 2.1);
      body.position.y = 0.36 + Math.abs(cw) * 0.035 * walk + breathe * (0.006 + idle * 0.012) - push * 0.02;
      body.rotation.x = 0.1 * walk + 0.16 * push + bumpAmt * 0.12;
      body.rotation.z = sw * 0.05 * walk;
      // 手臂：行走摆动 / 推箱前伸 / 胜利高举 / 待机微摆
      const swing = sw * 0.6 * walk + Math.sin(t * 1.7) * 0.05 * idle;
      const pushPose = -1.45 - bumpAmt * 0.1;
      armL.arm.rotation.x = lerp(lerp(swing, pushPose, Math.max(push, bumpAmt)), 0, winB);
      armR.arm.rotation.x = lerp(lerp(-swing, pushPose, Math.max(push, bumpAmt)), 0, winB);
      armL.arm.rotation.z = -winB * 2.5 + Math.sin(t * 9) * 0.12 * winB;
      armR.arm.rotation.z = winB * 2.5 - Math.sin(t * 9) * 0.12 * winB;
      armL.elbow.rotation.x = -push * 0.15 - idle * 0.12;
      armR.elbow.rotation.x = -push * 0.15 - idle * 0.12;
      // 头：待机时左右扫描
      head.rotation.y = Math.sin(t * 0.9) * 0.28 * (1 - walk) * (1 - winB) + Math.sin(t * 55) * 0.22 * bumpAmt;
      head.rotation.x = -0.05 * walk + Math.sin(t * 3.3) * 0.02;
      head.position.y = 0.72 + breathe * idle * 0.006;
      antenna.rotation.x = -0.25 * walk - push * 0.3 + Math.sin(t * 6) * 0.06;
      antenna.rotation.z = Math.sin(t * 4.3) * 0.08;

      // 机械转动
      const spin = 1.6 + walk * 16 + push * 9 + winB * 20;
      shoulderGears[0].rotation.z += dt * spin;
      shoulderGears[1].rotation.z -= dt * spin;
      fly.rotation.z += dt * (2.2 + walk * 22 + winB * 25);
      // 压力表指针
      needle.rotation.z = 0.9 - (0.25 + Math.sin(t * 3.1) * 0.12 + Math.sin(t * 13.7) * 0.04 + walk * 0.4 + push * 0.75 + bumpAmt * 0.5) * 2.2;

      // 眨眼：眼灯短暂熄灭并压扁
      blinkT -= dt;
      if (blinkT <= 0) {
        blink = 0.13;
        blinkT = 1.8 + Math.random() * 3.6;
      }
      if (blink > 0) blink -= dt;
      const open = blink > 0 ? 0.15 : 1;
      eye.scale.y += (open - eye.scale.y) * Math.min(1, dt * 40);

      // 灯光
      tmpColor.copy(AMBER);
      if (push > 0.3 || bumpAmt > 0.2) tmpColor.lerp(CYAN, Math.max(push, bumpAmt));
      tmpColor.lerp(GREEN, winB);
      eyeColor.lerp(tmpColor, Math.min(1, dt * 10));
      eyeMat.emissive.copy(eyeColor);
      eyeMat.emissiveIntensity = (2.3 + Math.sin(t * 4) * 0.3 + winB * 1.5) * eye.scale.y;
      beaconMat.emissive.copy(winB > 0.5 ? GREEN : AMBER);
      beaconMat.emissiveIntensity = winOn ? (Math.sin(t * 22) > 0 ? 4.5 : 0.6) : 1.6 + Math.sin(t * 5) * 0.9;
    },
  };
  return api;
}
