"use client";

import { ArrowLeft, Handshake, Loader2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState, type ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { RegisterResponseDto } from "@/generated/api";
import { isOrganizationAdmin } from "@/lib/auth-session";
import {
  isPartnerRequestKind,
  listPartnerRequests,
  loadPartnerRequestSites,
  type PartnerRequestKind,
} from "@/lib/partner-request-list";
import { canViewPartnerRequests } from "@/lib/partner-request-permissions";
import { useRequiredAuthSession } from "@/lib/use-auth-session";

import { PartnerRequestsFilters } from "./partner-requests-filters";
import { PartnerRequestsResults } from "./partner-requests-results";
import {
  usePartnerRequests,
  usePartnerRequestSites,
  type PartnerRequestSitesLoader,
  type PartnerRequestsLoader,
} from "./use-partner-requests";

interface PartnerRequestsPageProps {
  readonly partnerRequestsLoader?: PartnerRequestsLoader;
  readonly sitesLoader?: PartnerRequestSitesLoader;
}

interface PartnerRequestsContentProps {
  readonly partnerRequestsLoader: PartnerRequestsLoader;
  readonly session: RegisterResponseDto;
  readonly sitesLoader: PartnerRequestSitesLoader;
}

export function PartnerRequestsPage({
  partnerRequestsLoader = listPartnerRequests,
  sitesLoader = loadPartnerRequestSites,
}: PartnerRequestsPageProps) {
  const { isCheckingSession, session } = useRequiredAuthSession();

  if (isCheckingSession || !session) {
    return (
      <PartnerRequestsLayout showPartnerRequestsLink={false} showSettingsLink={false}>
        <PartnerRequestsLoadingCard message="Vérification de la session..." />
      </PartnerRequestsLayout>
    );
  }

  const canView = canViewPartnerRequests(session);

  return (
    <PartnerRequestsLayout
      showPartnerRequestsLink={canView}
      showSettingsLink={isOrganizationAdmin(session)}
    >
      {canView ? (
        <Suspense fallback={<PartnerRequestsLoadingCard message="Chargement des filtres..." />}>
          <PartnerRequestsContent
            partnerRequestsLoader={partnerRequestsLoader}
            session={session}
            sitesLoader={sitesLoader}
          />
        </Suspense>
      ) : (
        <PartnerRequestsForbiddenCard />
      )}
    </PartnerRequestsLayout>
  );
}

function PartnerRequestsContent({
  partnerRequestsLoader,
  session,
  sitesLoader,
}: PartnerRequestsContentProps) {
  const searchParams = useSearchParams();
  const [page, setPage] = useState(1);
  const [partnerType, setPartnerType] = useState<PartnerRequestKind | null>(() => {
    const value = searchParams.get("partnerType");
    return isPartnerRequestKind(value) ? value : null;
  });
  const [siteId, setSiteId] = useState<string | null>(() => searchParams.get("siteId"));
  const sites = usePartnerRequestSites(session.accessToken, sitesLoader);
  const { loadState, reload } = usePartnerRequests(
    session.accessToken,
    { page, partnerType, siteId },
    partnerRequestsLoader,
  );
  const handleRetry = useCallback(() => {
    void reload();
  }, [reload]);

  return (
    <div className="space-y-6">
      <PartnerRequestsFilters
        onPartnerTypeChange={(value) => {
          setPartnerType(value);
          setPage(1);
        }}
        onReset={() => {
          setPartnerType(null);
          setSiteId(null);
          setPage(1);
        }}
        onSiteChange={(value) => {
          setSiteId(value);
          setPage(1);
        }}
        partnerType={partnerType}
        siteId={siteId}
        sites={sites}
      />
      <PartnerRequestsResults
        hasActiveFilter={partnerType !== null || siteId !== null}
        loadState={loadState}
        onPageChange={setPage}
        onRetry={handleRetry}
      />
    </div>
  );
}

function PartnerRequestsLayout({
  children,
  showPartnerRequestsLink,
  showSettingsLink,
}: {
  readonly children: ReactNode;
  readonly showPartnerRequestsLink: boolean;
  readonly showSettingsLink: boolean;
}) {
  return (
    <main className="min-h-screen bg-background">
      <AppHeader
        activeItem="partner-requests"
        showPartnerRequestsLink={showPartnerRequestsLink}
        showSettingsLink={showSettingsLink}
      />
      <section className="container py-8">
        <div className="mb-8">
          <Badge tone="muted">Partenaires</Badge>
          <h1 className="mt-3 flex items-center gap-3 text-3xl font-bold tracking-normal">
            <Handshake aria-hidden="true" className="h-8 w-8 text-primary" />
            Demandes de partenaires
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Suivez les demandes d&apos;architectes et de dronistes effectuées pour vos chantiers.
          </p>
        </div>
        {children}
      </section>
    </main>
  );
}

function PartnerRequestsLoadingCard({ message }: { readonly message: string }) {
  return (
    <Card>
      <CardContent className="flex min-h-48 items-center justify-center gap-3 p-8 text-muted-foreground">
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
        <span>{message}</span>
      </CardContent>
    </Card>
  );
}

function PartnerRequestsForbiddenCard() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <ShieldAlert aria-hidden="true" className="mt-0.5 h-5 w-5 text-destructive" />
          <div>
            <h2 className="text-lg font-semibold">Accès non autorisé</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Seuls les chefs de chantier et les administrateurs peuvent consulter les demandes de
              partenaires.
            </p>
          </div>
        </div>
        <Link
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-semibold hover:bg-muted"
          href="/dashboard"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Retour au dashboard
        </Link>
      </CardContent>
    </Card>
  );
}
