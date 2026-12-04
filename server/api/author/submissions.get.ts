import { and, count, desc, eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { reviewers } from '#server/db/schema'
import { requireAuthor } from '#server/utils/permissions'

export default defineEventHandler(async (event) => {
  const session = await requireAuthor(event)

  // Allow-list (sign-off fix 2): the journal row also holds reviewer identities, ratings,
  // change requests and storage keys. Authors must never receive those, even unseen.
  const journals = await db.query.journals.findMany({
    columns: {
      id: true,
      slug: true,
      title: true,
      abstract: true,
      approvalStatus: true,
      categoryId: true,
      country: true,
      editorDecisionComment: true,
      currentReviewRound: true,
      createdAt: true,
      updatedAt: true
    },
    where: (table, { eq }) => eq(table.userId, session.user.id),
    orderBy: (table) => [desc(table.updatedAt)]
  })

  const submissions = await Promise.all(journals.map(async (journal) => {
    const categoryId = journal.categoryId
    const [category, reviewerCountRows] = await Promise.all([
      categoryId
        ? db.query.categories.findFirst({ where: (table, { eq }) => eq(table.id, categoryId) })
        : null,
      // Current round only — an author looking at a revised manuscript should see how many
      // reviewers are on the new round, not a total inflated by the previous round's rows.
      db.select({ value: count() }).from(reviewers).where(and(
        eq(reviewers.journalId, journal.id),
        eq(reviewers.roundNumber, journal.currentReviewRound)
      ))
    ])

    const { currentReviewRound: _round, ...visible } = journal
    return {
      ...visible,
      categoryName: category?.name ?? null,
      reviewerCount: reviewerCountRows[0]?.value ?? 0
    }
  }))

  return { submissions }
})
