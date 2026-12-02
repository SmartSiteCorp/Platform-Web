export const smartsiteSharedPackage = "smartsite-shared";
export * from "./ar-preparation.js";

export {
  assignableOrganizationRoleCodeValues,
  areOrganizationRoleCodesCompatible,
  isAssignableOrganizationRoleCode,
  isOrganizationRoleCode,
  organizationRoleCodeValues,
  organizationRoleCompatibilityErrorMessage,
  type AssignableOrganizationRoleCode,
  type OrganizationRoleCode,
} from "./organization-role-compatibility.js";
