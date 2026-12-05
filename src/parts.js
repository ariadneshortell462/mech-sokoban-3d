// 共享材质 + 机械零件几何体（齿轮、活塞、管道、铆钉……）
import * as THREE from 'three';
import * as T from './textures.js';

export const MAT = {};
export const createdGeos = []; // 每次建关卡产生的齿轮几何体，换关时释放
const geoCache = new Map();

export function initMaterials() {
  const floor = T.floorTextures();
  const wall = T.wallTextures(false);
  const wallHz = T.wallTextures(true);
  const crate = T.crateTextures();

  MAT.floor = new THREE.MeshStandardMaterial({
    map: floor.map, bumpMap: floor.bump, bumpScale: 1.5, metalness: 0.85, roughness: 0.48,
  });
  MAT.wall = new THREE.MeshStandardMaterial({
    map: wall.map, bumpMap: wall.bump, bumpScale: 1.5, metalness: 0.8, roughness: 0.5,
  });
  MAT.wallHazard = new THREE.MeshStandardMaterial({
    map: wallHz.map, bumpMap: wallHz.bump, bumpScale: 1.5, metalness: 0.7, roughness: 0.55,
  });
  MAT.crate = new THREE.MeshStandardMaterial({
    map: crate.map, bumpMap: crate.bump, bumpScale: 2, metalness: 0.7, roughness: 0.45,
  });
  MAT.iron = new THREE.MeshStandardMaterial({ color: 0x33383f, metalness: 0.9, roughness: 0.42 });
  MAT.plate = new THREE.MeshStandardMaterial({ color: 0x8b95a1, metalness: 0.85, roughness: 0.4 });
  MAT.steel = new THREE.MeshStandardMaterial({ color: 0xa4adb8, metalness: 0.95, roughness: 0.28 });
  MAT.brass = new THREE.MeshStandardMaterial({ color: 0xd09a3e, metalness: 1, roughness: 0.26 });
  MAT.copper = new THREE.MeshStandardMaterial({ color: 0xc06a3c, metalness: 1, roughness: 0.3 });
  MAT.dark = new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.6, roughness: 0.72 });
  MAT.rubber = new THREE.MeshStandardMaterial({ color: 0x111214, metalness: 0.0, roughness: 0.95 });
  MAT.paint = new THREE.MeshStandardMaterial({ color: 0xdd6f1c, metalness: 0.5, roughness: 0.38 });
  MAT.paintTeal = new THREE.MeshStandardMaterial({ color: 0x2c5a66, metalness: 0.55, roughness: 0.42 });
  MAT.hazard = new THREE.MeshStandardMaterial({ map: T.hazardTexture(), metalness: 0.45, roughness: 0.55 });
  MAT.ground = new THREE.MeshStandardMaterial({ map: T.groundTexture(), metalness: 0.75, roughness: 0.62 });
  MAT.belt = new THREE.MeshStandardMaterial({ map: T.beltTexture(), metalness: 0.1, roughness: 0.9 });
  MAT.gauge = new THREE.MeshStandardMaterial({ map: T.gaugeTexture(), metalness: 0.1, roughness: 0.5 });
  MAT.lampAmber = new THREE.MeshStandardMaterial({
    color: 0x3a1c00, emissive: 0xff9418, emissiveIntensity: 2.4, metalness: 0.2, roughness: 0.4,
  });
  MAT.lampGreen = new THREE.MeshStandardMaterial({
    color: 0x06301a, emissive: 0x35ff7e, emissiveIntensity: 2.6, metalness: 0.2, roughness: 0.4,
  });
  MAT.lampRed = new THREE.MeshStandardMaterial({
    color: 0x3a0606, emissive: 0xff3b24, emissiveIntensity: 2.4, metalness: 0.2, roughness: 0.4,
  });
  MAT.beamTex = T.beamTexture();
  return MAT;
}

// 发射光材质（每只箱子/基座单独一份，便于单独调色）
export function makeLampMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x241205, emissive: 0xff9418, emissiveIntensity: 2.2, metalness: 0.2, roughness: 0.4,
  });
}

export function box(w, h, d) {
  const k = `b${w}|${h}|${d}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
}

export function cyl(rt, rb, h, seg = 20) {
  const k = `c${rt}|${rb}|${h}|${seg}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geoCache.get(k);
}

