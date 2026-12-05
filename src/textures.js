// 程序化贴图：全部用 Canvas 现场绘制，不依赖任何外部图片资源
import * as THREE from 'three';

function mk(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function prng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function grain(g, w, h, amt, rand) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amt;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function scratches(g, w, h, n, rand, color = '#ffffff') {
  g.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.04 + rand() * 0.14;
    g.lineWidth = 0.5 + rand();
    g.beginPath();
    const x = rand() * w, y = rand() * h, a = rand() * Math.PI * 2, l = 8 + rand() * 70;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function rivet(g, x, y, r, light = '#d8dde4', dark = '#22252a') {
  const grd = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  grd.addColorStop(0, light);
  grd.addColorStop(1, dark);
  g.fillStyle = grd;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function tex(canvas, srgb = true, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// ---------- 地板：花纹防滑钢板 ----------
export function floorTextures() {
  const S = 256;
  const c = mk(S), g = c.getContext('2d');
  const b = mk(S), bg = b.getContext('2d');
  const rand = prng(11);
  g.fillStyle = '#5d636c';
  g.fillRect(0, 0, S, S);
  bg.fillStyle = '#585858';
  bg.fillRect(0, 0, S, S);
  const N = 6, cs = S / N;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const cx = x * cs + cs / 2, cy = y * cs + cs / 2;
      const ang = ((x + y) % 2 ? 1 : -1) * (Math.PI / 4);
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      g.fillStyle = '#3f444b';
      rr(g, -cs * 0.38, -cs * 0.13, cs * 0.76, cs * 0.26, cs * 0.13);
      g.fill();
      g.fillStyle = '#868d97';
      rr(g, -cs * 0.36, -cs * 0.11, cs * 0.72, cs * 0.2, cs * 0.1);
      g.fill();
      g.restore();
      bg.save();
      bg.translate(cx, cy);
      bg.rotate(ang);
      bg.fillStyle = '#e8e8e8';
      rr(bg, -cs * 0.36, -cs * 0.11, cs * 0.72, cs * 0.22, cs * 0.11);
      bg.fill();
      bg.restore();
    }
  }
  scratches(g, S, S, 60, rand, '#cfd6de');
  scratches(g, S, S, 40, rand, '#1b1d20');
  grain(g, S, S, 18, rand);
  // 板缝
  g.strokeStyle = '#1d2024';
  g.lineWidth = 6;
  g.strokeRect(0, 0, S, S);
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = 2;
  g.strokeRect(5, 5, S - 10, S - 10);
  bg.strokeStyle = '#101010';
  bg.lineWidth = 8;
  bg.strokeRect(0, 0, S, S);
  for (const [x, y] of [[14, 14], [S - 14, 14], [14, S - 14], [S - 14, S - 14]]) {
    rivet(g, x, y, 5, '#aeb6c0', '#2a2e34');
    rivet(bg, x, y, 5, '#ffffff', '#404040');
  }
  return { map: tex(c), bump: tex(b, false) };
}

// ---------- 墙体：铆接钢板 ----------
export function wallTextures(hazard = false) {
  const S = 256;
  const c = mk(S), g = c.getContext('2d');
  const b = mk(S), bg = b.getContext('2d');
  const rand = prng(hazard ? 31 : 23);
  const grd = g.createLinearGradient(0, 0, 0, S);
  grd.addColorStop(0, '#6a707a');
  grd.addColorStop(1, '#3c4048');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  bg.fillStyle = '#707070';
  bg.fillRect(0, 0, S, S);
  // 拉丝
  for (let i = 0; i < 220; i++) {
    const x = rand() * S;
    g.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + (rand() - 0.5) * 6, S);
    g.stroke();
  }
  // 横向加强筋
  for (const y of [70, 186]) {
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, y, S, 10);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(0, y - 2, S, 2);
    bg.fillStyle = '#b8b8b8';
    bg.fillRect(0, y, S, 10);
  }
  if (hazard) {
    g.save();
    g.beginPath();
    g.rect(0, 92, S, 72);
    g.clip();
    g.fillStyle = '#e0a41c';
    g.fillRect(0, 92, S, 72);
    g.fillStyle = '#17181b';
    for (let x = -80; x < S + 80; x += 44) {
      g.beginPath();
      g.moveTo(x, 164);
      g.lineTo(x + 22, 164);
      g.lineTo(x + 94, 92);
      g.lineTo(x + 72, 92);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 90, S, 3);
    g.fillRect(0, 163, S, 3);
  }
  scratches(g, S, S, 50, rand, '#dfe5ec');
  grain(g, S, S, 16, rand);
  g.strokeStyle = '#17191c';
  g.lineWidth = 8;
  g.strokeRect(0, 0, S, S);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 2;
  g.strokeRect(6, 6, S - 12, S - 12);
  bg.strokeStyle = '#181818';
  bg.lineWidth = 10;
  bg.strokeRect(0, 0, S, S);
  for (let i = 0; i < 4; i++) {
    const x = 20 + i * ((S - 40) / 3);
    for (const y of [20, S - 20]) {
      rivet(g, x, y, 6, '#c2cad4', '#23272c');
      rivet(bg, x, y, 6, '#ffffff', '#303030');
    }
  }
  return { map: tex(c), bump: tex(b, false) };
}

