import type { PartnerRequestKind, PartnerRequestStatus } from "@/lib/partner-request-list";

type PartnerRequestStatusTone = "danger" | "default" | "muted" | "success" | "warning";

const kindLabels: Record<PartnerRequestKind, string> = {
  architect: "Architecte",
  drone: "Droniste",
};

const statusLabels: Record<PartnerRequestStatus, string> = {
  accepted: "Acceptée",
  cancelled: "Annulée",
  completed: "Terminée",
  pending: "En attente",
  rejected: "Refusée",
};

const statusTones: Record<PartnerRequestStatus, PartnerRequestStatusTone> = {
  accepted: "success",
  cancelled: "muted",
  completed: "default",
  pending: "warning",
  rejected: "danger",
};

export function formatPartnerRequestKind(kind: PartnerRequestKind): string {
  return kindLabels[kind];
}

export function formatPartnerRequestStatus(status: PartnerRequestStatus): string {
  return statusLabels[status];
}

export function getPartnerRequestStatusTone(
  status: PartnerRequestStatus,
): PartnerRequestStatusTone {
  return statusTones[status];
}

export function formatPartnerRequestDate(value: string): string {
  const [year, month, day] = value.split("-");

  return year && month && day ? `${day}/${month}/${year}` : value;
}

export function formatPartnerRequestDateTime(value: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}
