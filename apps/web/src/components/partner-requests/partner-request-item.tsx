"use client";

import { Building2, CalendarDays, ChevronDown, ChevronUp, Pencil, Plane } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PartnerRequestResponseDto } from "@/generated/api";

import {
  formatPartnerRequestDate,
  formatPartnerRequestDateTime,
  formatPartnerRequestKind,
  formatPartnerRequestStatus,
  getPartnerRequestStatusTone,
} from "./partner-request-format";

interface PartnerRequestItemProps {
  readonly partnerRequest: PartnerRequestResponseDto;
}

export function PartnerRequestItem({ partnerRequest }: PartnerRequestItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const detailsId = useId();
  const kindLabel = formatPartnerRequestKind(partnerRequest.partnerType);
  const KindIcon = partnerRequest.partnerType === "architect" ? Pencil : Plane;

  return (
    <li className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="rounded-md bg-primary/10 p-2 text-primary">
            <KindIcon aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Demande {kindLabel.toLowerCase()}</h2>
              <Badge tone={getPartnerRequestStatusTone(partnerRequest.status)}>
                {formatPartnerRequestStatus(partnerRequest.status)}
              </Badge>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="truncate">{partnerRequest.siteName}</span>
            </p>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
              Créée le {formatPartnerRequestDateTime(partnerRequest.createdAt)}
            </p>
          </div>
        </div>
        <Button
          aria-controls={detailsId}
          aria-expanded={isExpanded}
          className="w-full md:w-auto"
          onClick={() => {
            setIsExpanded((current) => !current);
          }}
          variant="secondary"
        >
          {isExpanded ? "Masquer le détail" : "Voir le détail"}
          {isExpanded ? (
            <ChevronUp aria-hidden="true" className="h-4 w-4" />
          ) : (
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          )}
        </Button>
      </div>
      {isExpanded ? <PartnerRequestDetails id={detailsId} partnerRequest={partnerRequest} /> : null}
    </li>
  );
}

function PartnerRequestDetails({
  id,
  partnerRequest,
}: {
  readonly id: string;
  readonly partnerRequest: PartnerRequestResponseDto;
}) {
  const { requestedBy } = partnerRequest;

  return (
    <dl
      aria-label="Détail de la demande"
      className="mt-4 grid gap-4 border-t border-border pt-4 text-sm sm:grid-cols-2"
      id={id}
    >
      <DetailItem label="Type de partenaire">
        {formatPartnerRequestKind(partnerRequest.partnerType)}
      </DetailItem>
      <DetailItem label="Statut">{formatPartnerRequestStatus(partnerRequest.status)}</DetailItem>
      <DetailItem label="Chantier">
        <Link
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`/sites/${encodeURIComponent(partnerRequest.siteId)}`}
        >
          {partnerRequest.siteName}
        </Link>
      </DetailItem>
      <DetailItem label="Demandée par">
        {requestedBy.firstName} {requestedBy.lastName}
      </DetailItem>
      <DetailItem label="Date souhaitée">
        {partnerRequest.requestedDate
          ? formatPartnerRequestDate(partnerRequest.requestedDate)
          : "Non renseignée"}
      </DetailItem>
      <DetailItem label="Créée le">
        {formatPartnerRequestDateTime(partnerRequest.createdAt)}
      </DetailItem>
      <DetailItem label="Dernière mise à jour">
        {formatPartnerRequestDateTime(partnerRequest.updatedAt)}
      </DetailItem>
      <DetailItem label="Référence">
        <span className="break-all font-mono text-xs">{partnerRequest.id}</span>
      </DetailItem>
      <DetailItem className="sm:col-span-2" label="Description de la mission">
        <span className="whitespace-pre-line">
          {partnerRequest.missionDescription ?? "Non renseignée"}
        </span>
      </DetailItem>
    </dl>
  );
}

function DetailItem({
  children,
  className,
  label,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs font-semibold uppercase text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-foreground">{children}</dd>
    </div>
  );
}
