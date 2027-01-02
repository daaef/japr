import { getRouterParam } from 'h3'
import { db } from '#server/db/client'
import { requireSession } from '#server/utils/session'
import { assertVersionAccess, seesVersionInternals } from '#server/services/versions'
import { sanitizeVersionWithContentForAuthor } from '#server/utils/submissions'
import { notFoundUnlessUuid } from '#server/utils/ids'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const journalId = getRouterParam(event, 'id')
  const versionId = getRouterParam(event, 'versionId')

  if (!journalId || !versionId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal or version id.' })
  }
  notFoundUnlessUuid(journalId, 'We could not find this manuscript.')
  notFoundUnlessUuid(versionId, 'Version not found.')

  await assertVersionAccess(session.user.id, journalId)

  const version = await db.query.manuscriptVersions.findFirst({
    where: (table, { and, eq }) => and(eq(table.journalId, journalId), eq(table.id, versionId)),
    columns: {
      id: true,
      journalId: true,
      versionNumber: true,
      title: true,
      abstract: true,
      content: true,
      journalUrl: true,
      changesSummary: true,
      status: true,
      createdAt: true
    }
  })

  if (!version) {
    throw createError({ statusCode: 404, statusMessage: 'Version not found.' })
  }

  if (await seesVersionInternals(session.user.id)) {
    return { version }
  }
  // Authors and reviewers: allow-listed fields only; downloads go through the authorised route.
  return { version: sanitizeVersionWithContentForAuthor(version) }
})
