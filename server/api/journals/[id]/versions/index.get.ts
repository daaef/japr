import { getRouterParam } from 'h3'
import { requireSession } from '#server/utils/session'
import { assertVersionAccess, listJournalVersions, seesVersionInternals } from '#server/services/versions'
import { sanitizeVersionForAuthor } from '#server/utils/submissions'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const journalId = getRouterParam(event, 'id')

  if (!journalId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  await assertVersionAccess(session.user.id, journalId)
  const versions = await listJournalVersions(journalId)

  if (await seesVersionInternals(session.user.id)) {
    return { versions }
  }
  return { versions: versions.map(sanitizeVersionForAuthor) }
})
