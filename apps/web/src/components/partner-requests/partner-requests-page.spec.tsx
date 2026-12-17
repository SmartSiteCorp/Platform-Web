import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PartnerRequestResponseDto, PartnerRequestsResponseDto } from "@/generated/api";
import { readAuthSession, saveAuthSession } from "@/lib/auth-session";
import type {
  ListPartnerRequestsResult,
  PartnerRequestSiteOption,
} from "@/lib/partner-request-list";
import { createAuthSessionFixture } from "@/test/auth-session-fixture";

import { PartnerRequestsPage } from "./partner-requests-page";
import type { PartnerRequestSitesLoader, PartnerRequestsLoader } from "./use-partner-requests";

const routerMock = vi.hoisted(() => ({
  replace: vi.fn<(url: string) => void>(),
}));

const searchParamsMock = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  useSearchParams: () => searchParamsMock.current,
}));

const sites: readonly PartnerRequestSiteOption[] = [
  { id: "site-1", name: "Chantier Lyon" },
  { id: "site-2", name: "Chantier Paris" },
];

beforeEach(() => {
  routerMock.replace.mockClear();
  searchParamsMock.current = new URLSearchParams();
  window.localStorage.clear();
});

describe("PartnerRequestsPage - affichage", () => {
  it("affiche les demandes d'architecte et de droniste dans une meme liste", async () => {
    const { loader, session } = renderPage(
      successLoader([
        createPartnerRequest({ id: "req-1", partnerType: "architect" }),
        createPartnerRequest({ id: "req-2", partnerType: "drone", status: "accepted" }),
      ]),
    );

    const list = await screen.findByRole("list", { name: "Demandes de partenaires" });

    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByRole("heading", { name: "Demande architecte" })).toBeInTheDocument();
    expect(within(list).getByRole("heading", { name: "Demande droniste" })).toBeInTheDocument();
    expect(within(list).getByText("En attente")).toBeInTheDocument();
    expect(within(list).getByText("Acceptée")).toBeInTheDocument();
    expect(screen.getByText("2 demandes trouvées")).toBeInTheDocument();
    expect(loader).toHaveBeenCalledWith(session.accessToken, {
      page: 1,
      partnerType: null,
      siteId: null,
    });
  });

  it("affiche toutes les informations d'une demande dans le detail", async () => {
    renderPage(
      successLoader([
        createPartnerRequest({
          missionDescription: "Relevé topographique de la parcelle",
          requestedDate: "2026-07-01",
        }),
      ]),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Voir le détail" }));
    const detailList = within(screen.getByLabelText("Détail de la demande"));
    expect(detailList.getByText("Relevé topographique de la parcelle")).toBeInTheDocument();
    expect(detailList.getByText("01/07/2026")).toBeInTheDocument();
    expect(detailList.getByText("Camille Martin")).toBeInTheDocument();
    expect(detailList.getByRole("link", { name: "Chantier Lyon" })).toHaveAttribute(
      "href",
      "/sites/site-1",
    );
    expect(screen.getByRole("button", { name: "Masquer le détail" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("affiche un message adapte quand aucune demande n'existe", async () => {
    renderPage(successLoader([]));

    expect(await screen.findByText("Aucune demande de partenaire")).toBeInTheDocument();
    expect(
      screen.getByText(/Vous n'avez encore effectué aucune demande d'architecte ou de droniste/),
    ).toBeInTheDocument();
  });

  it("affiche l'erreur API et permet de reessayer", async () => {
    const loader = vi
      .fn<PartnerRequestsLoader>()
      .mockResolvedValueOnce({ message: "Impossible de joindre l'API SmartSite.", ok: false })
      .mockResolvedValueOnce(buildSuccess([createPartnerRequest()]));
    renderPage(loader);

    expect(await screen.findByText("Impossible de joindre l'API SmartSite.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(await screen.findByText("1 demande trouvée")).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe("PartnerRequestsPage - filtres et pagination", () => {
  it("filtre par type de partenaire et par chantier", async () => {
    const { loader, session } = renderPage(successLoader([createPartnerRequest()]));
    await screen.findByText("1 demande trouvée");

    fireEvent.change(screen.getByLabelText("Type de partenaire"), {
      target: { value: "drone" },
    });
    await waitFor(() => {
      expect(screen.getByRole("option", { name: "Chantier Paris" })).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText("Chantier"), { target: { value: "site-2" } });

    await waitFor(() => {
      expect(loader).toHaveBeenLastCalledWith(session.accessToken, {
        page: 1,
        partnerType: "drone",
        siteId: "site-2",
      });
    });
    expect(await screen.findByText("1 demande trouvée")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser" }));
    await waitFor(() => {
      expect(loader).toHaveBeenLastCalledWith(session.accessToken, {
        page: 1,
        partnerType: null,
        siteId: null,
      });
    });
  });

  it("pre-selectionne le chantier passe dans l'URL", async () => {
    searchParamsMock.current = new URLSearchParams({ siteId: "site-2" });
    const { loader, session } = renderPage(successLoader([]));

    expect(
      await screen.findByText("Aucune demande ne correspond aux filtres sélectionnés."),
    ).toBeInTheDocument();
    expect(loader).toHaveBeenCalledWith(session.accessToken, {
      page: 1,
      partnerType: null,
      siteId: "site-2",
    });
  });

  it("navigue entre les pages", async () => {
    const loader = vi.fn<PartnerRequestsLoader>((_accessToken, query) =>
      Promise.resolve(
        buildSuccess([createPartnerRequest({ id: `req-page-${String(query.page)}` })], {
          page: query.page,
          total: 15,
        }),
      ),
    );
    const { session } = renderPage(loader);

    expect(await screen.findByText("Page 1 sur 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Précédent" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Suivant" }));

    expect(await screen.findByText("Page 2 sur 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Suivant" })).toBeDisabled();
    expect(loader).toHaveBeenLastCalledWith(session.accessToken, {
      page: 2,
      partnerType: null,
      siteId: null,
    });
  });
});

describe("PartnerRequestsPage - acces", () => {
  it("refuse l'acces aux roles non autorises sans appeler l'API", async () => {
    const loader = successLoader([]);
    saveAuthSession(createAuthSessionFixture({ roles: ["ouvrier"] }));

    render(<PartnerRequestsPage partnerRequestsLoader={loader} sitesLoader={sitesLoader()} />);

    expect(await screen.findByText("Accès non autorisé")).toBeInTheDocument();
    expect(loader).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "Demandes partenaires" })).not.toBeInTheDocument();
  });

  it("redirige vers la connexion quand la session API a expire", async () => {
    const loader = vi.fn<PartnerRequestsLoader>().mockResolvedValue({
      message: "Votre session a expiré. Connectez-vous à nouveau.",
      ok: false,
      sessionExpired: true,
    });
    renderPage(loader);

    await waitFor(() => {
      expect(routerMock.replace).toHaveBeenCalledWith("/login");
    });
    expect(readAuthSession()).toBeNull();
  });

  it("redirige vers la connexion sans session", async () => {
    const loader = successLoader([]);
    render(<PartnerRequestsPage partnerRequestsLoader={loader} sitesLoader={sitesLoader()} />);

    await waitFor(() => {
      expect(routerMock.replace).toHaveBeenCalledWith("/login");
    });
    expect(loader).not.toHaveBeenCalled();
  });
});

function renderPage(loader: ReturnType<typeof vi.fn<PartnerRequestsLoader>>) {
  const session = createAuthSessionFixture({ roles: ["chef_chantier"] });
  saveAuthSession(session);

  render(<PartnerRequestsPage partnerRequestsLoader={loader} sitesLoader={sitesLoader()} />);

  return { loader, session };
}

function sitesLoader(): PartnerRequestSitesLoader {
  return () => Promise.resolve(sites);
}

function successLoader(items: readonly PartnerRequestResponseDto[]) {
  return vi.fn<PartnerRequestsLoader>(() => Promise.resolve(buildSuccess(items)));
}

function buildSuccess(
  items: readonly PartnerRequestResponseDto[],
  overrides: Partial<PartnerRequestsResponseDto> = {},
): ListPartnerRequestsResult {
  return {
    ok: true,
    partnerRequests: {
      items: [...items],
      page: 1,
      pageSize: 10,
      total: items.length,
      ...overrides,
    },
  };
}

function createPartnerRequest(
  overrides: Partial<PartnerRequestResponseDto> = {},
): PartnerRequestResponseDto {
  return {
    createdAt: "2026-06-01T10:00:00.000Z",
    id: "req-1",
    missionDescription: null,
    partnerType: "architect",
    requestedBy: { firstName: "Camille", id: "user-id", lastName: "Martin" },
    requestedDate: null,
    siteId: "site-1",
    siteName: "Chantier Lyon",
    status: "pending",
    updatedAt: "2026-06-01T10:00:00.000Z",
    ...overrides,
  };
}