// ---------- 箱子：冲压集装箱面板 ----------
export function crateTextures() {
  const S = 256;
  const c = mk(S), g = c.getContext('2d');
  const b = mk(S), bg = b.getContext('2d');
  const rand = prng(47);
  g.fillStyle = '#3d5560';
  g.fillRect(0, 0, S, S);
  bg.fillStyle = '#606060';
  bg.fillRect(0, 0, S, S);
  // 压型槽
  for (let i = 0; i < 6; i++) {
    const x = 30 + i * 34;
    g.fillStyle = 'rgba(0,0,0,0.30)';
    rr(g, x, 34, 18, S - 68, 8);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)';
    rr(g, x + 3, 36, 5, S - 72, 3);
    g.fill();
    bg.fillStyle = '#a0a0a0';
    rr(bg, x, 34, 18, S - 68, 8);
    bg.fill();
  }
  // 边框
  g.strokeStyle = '#23282d';
  g.lineWidth = 26;
  g.strokeRect(13, 13, S - 26, S - 26);
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 2;
  g.strokeRect(27, 27, S - 54, S - 54);
  bg.strokeStyle = '#d0d0d0';
  bg.lineWidth = 26;
  bg.strokeRect(13, 13, S - 26, S - 26);
  // 角撑
  g.fillStyle = '#b98a3c';
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [S, 0, -1, 1], [0, S, 1, -1], [S, S, -1, -1]]) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + sx * 62, y);
    g.lineTo(x, y + sy * 62);
    g.closePath();
    g.fill();
    rivet(g, x + sx * 20, y + sy * 20, 5, '#f0d9a0', '#5b4420');
  }
  // 喷码
  g.save();
  g.translate(S / 2, S / 2);
  g.fillStyle = 'rgba(240,214,150,0.85)';
  g.font = 'bold 44px "Bahnschrift","DIN Alternate","Arial Narrow",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('M-07', 0, 2);
  g.restore();
  scratches(g, S, S, 70, rand, '#e6edf3');
  scratches(g, S, S, 50, rand, '#101214');
  grain(g, S, S, 16, rand);
  return { map: tex(c), bump: tex(b, false) };
}

// ---------- 外围地面：大块暗色钢板 ----------
export function groundTexture() {
  const S = 512;
  const c = mk(S), g = c.getContext('2d');
  const rand = prng(71);
  g.fillStyle = '#22262b';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      const px = x * 256, py = y * 256;
      const grd = g.createLinearGradient(px, py, px + 256, py + 256);
      grd.addColorStop(0, '#2b3037');
      grd.addColorStop(1, '#1d2025');
      g.fillStyle = grd;
      g.fillRect(px + 4, py + 4, 248, 248);
      for (const [ox, oy] of [[18, 18], [238, 18], [18, 238], [238, 238]]) rivet(g, px + ox, py + oy, 5, '#5c636c', '#0f1113');
    }
  }
  scratches(g, S, S, 120, rand, '#59606a');
  grain(g, S, S, 14, rand);
  return tex(c, true, [40, 40]);
}

// ---------- 传送带 ----------
export function beltTexture() {
  const S = 128;
  const c = mk(S), g = c.getContext('2d');
  g.fillStyle = '#17181b';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = '#34373d';
  g.lineWidth = 9;
  for (let y = -S; y < S * 2; y += 32) {
    g.beginPath();
    g.moveTo(0, y + 22);
    g.lineTo(S / 2, y);
    g.lineTo(S, y + 22);
    g.stroke();
  }
  const rand = prng(5);
  grain(g, S, S, 14, rand);
  return tex(c, true, [1, 6]);
}

// ---------- 警示条纹 ----------
export function hazardTexture() {
  const S = 128;
  const c = mk(S), g = c.getContext('2d');
  g.fillStyle = '#e0a41c';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#17181b';
  for (let x = -S; x < S * 2; x += 64) {
    g.beginPath();
    g.moveTo(x, S);
    g.lineTo(x + 32, S);
    g.lineTo(x + 32 + S, 0);
    g.lineTo(x + S, 0);
    g.closePath();
    g.fill();
  }
  const rand = prng(9);
  grain(g, S, S, 20, rand);
  return tex(c, true, [2, 1]);
}

// ---------- 压力表盘 ----------
export function gaugeTexture() {
  const S = 128;
  const c = mk(S), g = c.getContext('2d');
  g.fillStyle = '#efe6cf';
  g.beginPath();
  g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#2a2118';
  g.lineWidth = 3;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const r1 = i % 5 === 0 ? 38 : 44, r2 = 54;
    g.beginPath();
    g.moveTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1);
    g.lineTo(S / 2 + Math.cos(a) * r2, S / 2 + Math.sin(a) * r2);
    g.stroke();
  }
  g.strokeStyle = '#c0392b';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(S / 2, S / 2, 47, Math.PI * 0.75 + Math.PI * 1.1, Math.PI * 0.75 + Math.PI * 1.5);
  g.stroke();
  return tex(c);
}

// ---------- 光柱渐变 ----------
export function beamTexture() {
  const c = mk(8, 128), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 128);
  return tex(c, false);
}

// ---------- 柔光圆点（粒子） ----------
export function softDotTexture() {
  const S = 64;
  const c = mk(S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  return tex(c, false);
}
