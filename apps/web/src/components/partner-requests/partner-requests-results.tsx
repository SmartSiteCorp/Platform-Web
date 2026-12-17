"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { PartnerRequestsResponseDto } from "@/generated/api";

import { PartnerRequestItem } from "./partner-request-item";
import type { PartnerRequestsLoadState } from "./use-partner-requests";

interface PartnerRequestsResultsProps {
  readonly hasActiveFilter: boolean;
  readonly loadState: PartnerRequestsLoadState;
  readonly onPageChange: (page: number) => void;
  readonly onRetry: () => void;
}

export function PartnerRequestsResults({
  hasActiveFilter,
  loadState,
  onPageChange,
  onRetry,
}: PartnerRequestsResultsProps) {
  if (loadState.status === "loading") {
    return (
      <Card>
        <CardContent
          aria-live="polite"
          className="flex min-h-48 items-center justify-center gap-3 p-8 text-muted-foreground"
          role="status"
        >
          <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
          <span>Chargement des demandes de partenaires...</span>
        </CardContent>
      </Card>
    );
  }

  if (loadState.status === "error") {
    return <PartnerRequestsErrorCard message={loadState.message} onRetry={onRetry} />;
  }

  const { partnerRequests } = loadState;

  if (partnerRequests.items.length === 0) {
    return <PartnerRequestsEmptyCard hasActiveFilter={hasActiveFilter} />;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {partnerRequests.total} demande{partnerRequests.total > 1 ? "s" : ""} trouvée
        {partnerRequests.total > 1 ? "s" : ""}
      </p>
      <ul aria-label="Demandes de partenaires" className="space-y-3">
        {partnerRequests.items.map((partnerRequest) => (
          <PartnerRequestItem key={partnerRequest.id} partnerRequest={partnerRequest} />
        ))}
      </ul>
      <PartnerRequestsPagination onPageChange={onPageChange} partnerRequests={partnerRequests} />
    </div>
  );
}

function PartnerRequestsErrorCard({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry: () => void;
}) {
  return (
    <Card>
      <CardContent
        className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between"
        role="alert"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 text-destructive" />
          <div>
            <h2 className="text-lg font-semibold">Demandes indisponibles</h2>
            <p className="mt-1 text-sm text-muted-foreground">{message}</p>
          </div>
        </div>
        <Button onClick={onRetry} variant="secondary">
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Réessayer
        </Button>
      </CardContent>
    </Card>
  );
}

function PartnerRequestsEmptyCard({ hasActiveFilter }: { readonly hasActiveFilter: boolean }) {
  return (
    <Card>
      <CardContent className="flex min-h-48 flex-col items-center justify-center gap-3 p-8 text-center">
        <Inbox aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Aucune demande de partenaire</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {hasActiveFilter
            ? "Aucune demande ne correspond aux filtres sélectionnés."
            : "Vous n'avez encore effectué aucune demande d'architecte ou de droniste. Créez-en une depuis la fiche d'un chantier."}
        </p>
      </CardContent>
    </Card>
  );
}

function PartnerRequestsPagination({
  onPageChange,
  partnerRequests,
}: {
  readonly onPageChange: (page: number) => void;
  readonly partnerRequests: PartnerRequestsResponseDto;
}) {
  const { page, pageSize, total } = partnerRequests;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  if (pageCount <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Pagination des demandes"
      className="flex flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <Button
        className="w-full sm:w-auto"
        disabled={page <= 1}
        onClick={() => {
          onPageChange(page - 1);
        }}
        variant="secondary"
      >
        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
        Précédent
      </Button>
      <p className="text-sm text-muted-foreground">
        Page {page} sur {pageCount}
      </p>
      <Button
        className="w-full sm:w-auto"
        disabled={page >= pageCount}
        onClick={() => {
          onPageChange(page + 1);
        }}
        variant="secondary"
      >
        Suivant
        <ChevronRight aria-hidden="true" className="h-4 w-4" />
      </Button>
    </nav>
  );
}