export function sphere(r, seg = 16) {
  const k = `s${r}|${seg}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2)));
  return geoCache.get(k);
}

export function mesh(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---------- 齿轮 ----------
// 齿轮位于 XY 平面，轴向为 Z。返回 Mesh（自带 userData.teeth 便于啮合计算）
export function gearGeo({ teeth = 12, r = 0.5, depth = 0.07, thick = 0.08, hole = 0.1, spokes = 0, bevel = 0.012 }) {
  const root = r - depth;
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [
      [root, a - step * 0.27],
      [r, a - step * 0.13],
      [r, a + step * 0.13],
      [root, a + step * 0.27],
    ];
    pts.forEach(([rr, ang], k) => {
      const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
      if (i === 0 && k === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  if (hole > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, hole, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  if (spokes > 0) {
    const r1 = Math.max(hole * 1.9, root * 0.3), r2 = root * 0.8;
    const sstep = (Math.PI * 2) / spokes;
    for (let i = 0; i < spokes; i++) {
      const a1 = i * sstep + sstep * 0.14, a2 = (i + 1) * sstep - sstep * 0.14;
      const p = new THREE.Path();
      p.moveTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
      p.absarc(0, 0, r2, a1, a2, false);
      p.absarc(0, 0, r1, a2, a1, true);
      p.closePath();
      shape.holes.push(p);
    }
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 20,
  });
  geo.translate(0, 0, -thick / 2);
  geo.userData.teeth = teeth;
  createdGeos.push(geo);
  return geo;
}

export function gear(opts = {}, mat = MAT.brass) {
  const m = new THREE.Mesh(gearGeo(opts), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.teeth = opts.teeth || 12;
  return m;
}

// 一组啮合齿轮：返回 { group, update(dt) }。相邻齿轮转速按齿数反比、方向相反。
export function gearTrain(specs) {
  // specs: [{x,y,z,r,teeth,thick,mat,spokes,axis}]，按顺序相邻两两啮合
  const group = new THREE.Group();
  const items = [];
  specs.forEach((s, i) => {
    const holder = new THREE.Group();
    holder.position.set(s.x, s.y, s.z || 0);
    if (s.axis === 'y') holder.rotation.x = -Math.PI / 2;
    const g = gear(
      { teeth: s.teeth, r: s.r, depth: s.depth ?? s.r * 0.16, thick: s.thick ?? 0.1, hole: s.hole ?? s.r * 0.18, spokes: s.spokes ?? 5 },
      s.mat || MAT.brass
    );
    g.rotation.z = s.phase || 0;
    holder.add(g);
    // 轮毂
    const hub = mesh(cyl(s.r * 0.2, s.r * 0.2, (s.thick ?? 0.1) * 1.5, 16), MAT.steel, holder);
    hub.rotation.x = Math.PI / 2;
    group.add(holder);
    items.push({ g, teeth: s.teeth, dir: i % 2 === 0 ? 1 : -1, speed: s.speed ?? 1 });
  });
  const base = specs[0]?.speed ?? 1;
  const omega = (base * 2 * Math.PI) / 12; // 基准角速度（齿数 12 时）
  return {
    group,
    items,
    update(dt, boost = 1) {
      for (const it of items) {
        it.g.rotation.z += it.dir * omega * (12 / it.teeth) * boost * dt;
      }
    },
  };
}

// ---------- 管道 ----------
export function pipe(points, radius, mat = MAT.copper, parent) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = mesh(cyl(radius, radius, len, 14), mat, g);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    // 法兰
    const f = mesh(cyl(radius * 1.45, radius * 1.45, radius * 0.5, 14), MAT.steel, g);
    f.position.copy(b);
    f.quaternion.copy(m.quaternion);
  }
  for (const p of points) mesh(sphere(radius * 1.02, 12), mat, g, p.x, p.y, p.z);
  if (parent) parent.add(g);
  return g;
}

// ---------- 活塞 ----------
// 返回 { group, update(t) }，rod 上下往复
export function piston({ height = 1.6, radius = 0.22, stroke = 0.45, speed = 1.4, phase = 0, mat = MAT.iron } = {}) {
  const group = new THREE.Group();
  mesh(box(radius * 3.4, 0.3, radius * 3.4), MAT.dark, group, 0, 0.15, 0);
  mesh(cyl(radius, radius * 1.1, height, 20), mat, group, 0, 0.3 + height / 2, 0);
  mesh(cyl(radius * 1.25, radius * 1.25, 0.1, 20), MAT.brass, group, 0, 0.3 + height, 0);
  mesh(cyl(radius * 1.25, radius * 1.25, 0.08, 20), MAT.brass, group, 0, 0.42, 0);
  const rod = new THREE.Group();
  mesh(cyl(radius * 0.42, radius * 0.42, stroke + 0.5, 14), MAT.steel, rod, 0, 0.25, 0);
  mesh(box(radius * 3, 0.16, radius * 3), MAT.brass, rod, 0, 0.52, 0);
  mesh(box(radius * 2.4, 0.1, radius * 2.4), MAT.rubber, rod, 0, 0.63, 0);
  rod.position.y = 0.3 + height;
  group.add(rod);
  return {
    group,
    rod,
    update(t, boost = 1) {
      rod.position.y = 0.3 + height + (Math.sin(t * speed * boost + phase) * 0.5 + 0.5) * stroke;
    },
  };
}

// ---------- 铆钉（InstancedMesh） ----------
export function rivets(positions, radius = 0.035, mat = MAT.brass, parent) {
  const im = new THREE.InstancedMesh(sphere(radius, 8), mat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach((p, i) => {
    m4.makeScale(1, 0.55, 1);
    m4.setPosition(p.x, p.y, p.z);
    im.setMatrixAt(i, m4);
  });
  im.castShadow = false;
  im.receiveShadow = true;
  if (parent) parent.add(im);
  return im;
}

export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
  outBounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (t) => Math.max(0, Math.min(1, t));
