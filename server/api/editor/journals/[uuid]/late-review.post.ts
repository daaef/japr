import { and, eq, inArray } from 'drizzle-orm'
import { readValidatedBody } from 'h3'
import { z } from 'zod'
import { db } from '#server/db/client'
import { journals } from '#server/db/schema'
import { logAdminAction } from '#server/utils/adminAudit'
import { assertManuscriptStatus } from '#server/utils/journalWorkflow'
import { LATE_REVIEW_STATE } from '#shared/constants/lateReview'
import { requirePermission } from '#server/utils/permissions'
import { requestRevisionsFromAuthor } from '#server/utils/revisionRequest'
import { getJournalById } from '#server/utils/submissions'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'

// The editor's decision on a reviewer concern raised after approval (owner decision
// 2026-12-31): send it to the author as a revision, or keep the manuscript approved.
const bodySchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('send_to_author'), details: z.string().trim().min(10).max(2000) }),
  z.object({ decision: z.literal('keep_approved'), note: z.string().trim().max(2000).optional() })
])

export default defineEventHandler(async (event) => {
  // Editors only, before anything else is read; the exact permission depends on the choice.
  await requirePermission(event, 'journal', 'read_queue')
  const uuid = getRouterParam(event, 'uuid')
  const body = await readValidatedBody(event, payload => bodySchema.parse(payload))

  // Sending back is a revision request; keeping it approved is an approval decision.
  await requirePermission(event, 'journal', body.decision === 'send_to_author' ? 'request_revisions' : 'approve')

  if (!uuid) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  assertManuscriptStatus(
    journal.approvalStatus,
    [MANUSCRIPT_STATUS.APPROVED, MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT],
    'deciding on a late review'
  )

  if (journal.lateReviewState !== LATE_REVIEW_STATE.PENDING) {
    throw createError({
      statusCode: 409,
      statusMessage: 'There is no late review waiting for a decision on this manuscript. Please refresh the page.'
    })
  }

  if (body.decision === 'send_to_author') {
    // No longer approved and out of the copy desk's hands until the corrected version
    // is approved again (approve.post.ts accepts it directly while 'with_author').
    // Conditional: a second click, or a concurrent decision, changes nothing and emails nobody.
    const sent = await requestRevisionsFromAuthor(journal, body.details, {
      lateReviewState: LATE_REVIEW_STATE.WITH_AUTHOR,
      copyEditStatus: null,
      approvedAt: null
    }, and(
      eq(journals.lateReviewState, LATE_REVIEW_STATE.PENDING),
      inArray(journals.approvalStatus, [MANUSCRIPT_STATUS.APPROVED, MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT])
    ))
    if (!sent) {
      throw createError({ statusCode: 409, statusMessage: 'This late review was already decided. Please refresh the page.' })
    }
  } else {
    // Conditional write: a concurrent send-back wins rather than being silently undone.
    // The late suggestions are set aside so they never reach the author as open requests.
    const changeRequests = (Array.isArray(journal.changeRequests) ? journal.changeRequests : []).map(request =>
      request && typeof request === 'object' && request.status === 'pending' && request.reviewer_id
        ? { ...request, status: 'dismissed' }
        : request)
    const cleared = await db.update(journals)
      .set({ lateReviewState: null, changeRequests, updatedAt: new Date() })
      .where(and(eq(journals.id, journal.id), eq(journals.lateReviewState, LATE_REVIEW_STATE.PENDING)))
      .returning({ id: journals.id })
    if (cleared.length === 0) {
      throw createError({ statusCode: 409, statusMessage: 'This late review was already decided. Please refresh the page.' })
    }
  }

  await logAdminAction(event, {
    action: body.decision === 'send_to_author' ? 'late_review_sent_to_author' : 'late_review_kept_approved',
    resourceType: 'journal',
    resourceId: journal.id,
    description: body.decision === 'send_to_author'
      ? `Sent a late reviewer concern on "${journal.title}" to the author`
      : `Kept "${journal.title}" approved after a late reviewer concern`,
    metadata: body.decision === 'send_to_author' ? { details: body.details } : { note: body.note ?? null }
  })

  return { ok: true }
})
