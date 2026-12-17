interface PartnerRequestPermissionAccount {
  readonly user: {
    readonly roles: readonly string[];
  };
}

const partnerRequestViewerRoles: readonly string[] = ["administrateur", "chef_chantier"];

export function canViewPartnerRequests(account: PartnerRequestPermissionAccount | null): boolean {
  return account?.user.roles.some((role) => partnerRequestViewerRoles.includes(role)) ?? false;
}
