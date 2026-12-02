"use client";

import { useEffect, useRef, useState } from "react";
import type { Group } from "three";
import type { ArReferencePoint } from "@smartsite/shared";
import { createViewerScene, updateMarkers } from "./viewer-scene";
import { attachPicking } from "./viewer-picking";

export interface IfcViewerProps {
  readonly group: Group | null;
  readonly points: ArReferencePoint[];
  readonly selecting: boolean;
  readonly onPoint: (point: ArReferencePoint) => void;
}

export default function IfcViewer({ group, points, selecting, onPoint }: IfcViewerProps) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof createViewerScene> | null>(null);
  const current = useRef({ points, selecting, onPoint });
  const [error, setError] = useState("");
  useEffect(() => {
    current.current = { points, selecting, onPoint };
  }, [points, selecting, onPoint]);
  useEffect(() => {
    if (!host.current) return;
    let detach: (() => void) | undefined;
    try {
      setError("");
      const scene = createViewerScene(host.current, group);
      viewer.current = scene;
      updateMarkers(scene.markers, current.current.points);
      detach = attachPicking(scene, group, current);
    } catch {
      viewer.current?.dispose();
      viewer.current = null;
      setError(
        "Le visualiseur 3D ne peut pas démarrer. Vérifiez que WebGL est disponible dans votre navigateur.",
      );
    }
    return () => {
      detach?.();
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, [group]);
  useEffect(() => {
    if (viewer.current) {
      updateMarkers(viewer.current.markers, points);
      if (!selecting || points.length >= 3) viewer.current.hover.visible = false;
    }
  }, [points, selecting]);
  return (
    <div className="relative h-[420px] min-w-0 overflow-hidden rounded-md border border-border bg-muted lg:h-[600px]">
      <div aria-label="Visualiseur BIM 3D" className="h-full w-full touch-none" ref={host} />
      {error ? (
        <p
          className="absolute inset-x-4 top-4 rounded-md bg-card p-4 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
