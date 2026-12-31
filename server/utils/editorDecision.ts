import { eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { journals, users } from '#server/db/schema'
import { sendDecisionEmail } from '#server/utils/email'
import { APPROVAL_MIN_REVIEWS, assertManuscriptStatus } from '#server/utils/journalWorkflow'
import { notifyReviewersOfFinalDecision } from '#server/utils/manuscriptStatusNotifications'
import { approvalMinimumMet } from '#shared/constants/lateReview'
import { createNotification } from '#server/utils/notifications'
import { sendIfEmailAllowed } from '#server/utils/notificationPreferences'
import type { getJournalById } from '#server/utils/submissions'
import { MANUSCRIPT_STATUS, type ManuscriptStatus } from '#shared/constants/manuscriptStatus'
import { REVIEWER_STATUS } from '#shared/constants/reviewerStatus'

export type JournalRow = NonNullable<Awaited<ReturnType<typeof getJournalById>>>

export interface ApproveManuscriptInput {
  journal: JournalRow
  /** The managing editor performing the approval (kept for callers; no longer written to public comments). */
  actorUserId: string
  comment?: string | null
  /** Per-endpoint allowed starting statuses (F-D keeps this a parameter, not shared). */
  allowedStatuses: ManuscriptStatus[]
  /** Used only in the assertManuscriptStatus error message. */
  action: string
  /** Text stored/emailed when the editor supplies no comment. */
  defaultComment: string
}

export interface ApproveManuscriptResult {
  finalStatus: typeof MANUSCRIPT_STATUS.APPROVED | typeof MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT
}

/**
 * The single path to `approved` / `approved_with_comment` (F-D). Before this,
 * approve.post.ts and send-approval-notice.post.ts each implemented their own version of
 * "approve this manuscript": one enforced the >=3 completed-review quorum but wrote no
 * journalComments/managingEditorNoticeSentAt; the other wrote both but never checked the
 * quorum. Same terminal state, two different guards and two different audit trails,
 * decided by which endpoint the editor happened to call. Both endpoints are now thin
 * wrappers around this function, so a manuscript can only reach `approved` through one
 * set of checks and one set of side effects.
 *
 * `allowedStatuses` stays a parameter — the two endpoints intentionally accept different
 * starting statuses (approve.post.ts also allows REVIEWED; send-approval-notice.post.ts
 * only allows READY_FOR_MANAGING_EDITOR_NOTICE) — but the quorum check, the DB write, the
 * journalComments row, the author email/notification, and the reviewer outcome
 * notification are now identical regardless of which endpoint is called.
 */
export async function approveManuscript(input: ApproveManuscriptInput): Promise<ApproveManuscriptResult> {
  const { journal, actorUserId: _actorUserId, comment, allowedStatuses, action, defaultComment } = input

  assertManuscriptStatus(journal.approvalStatus, allowedStatuses, action)

  // Count only genuinely completed reviews, scoped to the CURRENT round (F-A): a
  // declined reviewer also has reviewSubmittedAt set, and a completed review from a
  // superseded round must not satisfy a fresh round's quorum.
  const roundReviewers = await db.query.reviewers.findMany({
    where: (table, { and, eq: eqFn }) => and(
      eqFn(table.journalId, journal.id),
      eqFn(table.roundNumber, journal.currentReviewRound)
    ),
    columns: { status: true, reviewDeadline: true }
  })
  const completedReviews = roundReviewers.filter(item => item.status === REVIEWER_STATUS.REVIEWED).length

  // Two completed reviews, or a corrected version after a late concern, or the editor
  // standing in for reviewers past their deadline (owner decisions 2026-12-31).
  if (!approvalMinimumMet({
    completedReviews,
    minimum: APPROVAL_MIN_REVIEWS,
    lateReviewState: journal.lateReviewState,
    reviewers: roundReviewers
  })) {
    throw createError({
      statusCode: 409,
      statusMessage: `At least ${APPROVAL_MIN_REVIEWS} reviews must be completed before this manuscript can be approved, unless the remaining reviewers are past their deadline.`
    })
  }

  const finalStatus = comment ? MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT : MANUSCRIPT_STATUS.APPROVED

  await db
    .update(journals)
    .set({
      approvalStatus: finalStatus,
      editorDecisionComment: comment ?? defaultComment,
      editorDecisionDate: new Date(),
      approvedAt: new Date(),
      managingEditorNoticeSentAt: new Date(),
      lateReviewState: null,
      updatedAt: new Date()
    })
    .where(eq(journals.id, journal.id))

  // No public comment row (sign-off fix 3): journalComments are shown on the public article
  // with the writer's name, and the managing editor must stay anonymous to the public. The
  // author still receives the decision through editorDecisionComment and the email below.

  const author = await db.query.users.findFirst({
    where: eq(users.id, journal.userId),
    columns: { email: true, fullname: true }
  })

  if (author) {
    try {
      await sendIfEmailAllowed(journal.userId, 'manuscript_status', () =>
        sendDecisionEmail(author.email, author.fullname, journal.title, finalStatus, comment ?? defaultComment)
      )
    } catch (error) {
      console.error('Failed to send approval email:', error)
    }
  }

  await createNotification({
    userId: journal.userId,
    type: 'journal-approved',
    data: {
      title: 'Manuscript approved',
      journalId: journal.id,
      message: `${journal.title} has been approved for publication.`,
      action_url: `/author/submissions/${journal.id}`
    }
  })

  // Reviewers who completed a review never learned the outcome (F13d).
  await notifyReviewersOfFinalDecision(journal.id, finalStatus)

  return { finalStatus }
}
