import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '#server/db/client'
import { journals, roles, userRoles, users } from '#server/db/schema'
import { LATE_REVIEW_STATE } from '#shared/constants/lateReview'
import { createNotifications } from '#server/utils/notifications'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'
import { EDITOR_ROLES } from '#shared/constants/roles'

/**
 * Marks an approved, unpublished manuscript as "late review waiting for the editor" and
 * tells the editors. One conditional write, so two late actions at once flag and notify
 * only once; a manuscript already flagged, sent to the author, or no longer approved is
 * left alone. Returns whether this call raised the flag.
 */
export async function flagLateReviewConcern(journalId: string): Promise<boolean> {
  const flagged = await db
    .update(journals)
    .set({ lateReviewState: LATE_REVIEW_STATE.PENDING, updatedAt: new Date() })
    .where(and(
      eq(journals.id, journalId),
      isNull(journals.lateReviewState),
      inArray(journals.approvalStatus, [MANUSCRIPT_STATUS.APPROVED, MANUSCRIPT_STATUS.APPROVED_WITH_COMMENT])
    ))
    .returning({ id: journals.id, title: journals.title })

  const journal = flagged[0]
  if (!journal) return false

  try {
    const editorRoles = await db.select({ id: roles.id }).from(roles)
      .where(and(inArray(roles.name, [...EDITOR_ROLES]), eq(roles.isActive, true)))
    if (editorRoles.length > 0) {
      const editorUsers = await db.select({ id: users.id }).from(userRoles)
        .innerJoin(users, eq(userRoles.userId, users.id))
        .where(and(inArray(userRoles.roleId, editorRoles.map(role => role.id)), eq(users.isActive, true)))

      await createNotifications(editorUsers.map(editor => ({
        userId: editor.id,
        type: 'reviewer-suggestions',
        data: {
          title: 'Late review on an approved manuscript',
          message: `A reviewer raised a concern about "${journal.title}" after it was approved. Please decide whether the author should revise it. It will not be published until you do.`,
          journalId: journal.id,
          action_url: `/editor/journals/${journal.id}`,
          icon: 'ph-warning',
          color: 'warning'
        }
      })))
    }
  } catch (error) {
    console.error('Failed to notify editors of a late review:', error)
  }

  return true
}
