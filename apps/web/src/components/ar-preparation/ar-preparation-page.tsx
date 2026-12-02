"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Glasses, Loader2, MousePointer2 } from "lucide-react";
import { useMemo } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  return (
    <section className="container space-y-6 py-8">
      <div className="space-y-3">
        <Link
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          href={`/sites/${encodeURIComponent(siteId)}`}
          onClick={(event) => {
            if (!confirmDiscard(workspace.state.dirty)) event.preventDefault();
          }}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Retour à la fiche chantier
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="success">Chantier</Badge>
          {workspace.state.dirty ? (
            <Badge tone="warning">Modifications non enregistrées</Badge>
          ) : null}
        </div>
        <h1 className="flex items-center gap-3 text-3xl font-bold">
          <Glasses aria-hidden="true" className="h-8 w-8 text-primary" />
          Préparation AR
        </h1>
        <p className="max-w-3xl text-muted-foreground">
          Importez votre maquette IFC, sélectionnez trois repères sur le modèle et sauvegardez la
          configuration de recalage du chantier.
        </p>
      </div>
      <WorkspaceStatus workspace={workspace} />
      <div
        aria-busy={workspace.state.busy}
        className="grid items-start gap-6 xl:grid-cols-[260px_minmax(0,1fr)_320px]"
      >
        <ArModelLibrary workspace={workspace} />
        <ViewerPanel workspace={workspace} />
        <ArReferenceEditor workspace={workspace} />
      </div>
    </section>
  );
}

function ViewerPanel({ workspace }: { readonly workspace: ArWorkspaceController }) {
  const { state } = workspace;
  return (
    <Card className="min-w-0">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="min-w-0 break-all">
            {state.model?.name ?? "Visualiseur BIM"}
          </CardTitle>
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
            {state.selecting ? "Accrochage activé" : "Navigation libre"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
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
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border bg-muted/40 p-8 text-center">
            <Glasses aria-hidden="true" className="h-12 w-12 text-primary" />
            <h2 className="text-lg font-semibold">Du modèle au chantier</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Importez un fichier IFC depuis la bibliothèque pour définir vos points de référence A,
              B et C.
            </p>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Rotation : glisser · Zoom : molette · Déplacement : clic droit · Gizmo en bas à droite :
          cliquer sur un axe pour orienter la vue
        </p>
        <p className="text-xs text-muted-foreground">
          Coordonnées en mètres · Y vertical · Repère droit. La visualisation AR sur appareil n’est
          pas incluse dans cette préparation.
        </p>
      </CardContent>
    </Card>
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
