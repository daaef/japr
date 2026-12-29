import { and, eq, sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { db } from '#server/db/client'
import { journals, manuscriptVersions, reviewers, users } from '#server/db/schema'
import { logAdminAction } from './adminAudit'
import { assertAdminRule, assertKeepsAnAdmin } from './adminGuard'
import { deletionBlockReason, isTestAccount } from './accountDeletion'

async function counts(userId: string) {
  const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0
  const count = sql<number>`count(*)::int`
  return Promise.all([
    n(db.select({ n: count }).from(journals).where(eq(journals.userId, userId))),
    n(db.select({ n: count }).from(manuscriptVersions).where(eq(manuscriptVersions.createdBy, userId))),
    n(db.select({ n: count }).from(reviewers).where(eq(reviewers.userId, userId))),
    // Reviews and versions this account made on manuscripts owned by real (non-test) people.
    n(db.select({ n: count }).from(reviewers)
      .innerJoin(journals, eq(reviewers.journalId, journals.id))
      .innerJoin(users, eq(journals.userId, users.id))
      .where(and(eq(reviewers.userId, userId), eq(users.isTestAccount, false)))),
    n(db.select({ n: count }).from(manuscriptVersions)
      .innerJoin(journals, eq(manuscriptVersions.journalId, journals.id))
      .innerJoin(users, eq(journals.userId, users.id))
      .where(and(eq(manuscriptVersions.createdBy, userId), eq(users.isTestAccount, false))))
  ])
}

// Permanently deletes one account. Real accounts only when they have no manuscripts or
// reviews; test accounts with everything they own (database rules cascade the delete).
// Caller must already have checked the 'user:delete' permission.
export async function deleteUserAccount(event: H3Event, actorId: string, targetId: string) {
  await assertAdminRule(event, actorId, { targetUserId: targetId })

  const existing = await db.query.users.findFirst({ where: (t, { eq }) => eq(t.id, targetId) })
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'This person no longer exists. Refresh the page.' })
  }

  await assertKeepsAnAdmin(targetId)

  const isTest = isTestAccount(existing)
  const [manuscripts, versions, reviews, realReviews, realVersions] = await counts(targetId)

  const reason = deletionBlockReason({
    isSelf: actorId === targetId,
    isTest,
    isLastAdmin: false, // assertKeepsAnAdmin above already refused that case
    manuscripts: manuscripts + versions,
    reviews,
    workOnRealManuscripts: realReviews + realVersions
  })
  if (reason) {
    throw createError({ statusCode: 409, statusMessage: reason })
  }

  await db.delete(users).where(eq(users.id, targetId))

  const { passwordHash: _hidden, ...safe } = existing
  await logAdminAction(event, {
    action: 'delete',
    resourceType: 'user',
    resourceId: targetId,
    description: `Permanently deleted ${isTest ? 'test ' : ''}account ${existing.email}`
      + (isTest && (manuscripts || reviews) ? `, including ${manuscripts} ${manuscripts === 1 ? 'manuscript' : 'manuscripts'} and ${reviews} ${reviews === 1 ? 'review' : 'reviews'}` : ''),
    oldValues: safe,
    newValues: null
  })

  return { email: existing.email, isTest }
}
