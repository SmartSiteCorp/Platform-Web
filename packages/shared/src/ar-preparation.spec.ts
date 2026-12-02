import { expect, it } from "vitest";
import { validateArPoints, type ArReferencePoint } from "./ar-preparation.js";

function point(label: "A" | "B" | "C", x: number, z: number): ArReferencePoint {
  return { label, position: { x, y: 0, z }, description: "", expressId: 1, vertexIndex: 0 };
}
it("valide un triangle en mètres", () => {
  expect(validateArPoints([point("A", 0, 0), point("B", 2, 0), point("C", 0, 2)])).toBeNull();
});
it("refuse les doublons, les repères à moins de 5 cm, les alignements et les coordonnées non finies", () => {
  for (const c of [point("C", 0, 0), point("C", 0, 0.01), point("C", 4, 0), point("C", NaN, 1)]) {
    expect(validateArPoints([point("A", 0, 0), point("B", 2, 0), c])).not.toBeNull();
  }
});
