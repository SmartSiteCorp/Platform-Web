import type { Metadata } from "next";

import { PartnerRequestsPage } from "@/components/partner-requests/partner-requests-page";

export const metadata: Metadata = {
  description: "Suivi des demandes d'architectes et de dronistes partenaires SmartSite.",
  title: "Demandes de partenaires - SmartSite",
};

export default function PartnerRequestsRoute() {
  return <PartnerRequestsPage />;
}
