import { and, eq } from 'drizzle-orm'
import { getRequestHeaders, type H3Event } from 'h3'
import { auth } from '~~/auth'
import { db } from '#server/db/client'
import { roles, userRoles } from '#server/db/schema'

export interface SessionRole {
  id: string
  name: string
  description: string | null
}

export function getAuthHeaders(event: H3Event) {
  const headers = new Headers()

  for (const [key, value] of Object.entries(getRequestHeaders(event))) {
    if (typeof value === 'string') {
      headers.set(key, value)
    }
  }

  return headers
}

export async function getAuthSession(event: H3Event) {
  return auth.api.getSession({
    headers: getAuthHeaders(event)
  })
}

export async function requireSession(event: H3Event) {
  // The middleware already resolved and stored this for any route it doesn't exempt
  // (server/middleware/auth.ts) — re-fetching here was a second getSession + users query
  // per gated request (B13). Exempt routes (no middleware session) still fall through to
  // a fresh lookup.
  const session = event.context.session ?? await getAuthSession(event)

  if (!session) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required.'
    })
  }

  const user = await db.query.users.findFirst({
    where: (table, { eq }) => eq(table.id, session.user.id)
  })

  if (!user?.isActive) {
    throw createError({
      statusCode: 403,
      statusMessage: 'This account is inactive.'
    })
  }

  return {
    ...session,
    appUser: user
  }
}

export async function getUserRoles(userId: string): Promise<SessionRole[]> {
  const rows = await db
    .select({
      id: roles.id,
      name: roles.name,
      description: roles.description
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    // A switched-off role grants nothing (sign-off review: inactive roles kept their powers).
    .where(and(eq(userRoles.userId, userId), eq(roles.isActive, true)))

  return rows
}

export async function getCurrentUserContext(event: H3Event) {
  const session = event.context.session ?? await getAuthSession(event)

  if (!session) {
    return {
      authenticated: false as const,
      session: null,
      user: null,
      roles: [] as string[],
      roleRecords: [] as SessionRole[]
    }
  }

  const [roleRecords, appUser] = await Promise.all([
    getUserRoles(session.user.id),
    db.query.users.findFirst({
      where: (table, { eq }) => eq(table.id, session.user.id)
    })
  ])

  return {
    authenticated: true as const,
    session,
    user: appUser ?? null,
    roles: [...new Set(roleRecords.map(role => role.name))],
    roleRecords
  }
}
