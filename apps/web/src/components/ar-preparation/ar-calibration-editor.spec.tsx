import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { initialWorkspace } from "./ar-workspace-state";
import { ArCalibrationEditor } from "./ar-calibration-editor";

afterEach(cleanup);

function controller(ready: boolean) {
  return {
    state: {
      ...initialWorkspace,
      points: ready
        ? (["A", "B", "C"] as const).map((label, index) => ({
            label,
            description: "",
            expressId: 1,
            vertexIndex: index,
            position: { x: index === 1 ? 2 : 0, y: 0, z: index === 2 ? 2 : 0 },
          }))
        : [],
    },
    edit: vi.fn(),
  };
}

it("attend les trois points avant de permettre le choix", () => {
  render(<ArCalibrationEditor workspace={controller(false)} />);
  expect(screen.getByLabelText("AprilTags — avec ou sans LiDAR")).toBeDisabled();
});

it("change la méthode sans remplacer les points et convertit la taille en mètres", () => {
  const workspace = controller(true);
  render(<ArCalibrationEditor workspace={workspace} />);
  expect(screen.getByLabelText("Choisir sur le téléphone")).toBeChecked();
  fireEvent.click(screen.getByLabelText("AprilTags — avec ou sans LiDAR"));
  expect(workspace.edit).toHaveBeenLastCalledWith({
    calibration: { ...workspace.state.calibration, mode: "apriltag" },
  });
  fireEvent.change(screen.getByLabelText("Côté imprimé du marqueur (cm)"), {
    target: { value: "15" },
  });
  expect(workspace.edit).toHaveBeenLastCalledWith({
    calibration: {
      ...workspace.state.calibration,
      aprilTags: { ...workspace.state.calibration.aprilTags, sizeMeters: 0.15 },
    },
  });
});
