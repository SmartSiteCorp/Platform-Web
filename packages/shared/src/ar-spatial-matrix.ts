import {
  AR_SPATIAL_TOLERANCE,
  assertArPose,
  normalizeArQuaternion,
  type ArQuaternion,
  type ArRigidPose,
} from "./ar-spatial.js";

/** Column-major storage, column vectors. Translation at indices 12, 13, 14. */
export type ArMatrix4 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export function arPoseToMatrix(pose: ArRigidPose): ArMatrix4 {
  assertArPose(pose);
  const { x, y, z, w } = normalizeArQuaternion(pose.rotation);
  const p = pose.position;
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y + z * w),
    2 * (x * z - y * w),
    0,
    2 * (x * y - z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z + x * w),
    0,
    2 * (x * z + y * w),
    2 * (y * z - x * w),
    1 - 2 * (x * x + y * y),
    0,
    p.x,
    p.y,
    p.z,
    1,
  ];
}

/** Reject scale, shear, reflection and projective transforms instead of decomposing silently. */
export function arMatrixToPose(values: readonly number[]): ArRigidPose {
  const m = validatedRigidMatrix(values);
  return { position: { x: m[12], y: m[13], z: m[14] }, rotation: matrixRotation(m) };
}

function validatedRigidMatrix(values: readonly number[]): ArMatrix4 {
  if (values.length !== 16 || !Array.from(values).every(Number.isFinite))
    throw new Error("Une matrice finie de 16 coefficients est requise.");
  const m = values as ArMatrix4;
  const errors = [m[3], m[7], m[11], m[15] - 1];
  for (const i of [0, 4, 8]) {
    const x = m[i] ?? 0,
      y = m[i + 1] ?? 0,
      z = m[i + 2] ?? 0;
    errors.push(x * x + y * y + z * z - 1);
    for (const j of [0, 4, 8].filter((j) => j > i))
      errors.push(x * (m[j] ?? 0) + y * (m[j + 1] ?? 0) + z * (m[j + 2] ?? 0));
  }
  const determinant =
    m[0] * (m[5] * m[10] - m[9] * m[6]) -
    m[4] * (m[1] * m[10] - m[9] * m[2]) +
    m[8] * (m[1] * m[6] - m[5] * m[2]);
  errors.push(determinant - 1);
  if (errors.some((error) => Math.abs(error) > AR_SPATIAL_TOLERANCE))
    throw new Error("Transformation rigide directe à échelle 1 requise.");
  return m;
}

function matrixRotation(m: ArMatrix4): ArQuaternion {
  const trace = m[0] + m[5] + m[10];
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    return normalizeArQuaternion({
      x: (m[6] - m[9]) / s,
      y: (m[8] - m[2]) / s,
      z: (m[1] - m[4]) / s,
      w: s / 4,
    });
  }
  if (m[0] > m[5] && m[0] > m[10]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[5] - m[10]);
    return normalizeArQuaternion({
      x: s / 4,
      y: (m[4] + m[1]) / s,
      z: (m[8] + m[2]) / s,
      w: (m[6] - m[9]) / s,
    });
  }
  if (m[5] > m[10]) {
    const s = 2 * Math.sqrt(1 + m[5] - m[0] - m[10]);
    return normalizeArQuaternion({
      x: (m[4] + m[1]) / s,
      y: s / 4,
      z: (m[9] + m[6]) / s,
      w: (m[8] - m[2]) / s,
    });
  }
  const s = 2 * Math.sqrt(1 + m[10] - m[0] - m[5]);
  return normalizeArQuaternion({
    x: (m[8] + m[2]) / s,
    y: (m[9] + m[6]) / s,
    z: s / 4,
    w: (m[1] - m[4]) / s,
  });
}
