import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePhysicalMarkers } from "./use-physical-markers";
import { rotateMarkerOnSupport } from "./marker-surface";
import { physicalDraftError } from "./physical-marker-validation";
import { clientFixture } from "./marker-test-client";
afterEach(() => {
  vi.restoreAllMocks();
});

it("creates, edits, saves and reloads exact marker poses and dimensions", async () => {
  const f = clientFixture(),
    dirty = vi.fn();
  const hook = renderHook(() =>
    usePhysicalMarkers(f.client, f.revision.metadata, f.revision.fileSha256, dirty),
  );
  await waitFor(() => {
    expect(hook.result.current.state.busy).toBe(false);
  });
  act(() => {
    hook.result.current.add("qr");
  });
  const pose = rotateMarkerOnSupport(
    { ...f.spatial.bimMarker, position: { x: 0.123456789012345, y: 0.234567890123456, z: 0 } },
    27,
  );
  act(() => {
    hook.result.current.place({ support: f.support, pose });
  });
  const draft = hook.result.current.state.draft;
  await act(async () => {
    await hook.result.current.save(physicalDraftError(f.model, f.revision, draft));
  });
  expect(hook.result.current.state.draft?.spatial.bimMarker).toEqual(pose);
  act(() => {
    const d = hook.result.current.state.draft;
    if (d)
      hook.result.current.edit({
        spatial: {
          ...d.spatial,
          symbol: { widthMeters: 0.3141592653589793, heightMeters: 0.3141592653589793 },
        },
      });
  });
  await act(async () => {
    await hook.result.current.save(
      physicalDraftError(f.model, f.revision, hook.result.current.state.draft),
    );
  });
  const saved = hook.result.current.state.draft?.spatial;
  expect(f.client.update).toHaveBeenCalledWith(
    "placement",
    expect.objectContaining({ expectedVersion: 1 }),
  );
  hook.unmount();
  const reopened = renderHook(() =>
    usePhysicalMarkers(f.client, f.revision.metadata, f.revision.fileSha256, dirty),
  );
  await waitFor(() => {
    expect(reopened.result.current.state.busy).toBe(false);
  });
  act(() => {
    reopened.result.current.select("placement");
  });
  expect(reopened.result.current.state.draft?.spatial).toEqual(saved);
  expect(reopened.result.current.state.draft?.spatial.bimMarker).toEqual(pose);
  expect(reopened.result.current.state.draft?.spatial.symbol.widthMeters).toBe(0.3141592653589793);
});

it("retains the unsaved draft after a conflict and honors cancellation of a reload", async () => {
  const f = clientFixture(),
    dirty = vi.fn();
  f.client.create.mockRejectedValueOnce(new Error("Conflit de révision"));
  const hook = renderHook(() =>
    usePhysicalMarkers(f.client, f.revision.metadata, f.revision.fileSha256, dirty),
  );
  await waitFor(() => {
    expect(hook.result.current.state.busy).toBe(false);
  });
  act(() => {
    hook.result.current.add("apriltag");
  });
  act(() => {
    hook.result.current.place({ support: f.support, pose: f.spatial.bimMarker });
  });
  await act(async () => {
    await hook.result.current.save(null);
  });
  expect(hook.result.current.state.error).toContain("Conflit");
  expect(hook.result.current.state.dirty).toBe(true);
  const draft = hook.result.current.state.draft;
  vi.spyOn(window, "confirm").mockReturnValue(false);
  await act(async () => {
    await hook.result.current.reload();
  });
  expect(hook.result.current.state.draft).toBe(draft);
});

it("allows retry after the migration is applied and refuses saving an off-support pose", async () => {
  const f = clientFixture(),
    dirty = vi.fn();
  f.client.prepare.mockRejectedValueOnce(new Error("Migration absente"));
  const hook = renderHook(() =>
    usePhysicalMarkers(f.client, f.revision.metadata, f.revision.fileSha256, dirty),
  );
  await waitFor(() => {
    expect(hook.result.current.state.error).toContain("Migration");
  });
  await act(async () => {
    await hook.result.current.reload();
  });
  expect(hook.result.current.state.revision?.id).toBe(f.revision.id);
  act(() => {
    hook.result.current.add("qr");
  });
  act(() => {
    hook.result.current.place({
      support: f.support,
      pose: { ...f.spatial.bimMarker, position: { x: 9, y: 9, z: 0 } },
    });
  });
  await act(async () => {
    await hook.result.current.save(
      physicalDraftError(f.model, f.revision, hook.result.current.state.draft),
    );
  });
  expect(f.client.create).not.toHaveBeenCalled();
  expect(hook.result.current.state.dirty).toBe(true);
});
