// 粒子（火花 / 蒸汽 / 尘屑）与镜头震动
import * as THREE from 'three';
import { softDotTexture } from './textures.js';

const VERT = `
attribute float aSize;
attribute vec4 aColor;
varying vec4 vColor;
uniform float uScale;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.001, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D uMap;
varying vec4 vColor;
void main() {
  float a = texture2D(uMap, gl_PointCoord).a;
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}`;

let dotTex = null;

export class Particles {
  constructor(max, additive = true) {
    this.max = max;
    this.count = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 3);
    this.c1 = new Float32Array(max * 3);
    this.alpha = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    if (!dotTex) dotTex = softDotTexture();
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uMap: { value: dotTex } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 8 : 7;
  }

  emit(o) {
    if (this.count >= this.max) return;
    const i = this.count++;
    this.pos[i * 3] = o.x;
    this.pos[i * 3 + 1] = o.y;
    this.pos[i * 3 + 2] = o.z;
    this.vel[i * 3] = o.vx || 0;
    this.vel[i * 3 + 1] = o.vy || 0;
    this.vel[i * 3 + 2] = o.vz || 0;
    this.life[i] = this.maxLife[i] = o.life || 1;
    this.s0[i] = o.size || 0.1;
    this.s1[i] = o.sizeEnd ?? this.s0[i];
    const c0 = o.color || [1, 1, 1], c1 = o.colorEnd || c0;
    this.c0.set(c0, i * 3);
    this.c1.set(c1, i * 3);
    this.alpha[i] = o.alpha ?? 1;
    this.grav[i] = o.gravity ?? 0;
    this.drag[i] = o.drag ?? 0;
  }

  update(dt) {
    let n = this.count;
    for (let i = 0; i < n; ) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        // 与末尾交换删除
        n--;
        if (i !== n) {
          for (let k = 0; k < 3; k++) {
            this.pos[i * 3 + k] = this.pos[n * 3 + k];
            this.vel[i * 3 + k] = this.vel[n * 3 + k];
            this.c0[i * 3 + k] = this.c0[n * 3 + k];
            this.c1[i * 3 + k] = this.c1[n * 3 + k];
          }
          this.life[i] = this.life[n];
          this.maxLife[i] = this.maxLife[n];
          this.s0[i] = this.s0[n];
          this.s1[i] = this.s1[n];
          this.alpha[i] = this.alpha[n];
          this.grav[i] = this.grav[n];
          this.drag[i] = this.drag[n];
        }
        continue;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i * 3] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      // 地面反弹（火花）
      if (this.grav[i] > 0 && this.pos[i * 3 + 1] < 0.02 && this.vel[i * 3 + 1] < 0) {
        this.pos[i * 3 + 1] = 0.02;
        this.vel[i * 3 + 1] *= -0.45;
        this.vel[i * 3] *= 0.7;
        this.vel[i * 3 + 2] *= 0.7;
      }
      const u = 1 - this.life[i] / this.maxLife[i];
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * u;
      for (let k = 0; k < 3; k++) this.col[i * 4 + k] = this.c0[i * 3 + k] + (this.c1[i * 3 + k] - this.c0[i * 3 + k]) * u;
      // 淡入淡出
      const fade = u < 0.12 ? u / 0.12 : u > 0.6 ? (1 - u) / 0.4 : 1;
      this.col[i * 4 + 3] = this.alpha[i] * fade;
      i++;
    }
    this.count = n;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }
}

