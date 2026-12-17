"use client";

import { Filter, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  isPartnerRequestKind,
  partnerRequestKinds,
  type PartnerRequestKind,
  type PartnerRequestSiteOption,
} from "@/lib/partner-request-list";

import { formatPartnerRequestKind } from "./partner-request-format";

interface PartnerRequestsFiltersProps {
  readonly onPartnerTypeChange: (partnerType: PartnerRequestKind | null) => void;
  readonly onReset: () => void;
  readonly onSiteChange: (siteId: string | null) => void;
  readonly partnerType: PartnerRequestKind | null;
  readonly siteId: string | null;
  readonly sites: readonly PartnerRequestSiteOption[];
}

const selectClassName =
  "h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/25";

export function PartnerRequestsFilters({
  onPartnerTypeChange,
  onReset,
  onSiteChange,
  partnerType,
  siteId,
  sites,
}: PartnerRequestsFiltersProps) {
  const hasActiveFilter = partnerType !== null || siteId !== null;
  const siteOptions = ensureSelectedSiteOption(sites, siteId);

  return (
    <Card>
      <CardContent className="grid gap-4 p-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <div className="space-y-2">
          <Label htmlFor="partner-request-type-filter">Type de partenaire</Label>
          <select
            className={selectClassName}
            id="partner-request-type-filter"
            onChange={(event) => {
              const value = event.target.value;
              onPartnerTypeChange(isPartnerRequestKind(value) ? value : null);
            }}
            value={partnerType ?? ""}
          >
            <option value="">Tous les types</option>
            {partnerRequestKinds.map((kind) => (
              <option key={kind} value={kind}>
                {formatPartnerRequestKind(kind)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="partner-request-site-filter">Chantier</Label>
          <select
            className={selectClassName}
            id="partner-request-site-filter"
            onChange={(event) => {
              onSiteChange(event.target.value === "" ? null : event.target.value);
            }}
            value={siteId ?? ""}
          >
            <option value="">Tous les chantiers</option>
            {siteOptions.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
        </div>
        <Button disabled={!hasActiveFilter} onClick={onReset} variant="secondary">
          {hasActiveFilter ? (
            <X aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Filter aria-hidden="true" className="h-4 w-4" />
          )}
          Réinitialiser
        </Button>
      </CardContent>
    </Card>
  );
}

function ensureSelectedSiteOption(
  sites: readonly PartnerRequestSiteOption[],
  siteId: string | null,
): readonly PartnerRequestSiteOption[] {
  if (siteId === null || sites.some((site) => site.id === siteId)) {
    return sites;
  }

  return [...sites, { id: siteId, name: "Chantier sélectionné" }];
}
