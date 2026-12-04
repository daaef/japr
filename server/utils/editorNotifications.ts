import { and, eq, inArray } from 'drizzle-orm'
import { db } from '#server/db/client'
import { roles, userRoles, users } from '#server/db/schema'
import { sendAllReviewsCompleteEmail, sendChangeResolvedEmail, sendEmail, sendReviewResponseEmail, sendRevisionUploadedEmail } from '#server/utils/email'
import { getUsersWithPermission } from '#server/utils/permissions'
import { sendIfEmailAllowed } from '#server/utils/notificationPreferences'
import { createNotifications } from '#server/utils/notifications'
import { EDITOR_ROLES } from '#shared/constants/roles'

// Single source for the editor role names used across every notify-editors helper.
const EDITOR_ROLE_NAMES = [...EDITOR_ROLES]

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export async function notifyEditorsOfReviewResponse(
  journalId: string,
  reviewerUserId: string,
  action: 'accepted' | 'declined'
) {
  const [journal, reviewerUser] = await Promise.all([
    db.query.journals.findFirst({ where: (table, { eq }) => eq(table.id, journalId) }),
    db.query.users.findFirst({ where: (table, { eq }) => eq(table.id, reviewerUserId) })
  ])

  if (!journal || !reviewerUser) {
    return
  }

  const editorRoles = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.name, EDITOR_ROLE_NAMES), eq(roles.isActive, true)))
  const editorRoleIds = editorRoles.map(role => role.id)

  if (!editorRoleIds.length) {
    return
  }

  const editorUsers = await db
    .select({ id: users.id, email: users.email, fullname: users.fullname })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(inArray(userRoles.roleId, editorRoleIds), eq(users.isActive, true)))

  await createNotifications(editorUsers.map(editor => ({
    userId: editor.id,
    type: `review-${action}`,
    data: {
      title: `Reviewer ${action} invitation`,
      message: `${reviewerUser.fullname} ${action} the review for ${journal.title}.`,
      journalId: journal.id,
      action_url: `/editor/journals/${journal.id}`
    }
  })))

  await Promise.all(editorUsers.map(editor =>
    sendIfEmailAllowed(editor.id, 'manuscript_status', () =>
      sendReviewResponseEmail(
        editor.email,
        editor.fullname,
        reviewerUser.fullname,
        journal.title,
        action
      )
    ).catch(() => undefined)
  ))
}

export async function notifyAssignersOfReviewStart(journalId: string) {
  const journal = await db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.id, journalId)
  })

  if (!journal) {
    return
  }

  const assigners = await getUsersWithPermission('reviewer', 'assign')

  if (!assigners.length) {
    return
  }

  await createNotifications(assigners.map(user => ({
    userId: user.id,
    type: 'review-start',
    data: {
      title: 'Ready for reviewer assignment',
      message: `"${journal.title}" has been sent to peer review and is ready for reviewer assignment.`,
      journalId: journal.id,
      action_url: `/editor/journals/${journal.id}`
    }
  })))

  await Promise.all(assigners.map(user =>
    sendIfEmailAllowed(user.id, 'manuscript_status', () =>
      sendEmail({
        to: user.email,
        subject: `Ready for reviewer assignment: ${journal.title}`,
        html: `<p>Hello ${escapeHtml(user.fullname)},</p>
          <p>The manuscript <strong>${escapeHtml(journal.title)}</strong> has been sent to peer review and is ready for reviewer assignment.</p>`
      })
    ).catch(() => undefined)
  ))
}

export async function notifyEditorsAllReviewsComplete(journalId: string) {
  const journal = await db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.id, journalId)
  })

  if (!journal) {
    return
  }

  const editorRoles = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.name, EDITOR_ROLE_NAMES), eq(roles.isActive, true)))
  const editorUsers = await db
    .select({ id: users.id, email: users.email, fullname: users.fullname })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(inArray(userRoles.roleId, editorRoles.map(role => role.id)), eq(users.isActive, true)))

  await createNotifications(editorUsers.map(editor => ({
    userId: editor.id,
    type: 'reviews-complete',
    data: {
      title: 'All reviews complete',
      message: `All reviews are in for ${journal.title}.`,
      journalId: journal.id,
      action_url: `/editor/journals/${journal.id}`
    }
  })))

  await Promise.all(editorUsers.map(editor =>
    sendIfEmailAllowed(editor.id, 'manuscript_status', () =>
      sendAllReviewsCompleteEmail(editor.email, editor.fullname, journal.title)
    ).catch(() => undefined)
  ))
}

