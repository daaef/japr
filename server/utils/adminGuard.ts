import { inArray } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { db } from '#server/db/client'
import { roles } from '#server/db/schema'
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
