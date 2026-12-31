// Plain-language refusals for actions tried at the wrong stage (project rule: academics never
// see raw values like `under_peer_review`). Used by assertManuscriptStatus / assertReviewerStatus.
import { MANUSCRIPT_STATUS_LABELS, isManuscriptStatus } from './manuscriptStatus'
import { REVIEWER_STATUS, isReviewerStatus } from './reviewerStatus'

const REFRESH = 'Please refresh the page to see where it stands now.'

/** "This manuscript is at the "Declined" stage, so publishing is not possible right now. …" */
export function manuscriptStageRefusal(currentStatus: string, action: string): string {
  const stage = isManuscriptStatus(currentStatus) ? MANUSCRIPT_STATUS_LABELS[currentStatus] : null
  return stage
    ? `This manuscript is at the "${stage}" stage, so ${action} is not possible right now. ${REFRESH}`
    : `${capitalise(action)} is not possible for this manuscript right now. ${REFRESH}`
}

const REVIEW_STAGE: Record<string, string> = {
  [REVIEWER_STATUS.PENDING]: 'This review invitation has not been accepted yet',
  [REVIEWER_STATUS.IN_PROGRESS]: 'This review is already under way',
  [REVIEWER_STATUS.DECLINED]: 'This review invitation was declined',
  [REVIEWER_STATUS.REVIEWED]: 'This review has already been sent'
}

/** "This review has already been sent, so suggesting changes is not possible. …" */
export function reviewStageRefusal(currentStatus: string, action: string): string {
  const stage = isReviewerStatus(currentStatus) ? REVIEW_STAGE[currentStatus] : null
  return stage
    ? `${stage}, so ${action} is not possible. ${REFRESH}`
    : `${capitalise(action)} is not possible for this review right now. ${REFRESH}`
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
