import DiffMatchPatch from 'diff-match-patch'
import { eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { journals, manuscriptVersions } from '#server/db/schema'
import { getUserRoles } from '#server/utils/session'
import { isEditorRole, isReviewerRole } from '#server/utils/permissions'
import { getNextVersionNumber } from '#server/utils/versionNumbering'

const dmp = new DiffMatchPatch()

async function loadJournalAndRoleNames(userId: string, journalId: string) {
  const journal = await db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.id, journalId)
  })

  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  const roles = await getUserRoles(userId)
  return { journal, roleNames: roles.map(role => role.name) }
}

/** Read access: owner, editors/admin, or any reviewer assigned to this manuscript. */
export async function assertVersionAccess(userId: string, journalId: string) {
  const { journal, roleNames } = await loadJournalAndRoleNames(userId, journalId)

  if (roleNames.includes('admin') || roleNames.some(isEditorRole)) {
    return journal
  }

  if (journal.userId === userId) {
    return journal
  }

  if (roleNames.some(isReviewerRole)) {
    const assignment = await db.query.reviewers.findFirst({
      where: (table, { and, eq }) => and(eq(table.journalId, journalId), eq(table.userId, userId))
    })

    if (assignment) {
      return journal
    }
  }

  throw createError({ statusCode: 403, statusMessage: 'Access denied.' })
}

/** Editors/admin see full version rows; authors and reviewers get sanitizeVersionForAuthor. */
export async function seesVersionInternals(userId: string) {
  const roleNames = (await getUserRoles(userId)).map(role => role.name)
  return roleNames.includes('admin') || roleNames.some(isEditorRole)
}

/**
 * Write access: owner or editors/admin only. Reverting a version mutates
 * journals.title/abstract/description, so a reviewer's read-only access to
 * versions (assertVersionAccess) must not also grant this (B3).
 */
export async function assertVersionWriteAccess(userId: string, journalId: string) {
  const { journal, roleNames } = await loadJournalAndRoleNames(userId, journalId)

  if (roleNames.includes('admin') || roleNames.some(isEditorRole)) {
    return journal
  }

  if (journal.userId === userId) {
    return journal
  }

  throw createError({ statusCode: 403, statusMessage: 'Access denied.' })
}

export async function listJournalVersions(journalId: string) {
  return db.query.manuscriptVersions.findMany({
    where: (table, { eq }) => eq(table.journalId, journalId),
    orderBy: (table, { asc }) => [asc(table.createdAt)]
  })
}

export function compareVersionTexts(left: string, right: string) {
  const diffs = dmp.diff_main(left, right)
  dmp.diff_cleanupSemantic(diffs)

  // diff_prettyHtml HTML-escapes the diffed text as part of building its <ins>/<del>
  // markup — that escaping is what makes it safe for the client to render this `html`
  // via v-html (see versions/compare.vue). Don't swap in a diff renderer that skips it.
  return {
    diffs,
    html: dmp.diff_prettyHtml(diffs)
  }
}

export async function revertToVersion(journalId: string, versionId: string, userId: string) {
  const source = await db.query.manuscriptVersions.findFirst({
    where: (table, { and, eq }) => and(eq(table.id, versionId), eq(table.journalId, journalId))
  })

  if (!source) {
    throw createError({ statusCode: 404, statusMessage: 'Version not found.' })
  }

  const existing = await db.query.manuscriptVersions.findMany({
    where: (table, { eq }) => eq(table.journalId, journalId)
  })

  const versionNumber = getNextVersionNumber(existing)

  const inserted = await db.insert(manuscriptVersions).values({
    journalId,
    versionNumber,
    title: source.title,
    abstract: source.abstract,
    content: source.content,
    journalUrl: source.journalUrl,
    changesSummary: `Reverted from version ${source.versionNumber}`,
    createdBy: userId,
    parentVersionId: source.id,
    status: 'submitted'
  }).returning()

  await db.update(journals).set({
    title: source.title,
    abstract: source.abstract,
    description: source.content,
    journalUrl: source.journalUrl ?? undefined,
    updatedAt: new Date()
  }).where(eq(journals.id, journalId))

  return inserted[0]!
}
