import type {
  ArModelRevision,
  ArPhysicalMarkerPlacement,
  CreatePhysicalMarkerPlacement,
  UpdatePhysicalMarkerPlacement,
} from "@smartsite/shared";
import { getApiBaseUrl } from "./api-config";

/** Separate client: historical A/B/C endpoints and payloads are not changed. */
export function createPhysicalMarkersClient(token: string, siteId: string, modelId: string) {
  const root = `${getApiBaseUrl()}/api/sites/${encodeURIComponent(siteId)}/ar-preparation/models/${encodeURIComponent(modelId)}`;
  const request = async (path: string, method = "GET", body?: object): Promise<Response> => {
    const response = await fetch(root + path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(await physicalApiError(response));
    return response;
  };
  return {
    async revision(): Promise<ArModelRevision> {
      return (await request("/physical-revision")).json() as Promise<ArModelRevision>;
    },
    async prepare(previousRevisionId?: string): Promise<ArModelRevision> {
      return (
        await request(
          "/physical-revision",
          "POST",
          previousRevisionId ? { previousRevisionId } : {},
        )
      ).json() as Promise<ArModelRevision>;
    },
    async list(): Promise<ArPhysicalMarkerPlacement[]> {
      return (await request("/physical-markers")).json() as Promise<ArPhysicalMarkerPlacement[]>;
    },
    async get(id: string): Promise<ArPhysicalMarkerPlacement> {
      return (
        await request(`/physical-markers/${encodeURIComponent(id)}`)
      ).json() as Promise<ArPhysicalMarkerPlacement>;
    },
    async create(body: CreatePhysicalMarkerPlacement): Promise<ArPhysicalMarkerPlacement> {
      return (
        await request("/physical-markers", "POST", body)
      ).json() as Promise<ArPhysicalMarkerPlacement>;
    },
    async update(
      id: string,
      body: UpdatePhysicalMarkerPlacement,
    ): Promise<ArPhysicalMarkerPlacement> {
      return (
        await request(`/physical-markers/${encodeURIComponent(id)}`, "PUT", body)
      ).json() as Promise<ArPhysicalMarkerPlacement>;
    },
    async delete(id: string, version: number): Promise<void> {
      await request(
        `/physical-markers/${encodeURIComponent(id)}?expectedVersion=${String(version)}`,
        "DELETE",
      );
    },
  };
}

async function physicalApiError(response: Response): Promise<string> {
  if (response.status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (response.status === 403) return "Vous n’avez pas accès à la préparation de ce chantier.";
  try {
    const body = (await response.json()) as { message?: string | string[] } | null;
    if (typeof body?.message === "string") return body.message;
    if (Array.isArray(body?.message)) return body.message.join(" ");
  } catch {
    /* Proxy responses may not be JSON. */
  }
  return `Opération marqueur refusée (HTTP ${String(response.status)}).`;
}
