import { expect, it } from "vitest";
import {
  defaultArCalibration,
  validateArCalibration,
  validateArPoints,
  type ArReferencePoint,
} from "./ar-preparation.js";

function point(label: "A" | "B" | "C", x: number, z: number): ArReferencePoint {
  return { label, position: { x, y: 0, z }, description: "", expressId: 1, vertexIndex: 0 };
}
it("valide un triangle en mètres", () => {
  expect(validateArPoints([point("A", 0, 0), point("B", 2, 0), point("C", 0, 2)])).toBeNull();
});
it("prépare les deux méthodes sans imposer de choix avant la visite", () => {
  const calibration = defaultArCalibration();
  expect(calibration.mode).toBe("on-device");
  expect(validateArCalibration(calibration)).toBeNull();
  for (const mode of ["apriltag", "lidar-assisted"] as const)
    expect(validateArCalibration({ ...calibration, mode })).toBeNull();
  const independent = defaultArCalibration();
  calibration.aprilTags.ids.A = 10;
  expect(independent.aprilTags.ids.A).toBe(0);
});
it("refuse les identifiants dupliqués, hors famille et les tailles invalides", () => {
  const calibration = defaultArCalibration();
  for (const sizeMeters of [0, NaN, Infinity, 2.01])
    expect(
      validateArCalibration({
        ...calibration,
        aprilTags: { ...calibration.aprilTags, sizeMeters },
      }),
    ).not.toBeNull();
  for (const A of [1, -1, 587, 0.5])
    expect(
      validateArCalibration({
        ...calibration,
        aprilTags: { ...calibration.aprilTags, ids: { A, B: 1, C: 2 } },
      }),
    ).not.toBeNull();
});
it("refuse les doublons, les repères à moins de 5 cm, les alignements et les coordonnées non finies", () => {
  for (const c of [point("C", 0, 0), point("C", 0, 0.01), point("C", 4, 0), point("C", NaN, 1)]) {
    expect(validateArPoints([point("A", 0, 0), point("B", 2, 0), c])).not.toBeNull();
  }
});
