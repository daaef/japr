import assert from 'node:assert/strict'
import test from 'node:test'
import {
  LATE_REVIEW_STATE,
  approvalMinimumMet,
  editorMayStandIn,
  lateReviewBlocksPublishing,
  lateReviewRaisesConcern
} from '../shared/constants/lateReview'
import { canTransitionManuscriptStatus, MANUSCRIPT_STATUS } from '../shared/constants/manuscriptStatus'

const now = new Date('2026-12-31T12:00:00Z')
const past = new Date('2026-12-20T12:00:00Z')
const future = new Date('2027-01-10T12:00:00Z')

test('a late review raises a concern only on an approved manuscript and only when not an accept', () => {
  assert.equal(lateReviewRaisesConcern(MANUSCRIPT_STATUS.APPROVED, 'major_revision'), true)
  assert.equal(lateReviewRaisesConcern(MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT, 'reject'), true)
  assert.equal(lateReviewRaisesConcern(MANUSCRIPT_STATUS.APPROVED, 'accept'), false)
  assert.equal(lateReviewRaisesConcern(MANUSCRIPT_STATUS.APPROVED, 'Accept'), false)
  assert.equal(lateReviewRaisesConcern(MANUSCRIPT_STATUS.UNDER_PEER_REVIEW, 'reject'), false)
  assert.equal(lateReviewRaisesConcern(MANUSCRIPT_STATUS.PUBLISHED, 'reject'), false)
})

test('only an undecided late concern blocks publishing', () => {
  assert.equal(lateReviewBlocksPublishing(LATE_REVIEW_STATE.PENDING), true)
  assert.equal(lateReviewBlocksPublishing(LATE_REVIEW_STATE.WITH_AUTHOR), false)
  assert.equal(lateReviewBlocksPublishing(null), false)
})

test('editor may stand in: one review in and every other reviewer past their deadline or declined', () => {
  assert.equal(editorMayStandIn([
    { status: 'reviewed', reviewDeadline: past },
    { status: 'in-progress', reviewDeadline: past },
    { status: 'declined', reviewDeadline: null }
  ], now), true)
})

test('editor may not stand in while a reviewer is still within their deadline, has none, or no review is in', () => {
  assert.equal(editorMayStandIn([
    { status: 'reviewed', reviewDeadline: past },
    { status: 'in-progress', reviewDeadline: future }
  ], now), false)
  assert.equal(editorMayStandIn([
    { status: 'reviewed', reviewDeadline: past },
    { status: 'pending', reviewDeadline: null }
  ], now), false)
  assert.equal(editorMayStandIn([
    { status: 'in-progress', reviewDeadline: past },
    { status: 'pending', reviewDeadline: past }
  ], now), false)
})

test('approval minimum: two reviews, a corrected version, or a stand-in', () => {
  const base = { minimum: 2, now }
  assert.equal(approvalMinimumMet({ ...base, completedReviews: 2, lateReviewState: null, reviewers: [] }), true)
  assert.equal(approvalMinimumMet({ ...base, completedReviews: 0, lateReviewState: LATE_REVIEW_STATE.WITH_AUTHOR, reviewers: [] }), true)
  assert.equal(approvalMinimumMet({ ...base, completedReviews: 1, lateReviewState: null, reviewers: [
    { status: 'reviewed', reviewDeadline: past }, { status: 'in-progress', reviewDeadline: past }
  ] }), true)
  assert.equal(approvalMinimumMet({ ...base, completedReviews: 1, lateReviewState: null, reviewers: [
    { status: 'reviewed', reviewDeadline: past }, { status: 'in-progress', reviewDeadline: future }
  ] }), false)
  // An undecided concern is not a free pass to re-approve.
  assert.equal(approvalMinimumMet({ ...base, completedReviews: 0, lateReviewState: LATE_REVIEW_STATE.PENDING, reviewers: [] }), false)
})

test('status table allows sending an approved manuscript back, but never lets the automatic check approve from in progress', () => {
  assert.equal(canTransitionManuscriptStatus(MANUSCRIPT_STATUS.APPROVED, MANUSCRIPT_STATUS.CHANGES_REQUESTED), true)
  assert.equal(canTransitionManuscriptStatus(MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT, MANUSCRIPT_STATUS.CHANGES_REQUESTED), true)
  // The 2-of-3 automatic approval reads this table; a corrected version needs an editor.
  assert.equal(canTransitionManuscriptStatus(MANUSCRIPT_STATUS.IN_PROGRESS, MANUSCRIPT_STATUS.APPROVED), false)
  assert.equal(canTransitionManuscriptStatus(MANUSCRIPT_STATUS.PUBLISHED, MANUSCRIPT_STATUS.CHANGES_REQUESTED), false)
})
