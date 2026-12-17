import * as T from "three";
import {
  markerLocalDimensionOrigin,
  markerDimensionOrigins,
  type ArModelRevision,
  type ArPhysicalMarkerPlacement,
} from "@smartsite/shared";
import type { PhysicalMarkerDraft } from "./physical-marker-state";
import { markerCanvas, markerPatternGrid, printedMarkerSide } from "./marker-pattern";
import { markerWorldMatrix } from "./marker-surface";

export interface PhysicalRenderItem {
  readonly key: string;
  readonly draft: PhysicalMarkerDraft;
  readonly preview: boolean;
  readonly invalid: boolean;
}
function renderDraft(p: ArPhysicalMarkerPlacement): PhysicalMarkerDraft {
  return { ...p, positioned: true };
}
export function physicalRenderItems(
  placements: readonly ArPhysicalMarkerPlacement[],
  draft: PhysicalMarkerDraft | null,
  preview: boolean,
  invalid: boolean,
): PhysicalRenderItem[] {
  const items = placements
    .filter((p) => p.id !== draft?.id)
    .map((p) => ({
      key: p.id,
      draft: renderDraft(p),
      preview: false,
      invalid: p.reviewStatus === "needs-review",
    }));
  if (draft?.positioned) items.push({ key: draft.id ?? "draft", draft, preview, invalid });
  return items;
}
interface Visual {
  readonly root: T.Group;
  readonly plane: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  readonly border: T.LineSegments<T.EdgesGeometry, T.LineBasicMaterial>;
  readonly axes: T.AxesHelper;
  readonly attachments: T.Group;
  readonly patternKey: string;
  readonly printRatio: number;
}
function createVisual(draft: PhysicalMarkerDraft): Visual {
  const grid = markerPatternGrid(draft.spatial.pattern);
  const texture = new T.CanvasTexture(markerCanvas(grid));
  texture.colorSpace = T.SRGBColorSpace;
  texture.minFilter = texture.magFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  const material = new T.MeshBasicMaterial({
    map: texture,
    side: T.FrontSide,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  const border = new T.LineSegments(
    new T.EdgesGeometry(plane.geometry),
    new T.LineBasicMaterial({ color: 0xf59e0b, depthTest: false, transparent: true, opacity: 0.9 }),
  );
  const root = new T.Group();
  root.matrixAutoUpdate = false;
  const axes = new T.AxesHelper(1),
    attachments = new T.Group();
  for (const origin of markerDimensionOrigins) {
    const point = markerLocalDimensionOrigin({ widthMeters: 1, heightMeters: 1 }, origin);
    const dot = new T.Mesh(
      new T.SphereGeometry(0.012, 8, 8),
      new T.MeshBasicMaterial({ color: 0x2563eb }),
    );
    dot.position.set(point.x, point.y, point.z);
    dot.userData.origin = origin;
    attachments.add(dot);
  }
  root.add(plane, border, axes, attachments);
  return {
    root,
    plane,
    border,
    axes,
    attachments,
    patternKey: JSON.stringify(draft.spatial.pattern),
    printRatio: printedMarkerSide(1, grid),
  };
}
function disposeVisual(visual: Visual) {
  visual.plane.material.map?.dispose();
  visual.plane.material.dispose();
  visual.plane.geometry.dispose();
  visual.border.geometry.dispose();
  visual.border.material.dispose();
  visual.axes.dispose();
  for (const object of visual.attachments.children) {
    const dot = object as T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>;
    dot.geometry.dispose();
    dot.material.dispose();
  }
  visual.root.removeFromParent();
}

export function createPhysicalMarkerLayer(
  scene: T.Scene,
  model: T.Group,
  revision: ArModelRevision,
) {
  const visuals = new Map<string, Visual>();
  return {
    selectable: () => [...visuals.values()].map((v) => v.plane),
    update(items: readonly PhysicalRenderItem[], selected: string | null, axesVisible: boolean) {
      for (const [key, visual] of visuals) {
        if (!items.some((item) => item.key === key)) {
          disposeVisual(visual);
          visuals.delete(key);
        }
      }
      for (const item of items) {
        let visual = visuals.get(item.key);
        if (visual && visual.patternKey !== JSON.stringify(item.draft.spatial.pattern)) {
          disposeVisual(visual);
          visuals.delete(item.key);
          visual = undefined;
        }
        try {
          visual ??= createVisual(item.draft);
        } catch {
          continue;
        }
        visuals.set(item.key, visual);
        scene.add(visual.root);
        const side = item.draft.spatial.symbol.widthMeters;
        visual.root.matrix.copy(markerWorldMatrix(model, revision, item.draft.spatial.bimMarker));
        visual.plane.scale.setScalar(side * visual.printRatio);
        visual.plane.userData.markerSelectionKey = item.key;
        visual.plane.material.transparent = item.preview;
        visual.plane.material.opacity = item.preview ? 0.8 : 1;
        visual.border.scale.setScalar(side * visual.printRatio * 1.01);
        visual.border.material.color.set(item.invalid ? 0xdc2626 : 0xf59e0b);
        visual.border.visible = item.invalid || item.key === selected;
        visual.axes.scale.setScalar(side * 0.75);
        visual.axes.visible = axesVisible && item.key === selected;
        visual.attachments.scale.setScalar(side);
        visual.attachments.visible = visual.axes.visible;
        visual.root.updateMatrixWorld(true);
      }
    },
    dispose() {
      for (const visual of visuals.values()) disposeVisual(visual);
      visuals.clear();
    },
  };
}
