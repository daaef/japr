// Dependency-free so it can be unit-tested without a database.
// Fixed rule, deliberately NOT a permission (spec 4.2.1, 2026-12-04): only an admin may
// grant the admin role or change an admin account. Permissions decide everything else, but
// if this were a permission, any role holding "manage users" could promote itself.
export const ADMIN_ROLE = 'admin'

export function adminGuardViolation(input: {
  actorIsAdmin: boolean
  targetIsAdmin?: boolean
  touchesAdminRole?: boolean
}): string | null {
  if (input.actorIsAdmin) return null
  if (input.targetIsAdmin) return 'Only an administrator can change an administrator account.'
  if (input.touchesAdminRole) return 'Only an administrator can give or remove the administrator role.'
  return null
}
