import { eq } from 'drizzle-orm'
import { readBody } from 'h3'
import { z } from 'zod'
import { db } from '#server/db/client'
import { journals, users } from '#server/db/schema'
import { assertManuscriptStatus, getCurrentRoundReviewers } from '#server/utils/journalWorkflow'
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
  const body = bodySchema.parse(await readBody(event))

  if (!uuid) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'Journal not found.' })
  }

  // UNDER_PEER_REVIEW only when the editor stands in for reviewers past their deadline
  // (owner decision 2026-12-31): at least one review in, nobody still within their time.
  const roundReviewers = await getCurrentRoundReviewers(journal.id, journal.currentReviewRound)
  assertManuscriptStatus(
    journal.approvalStatus,
    [
      MANUSCRIPT_STATUS.REVIEWED, MANUSCRIPT_STATUS.READY_FOR_MANAGING_EDITOR_NOTICE,
      ...(editorMayStandIn(roundReviewers) ? [MANUSCRIPT_STATUS.UNDER_PEER_REVIEW] : []),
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
