"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/layout/app-header";
import { useRequiredAuthSession } from "@/lib/use-auth-session";
import { createArPreparationClient } from "@/lib/ar-preparation";
import { ArModelLibrary } from "./ar-model-library";
import { confirmDiscard } from "./ar-workspace-state";
import { useArWorkspace, type ArWorkspaceController } from "./use-ar-workspace";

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
  return (
    <>
      <div className="flex items-center gap-4 border-b bg-card px-4 py-2">
        <Link
          className="inline-flex min-h-9 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          href={`/sites/${encodeURIComponent(siteId)}`}
          onClick={(event) => {
            if (!confirmDiscard(physicalDirty)) event.preventDefault();
          }}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Fiche chantier
        </Link>
        <h1 className="text-sm font-semibold">Préparation AR</h1>
      </div>
      {workspace.state.error ? (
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
        {workspace.state.model && workspace.state.group ? (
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
            Importez ou ouvrez une maquette, puis choisissez « Nouveau QR Code ».
          </p>
        )}
      </section>
    </>
  );
}
