import Link from "next/link";
import { ArrowRight, Glasses } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SiteArPreparationLink({ siteId }: { readonly siteId: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Glasses aria-hidden="true" className="h-5 w-5 text-primary" />
          Préparation AR
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Importez une maquette IFC et définissez trois repères pour préparer son alignement sur le
          chantier.
        </p>
        <Link
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
          href={`/sites/${encodeURIComponent(siteId)}/ar-preparation`}
        >
          Ouvrir la préparation AR <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </CardContent>
    </Card>
  );
}
