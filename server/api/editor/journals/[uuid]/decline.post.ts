import { eq } from 'drizzle-orm'
import { readValidatedBody } from 'h3'
import { z } from 'zod'
import { db } from '#server/db/client'
import { journals, users } from '#server/db/schema'
import { APPROVAL_MIN_REVIEWS, assertManuscriptStatus, getCurrentRoundReviewers } from '#server/utils/journalWorkflow'
import { REVIEWER_STATUS } from '#shared/constants/reviewerStatus'
import { LATE_REVIEW_STATE, editorMayStandIn } from '#shared/constants/lateReview'
import { notifyReviewersOfFinalDecision } from '#server/utils/manuscriptStatusNotifications'
import { createNotification } from '#server/utils/notifications'
import { requirePermission } from '#server/utils/permissions'
import { getJournalById } from '#server/utils/submissions'
import { sendDecisionEmail } from '#server/utils/email'
import { sendIfEmailAllowed } from '#server/utils/notificationPreferences'
import { logAdminAction } from '#server/utils/adminAudit'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'

const bodySchema = z.object({
  reason: z.string().trim().min(5).max(2000)
})

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'reject')
  const uuid = getRouterParam(event, 'uuid')
  const body = await readValidatedBody(event, payload => bodySchema.parse(payload))

  if (!uuid) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  // UNDER_PEER_REVIEW once the editor may decide, the same rule as approval and as the
  // editor page shows: two completed reviews while a third is still out (owners' meeting
  // rule; the editor may decide split reviews, 2026-12-04), or the editor standing in for
  // reviewers past their deadline (owner decision 2026-12-31).
  const roundReviewers = await getCurrentRoundReviewers(journal.id, journal.currentReviewRound)
  const completedReviews = roundReviewers.filter(item => item.status === REVIEWER_STATUS.REVIEWED).length
  const editorMayDecide = completedReviews >= APPROVAL_MIN_REVIEWS || editorMayStandIn(roundReviewers)
  if (journal.approvalStatus === MANUSCRIPT_STATUS.UNDER_PEER_REVIEW && !editorMayDecide) {
    // Say what has to happen first, as approval does (editorDecision.ts).
    throw createError({
      statusCode: 409,
      statusMessage: `At least ${APPROVAL_MIN_REVIEWS} reviews must be completed before this manuscript can be declined, unless the remaining reviewers are past their deadline.`
    })
  }
  assertManuscriptStatus(
    journal.approvalStatus,
    [
      MANUSCRIPT_STATUS.REVIEWED, MANUSCRIPT_STATUS.READY_FOR_MANAGING_EDITOR_NOTICE,
      ...(editorMayDecide ? [MANUSCRIPT_STATUS.UNDER_PEER_REVIEW] : []),
      // A corrected version after a late concern can be declined as well as approved.
      ...(journal.lateReviewState === LATE_REVIEW_STATE.WITH_AUTHOR ? [MANUSCRIPT_STATUS.IN_PROGRESS] : [])
    ],
    'declining this manuscript'
  )

  await db
    .update(journals)
    .set({
      approvalStatus: MANUSCRIPT_STATUS.DECLINED,
      lateReviewState: null,
      editorDecisionComment: body.reason,
      editorDecisionDate: new Date(),
      updatedAt: new Date()
    })
    .where(eq(journals.id, journal.id))

  // Get author details for email
  const author = await db.query.users.findFirst({
    where: eq(users.id, journal.userId),
    columns: { email: true, fullname: true }
  })

  if (author) {
    try {
      await sendIfEmailAllowed(journal.userId, 'manuscript_status', () =>
        sendDecisionEmail(
          author.email,
          author.fullname,
          journal.title,
          MANUSCRIPT_STATUS.DECLINED,
          body.reason
        )
      )
    } catch (error) {
      console.error('Failed to send rejection email:', error)
    }
  }

  await createNotification({
    userId: journal.userId,
    type: 'journal-declined',
    data: {
      title: 'Manuscript declined',
      journalId: journal.id,
      message: body.reason,
      action_url: `/author/submissions/${journal.id}`
    }
  })

  // Reviewers who completed a review never learned the outcome (F13d).
  await notifyReviewersOfFinalDecision(journal.id, MANUSCRIPT_STATUS.DECLINED)

  await logAdminAction(event, {
    action: 'manuscript_declined',
    resourceType: 'journal',
    resourceId: journal.id,
    description: `Declined manuscript "${journal.title}"`,
    metadata: { status: MANUSCRIPT_STATUS.DECLINED }
  })

  return { ok: true }
})
