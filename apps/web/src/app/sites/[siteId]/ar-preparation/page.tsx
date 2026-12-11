import type { Metadata } from "next";
import { ArPreparationPage } from "@/components/ar-preparation/ar-preparation-page";

export const metadata: Metadata = {
  title: "Préparation AR - SmartSite",
  description: "Maquettes IFC et points de référence AR du chantier.",
};

export default async function ArPreparationRoute({
  params,
}: {
  readonly params: Promise<{ readonly siteId: string }>;
}) {
  const { siteId } = await params;
  return <ArPreparationPage siteId={siteId} />;
}
