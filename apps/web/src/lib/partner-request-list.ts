import {
  partnerRequestsControllerListPartnerRequests,
  type ApiErrorResponseDto,
  type PartnerRequestResponseDto,
  type PartnerRequestsResponseDto,
} from "@/generated/api";
import { getApiBaseUrl } from "@/lib/api-config";
import { loadSiteManagerDashboard } from "@/lib/dashboard";

export type PartnerRequestKind = PartnerRequestResponseDto["partnerType"];
export type PartnerRequestStatus = PartnerRequestResponseDto["status"];

export const partnerRequestKinds: readonly PartnerRequestKind[] = ["architect", "drone"];
export const partnerRequestsPageSize = 10;

export interface PartnerRequestListQuery {
  readonly page: number;
  readonly partnerType: PartnerRequestKind | null;
  readonly siteId: string | null;
}

export type ListPartnerRequestsResult =
  | { readonly ok: true; readonly partnerRequests: PartnerRequestsResponseDto }
  | { readonly message: string; readonly ok: false; readonly sessionExpired?: true };

export async function listPartnerRequests(
  accessToken: string,
  query: PartnerRequestListQuery,
): Promise<ListPartnerRequestsResult> {
  const response = await partnerRequestsControllerListPartnerRequests({
    auth: accessToken,
    baseUrl: getApiBaseUrl(),
    query: {
      page: query.page,
      pageSize: partnerRequestsPageSize,
      ...(query.partnerType ? { partnerType: query.partnerType } : {}),
      ...(query.siteId ? { siteId: query.siteId } : {}),
    },
  });

  if (response.error) {
    return buildListErrorResult(response.error, response.response?.status);
  }

  return { ok: true, partnerRequests: response.data };
}

export interface PartnerRequestSiteOption {
  readonly id: string;
  readonly name: string;
}

export async function loadPartnerRequestSites(
  accessToken: string,
): Promise<readonly PartnerRequestSiteOption[]> {
  const result = await loadSiteManagerDashboard(accessToken, null);

  return result.ok ? result.dashboard.sites.map(({ id, name }) => ({ id, name })) : [];
}

export function isPartnerRequestKind(value: string | null): value is PartnerRequestKind {
  return value === "architect" || value === "drone";
}

function buildListErrorResult(
  error: ApiErrorResponseDto,
  statusCode: number | undefined,
): ListPartnerRequestsResult {
  if (statusCode === 401) {
    return {
      message: "Votre session a expiré. Connectez-vous à nouveau.",
      ok: false,
      sessionExpired: true,
    };
  }

  if (statusCode === 403) {
    return {
      message: "Vous n'avez pas accès aux demandes de partenaires de ce chantier.",
      ok: false,
    };
  }

  if (statusCode === 404) {
    return { message: "Le chantier sélectionné est introuvable.", ok: false };
  }

  if (statusCode === undefined) {
    return { message: "Impossible de joindre l'API SmartSite.", ok: false };
  }

  const apiMessage = error.message.join(" ").trim();

  return {
    message:
      apiMessage.length > 0 ? apiMessage : "Le chargement des demandes de partenaires a échoué.",
    ok: false,
  };
}
