/** All poses are rigid: metres, unit quaternion XYZW, column vectors, scale 1. */
export interface ArVector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ArQuaternion extends ArVector3 {
  readonly w: number;
}

/** T_parent_child maps a point from child coordinates into parent coordinates. */
export interface ArRigidPose {
  readonly position: ArVector3;
  readonly rotation: ArQuaternion;
}

export const AR_SPATIAL_TOLERANCE = 1e-6;

export function identityArPose(): ArRigidPose {
  return { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 } };
}

export function assertArVector(value: ArVector3): void {
  if (![value.x, value.y, value.z].every(Number.isFinite))
    throw new Error("Les coordonnées doivent être finies.");
}

export function assertArQuaternion(q: ArQuaternion): void {
  if (
    ![q.x, q.y, q.z, q.w].every(Number.isFinite) ||
    Math.abs(Math.hypot(q.x, q.y, q.z, q.w) - 1) > AR_SPATIAL_TOLERANCE
  )
    throw new Error("Un quaternion unitaire XYZW est requis.");
}

export function assertArPose(pose: ArRigidPose): void {
  assertArVector(pose.position);
  assertArQuaternion(pose.rotation);
}

/** Explicit normalization for rotation construction; persisted poses must already be unit. */
export function normalizeArQuaternion(q: ArQuaternion): ArQuaternion {
  const length = Math.hypot(q.x, q.y, q.z, q.w);
  if (!Number.isFinite(length) || length < Number.EPSILON)
    throw new Error("Quaternion nul ou non fini.");
  const sign = q.w < 0 ? -1 : 1;
  return {
    x: (sign * q.x) / length,
    y: (sign * q.y) / length,
    z: (sign * q.z) / length,
    w: (sign * q.w) / length,
  };
}

function multiplyRotation(a: ArQuaternion, b: ArQuaternion): ArQuaternion {
  return normalizeArQuaternion({
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  });
}

export function rotateArVector(q: ArQuaternion, p: ArVector3): ArVector3 {
  assertArQuaternion(q);
  assertArVector(p);
  q = normalizeArQuaternion(q);
  const tx = 2 * (q.y * p.z - q.z * p.y);
  const ty = 2 * (q.z * p.x - q.x * p.z);
  const tz = 2 * (q.x * p.y - q.y * p.x);
  return {
    x: p.x + q.w * tx + q.y * tz - q.z * ty,
    y: p.y + q.w * ty + q.z * tx - q.x * tz,
    z: p.z + q.w * tz + q.x * ty - q.y * tx,
  };
}

export function transformArPoint(pose: ArRigidPose, point: ArVector3): ArVector3 {
  assertArPose(pose);
  const p = rotateArVector(pose.rotation, point);
  const result = { x: p.x + pose.position.x, y: p.y + pose.position.y, z: p.z + pose.position.z };
  assertArVector(result);
  return result;
}

/** Composition T_A_C = T_A_B * T_B_C (right operand applied first). */
export function composeArPoses(a: ArRigidPose, b: ArRigidPose): ArRigidPose {
  assertArPose(a);
  assertArPose(b);
  return {
    position: transformArPoint(a, b.position),
    rotation: multiplyRotation(a.rotation, b.rotation),
  };
}

export function inverseArPose(pose: ArRigidPose): ArRigidPose {
  assertArPose(pose);
  const { x, y, z, w } = pose.rotation;
  const rotation = { x: -x, y: -y, z: -z, w };
  return {
    rotation,
    position: rotateArVector(rotation, {
      x: -pose.position.x,
      y: -pose.position.y,
      z: -pose.position.z,
    }),
  };
}

/** C is the import's T_Viewer_BIM, never the camera transform. */
export function bimPoseToViewer(pose: ArRigidPose, bimToViewer: ArRigidPose): ArRigidPose {
  return composeArPoses(bimToViewer, pose);
}

export function viewerPoseToBim(pose: ArRigidPose, bimToViewer: ArRigidPose): ArRigidPose {
  return composeArPoses(inverseArPose(bimToViewer), pose);
}

/** Pure contract helper; no detector, AR acquisition or Unity runtime integration. */
export function alignArBimFromMarker(arMarker: ArRigidPose, bimMarker: ArRigidPose): ArRigidPose {
  return composeArPoses(arMarker, inverseArPose(bimMarker));
}

/** H*T*H, H=diag(1,1,-1,1): changes BOTH parent and child bases. */
export function reflectArPoseZ(pose: ArRigidPose): ArRigidPose {
  assertArPose(pose);
  const { position: p, rotation: q } = pose;
  return { position: { x: p.x, y: p.y, z: -p.z }, rotation: { x: -q.x, y: -q.y, z: q.z, w: q.w } };
}

/** Resolved IFC world coordinates only: Z-up right -> Y-up right, (x,z,-y).
 * Local placements/georeferencing must be resolved upstream; no web-ifc matrix is applied here.
 */
export function ifcWorldPointToBim(point: ArVector3, metersPerSourceUnit: number): ArVector3 {
  assertSourceUnit(metersPerSourceUnit);
  assertArVector(point);
  const result = {
    x: point.x * metersPerSourceUnit,
    y: point.z * metersPerSourceUnit,
    z: -point.y * metersPerSourceUnit,
  };
  assertArVector(result);
  return result;
}

export function bimPointToIfcWorld(point: ArVector3, metersPerSourceUnit: number): ArVector3 {
  assertSourceUnit(metersPerSourceUnit);
  assertArVector(point);
  const result = {
    x: point.x / metersPerSourceUnit,
    y: -point.z / metersPerSourceUnit,
    z: point.y / metersPerSourceUnit,
  };
  assertArVector(result);
  return result;
}

function assertSourceUnit(unit: number): void {
  if (!Number.isFinite(unit) || unit <= 0) throw new Error("Unité IFC positive et finie requise.");
}
