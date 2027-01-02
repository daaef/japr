import { getRouterParam, readValidatedBody } from 'h3'
import { db } from '#server/db/client'
import { assertVersionAccess, compareVersionTexts, seesVersionInternals } from '#server/services/versions'
import { sanitizeVersionWithContentForAuthor } from '#server/utils/submissions'
import { requireSession } from '#server/utils/session'
import { versionCompareSchema } from '#shared/validation/versions'
import { notFoundUnlessUuid } from '#server/utils/ids'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const journalId = getRouterParam(event, 'id')
  const body = await readValidatedBody(event, payload => versionCompareSchema.parse(payload))

  if (!journalId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }
  notFoundUnlessUuid(journalId, 'We could not find this manuscript.')

  await assertVersionAccess(session.user.id, journalId)

  const [left, right] = await Promise.all([
    db.query.manuscriptVersions.findFirst({
      where: (table, { and, eq }) => and(eq(table.journalId, journalId), eq(table.id, body.leftVersionId))
    }),
    db.query.manuscriptVersions.findFirst({
      where: (table, { and, eq }) => and(eq(table.journalId, journalId), eq(table.id, body.rightVersionId))
    })
  ])

  if (!left || !right) {
    throw createError({ statusCode: 404, statusMessage: 'One or both versions not found.' })
  }

  const leftText = `${left.title}\n\n${left.abstract}\n\n${left.content}`
  const rightText = `${right.title}\n\n${right.abstract}\n\n${right.content}`
  const comparison = compareVersionTexts(leftText, rightText)

  if (await seesVersionInternals(session.user.id)) {
    return { left, right, comparison }
  }
  return {
    left: sanitizeVersionWithContentForAuthor(left),
    right: sanitizeVersionWithContentForAuthor(right),
    comparison
  }
})
