import { db } from '#server/db/client'
import { isJournalUuid } from '#server/utils/journal-resolve'
import { splitReviewerRounds } from '#server/utils/journalWorkflow'

interface AuthorReviewerSource {
  comment: string | null
  criteriaRatings: {
    originality: number
    methodology: number
    significance: number
    clarity: number
    literatureReview: number
    dataAnalysis: number
  } | null
  recommendation: string | null
  status: string
  reviewSubmittedAt: Date | null
}

export interface AuthorReviewerView {
  id: string
  recommendation: string | null
  comment: string | null
  criteriaRatings: AuthorReviewerSource['criteriaRatings']
  status: string
  reviewSubmittedAt: Date | null
}

export function toAuthorReviewerView<T extends AuthorReviewerSource>(
  reviewer: T,
  index: number
): AuthorReviewerView {
  return {
    id: `Reviewer ${index + 1}`,
    recommendation: reviewer.recommendation,
    comment: reviewer.comment,
    criteriaRatings: reviewer.criteriaRatings,
    status: reviewer.status,
    reviewSubmittedAt: reviewer.reviewSubmittedAt
  }
}

// Allow-list (sign-off fix 2): only fields the author wrote or needs to follow their
// submission. Everything else on the row (ratings, approval comments, managing-editor
// notices, approvedBy/declinedBy, storage key, search index) stays on the server.
const AUTHOR_JOURNAL_FIELDS = [
  'id', 'title', 'author', 'slug', 'description', 'abstract', 'coverImage', 'isActive',
  'journalFormat', 'journalLanguage', 'approvalStatus', 'currentReviewRound',
  'editorDecisionDate', 'editorDecisionComment', 'metaTitle', 'metaKeywords',
  'metaDescription', 'institution', 'country', 'license', 'userId', 'categoryId',
  'subCategoryId', 'subSubCategoryId', 'approvedAt', 'publishedAt', 'accept', 'agree',
  'isDraft', 'createdAt', 'updatedAt'
] as const

type AuthorJournalField = (typeof AUTHOR_JOURNAL_FIELDS)[number]

function pickFields<T extends object, K extends string>(source: T, keys: readonly K[]) {
  const out: Partial<Record<K, unknown>> = {}
  for (const key of keys) {
    if (key in source) out[key] = (source as Record<string, unknown>)[key]
  }
  return out as Pick<T, Extract<keyof T, K>>
}

export function sanitizeJournalForAuthor<T extends { reviewers?: unknown, changeRequests?: unknown, journalUrl?: unknown, lateReviewState?: unknown }>(journal: T) {
  const { journalUrl } = journal
  const rest = pickFields(journal, AUTHOR_JOURNAL_FIELDS as readonly AuthorJournalField[])
  const reviewerLabels = Array.isArray(journal.reviewers)
    ? journal.reviewers.map((_, index) => ({ id: `Reviewer ${index + 1}` }))
    : []

  // changeRequests entries carry the acting reviewer's raw user id (reviewer_id) —
  // strip it before this ever reaches the author it was written about.
  // While a late reviewer concern waits for the editor (late_review_state 'pending'), the
  // reviewers' open suggestions are the editor's to weigh, not the author's to act on yet.
  const lateConcernPending = journal.lateReviewState === 'pending'
  const scrubbedChangeRequests = Array.isArray(journal.changeRequests)
    ? journal.changeRequests.filter(request => !(lateConcernPending
        && request && typeof request === 'object'
        && (request as Record<string, unknown>).status === 'pending'
        && (request as Record<string, unknown>).reviewer_id)).map((request) => {
        if (!request || typeof request !== 'object') {
          return request
        }
        const { reviewer_id: _reviewerId, ...rest } = request as Record<string, unknown>
        return rest
      })
    : journal.changeRequests

  return {
    ...rest,
    reviewers: reviewerLabels,
    changeRequests: scrubbedChangeRequests,
    // The raw storage key never leaves the server for non-editors; the owner UI only
    // needs to know a file exists to render the (separately authz'd) download button.
    hasManuscriptFile: Boolean(journalUrl)
  }
}

// Version rows carry the file's storage key and raw change requests; the author's
// history list only needs these fields plus whether a file exists.
const AUTHOR_VERSION_FIELDS = ['id', 'journalId', 'versionNumber', 'title', 'abstract', 'changesSummary', 'status', 'createdAt'] as const

export function sanitizeVersionForAuthor<T extends { journalUrl?: unknown }>(version: T) {
  return {
    ...pickFields(version, AUTHOR_VERSION_FIELDS),
    hasFile: Boolean(version.journalUrl)
  }
}

/** Same as sanitizeVersionForAuthor plus the manuscript text, for the single-version and compare views. */
export function sanitizeVersionWithContentForAuthor<T extends { journalUrl?: unknown, content?: unknown }>(version: T) {
  return { ...sanitizeVersionForAuthor(version), content: version.content }
}

export async function getJournalById(id: string) {
  // A manuscript address that isn't a valid id can't match anything; answering "not found"
  // here stops it reaching the database, which refused it with a server error.
  if (!isJournalUuid(id)) return undefined
  return db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.id, id)
  })
}

export async function getJournalBySlug(slug: string) {
  return db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.slug, slug)
  })
}

export async function getJournalDetails(id: string) {
  const journal = await getJournalById(id)

  if (!journal) {
    return null
  }

  const categoryId = journal.categoryId
  const subCategoryId = journal.subCategoryId
  const subSubCategoryId = journal.subSubCategoryId

  const [versions, reviewerRows, category, subCategory, subSubCategory] = await Promise.all([
    db.query.manuscriptVersions.findMany({
      where: (table, { eq }) => eq(table.journalId, journal.id)
    }),
    // Every round's rows; split below into the current round (what counts) and prior
    // rounds (audit history). Consumers that compute quorum/consensus must use
    // `reviewers`, never `reviewerHistory` — see docs/tasks/20260726_review-rounds (F-A).
    db.query.reviewers.findMany({
      where: (table, { eq }) => eq(table.journalId, journal.id)
    }),
    categoryId
      ? db.query.categories.findFirst({ where: (table, { eq }) => eq(table.id, categoryId) })
      : null,
    subCategoryId
      ? db.query.subCategories.findFirst({ where: (table, { eq }) => eq(table.id, subCategoryId) })
      : null,
    subSubCategoryId
      ? db.query.subSubCategories.findFirst({ where: (table, { eq }) => eq(table.id, subSubCategoryId) })
      : null
  ])

  // `reviewers` is deliberately the CURRENT round only, so any consumer that forgets
  // rounds exist still gets the correct answer by default. Superseded rounds are
  // available explicitly as `reviewerHistory` for audit/history views.
  const rounds = splitReviewerRounds(reviewerRows, journal.currentReviewRound)

  return {
    journal,
    category,
    subCategory,
    subSubCategory,
    versions,
    reviewers: rounds.current,
    reviewerHistory: rounds.history
  }
}

export async function getAuthorSubmissionDetails(id: string) {
  const details = await getJournalDetails(id)

  if (!details) {
    return null
  }

  return {
    journal: sanitizeJournalForAuthor(details.journal),
    versions: details.versions.map(sanitizeVersionForAuthor),
    reviewers: details.reviewers.map(toAuthorReviewerView)
  }
}

export async function getReviewerAssignmentById(id: string) {
  return db.query.reviewers.findFirst({
    where: (table, { eq }) => eq(table.id, id)
  })
}
