import { and, eq, inArray, ne } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { db } from '#server/db/client'
import { roles, userRoles, users } from '#server/db/schema'
import { getUserRoles } from './session'

import { adminGuardViolation, ADMIN_ROLE } from './adminRule'

async function isAdminUser(userId: string) {
  return (await getUserRoles(userId)).some(role => role.name === ADMIN_ROLE)
}

async function includesAdminRole(roleIds: string[]) {
  if (roleIds.length === 0) return false
  const rows = await db.select({ name: roles.name }).from(roles).where(inArray(roles.id, roleIds))
  return rows.some(row => row.name === ADMIN_ROLE)
}

// Call after requirePermission. `targetUserId`: the account being changed (omit when creating).
// `roleIds`: roles being granted or removed in this request.
export async function assertAdminRule(
  _event: H3Event,
  actorId: string,
  opts: { targetUserId?: string, roleIds?: string[] }
) {
  const actorIsAdmin = await isAdminUser(actorId)
  if (actorIsAdmin) return

  const message = adminGuardViolation({
    actorIsAdmin,
    targetIsAdmin: opts.targetUserId ? await isAdminUser(opts.targetUserId) : false,
    touchesAdminRole: opts.roleIds ? await includesAdminRole(opts.roleIds) : false
  })

  if (message) {
    throw createError({ statusCode: 403, statusMessage: message })
  }
}

/**
 * Refuses a change that would leave the site with no active administrator (sign-off
 * review): removing the admin role from, or deactivating, the last active admin.
 * Call only when the change actually affects an admin account.
 */
export async function assertKeepsAnAdmin(targetUserId: string) {
  if (!(await isAdminUser(targetUserId))) return

  const otherActiveAdmins = await db
    .select({ id: users.id })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(eq(roles.name, ADMIN_ROLE), eq(roles.isActive, true), eq(users.isActive, true), ne(users.id, targetUserId)))
    .limit(1)

  if (otherActiveAdmins.length === 0) {
    throw createError({
      statusCode: 409,
      statusMessage: 'This is the only active administrator. Make someone else an administrator first.'
    })
  }
}
