import type { ArConfiguration, ArModel, ArSavedConfiguration } from "@smartsite/shared";
import { getApiBaseUrl } from "./api-config";

export function createArPreparationClient(accessToken: string, siteId: string) {
  const root = `${getApiBaseUrl()}/api/sites/${encodeURIComponent(siteId)}/ar-preparation/models`;
  const request = async (path: string, init?: RequestInit): Promise<Response> => {
    let response: Response;
    try {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${accessToken}`);
      response = await fetch(root + path, {
        ...init,
        headers,
      });
    } catch {
      throw new Error("Impossible de joindre l’API SmartSite.");
    }
    if (response.status === 401)
      throw new Error("Votre session a expiré. Connectez-vous à nouveau.");
    if (response.status === 403)
      throw new Error("Vous n’avez pas accès à la préparation AR de ce chantier.");
    if (response.status === 404) throw new Error("Le chantier ou le modèle IFC est introuvable.");
    if (!response.ok)
      throw new Error(
        "L’opération a échoué. Vérifiez le fichier IFC et les données de configuration.",
      );
    return response;
  };
  return {
    async listModels(): Promise<ArModel[]> {
      return (await request("")).json() as Promise<ArModel[]>;
    },
    async upload(file: File): Promise<ArModel> {
      const body = new FormData();
      body.append("file", file);
      return (await request("", { method: "POST", body })).json() as Promise<ArModel>;
    },
    async file(modelId: string): Promise<Uint8Array> {
      return new Uint8Array(await (await request(`/${modelId}/file`)).arrayBuffer());
    },
    async configurations(modelId: string): Promise<ArSavedConfiguration[]> {
      return (await request(`/${modelId}/configurations`)).json() as Promise<
        ArSavedConfiguration[]
      >;
    },
    async save(payload: ArConfiguration): Promise<ArSavedConfiguration> {
      return (
        await request(`/${payload.modelId}/configurations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).json() as Promise<ArSavedConfiguration>;
    },
  };
}

export type ArPreparationClient = ReturnType<typeof createArPreparationClient>;
