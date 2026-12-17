import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MarkerDimensionOverlay } from "./marker-dimension-overlay";
import { markerFixture } from "./marker-test-fixtures";
import { placementDraft } from "./physical-marker-state";
import type { MarkerInstallationDimension } from "@smartsite/shared";

it("keeps preview labels visible without intercepting the placement pointer", () => {
  const { model, revision, placement } = markerFixture();
  render(
    <MarkerDimensionOverlay
      model={model}
      revision={revision}
      camera={() => undefined}
      draft={placementDraft(placement)}
      enabled={false}
      unit="cm"
      dimensions={[
        {
          origin: "left",
          kind: "edge",
          expressId: 20,
          reference: { x: -1, y: 0, z: 0 },
          axis: { x: 1, y: 0, z: 0 },
        },
      ]}
      onEdit={vi.fn()}
      onLock={vi.fn()}
    />,
  );
  const button = screen.getByRole("button", { name: /Bord gauche/ });
  expect(button).toBeDisabled();
  expect(button.parentElement).toHaveClass("pointer-events-none");
});

it("edits a displayed dimension in the chosen unit and locks its IFC reference", () => {
  const { model, revision, placement } = markerFixture();
  const dimension: MarkerInstallationDimension = {
    origin: "left",
    kind: "edge",
    expressId: 20,
    reference: { x: -1, y: 0, z: 0 },
    axis: { x: 1, y: 0, z: 0 },
  };
  const onEdit = vi.fn();
  const onLock = vi.fn();
  render(
    <MarkerDimensionOverlay
      model={model}
      revision={revision}
      camera={() => undefined}
      draft={placementDraft(placement)}
      dimensions={[dimension]}
      enabled
      unit="cm"
      onEdit={onEdit}
      onLock={onLock}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /Bord gauche · .* cm/ }));
  const input = screen.getByRole("textbox", { name: "Bord gauche" });
  fireEvent.change(input, { target: { value: "72,5" } });
  const form = input.closest("form");
  if (!form) throw new Error("Missing dimension form");
  fireEvent.submit(form);
  expect(onEdit).toHaveBeenCalledWith(dimension, 0.725);
  fireEvent.click(screen.getByRole("button", { name: "Verrouiller la cote Bord gauche" }));
  expect(onLock).toHaveBeenCalledWith(dimension);
});
