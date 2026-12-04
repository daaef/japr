import { readValidatedBody } from 'h3'
import { db } from '#server/db/client'
import { journals, manuscriptVersions, userInterests, userRoles, roles, users } from '#server/db/schema'
import { checkUserPermission } from '#server/utils/permissions'
import { markFileAttached, verifyPendingUpload } from '#server/utils/fileOwnership'
import { isAfricanCountry } from '#server/utils/geography'
import { requireSession } from '#server/utils/session'
import { slugify } from '#server/utils/slug'
import { journalCreateSchema } from '#shared/validation/journals'
import { sendSubmissionReceivedEmail, sendManuscriptSubmissionEmail } from '#server/utils/email'
import { sendIfEmailAllowed } from '#server/utils/notificationPreferences'
import { createNotifications } from '#server/utils/notifications'
import { notifyAssignersOfReviewStart } from '#server/utils/editorNotifications'
import { logAdminAction } from '#server/utils/adminAudit'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'
import { EDITOR_ROLES } from '#shared/constants/roles'
import { and, eq, inArray } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const allowed = await checkUserPermission(session.user.id, 'journal', 'create', {
    ownerId: session.user.id
  })
  const body = await readValidatedBody(event, payload => journalCreateSchema.parse(payload))

  if (!allowed) {
    throw createError({
      statusCode: 403,
      statusMessage: 'You do not have permission to create journals.'
    })
  }

  // The client-side onboarding gate (author-onboarding.ts) only guards the SPA route;
  // this re-verifies it server-side so the check can't be bypassed by calling the API directly.
  const hasInterests = await db.query.userInterests.findFirst({
    where: eq(userInterests.userId, session.user.id)
  })

  if (!hasInterests) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Select your research interests before submitting a manuscript.'
    })
  }

  if (!(await isAfricanCountry(body.country))) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Manuscript country must be an African country.'
    })
  }

  if (!session.appUser.reviewPolicyAccepted && !body.accept) {
    throw createError({
      statusCode: 403,
      statusMessage: 'You must accept the review policy before submitting.'
    })
  }

  if (!session.appUser.reviewPolicyAccepted && body.accept) {
    await db.update(users)
      .set({
        reviewPolicyAccepted: true,
        reviewPolicyAcceptedAt: new Date()
      })
      .where(eq(users.id, session.user.id))
  }

  // A journalUrl the caller never had a token for (arbitrary or guessed) is rejected
  // before the journal row is ever created.
  if (body.journalUrl) {
    await verifyPendingUpload(body.journalUrl, session.user.id)
  }

  const slugBase = slugify(body.title)

  // Insert, file-attach, and initial-version-insert commit together (B7) — a crash
  // mid-sequence must not leave a journal row with no version history, or a file marked
  // attached to a journal that doesn't exist.
  const journal = await db.transaction(async (tx) => {
    const inserted = await tx.insert(journals).values({
      title: body.title,
      author: body.author,
      slug: `${slugBase}-${Date.now().toString().slice(-6)}`,
      description: body.description,
      abstract: body.abstract,
      institution: body.institution ?? null,
      country: body.country,
      journalLanguage: body.journalLanguage,
      journalUrl: body.journalUrl ?? null,
      journalFormat: body.journalFormat ?? null,
      license: body.license ?? null,
      userId: session.user.id,
      categoryId: body.categoryId ?? null,
      subCategoryId: body.subCategoryId ?? null,
      subSubCategoryId: body.subSubCategoryId ?? null,
      metaTitle: body.metaTitle ?? null,
      metaKeywords: body.metaKeywords ?? null,
      metaDescription: body.metaDescription ?? null,
      agree: body.agree,
      accept: body.accept,
      copyrightAcceptedAt: new Date(),
      approvalStatus: MANUSCRIPT_STATUS.IN_PROGRESS,
      isDraft: false,
      createdBy: { userId: session.user.id, email: session.user.email }
    }).returning()

    const createdJournal = inserted[0]!

    if (body.journalUrl) {
      await markFileAttached(body.journalUrl, createdJournal.id, tx)
    }

    await tx.insert(manuscriptVersions).values({
      journalId: createdJournal.id,
      versionNumber: '1.0',
      title: createdJournal.title,
      abstract: createdJournal.abstract ?? '',
      content: createdJournal.description,
      journalUrl: createdJournal.journalUrl,
      createdBy: session.user.id,
      status: 'submitted'
    })

    return createdJournal
  })

  // Send confirmation email to author
  try {
    await sendIfEmailAllowed(session.user.id, 'manuscript_status', () =>
      sendSubmissionReceivedEmail(
        session.user.email,
        session.appUser.fullname,
        journal.title
      )
    )
  } catch (error) {
    console.error('Failed to send submission confirmation email:', error)
  }

  // Author only got an email for their own submission (no dashboard row) — add one so
  // it shows up in their notification list the same way every later status change does.
  try {
    await createNotifications([{
      userId: session.user.id,
      type: 'manuscript-submitted',
      data: {
        title: 'Manuscript received',
        journalId: journal.id,
        message: `"${journal.title}" has been received and is pending initial review.`,
        action_url: `/author/submissions/${journal.id}`
      }
    }])
  } catch (error) {
    console.error('Failed to create submission confirmation notification:', error)
  }

  // Notify editors about new submission
  try {
    // Get all editor role IDs
    const editorRoleNames = [...EDITOR_ROLES]
    const editorRoles = await db.select({ id: roles.id })
      .from(roles)
      .where(and(inArray(roles.name, editorRoleNames), eq(roles.isActive, true)))

    const editorRoleIds = editorRoles.map(r => r.id)

    if (editorRoleIds.length > 0) {
      // Get all users with editor roles
      const editorUsers = await db.select({
        id: users.id,
        email: users.email,
        fullname: users.fullname
      })
      .from(userRoles)
      .innerJoin(users, eq(userRoles.userId, users.id))
      .where(and(inArray(userRoles.roleId, editorRoleIds), eq(users.isActive, true)))

      await createNotifications(editorUsers.map(editor => ({
        userId: editor.id,
        type: 'new-submission',
        data: {
          title: 'New manuscript submitted',
          message: `${journal.title} is ready for reviewer assignment.`,
          journalId: journal.id,
          journalTitle: journal.title,
          priority: 'high',
          action_url: `/editor/journals/${journal.id}`,
          icon: 'ph-file-text',
          color: 'warning'
        }
      })))

      // F-K: sequential emailing made the submission request's latency scale linearly
      // with the number of editors on the platform. assign-reviewers.post.ts already
      // established the fan-out shape for "email a list of users" — mirror it. Same as
      // before, a single failed send is caught by the surrounding try/catch below rather
      // than per-email, but now every editor's send is at least attempted concurrently
      // instead of the loop stopping at the first failure.
      await Promise.all(editorUsers.map(editor => sendIfEmailAllowed(editor.id, 'new_submissions', () =>
        sendManuscriptSubmissionEmail(
          editor.email,
          editor.fullname,
          journal.title,
          'editor'
        )
      )))
    }
  } catch (error) {
    console.error('Failed to notify editors:', error)
  }

  // Manuscripts now start at in_progress (no desk review gate), so immediately notify
  // users who can assign reviewers (managing editors) that this submission is ready.
  try {
    await notifyAssignersOfReviewStart(journal.id)
  } catch (error) {
    console.error('Failed to notify assigners:', error)
  }

  await logAdminAction(event, {
    action: 'manuscript_created',
    resourceType: 'journal',
    resourceId: journal.id,
    description: `Manuscript "${journal.title}" submitted by ${session.user.email}`,
    metadata: { status: MANUSCRIPT_STATUS.IN_PROGRESS }
  })

  return { journal }
})
