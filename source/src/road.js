// 公路中心线（x = f(z)，y = g(z)，车向 -Z 行驶）与地形剖面
import { fbm, smoothstep } from './util.js';

export const SEA_LEVEL = -16;
export const ROAD_HALF = 8.6; // 沥青半宽
export const LANE_IN = 1.9; // 内侧车道中心（右侧为正）
export const LANE_OUT = 5.7; // 外侧车道中心
export const SHOULDER_D = 10.4; // 路肩停车位
export const GUARD_D = -9.75; // 左侧（临海）护栏

export function roadX(z) {
  return 80 * Math.sin(z * 0.003) + 30 * Math.sin(z * 0.0085 + 1.3);
}
// 朝 -Z 行驶时道路中心线的横向斜率（每前进 1 米，中心线偏向 +X 多少）。
// 注意 roadX(z) 是 z 的函数，d roadX/dz 的符号正好相反；整套几何
// （roadPoint / toRoad / _place / 路面网格 / 车头朝向 / 交通车）都按"行驶方向"的斜率来用，
// 所以这里必须取负号，否则车头会与车道线成 2 倍航向角的夹角。
export function roadDX(z) {
  return -(0.24 * Math.cos(z * 0.003) + 0.255 * Math.cos(z * 0.0085 + 1.3));
}
// roadDX 对 z 的导数（曲率用）
export function roadDDX(z) {
  return 0.00072 * Math.sin(z * 0.003) + 0.0021675 * Math.sin(z * 0.0085 + 1.3);
}
export function roadY(z) {
  return 5 * Math.sin(z * 0.0021 + 0.5) + 2.5 * Math.sin(z * 0.0063 + 2.1);
}
export function roadDY(z) {
  return 0.0105 * Math.cos(z * 0.0021 + 0.5) + 0.01575 * Math.cos(z * 0.0063 + 2.1);
}
// 朝 -Z 行驶时的航向角（正值 = 偏向 +X，即向右）
export function roadHeading(z) {
  return Math.atan(roadDX(z));
}
// 曲率（正值 = 行驶方向上向左转）
export function roadCurv(z) {
  const d = roadDX(z);
  return roadDDX(z) / Math.pow(1 + d * d, 1.5);
}
// 弧长比例：ds = dz * arcScale
export function arcScale(z) {
  return Math.sqrt(1 + roadDX(z) * roadDX(z));
}
// 上坡为正
export function roadPitch(z) {
  return Math.atan(-roadDY(z));
}

// 道路坐标 (z, d) → 世界坐标
export function roadPoint(z, d, out) {
  const dx = roadDX(z);
  const inv = 1 / Math.sqrt(1 + dx * dx);
  out.x = roadX(z) + d * inv;
  out.y = roadY(z);
  out.z = z + d * dx * inv;
  return out;
}

// 世界坐标 → 道路坐标（近似求逆）
export function toRoad(x, z, out) {
  let zz = z;
  for (let i = 0; i < 2; i++) {
    const dx = roadDX(zz);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const d = (x - roadX(zz)) * inv;
    zz = z - d * dx * inv;
  }
  const dx = roadDX(zz);
  out.z = zz;
  out.d = (x - roadX(zz)) / Math.sqrt(1 + dx * dx);
  out.h = Math.atan(dx);
  return out;
}

// 地形剖面：d 为相对公路中心的横向偏移（右正左负），返回绝对高度
export function profile(d, wx, wz, ry) {
  if (d >= 0) {
    if (d <= ROAD_HALF) return ry;
    const t = d - ROAD_HALF;
    if (t <= 4.4) return ry - 0.015 * t; // 路肩
    const u = t - 4.4;
    const n1 = fbm(wx * 0.0065, wz * 0.0065, 4);
    const n2 = fbm(wx * 0.022 + 31.7, wz * 0.022 - 12.3, 3);
    const rg = 1 - Math.abs(fbm(wx * 0.0032 - 5.1, wz * 0.0032 + 8.8, 4));
    return (
      ry - 0.066 +
      smoothstep(0, 50, u) * 3.0 +
      smoothstep(10, 140, u) * (10 + n1 * 22) +
      smoothstep(60, 250, u) * rg * rg * 95 +
      smoothstep(1, 14, u) * n2 * 1.4
    );
  }
  const a = -d;
  if (a <= ROAD_HALF) return ry;
  const t = a - ROAD_HALF;
  if (t <= 1.3) return ry - 0.01 * t;
  const n = fbm(wx * 0.012, wz * 0.012, 3);
  const tt = t + n * 5.0 * smoothstep(1.3, 9, t); // 崖线蜿蜒
  const cliffTop = ry - 0.013;
  const cliffBase = SEA_LEVEL + 3.5 + n * 1.0;
  if (tt <= 17) {
    const k = smoothstep(1.3, 17, tt);
    return cliffTop + (cliffBase - cliffTop) * Math.pow(k, 0.75);
  }
  const b = tt - 17;
  let y = cliffBase - Math.min(b, 30) * 0.19 - smoothstep(0, 30, b) * 2.0;
  if (b > 30) y -= (b - 30) * 0.03;
  return y + fbm(wx * 0.05, wz * 0.05, 2) * 0.4 * smoothstep(0, 6, b);
}

const _tr = { z: 0, d: 0, h: 0 };
export function terrainHeight(x, z) {
  toRoad(x, z, _tr);
  return profile(_tr.d, x, z, roadY(_tr.z));
}
// 可站立的最低面（海面或地面）
export function groundHeight(x, z) {
  return Math.max(terrainHeight(x, z), SEA_LEVEL);
}
