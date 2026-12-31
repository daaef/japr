import assert from 'node:assert/strict'
import test from 'node:test'
import { isPubliclyVisibleJournal, projectJournalForViewer } from '../server/utils/journal-visibility'
import { MANUSCRIPT_STATUS } from '../shared/constants/manuscriptStatus'

function buildJournal(overrides: Record<string, unknown> = {}) {
  return {
    id: 'journal-id',
    title: 'Policy Review',
    userId: 'author-user-id',
    approvalStatus: MANUSCRIPT_STATUS.PUBLISHED,
    isDraft: false,
    isActive: true,
    reviewers: [
      { userId: 'reviewer-1', fullname: 'Reviewer One' },
      { userId: 'reviewer-2', fullname: 'Reviewer Two' }
    ],
    reviewersRatings: [{ userId: 'reviewer-1', rating: 5 }],
    createdBy: { userId: 'author-user-id', email: 'author@example.com' },
    updatedBy: { userId: 'editor-user-id' },
    approvedBy: { userId: 'editor-user-id' },
    declinedBy: null,
    searchVector: 'policy review searchable text',
    journalUrl: 'manuscripts/tz4a98xxat96iws9zmbrgj3a.pdf',
    journalFormat: '.pdf',
    changeRequests: [
      { field: 'title', suggested_change: 'New title', reviewer_id: 'reviewer-user-id', status: 'pending' }
    ],
    ...overrides
  }
}

test('isPubliclyVisibleJournal is true only for active, non-draft, publicly-listed statuses', () => {
  assert.equal(isPubliclyVisibleJournal(buildJournal()), true)
  assert.equal(isPubliclyVisibleJournal(buildJournal({ isDraft: true })), false)
  assert.equal(isPubliclyVisibleJournal(buildJournal({ isActive: false })), false)
  assert.equal(isPubliclyVisibleJournal(buildJournal({ approvalStatus: MANUSCRIPT_STATUS.DESK_REVIEW })), false)
  assert.equal(isPubliclyVisibleJournal(buildJournal({ approvalStatus: MANUSCRIPT_STATUS.DECLINED })), false)
})

test('projectJournalForViewer("public") strips reviewer identities and internal editorial metadata', () => {
  const projected = projectJournalForViewer(buildJournal(), 'public')

  for (const key of ['reviewers', 'reviewersRatings', 'createdBy', 'updatedBy', 'approvedBy', 'declinedBy', 'searchVector', 'journalUrl', 'journalFormat']) {
    assert.equal(Object.hasOwn(projected, key), false, `expected "${key}" to be stripped`)
  }
  assert.equal(projected.title, 'Policy Review')
})

test('projectJournalForViewer never exposes the storage key to non-editors, only a file indicator', () => {
  for (const role of ['public', 'owner', 'reviewer'] as const) {
    const projected = projectJournalForViewer(buildJournal(), role)

    assert.equal(Object.hasOwn(projected, 'journalUrl'), false, `expected "${role}" projection to strip journalUrl`)
    assert.equal(projected.hasManuscriptFile, true, `expected "${role}" projection to indicate the file exists`)
  }
})

test('projectJournalForViewer reports hasManuscriptFile: false when no file is attached', () => {
  for (const role of ['public', 'owner', 'reviewer'] as const) {
    const projected = projectJournalForViewer(buildJournal({ journalUrl: null }), role)

    assert.equal(projected.hasManuscriptFile, false, `expected "${role}" projection to report no file`)
  }
})

test('projectJournalForViewer("owner") anonymizes reviewers and scrubs changeRequests actor ids', () => {
  const projected = projectJournalForViewer(buildJournal(), 'owner')

  assert.deepEqual(projected.reviewers, [{ id: 'Reviewer 1' }, { id: 'Reviewer 2' }])
  const [request] = projected.changeRequests as Array<Record<string, unknown>>
  assert.equal(Object.hasOwn(request, 'reviewer_id'), false)
  // owner view is an allow-list (sign-off fix 2): internal metadata stays on the server
  assert.equal(Object.hasOwn(projected, 'createdBy'), false)
  assert.equal(Object.hasOwn(projected, 'reviewersRatings'), false)
})

test('projectJournalForViewer("reviewer") strips co-reviewer identities and ratings', () => {
  const projected = projectJournalForViewer(buildJournal(), 'reviewer')

  assert.deepEqual(projected.reviewers, [{ id: 'Reviewer 1' }, { id: 'Reviewer 2' }])
  assert.deepEqual(projected.reviewersRatings, [])
})

test('projectJournalForViewer("editor") returns the row unchanged', () => {
  const journal = buildJournal()
  const projected = projectJournalForViewer(journal, 'editor')

  assert.equal(projected, journal)
  assert.equal(projected.journalUrl, 'manuscripts/tz4a98xxat96iws9zmbrgj3a.pdf')
})

test('public projection is an allow-list: no editor notes or decision comments (sign-off fix 3)', () => {
  const projected = projectJournalForViewer(
    { ...buildJournal(), approvalComments: ['x'], managingEditorNotice: 'n', editorDecisionComment: 'c' },
    'public'
  ) as Record<string, unknown>
  for (const key of ['approvalComments', 'managingEditorNotice', 'editorDecisionComment', 'changeRequests']) {
    assert.equal(key in projected, false, key)
  }
})

test('public projection carries no account identifiers (MVP run B8-04)', () => {
  const projected = projectJournalForViewer(buildJournal(), 'public') as Record<string, unknown>
  assert.equal('userId' in projected, false)
  // The signed-in author still gets it, so the page can recognise them.
  const owner = projectJournalForViewer(buildJournal(), 'owner') as Record<string, unknown>
  assert.equal(owner.userId, 'author-user-id')
})

test('reviewer sees only their own change requests and no editor decision', () => {
  const journal = {
    ...buildJournal(),
    editorDecisionComment: 'secret',
    changeRequests: [
      { field: 'title', reviewer_id: 'me', status: 'pending' },
      { field: 'abstract', reviewer_id: 'other', status: 'pending' }
    ]
  }
  const projected = projectJournalForViewer(journal, 'reviewer', 'me') as Record<string, unknown>
  assert.equal('editorDecisionComment' in projected, false)
  assert.deepEqual(projected.changeRequests, [{ field: 'title', reviewer_id: 'me', status: 'pending' }])
  const unknown = projectJournalForViewer(journal, 'reviewer') as Record<string, unknown>
  assert.deepEqual(unknown.changeRequests, [])
})

test('reviewer view carries no author account id (blind review)', () => {
  const projected = projectJournalForViewer(buildJournal(), 'reviewer', 'me') as Record<string, unknown>
  assert.equal('userId' in projected, false)
})

test('author does not see a late reviewer suggestion while the editor decides', () => {
  const journal = {
    ...buildJournal(),
    lateReviewState: 'pending',
    changeRequests: [
      { field: 'title', reviewer_id: 'r3', status: 'pending' },
      { field: 'abstract', reviewer_id: 'r1', status: 'resolved' },
      { details: 'Editor note', createdAt: '2026-12-31' }
    ]
  }
  const owner = projectJournalForViewer(journal, 'owner') as { changeRequests: Array<Record<string, unknown>> }
  assert.deepEqual(owner.changeRequests.map(item => item.field ?? item.details), ['abstract', 'Editor note'])
  const afterDecision = projectJournalForViewer({ ...journal, lateReviewState: 'with_author' }, 'owner') as { changeRequests: unknown[] }
  assert.equal(afterDecision.changeRequests.length, 3)
})
