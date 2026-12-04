import { and, eq, inArray } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { db } from '#server/db/client'
import { permissions, rolePermissions, roles, userRoles, users } from '#server/db/schema'
import { getUserRoles, requireSession, type SessionRole } from './session'
import { derivePermissionActions, type PermissionRow } from './permissionActions'
import {
  ADMIN_ROLES,
  AUTHOR_ROLES,
  EDITOR_ROLES,
  REVIEWER_ROLES,
  editorRoleKeys,
  reviewerRoleKeys
} from '#shared/constants/roles'

export interface PermissionContext {
  ownerId?: string | null
  reviewerUserId?: string | null
}

async function getUserPermissions(userId: string): Promise<PermissionRow[]> {
  return db
    .select({
      roleName: roles.name,
      resource: permissions.resource,
      action: permissions.action,
      scope: permissions.scope
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    // A switched-off role grants nothing (sign-off review: inactive roles kept their powers).
    .where(and(eq(userRoles.userId, userId), eq(roles.isActive, true)))
}

function matchesScope(row: PermissionRow, userId: string, context: PermissionContext) {
  switch (row.scope) {
    case 'any':
      return true
    case 'own':
      return context.ownerId === userId
    case 'assigned':
      return context.reviewerUserId === userId
    case 'public':
      return true
    default:
      return false
  }
}

export async function checkUserPermission(userId: string, resource: string, action: string, context: PermissionContext = {}) {
  const permissionRows = await getUserPermissions(userId)

  for (const row of permissionRows) {
    // Sentinel: *:manage bypasses all checks (granted only to admin via seeds).
    if (row.resource === '*' && row.action === 'manage') {
      return true
    }

    if (row.resource !== resource) {
      continue
    }

    if (row.action !== action && row.action !== 'manage') {
      continue
    }

    if (matchesScope(row, userId, context)) {
      return true
    }
  }

  return false
}

// Returns the subset of the user's permissions that are safe to check without extra
// per-record context — see derivePermissionActions (server/utils/permissionActions.ts) for
// the actual scope-filtering logic and why it's kept in its own dependency-free file.
export async function getUserPermissionActions(userId: string): Promise<string[]> {
  const permissionRows = await getUserPermissions(userId)
  return derivePermissionActions(permissionRows)
}

export async function requirePermission(
  event: H3Event,
  resource: string,
  action: string,
  context: PermissionContext = {}
) {
  const session = await requireSession(event)
  const allowed = await checkUserPermission(session.user.id, resource, action, context)

  if (!allowed) {
    throw createError({
      statusCode: 403,
      statusMessage: 'You do not have permission to perform this action.'
    })
  }

  return session
}

/** Allows the request if the user holds any one of the given `resource:action` permissions. */
export async function requireAnyPermission(event: H3Event, permissionsNeeded: Array<[string, string]>) {
  const session = await requireSession(event)
  for (const [resource, action] of permissionsNeeded) {
    if (await checkUserPermission(session.user.id, resource, action)) {
      return session
    }
  }
  throw createError({
    statusCode: 403,
    statusMessage: 'You do not have permission to perform this action.'
  })
}

async function requireAnyRole(event: H3Event, allowedRoles: string[]) {
  const session = await requireSession(event)
  const roleNames = (await getUserRoles(session.user.id)).map(role => role.name)

  if (!allowedRoles.some(role => roleNames.includes(role))) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Access denied.'
    })
  }

  return session
}

export function hasRole(roles: SessionRole[], allowedRoles: string[]) {
  return roles.some(role => allowedRoles.includes(role.name))
}

export function isEditorRole(roleName: string) {
  return (editorRoleKeys as readonly string[]).includes(roleName)
}

export function isReviewerRole(roleName: string) {
  return (reviewerRoleKeys as readonly string[]).includes(roleName)
}

export async function requireAdmin(event: H3Event) {
  return requireAnyRole(event, [...ADMIN_ROLES])
}

export async function requireEditor(event: H3Event) {
  return requireAnyRole(event, [...EDITOR_ROLES])
}

export async function requireReviewer(event: H3Event) {
  return requireAnyRole(event, [...REVIEWER_ROLES])
}

export async function requireAuthor(event: H3Event) {
  return requireAnyRole(event, [...AUTHOR_ROLES])
}

/**
 * Returns every active user who holds the given resource:action permission, either
 * directly through role permissions or implicitly via the sentinel *:manage permission.
 * Useful for workflow notifications that should reach everyone who can act on an event.
 */
export async function getUsersWithPermission(resource: string, action: string) {
  // Roles that hold the specific permission
  const permissionRoleRows = await db
    .select({ roleId: rolePermissions.roleId })
    .from(permissions)
    .innerJoin(rolePermissions, eq(rolePermissions.permissionId, permissions.id))
    .where(and(
      eq(permissions.resource, resource),
      eq(permissions.action, action)
    ))

  // Roles that hold the sentinel *:manage (superadmin bypass)
  const sentinelRoleRows = await db
    .select({ roleId: rolePermissions.roleId })
    .from(permissions)
    .innerJoin(rolePermissions, eq(rolePermissions.permissionId, permissions.id))
    .where(and(
      eq(permissions.resource, '*'),
      eq(permissions.action, 'manage')
    ))

  const roleIds = [...new Set([
    ...permissionRoleRows.map(row => row.roleId),
    ...sentinelRoleRows.map(row => row.roleId)
  ])]

  if (!roleIds.length) {
    return []
  }

  return db
    .selectDistinct({
      id: users.id,
      email: users.email,
      fullname: users.fullname
    })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(inArray(userRoles.roleId, roleIds), eq(users.isActive, true), eq(roles.isActive, true)))
}
