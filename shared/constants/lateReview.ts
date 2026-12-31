import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'
import { REVIEWER_STATUS } from '#shared/constants/reviewerStatus'

/**
 * Late review after approval, and the editor standing in for a late reviewer
 * (owner decisions 2026-12-31; docs/tasks/20261231_late-review-after-approval).
 * Pure rules only, so they are testable without a database.
 */
export const LATE_REVIEW_STATE = {
  /** A reviewer raised a concern after approval; the editor must decide. Blocks publishing. */
  PENDING: 'pending',
  /** The editor sent the concern to the author; the corrected version may be approved directly. */
  WITH_AUTHOR: 'with_author'
} as const

export type LateReviewState = typeof LATE_REVIEW_STATE[keyof typeof LATE_REVIEW_STATE]

const APPROVED_STATUSES: readonly string[] = [MANUSCRIPT_STATUS.APPROVED, MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT]

/** Approved but not yet published (published manuscripts have their own status). */
export function isApprovedNotPublished(approvalStatus: string) {
  return APPROVED_STATUSES.includes(approvalStatus)
}

/**
 * A review submitted after approval raises a concern unless it recommends acceptance.
 * Change suggestions after approval always raise one (see request-change.post.ts).
 */
export function lateReviewRaisesConcern(approvalStatus: string, recommendation: string | null | undefined) {
  return isApprovedNotPublished(approvalStatus) && (recommendation ?? '').toLowerCase() !== 'accept'
}

/** Publishing (hand-off and the publish itself) waits while a late concern is undecided. */
export function lateReviewBlocksPublishing(lateReviewState: string | null | undefined) {
  return lateReviewState === LATE_REVIEW_STATE.PENDING
}

interface StandInReviewer {
  status: string
  reviewDeadline: Date | string | null
}

/**
 * The editor may decide in place of reviewers who are late: at least one review is
 * completed, and no reviewer is still within their deadline. Declined reviewers are
 * unavailable; a reviewer without a deadline is never treated as late.
 */
export function editorMayStandIn(reviewers: StandInReviewer[], now: Date = new Date()) {
  const completed = reviewers.filter(item => item.status === REVIEWER_STATUS.REVIEWED).length
  if (completed < 1) return false

  const outstanding = reviewers.filter(item =>
    item.status === REVIEWER_STATUS.PENDING || item.status === REVIEWER_STATUS.IN_PROGRESS)

  return outstanding.every((item) => {
    if (!item.reviewDeadline) return false
    return new Date(item.reviewDeadline).getTime() < now.getTime()
  })
}

/**
 * Whether the approval minimum is met: the usual completed-review count, a corrected
 * version after a late concern (its earlier accepts still count), or a stand-in decision.
 */
export function approvalMinimumMet(input: {
  completedReviews: number
  minimum: number
  lateReviewState: string | null | undefined
  reviewers: StandInReviewer[]
  now?: Date
}) {
  return input.completedReviews >= input.minimum
    || input.lateReviewState === LATE_REVIEW_STATE.WITH_AUTHOR
    || editorMayStandIn(input.reviewers, input.now)
}
