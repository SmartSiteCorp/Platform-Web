import { useEffect, useRef } from "react";
import * as T from "three";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PhysicalMarkerPanel } from "./physical-marker-panel";
import { usePhysicalMarkers, type PhysicalMarkerController } from "./use-physical-markers";
import { physicalDraftError } from "./physical-marker-validation";
import { createPhysicalMarkerLayer, physicalRenderItems } from "./physical-marker-layer";
import { installMarkerCanvas } from "./marker-test-canvas";
import { clientFixture } from "./marker-test-client";
import { markerPatternGrid, printedMarkerSide } from "./marker-pattern";

afterEach(() => {
  vi.restoreAllMocks();
});
it("updates the scene immediately, rejects invalid sizing and reloads the exact saved properties", async () => {
  installMarkerCanvas();
  const f = clientFixture(),
    dirty = vi.fn();
  const driver: { current: PhysicalMarkerController | null } = { current: null };
  const layer = createPhysicalMarkerLayer(new T.Scene(), f.model, f.revision);
  function Harness() {
    const c = usePhysicalMarkers(f.client, f.revision.metadata, f.revision.fileSha256, dirty);
    driver.current = c;
    const initial = useRef(layer);
    useEffect(() => {
      initial.current.update(
        physicalRenderItems(c.state.placements, c.state.draft, false, false),
        c.state.draft?.id ?? "draft",
        false,
      );
    }, [c.state]);
    return (
      <PhysicalMarkerPanel
        controller={c}
        preview={null}
        error={physicalDraftError(f.model, f.revision, c.state.draft)}
        axes={false}
        onAxes={() => {}}
      />
    );
  }
  const view = render(<Harness />);
  const create = screen.getByRole("button", { name: "Nouveau QR Code" });
  await waitFor(() => {
    expect(create).toBeEnabled();
  });
  fireEvent.click(create);
  expect(screen.getByRole("button", { name: "Enregistrer le marqueur" })).toBeDisabled();
  act(() => {
    driver.current?.place({ support: f.support, pose: f.spatial.bimMarker });
  });
  fireEvent.change(screen.getByLabelText("Nom du marqueur"), {
    target: { value: "Entrée QR test" },
  });
  fireEvent.change(screen.getByLabelText("Côté du motif (m)"), { target: { value: "0" } });
  expect(screen.getByRole("button", { name: "Enregistrer le marqueur" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Côté du motif (m)"), {
    target: { value: "0.3141592653589793" },
  });
  fireEvent.change(screen.getByLabelText("Position X (m)"), {
    target: { value: "0.123456789012345" },
  });
  fireEvent.change(screen.getByLabelText("Rotation sur le support (°)"), {
    target: { value: "27" },
  });
  const draft = driver.current?.state.draft;
  if (!draft) throw new Error("Draft missing");
  expect(layer.selectable()[0]?.getWorldPosition(new T.Vector3()).x).toBeCloseTo(
    0.123456789012345,
    14,
  );
  expect(layer.selectable()[0]?.scale.x).toBeCloseTo(
    printedMarkerSide(draft.spatial.symbol.widthMeters, markerPatternGrid(draft.spatial.pattern)),
    14,
  );
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer le marqueur" }));
  await waitFor(() => {
    expect(f.client.create).toHaveBeenCalledOnce();
    expect(driver.current?.state.dirty).toBe(false);
  });
  const saved = driver.current?.state.draft?.spatial;
  fireEvent.click(screen.getByRole("button", { name: "Recharger les marqueurs" }));
  await waitFor(() => {
    expect(driver.current?.state.draft).toBeNull();
  });
  fireEvent.click(screen.getByRole("button", { name: /Entrée QR test/ }));
  expect(driver.current?.state.draft?.spatial).toEqual(saved);
  expect(screen.getByLabelText("Position X (m)")).toHaveValue(0.123456789012345);
  view.unmount();
  layer.dispose();
});
