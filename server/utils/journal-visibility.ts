import { sanitizeJournalForAuthor } from '#server/utils/submissions'
import { PUBLIC_MANUSCRIPT_STATUSES } from '#shared/constants/manuscriptStatus'

export type JournalViewerRole = 'public' | 'owner' | 'reviewer' | 'editor'

export interface JournalVisibilityFields {
  id: string
  userId: string
  approvalStatus: string
  isDraft: boolean
  isActive: boolean
}

/** Whether a manuscript is visible to an anonymous/unrelated viewer, independent of role. */
export function isPubliclyVisibleJournal(journal: JournalVisibilityFields): boolean {
  return journal.isActive
    && !journal.isDraft
    && PUBLIC_MANUSCRIPT_STATUSES.some(status => status === journal.approvalStatus)
}

/** Anonymizes a denormalized reviewer-identity list the same way for author and reviewer viewers. */
function anonymizeReviewerList(reviewers: unknown): Array<{ id: string }> {
  return Array.isArray(reviewers)
    ? reviewers.map((_, index) => ({ id: `Reviewer ${index + 1}` }))
    : []
}

// Reviewer allow-list (sign-off fix 2): the author's fields minus the editor's decision,
// and minus the author's account id (blind review; review.vue never reads it).
const REVIEWER_HIDDEN_FIELDS = ['userId', 'editorDecisionComment', 'editorDecisionDate', 'approvedAt'] as const

/**
 * Reviewer view: no editor notes or decision, no ratings, no storage key, and only the
 * reviewer's OWN change requests (with their reviewer_id kept, which review.vue matches on).
 * Other reviewers' requests never reach them. Unknown viewer -> no change requests at all.
 */
function sanitizeJournalForReviewer<T extends { reviewers?: unknown, reviewersRatings?: unknown, changeRequests?: unknown, journalUrl?: unknown }>(journal: T, viewerUserId?: string) {
  const base = Object.fromEntries(
    Object.entries(sanitizeJournalForAuthor(journal)).filter(([key]) => !(REVIEWER_HIDDEN_FIELDS as readonly string[]).includes(key))
  )
  const ownRequests = viewerUserId && Array.isArray(journal.changeRequests)
    ? journal.changeRequests.filter(request =>
        !!request && typeof request === 'object' && (request as Record<string, unknown>).reviewer_id === viewerUserId)
    : []
  return {
    ...(base as ReturnType<typeof sanitizeJournalForAuthor<T>>),
    changeRequests: ownRequests,
    reviewers: anonymizeReviewerList(journal.reviewers),
    reviewersRatings: []
  }
}

// Columns the public projection must never carry (also the type constraint for callers).
type PublicExcludedKey = 'userId' | 'reviewers' | 'reviewersRatings' | 'createdBy' | 'updatedBy' | 'approvedBy' | 'declinedBy' | 'searchVector' | 'journalUrl' | 'journalFormat'

// Allow-list (sign-off fix 3): the published article's own metadata only. Editor notes,
// decision comments, change requests, approval data and the storage key never go public.
const PUBLIC_JOURNAL_FIELDS = [
  'id', 'title', 'author', 'slug', 'description', 'abstract', 'coverImage', 'isActive', 'isDraft',
  'journalLanguage', 'approvalStatus', 'metaTitle', 'metaKeywords', 'metaDescription',
  // No userId: the public never needs the author's account id; the signed-in author gets
  // it through the 'owner' projection, which is what [slug].vue's isAuthor check uses.
  'institution', 'country', 'license', 'categoryId', 'subCategoryId',
  'subSubCategoryId', 'publishedAt', 'createdAt', 'updatedAt'
] as const

/** The canonical public projection — never leak reviewer identities or internal editorial metadata. */
function projectJournalForPublic<T extends Record<PublicExcludedKey, unknown>>(journal: T) {
  const visible: Record<string, unknown> = {}
  for (const key of PUBLIC_JOURNAL_FIELDS) {
    if (key in journal) visible[key] = (journal as Record<string, unknown>)[key]
  }
  // Public viewers still need to know a file exists (download is separately authorised),
  // but never the storage key itself.
  return {
    ...(visible as Omit<T, PublicExcludedKey | 'approvalComments' | 'managingEditorNotice' | 'changeRequests' | 'editorDecisionComment'>),
    hasManuscriptFile: Boolean(journal.journalUrl)
  }
}

/**
 * Single source of truth for what a `journals` row exposes to a given viewer. Pure —
 * takes an already-resolved role, does no I/O, so it's independently testable. Deliberately
 * has no h3/session/db imports (see journal-viewer-role.ts for role resolution) so this
 * module stays importable from plain `tsx --test`, not just inside Nuxt's own runtime.
 */
export function projectJournalForViewer<T extends Record<PublicExcludedKey, unknown>>(
  journal: T,
  role: JournalViewerRole,
  viewerUserId?: string
) {
  switch (role) {
    case 'editor':
      return journal
    case 'owner':
      return sanitizeJournalForAuthor(journal)
    case 'reviewer':
      return sanitizeJournalForReviewer(journal, viewerUserId)
    case 'public':
    default:
      return projectJournalForPublic(journal)
  }
}