const R = Math.random;
const rr = (a, b) => a + R() * (b - a);

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new Particles(1400, true);
    this.steam = new Particles(700, false);
    scene.add(this.sparks.points, this.steam.points);
    this.shakeAmt = 0;
    this.shakeOffset = new THREE.Vector3();
    // 贴地扩散的光环（锁定 / 落地 / 通关）
    this.ringGeo = new THREE.RingGeometry(0.87, 1, 56);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.rings = [];
  }

  // 冲击波：贴地光环由内向外扩散并淡出
  shockwave(p, { color = [0.5, 2.6, 1.2], from = 0.35, to = 1.5, dur = 0.6, y = 0.035, delay = 0 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color[0], color[1], color[2]),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.set(p.x, y, p.z);
    m.scale.setScalar(from);
    m.renderOrder = 6;
    m.visible = false;
    this.scene.add(m);
    this.rings.push({ m, mat, t: -delay, dur, from, to });
  }

  setViewport(heightPx, fovDeg) {
    const s = (heightPx * 0.5) / Math.tan((fovDeg * Math.PI) / 360);
    this.sparks.material.uniforms.uScale.value = s;
    this.steam.material.uniforms.uScale.value = s;
  }

  // 金属火花：沿 dir 方向喷溅
  sparkBurst(p, dir, n = 14, power = 1, color = [3.2, 1.5, 0.35]) {
    for (let i = 0; i < n; i++) {
      const sp = rr(1.2, 4.2) * power;
      this.sparks.emit({
        x: p.x + rr(-0.12, 0.12), y: p.y + rr(-0.05, 0.1), z: p.z + rr(-0.12, 0.12),
        vx: dir.x * sp + rr(-1.3, 1.3) * power, vy: rr(0.8, 3.4) * power, vz: dir.z * sp + rr(-1.3, 1.3) * power,
        life: rr(0.3, 0.85), size: rr(0.035, 0.09), sizeEnd: 0.01,
        color, colorEnd: [1.2, 0.25, 0.05], gravity: 9.5, drag: 0.8,
      });
    }
  }

  // 环形火花（锁定 / 撞击）
  ringBurst(p, n = 24, power = 1, color = [1.0, 3.0, 1.4]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rr(-0.1, 0.1);
      const sp = rr(1.6, 3.2) * power;
      this.sparks.emit({
        x: p.x + Math.cos(a) * 0.3, y: p.y + rr(0, 0.1), z: p.z + Math.sin(a) * 0.3,
        vx: Math.cos(a) * sp, vy: rr(1.0, 2.8) * power, vz: Math.sin(a) * sp,
        life: rr(0.35, 0.8), size: rr(0.04, 0.085), sizeEnd: 0.01,
        color, colorEnd: [color[0] * 0.3, color[1] * 0.3, color[2] * 0.3], gravity: 8, drag: 1.2,
      });
    }
  }

  // 喷泉式火花（胜利）
  fountain(p, n = 30, color = [3.2, 2.0, 0.5]) {
    for (let i = 0; i < n; i++) {
      this.sparks.emit({
        x: p.x + rr(-0.1, 0.1), y: p.y, z: p.z + rr(-0.1, 0.1),
        vx: rr(-1.1, 1.1), vy: rr(4.5, 8.5), vz: rr(-1.1, 1.1),
        life: rr(0.9, 1.7), size: rr(0.05, 0.11), sizeEnd: 0.012,
        color, colorEnd: [1.4, 0.3, 0.05], gravity: 9, drag: 0.35,
      });
    }
  }

  // 蒸汽团
  puff(p, n = 8, spread = 0.5, up = 1, size = 0.5, alpha = 0.3) {
    for (let i = 0; i < n; i++) {
      this.steam.emit({
        x: p.x + rr(-0.08, 0.08), y: p.y, z: p.z + rr(-0.08, 0.08),
        vx: rr(-spread, spread), vy: rr(0.5, 1.5) * up, vz: rr(-spread, spread),
        life: rr(0.8, 1.7), size: rr(0.12, 0.22) * size, sizeEnd: rr(0.7, 1.2) * size,
        color: [0.82, 0.86, 0.9], colorEnd: [0.5, 0.53, 0.58], alpha: alpha * rr(0.6, 1), gravity: -0.35, drag: 1.4,
      });
    }
  }

  // 贴地尘屑
  dust(p, n = 8, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2;
      const sp = rr(0.4, 1.4) * power;
      this.steam.emit({
        x: p.x + Math.cos(a) * 0.25, y: 0.05, z: p.z + Math.sin(a) * 0.25,
        vx: Math.cos(a) * sp, vy: rr(0.1, 0.5), vz: Math.sin(a) * sp,
        life: rr(0.4, 0.9), size: rr(0.1, 0.18), sizeEnd: rr(0.35, 0.55),
        color: [0.55, 0.52, 0.48], colorEnd: [0.4, 0.38, 0.36], alpha: 0.22, gravity: 0, drag: 2.6,
      });
    }
  }

  shake(a) { this.shakeAmt = Math.min(0.35, this.shakeAmt + a); }

  update(dt, t) {
    this.sparks.update(dt);
    this.steam.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t < 0) continue;
      const u = r.t / r.dur;
      if (u >= 1) {
        this.scene.remove(r.m);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      r.m.visible = true;
      r.m.scale.setScalar(r.from + (r.to - r.from) * e);
      r.mat.opacity = (1 - u) * (1 - u) * 0.55;
    }
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * (0.9 + this.shakeAmt * 6));
    const a = this.shakeAmt;
    this.shakeOffset.set(Math.sin(t * 71) * a, Math.sin(t * 83 + 1.3) * a, Math.sin(t * 67 + 2.1) * a * 0.6);
  }
}

// 悬浮在空气中的金属尘屑（纯着色器动画）
export function createDustMotes(w, h, count = 160) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (R() - 0.5) * (w + 8);
    pos[i * 3 + 1] = R() * 4.5 + 0.2;
    pos[i * 3 + 2] = (R() - 0.5) * (h + 8);
    seed[i] = R() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
    vertexShader: `
      attribute float aSeed; uniform float uTime; uniform float uScale; varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.21 + aSeed) * 0.6;
        p.y += sin(uTime * 0.33 + aSeed * 1.7) * 0.35;
        p.z += cos(uTime * 0.17 + aSeed * 2.3) * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.035 + 0.03 * sin(aSeed * 7.0)) * uScale / max(0.001, -mv.z);
        vA = 0.35 + 0.35 * sin(uTime * 1.3 + aSeed * 3.1);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA;
        gl_FragColor = vec4(1.0, 0.82, 0.55, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { points: pts, material: mat };
}
