"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Glasses, Loader2, MousePointer2 } from "lucide-react";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRequiredAuthSession } from "@/lib/use-auth-session";
import { createArPreparationClient } from "@/lib/ar-preparation";
import { ArModelLibrary } from "./ar-model-library";
import { ArReferenceEditor } from "./ar-reference-editor";
import { confirmDiscard } from "./ar-workspace-state";
import { useArWorkspace, type ArWorkspaceController } from "./use-ar-workspace";

const IfcViewer = dynamic(() => import("./ifc-viewer"), {
  ssr: false,
  loading: () => <p className="p-8 text-sm text-muted-foreground">Chargement du visualiseur…</p>,
});
const PhysicalMarkersWorkspace = dynamic(() => import("./physical-markers-workspace"), {
  ssr: false,
  loading: () => <p className="p-8 xl:col-span-2">Chargement des marqueurs physiques…</p>,
});

export function ArPreparationPage({ siteId }: { readonly siteId: string }) {
  const { session, isCheckingSession } = useRequiredAuthSession();
  return (
    <main className="min-h-screen bg-background">
      <AppHeader activeItem="dashboard" />
      {isCheckingSession ? (
        <p className="container py-8" role="status">
          Vérification de la session…
        </p>
      ) : null}
      {session ? (
        <ArPreparationWorkspace
          accessToken={session.accessToken}
          key={`${siteId}:${session.user.id}:${session.organization.id}`}
          siteId={siteId}
        />
      ) : null}
    </main>
  );
}

function ArPreparationWorkspace({
  siteId,
  accessToken,
}: {
  readonly siteId: string;
  readonly accessToken: string;
}) {
  const client = useMemo(
    () => createArPreparationClient(accessToken, siteId),
    [accessToken, siteId],
  );
  const workspace = useArWorkspace(client);
  const [mode, setMode] = useState<"references" | "physical">("references");
  const [physicalDirty, setPhysicalDirty] = useState(false);
  const libraryWorkspace: ArWorkspaceController = {
    ...workspace,
    open(model) {
      if (confirmDiscard(physicalDirty)) workspace.open(model);
    },
    upload(file) {
      if (confirmDiscard(physicalDirty)) workspace.upload(file);
    },
  };
  const switchMode = (next: "references" | "physical") => {
    if (mode === "physical" && !confirmDiscard(physicalDirty)) return;
    setMode(next);
  };
  return (
    <>
      <PreparationModes mode={mode} onMode={switchMode} />
      {mode === "physical" && workspace.state.error ? (
        <p role="alert" className="p-3 text-destructive">
          {workspace.state.error}
        </p>
      ) : null}
      <section
        aria-busy={workspace.state.busy}
        className="grid min-h-[calc(100dvh-8rem)] grid-cols-1 xl:h-[calc(100dvh-8rem)] xl:min-h-[560px] xl:grid-cols-[260px_minmax(0,1fr)_320px]"
      >
        <div className="bg-card xl:h-full xl:min-h-0 xl:overflow-y-auto xl:border-r xl:border-border">
          <ArModelLibrary workspace={libraryWorkspace} />
        </div>
        {mode === "physical" ? (
          workspace.state.model && workspace.state.group ? (
            <PhysicalMarkersWorkspace
              key={workspace.state.model.id}
              siteId={siteId}
              token={accessToken}
              model={workspace.state.model}
              group={workspace.state.group}
              metadata={workspace.state.ifcMetadata}
              hash={workspace.state.ifcHash}
              loadingModel={workspace.state.busy}
              onDirty={setPhysicalDirty}
            />
          ) : (
            <p className="p-8 xl:col-span-2">
              Importez ou ouvrez une maquette, puis choisissez Nouveau QR Code ou Nouvel AprilTag.
            </p>
          )
        ) : (
          <>
            <ViewerPanel siteId={siteId} workspace={workspace} />
            <div className="bg-card xl:h-full xl:min-h-0 xl:overflow-y-auto xl:border-l xl:border-border">
              <ArReferenceEditor workspace={workspace} />
            </div>
          </>
        )}
      </section>
    </>
  );
}

