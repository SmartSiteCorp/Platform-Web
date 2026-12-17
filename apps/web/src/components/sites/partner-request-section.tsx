"use client";

import { ArrowRight, Handshake } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { PartnerRequestForm, type PartnerRequestSubmitter } from "./partner-request-form";

interface PartnerRequestSectionProps {
  readonly siteId: string;
  readonly submitPartnerRequest: PartnerRequestSubmitter;
}

export function PartnerRequestSection({
  siteId,
  submitPartnerRequest,
}: PartnerRequestSectionProps) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Badge tone="muted">Partenaires</Badge>
          <CardTitle className="mt-3 flex items-center gap-2">
            <Handshake aria-hidden="true" className="h-5 w-5 text-primary" />
            Demander un partenaire
          </CardTitle>
        </div>
        <Link
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          href={{ pathname: "/partner-requests", query: { siteId } }}
        >
          Voir les demandes du chantier
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </CardHeader>
      <CardContent className="space-y-6">
        <PartnerRequestForm submitPartnerRequest={submitPartnerRequest} />
      </CardContent>
    </Card>
  );
}
