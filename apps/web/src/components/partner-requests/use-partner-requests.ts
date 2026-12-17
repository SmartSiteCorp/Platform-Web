"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { PartnerRequestsResponseDto } from "@/generated/api";
import { clearAuthSession } from "@/lib/auth-session";
import type {
  ListPartnerRequestsResult,
  PartnerRequestListQuery,
  PartnerRequestSiteOption,
} from "@/lib/partner-request-list";

export type PartnerRequestsLoader = (
  accessToken: string,
  query: PartnerRequestListQuery,
) => Promise<ListPartnerRequestsResult>;

export type PartnerRequestSitesLoader = (
  accessToken: string,
) => Promise<readonly PartnerRequestSiteOption[]>;

export type PartnerRequestsLoadState =
  | { readonly status: "loading" }
  | { readonly message: string; readonly status: "error" }
  | { readonly partnerRequests: PartnerRequestsResponseDto; readonly status: "success" };

const loginPath = "/login";

export function usePartnerRequests(
  accessToken: string,
  query: PartnerRequestListQuery,
  loader: PartnerRequestsLoader,
) {
  const router = useRouter();
  const [loadState, setLoadState] = useState<PartnerRequestsLoadState>({ status: "loading" });
  const { page, partnerType, siteId } = query;

  const reload = useCallback(async () => {
    setLoadState({ status: "loading" });
    const result = await loader(accessToken, { page, partnerType, siteId });

    if (result.ok) {
      setLoadState({ partnerRequests: result.partnerRequests, status: "success" });
      return;
    }

    if (result.sessionExpired) {
      clearAuthSession();
      router.replace(loginPath);
      return;
    }

    setLoadState({ message: result.message, status: "error" });
  }, [accessToken, loader, page, partnerType, router, siteId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { loadState, reload };
}

export function usePartnerRequestSites(
  accessToken: string,
  loader: PartnerRequestSitesLoader,
): readonly PartnerRequestSiteOption[] {
  const [sites, setSites] = useState<readonly PartnerRequestSiteOption[]>([]);

  useEffect(() => {
    let isActive = true;

    void loader(accessToken).then((siteOptions) => {
      if (isActive) {
        setSites(siteOptions);
      }
    });

    return () => {
      isActive = false;
    };
  }, [accessToken, loader]);

  return sites;
}
