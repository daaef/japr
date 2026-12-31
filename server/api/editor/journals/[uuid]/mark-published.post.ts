import { and, eq, isNull, ne, or } from 'drizzle-orm'
import { db } from '#server/db/client'
import { journals } from '#server/db/schema'
import { assertManuscriptStatus } from '#server/utils/journalWorkflow'
import { notifyAuthorOfManuscriptStatus } from '#server/utils/manuscriptStatusNotifications'
import { logAdminAction } from '#server/utils/adminAudit'
import { requirePermission } from '#server/utils/permissions'
import { getJournalById } from '#server/utils/submissions'
import { lateReviewBlocksPublishing } from '#shared/constants/lateReview'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'publish')
  const uuid = getRouterParam(event, 'uuid')

  if (!uuid) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  assertManuscriptStatus(
    journal.approvalStatus,
    [MANUSCRIPT_STATUS.APPROVED, MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT],
    'publishing'
  )

  // A reviewer raised a concern after approval: the editor decides before anything is
  // published (owner decision 2026-12-31; late-review.post.ts).
  if (lateReviewBlocksPublishing(journal.lateReviewState)) {
    throw createError({
      statusCode: 409,
      statusMessage: 'A reviewer raised a late concern about this manuscript. An editor must decide on it before it can be published.'
    })
  }

  // The copy-desk hand-off (approve-for-publication.post.ts) is what actually queues a
  // manuscript for copy desk; without this check, mark-published could publish an
  // approved manuscript that was never handed off (F12).
  if (journal.copyEditStatus !== 'ready_for_publication') {
    throw createError({
      statusCode: 400,
      statusMessage: 'This manuscript must be approved for publication by an editor before copy desk can publish it.'
    })
  }

  // The late-concern check is repeated in the write itself: a concern raised a moment ago
  // still stops it.
  const written = await db.update(journals).set({
    approvalStatus: MANUSCRIPT_STATUS.PUBLISHED,
    copyEditStatus: 'published',
    publishedAt: new Date(),
    updatedAt: new Date()
  }).where(and(eq(journals.id, journal.id), or(isNull(journals.lateReviewState), ne(journals.lateReviewState, 'pending'))))
    .returning({ id: journals.id })

  if (written.length === 0) {
    throw createError({
      statusCode: 409,
      statusMessage: 'A reviewer raised a late concern about this manuscript. An editor must decide on it before it can be published.'
    })
  }

  await notifyAuthorOfManuscriptStatus(journal.id, MANUSCRIPT_STATUS.PUBLISHED)

  await logAdminAction(event, {
    action: 'manuscript_published',
    resourceType: 'journal',
    resourceId: journal.id,
    description: `Published manuscript "${journal.title}"`,
    metadata: { status: MANUSCRIPT_STATUS.PUBLISHED }
  })

  return { ok: true }
})
