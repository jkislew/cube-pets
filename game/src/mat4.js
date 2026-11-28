// Column-major 4x4 matrices, the layout WebGL uniforms expect. Only the four operations the game
// needs: a perspective projection, a first-person view from yaw and pitch, a translate-and-scale
// model matrix, and a multiply.

/** A fresh identity matrix. */
export function identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

/** Perspective projection; fovy in radians, aspect width / height. */
export function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/**
 * First-person view matrix for an eye at `position` looking with `yaw` (0 faces -Z, increasing turns
 * left) and `pitch` (positive looks up).
 */
export function view(out, position, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // Basis: forward, right and up of the camera in world space.
  const fx = -sy * cp;
  const fy = sp;
  const fz = -cy * cp;
  const rx = cy;
  const ry = 0;
  const rz = -sy;
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;
  const px = position[0];
  const py = position[1];
  const pz = position[2];
  out[0] = rx;
  out[1] = ux;
  out[2] = -fx;
  out[3] = 0;
  out[4] = ry;
  out[5] = uy;
  out[6] = -fy;
  out[7] = 0;
  out[8] = rz;
  out[9] = uz;
  out[10] = -fz;
  out[11] = 0;
  out[12] = -(rx * px + ry * py + rz * pz);
  out[13] = -(ux * px + uy * py + uz * pz);
  out[14] = fx * px + fy * py + fz * pz;
  out[15] = 1;
  return out;
}

/** A model matrix that scales a unit cube and places its base at (x, y, z). */
export function model(out, x, y, z, sx, sy, sz) {
  out.fill(0);
  out[0] = sx;
  out[5] = sy;
  out[10] = sz;
  out[12] = x;
  out[13] = y;
  out[14] = z;
  out[15] = 1;
  return out;
}

/** out = a * b (apply b first, then a). */
export function multiply(out, a, b) {
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}