export async function notifyEditorsReviewExtensionRequested(journalId: string, reviewerUserId: string, reason: string) {
  const [journal, reviewerUser] = await Promise.all([
    db.query.journals.findFirst({ where: (table, { eq }) => eq(table.id, journalId) }),
    db.query.users.findFirst({ where: (table, { eq }) => eq(table.id, reviewerUserId) })
  ])

  if (!journal || !reviewerUser) {
    return
  }

  const editorRoles = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.name, EDITOR_ROLE_NAMES), eq(roles.isActive, true)))
  const editorUsers = await db
    .select({ id: users.id, email: users.email, fullname: users.fullname })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(inArray(userRoles.roleId, editorRoles.map(role => role.id)), eq(users.isActive, true)))

  await createNotifications(editorUsers.map(editor => ({
    userId: editor.id,
    type: 'review-extension-requested',
    data: {
      title: 'Review extension requested',
      message: `${reviewerUser.fullname} requested more time for ${journal.title}.`,
      journalId: journal.id,
      reviewerId: reviewerUser.id,
      priority: 'high',
      action_url: `/editor/journals/${journal.id}`,
      icon: 'ph-clock',
      color: 'warning',
      reason
    }
  })))

  await Promise.all(editorUsers.map(editor =>
    sendIfEmailAllowed(editor.id, 'review_assignment', () =>
      sendEmail({
        to: editor.email,
        subject: `Review extension requested: ${journal.title}`,
        html: `<p>Hello ${escapeHtml(editor.fullname)},</p>
          <p>${escapeHtml(reviewerUser.fullname)} requested more time to review <strong>${escapeHtml(journal.title)}</strong>.</p>
          <p>Reason: ${escapeHtml(reason)}</p>`
      })
    ).catch(() => undefined)
  ))
}

export async function notifyEditorsRevisionUploaded(journalId: string) {
  const journal = await db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.id, journalId)
  })

  if (!journal) {
    return
  }

  const editorRoles = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.name, EDITOR_ROLE_NAMES), eq(roles.isActive, true)))
  const editorUsers = await db
    .select({ id: users.id, email: users.email, fullname: users.fullname })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(inArray(userRoles.roleId, editorRoles.map(role => role.id)), eq(users.isActive, true)))

  // Every sibling notifyEditors* helper here also raises an in-app notification —
  // this one previously sent email only, so editors relying on the in-app feed never
  // learned a revision had landed (F13b).
  await createNotifications(editorUsers.map(editor => ({
    userId: editor.id,
    type: 'revision-uploaded',
    data: {
      title: 'Revision uploaded',
      message: `A revision was uploaded for ${journal.title}.`,
      journalId: journal.id,
      action_url: `/editor/journals/${journal.id}`
    }
  })))

  await Promise.all(editorUsers.map(editor =>
    sendIfEmailAllowed(editor.id, 'manuscript_status', () =>
      sendRevisionUploadedEmail(editor.email, editor.fullname, journal.title)
    ).catch(() => undefined)
  ))
}

export async function notifyEditorsChangesResolved(journalId: string) {
  const journal = await db.query.journals.findFirst({
    where: (table, { eq }) => eq(table.id, journalId)
  })

  if (!journal) {
    return
  }

  const editorRoles = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.name, EDITOR_ROLE_NAMES), eq(roles.isActive, true)))
  const editorUsers = await db
    .select({ id: users.id, email: users.email, fullname: users.fullname })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(inArray(userRoles.roleId, editorRoles.map(role => role.id)), eq(users.isActive, true)))

  await createNotifications(editorUsers.map(editor => ({
    userId: editor.id,
    type: 'change-resolved',
    data: {
      title: 'Author update submitted',
      message: `The author updated ${journal.title} in response to change requests.`,
      journalId: journal.id,
      action_url: `/editor/journals/${journal.id}`
    }
  })))

  await Promise.all(editorUsers.map(editor =>
    sendIfEmailAllowed(editor.id, 'manuscript_status', () =>
      sendChangeResolvedEmail(editor.email, editor.fullname, journal.title)
    ).catch(() => undefined)
  ))
}

/**
 * A reviewer filed field-level change suggestions. Under the consensus workflow this no
 * longer changes the manuscript status or notifies the author (that happens once, when
 * the editor formally requests revisions). Editors get an in-app heads-up so they know
 * to look — deliberately in-app only, since several suggestions can arrive per manuscript
 * and an email each would be noisy.
 */
export async function notifyEditorsOfReviewerSuggestions(journalId: string, reviewerUserId: string) {
  const [journal, reviewerUser] = await Promise.all([
    db.query.journals.findFirst({ where: (table, { eq }) => eq(table.id, journalId) }),
    db.query.users.findFirst({ where: (table, { eq }) => eq(table.id, reviewerUserId) })
  ])

  if (!journal) {
    return
  }

  const editorRoles = await db.select({ id: roles.id }).from(roles).where(and(inArray(roles.name, EDITOR_ROLE_NAMES), eq(roles.isActive, true)))
  const editorUsers = await db
    .select({ id: users.id })
    .from(userRoles)
    .innerJoin(users, eq(userRoles.userId, users.id))
    .where(and(inArray(userRoles.roleId, editorRoles.map(role => role.id)), eq(users.isActive, true)))

  await createNotifications(editorUsers.map(editor => ({
    userId: editor.id,
    type: 'reviewer-suggestions',
    data: {
      title: 'New reviewer suggestions',
      message: `${reviewerUser?.fullname ?? 'A reviewer'} submitted change suggestions for ${journal.title}.`,
      journalId: journal.id,
      action_url: `/editor/journals/${journal.id}`,
      icon: 'ph-note-pencil',
      color: 'info'
    }
  })))
}
