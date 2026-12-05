/** Shared spatial frame. Three.js y-up, right-handed, object forward is local -Z. */

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

/** Yaw that points local -Z along (dirX, dirZ). (0,-1)->0, (1,0)->-PI/2, (0,1)->PI. */
export function yawToFace(dirX, dirZ) {
  return Math.atan2(-dirX, -dirZ);
}

/** Horizontal forward of an Object3D whose rotation.y is `yaw`. */
export function forwardFromYaw(yaw) {
  return { x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) };
}

/** Horizontal heading of any 3D direction, via its xz projection. */
export function yawOfDirection(x, y, z) {
  const h = Math.hypot(x, z) || 1;
  return yawToFace(x / h, z / h);
}

/**
 * Right = forward × world up (0,1,0).
 * forward (0,0,-1) → right (1,0,0). Degenerate (straight up/down) falls back to +X.
 */
export function rightFromForward(fx, fy, fz) {
  const x = -fz;
  const z = fx;
  const len = Math.hypot(x, z);
  if (len < 1e-8) return { x: 1, y: 0, z: 0 };
  return { x: x / len, y: 0, z: z / len };
}

/** Orthonormal basis: local X = right, local Y = up, local Z = back = -forward. */
export function vehicleBasis(fx, fy, fz) {
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  const right = rightFromForward(fx, fy, fz);
  const ux = right.y * fz - right.z * fy;
  const uy = right.z * fx - right.x * fz;
  const uz = right.x * fy - right.y * fx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  return {
    forward: { x: fx, y: fy, z: fz },
    right,
    up: { x: ux / ul, y: uy / ul, z: uz / ul },
    back: { x: -fx, y: -fy, z: -fz },
  };
}
