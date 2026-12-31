import { and, eq, type SQL } from 'drizzle-orm'
import { db } from '#server/db/client'
import { journals, users } from '#server/db/schema'
import { sendDecisionEmail } from '#server/utils/email'
import { createNotification } from '#server/utils/notifications'
import { sendIfEmailAllowed } from '#server/utils/notificationPreferences'
import type { JournalRow } from '#server/utils/editorDecision'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'

/**
 * Moves a manuscript to "changes requested" and tells the author: the one path shared by
 * the editor's normal revision request and a late-review send-back, so the author gets the
 * same email and notice either way. Callers check status and permission first.
 * `extra` lets callers reset their own columns in the same write; `onlyIf` makes the write
 * conditional (returns false, and sends nothing, when it no longer holds).
 */
export async function requestRevisionsFromAuthor(
  journal: JournalRow,
  details: string,
  extra: Partial<typeof journals.$inferInsert> = {},
  onlyIf?: SQL
): Promise<boolean> {
  // Append, don't overwrite — reviewer request-change may have already added
  // field-level entries to this same array; replacing it would destroy them (F9).
  const existingChangeRequests = Array.isArray(journal.changeRequests) ? [...journal.changeRequests] : []
  existingChangeRequests.push({ details, createdAt: new Date().toISOString() })

  const written = await db
    .update(journals)
    .set({
      ...extra,
      approvalStatus: MANUSCRIPT_STATUS.CHANGES_REQUESTED,
      changeRequests: existingChangeRequests,
      editorDecisionComment: details,
      editorDecisionDate: new Date(),
      updatedAt: new Date()
    })
    .where(onlyIf ? and(eq(journals.id, journal.id), onlyIf) : eq(journals.id, journal.id))
    .returning({ id: journals.id })

  // The condition no longer held (e.g. a second click): nothing changed, tell nobody.
  if (written.length === 0) return false

  const author = await db.query.users.findFirst({
    where: eq(users.id, journal.userId),
    columns: { email: true, fullname: true }
  })

  if (author) {
    try {
      await sendIfEmailAllowed(journal.userId, 'manuscript_status', () =>
        sendDecisionEmail(author.email, author.fullname, journal.title, MANUSCRIPT_STATUS.CHANGES_REQUESTED, details)
      )
    } catch (error) {
      console.error('Failed to send revision request email:', error)
    }
  }

  await createNotification({
    userId: journal.userId,
    type: 'journal-revision-requested',
    data: {
      title: 'Revisions requested',
      journalId: journal.id,
      message: details,
      action_url: `/author/submissions/${journal.id}`
    }
  })
  return true
}