function ViewerPanel({
  siteId,
  workspace,
}: {
  readonly siteId: string;
  readonly workspace: ArWorkspaceController;
}) {
  const { state } = workspace;
  return (
    <div className="relative h-[70vh] min-h-[420px] min-w-0 overflow-hidden bg-muted xl:h-full xl:min-h-0">
      {state.group ? (
        <IfcViewer
          group={state.group}
          onPoint={(point) => {
            workspace.addPoint(point);
          }}
          points={state.points}
          selecting={state.selecting && !state.busy}
        />
      ) : (
        <ViewerEmptyState />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-card/95 p-2 shadow-lg backdrop-blur">
          <Link
            className="inline-flex min-h-9 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            href={`/sites/${encodeURIComponent(siteId)}`}
            onClick={(event) => {
              if (!confirmDiscard(state.dirty)) event.preventDefault();
            }}
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span className="hidden sm:inline">Fiche chantier</span>
          </Link>
          <div aria-hidden="true" className="h-6 border-l border-border" />
          <div className="flex items-center gap-2">
            <Glasses aria-hidden="true" className="hidden h-5 w-5 text-primary sm:block" />
            <h1
              className="max-w-40 truncate text-sm font-semibold"
              title={state.model?.name ?? "Préparation AR"}
            >
              {state.model?.name ?? "Préparation AR"}
            </h1>
          </div>
          {state.dirty ? (
            <Badge tone="warning">Non enregistré</Badge>
          ) : (
            <Badge tone="success">AR</Badge>
          )}
          <Button
            aria-pressed={state.selecting}
            className="h-auto min-h-9 py-2"
            disabled={!state.model || state.busy}
            onClick={() => {
              workspace.patch({ selecting: !state.selecting });
            }}
            variant="secondary"
          >
            <MousePointer2 aria-hidden="true" className="h-4 w-4" />
            {state.selecting ? "Mode repérage" : "Mode navigation"}
          </Button>
        </div>
      </div>
      <div className="absolute left-1/2 top-[4.5rem] z-10 w-[min(90%,32rem)] -translate-x-1/2 rounded-md bg-background/90 px-3 py-1 backdrop-blur">
        <WorkspaceStatus workspace={workspace} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-3">
        <p className="rounded-md bg-background/85 px-3 py-1.5 text-center text-xs text-muted-foreground backdrop-blur">
          Glisser : tourner · Molette : zoomer · Clic droit : déplacer · Cliquer sur un axe du gizmo
          : orienter
        </p>
      </div>
    </div>
  );
}

function WorkspaceStatus({ workspace }: { readonly workspace: ArWorkspaceController }) {
  const { state } = workspace;
  return (
    <div className="space-y-2">
      {state.error ? (
        <p
          className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}
      <p className="flex min-h-6 items-center gap-2 text-sm text-muted-foreground" role="status">
        {state.busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
        {state.message}
      </p>
    </div>
  );
}

function PreparationModes({
  mode,
  onMode,
}: {
  readonly mode: "references" | "physical";
  readonly onMode: (mode: "references" | "physical") => void;
}) {
  return (
    <nav
      aria-label="Méthode de préparation AR"
      className="flex flex-wrap gap-2 border-b bg-card px-4 py-2"
    >
      <Button
        variant={mode === "references" ? "primary" : "secondary"}
        aria-pressed={mode === "references"}
        onClick={() => {
          onMode("references");
        }}
      >
        Repères A/B/C
      </Button>
      <Button
        variant={mode === "physical" ? "primary" : "secondary"}
        aria-pressed={mode === "physical"}
        onClick={() => {
          onMode("physical");
        }}
      >
        Marqueurs physiques
      </Button>
    </nav>
  );
}

function ViewerEmptyState() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-muted/40 p-8 text-center">
      <Glasses aria-hidden="true" className="h-12 w-12 text-primary" />
      <h2 className="text-lg font-semibold">Du modèle au chantier</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Importez un fichier IFC depuis la bibliothèque pour définir vos points de référence A, B et
        C.
      </p>
    </div>
  );
}
