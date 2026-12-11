import { vi } from "vitest";
import type {
  ArPhysicalMarkerPlacement,
  CreatePhysicalMarkerPlacement,
  UpdatePhysicalMarkerPlacement,
} from "@smartsite/shared";
import type { createPhysicalMarkersClient } from "@/lib/ar-physical-markers";
import { markerFixture } from "./marker-test-fixtures";

export function clientFixture() {
  const f = markerFixture();
  let rows: ArPhysicalMarkerPlacement[] = [];
  const clone = (row: ArPhysicalMarkerPlacement) =>
    JSON.parse(JSON.stringify(row)) as ArPhysicalMarkerPlacement;
  const persist = (body: CreatePhysicalMarkerPlacement, version: number) => {
    const row = clone({
      ...f.placement,
      name: body.name,
      spatial: body.spatial,
      installationStatus: body.installationStatus,
      version,
    });
    rows = [row];
    return Promise.resolve(row);
  };
  const client = {
    prepare: vi.fn(() => Promise.resolve(f.revision)),
    revision: vi.fn(() => Promise.resolve(f.revision)),
    list: vi.fn(() => Promise.resolve(rows.map(clone))),
    get: vi.fn(() => Promise.resolve(f.placement)),
    create: vi.fn((body: CreatePhysicalMarkerPlacement) => persist(body, 1)),
    update: vi.fn((_id: string, body: UpdatePhysicalMarkerPlacement) =>
      persist(body, body.expectedVersion + 1),
    ),
    delete: vi.fn(() => {
      rows = [];
      return Promise.resolve();
    }),
  } satisfies ReturnType<typeof createPhysicalMarkersClient>;
  return { ...f, client };
}
