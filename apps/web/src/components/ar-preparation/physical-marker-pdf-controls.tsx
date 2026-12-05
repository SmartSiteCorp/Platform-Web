"use client";

import { useState } from "react";
import type { Group } from "three";
import { Button } from "@/components/ui/button";
import type { createPhysicalMarkersClient } from "@/lib/ar-physical-markers";
import type { MarkerPdfKind } from "./physical-marker-pdf";
import type { MarkerPaper } from "./physical-marker-pdf-print";

interface Props {
  readonly client: ReturnType<typeof createPhysicalMarkersClient>;
  readonly model: Group;
  readonly name: string;
  readonly revisionId: string;
  readonly selected: string | null;
  readonly count: number;
  readonly busy: boolean;
}

function download(bytes: Uint8Array<ArrayBuffer>, kind: MarkerPdfKind) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `smartsite-${{ print: "motif", sheet: "installation", book: "maquette" }[kind]}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function PhysicalMarkerPdfControls(props: Props) {
  const [paper, setPaper] = useState<MarkerPaper>("A4");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generate = async (kind: MarkerPdfKind) => {
    setBusy(true);
    setError("");
    try {
      const { client, model, name, revisionId, selected } = props;
      const { physicalMarkerPdf } = await import("./physical-marker-pdf");
      const markers =
        kind === "book" ? await client.list() : selected ? [await client.get(selected)] : [];
      const revision = await client.revision();
      if (revision.id !== revisionId)
        throw new Error("Rechargez la révision avant de générer le PDF.");
      download(await physicalMarkerPdf({ kind, paper, markers, revision, model, name }), kind);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Export PDF impossible.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-2 border-t pt-3" aria-label="Export PDF des marqueurs">
      <label className="flex items-center gap-2 text-sm">
        Format papier
        <select
          value={paper}
          onChange={(event) => {
            setPaper(event.target.value === "A3" ? "A3" : "A4");
          }}
          disabled={busy}
        >
          <option>A4</option>
          <option>A3</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={busy || props.busy || !props.selected}
          onClick={() => {
            void generate("print");
          }}
        >
          Motif PDF
        </Button>
        <Button
          variant="secondary"
          disabled={busy || props.busy || !props.selected}
          onClick={() => {
            void generate("sheet");
          }}
        >
          Fiche PDF
        </Button>
        <Button
          variant="secondary"
          disabled={busy || props.busy || !props.count}
          onClick={() => {
            void generate("book");
          }}
        >
          Tous les marqueurs en PDF
        </Button>
      </div>
      {busy && <p role="status">Génération du PDF…</p>}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
