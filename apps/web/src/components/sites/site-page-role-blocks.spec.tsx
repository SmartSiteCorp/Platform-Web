import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PartnerRequestBlock } from "./site-page-role-blocks";
import { resolveSitePageServices, type SitePageServices } from "./site-page-services";

describe("PartnerRequestBlock", () => {
  it("n'affiche rien si l'utilisateur ne peut pas demander de partenaire", () => {
    render(
      <PartnerRequestBlock
        canRequestPartner={false}
        services={createServicesStub()}
        siteId="site-1"
      />,
    );

    expect(screen.queryByRole("button", { name: /Demander/ })).not.toBeInTheDocument();
  });

  it("affiche le formulaire de demande de partenaire si autorise", () => {
    render(
      <PartnerRequestBlock
        canRequestPartner={true}
        services={createServicesStub()}
        siteId="site-1"
      />,
    );

    expect(screen.getByRole("button", { name: "Demander un architecte" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir les demandes du chantier" })).toHaveAttribute(
      "href",
      "/partner-requests?siteId=site-1",
    );
  });
});

function createServicesStub(): SitePageServices {
  return resolveSitePageServices({
    session: null,
    siteId: "site-1",
    submitPartnerRequest: () => Promise.resolve({ ok: true, status: "pending" }),
  });
}
