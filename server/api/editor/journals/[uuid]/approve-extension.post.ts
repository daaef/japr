import { eq } from 'drizzle-orm'
import { readValidatedBody } from 'h3'
import { z } from 'zod'
import { db } from '#server/db/client'
import { reviewers } from '#server/db/schema'
import { sendJournalStatusChangeEmail } from '#server/utils/email'
import { sendIfEmailAllowed } from '#server/utils/notificationPreferences'
import { assertReviewerStatus } from '#server/utils/journalWorkflow'
import { createNotification } from '#server/utils/notifications'
import { logAdminAction } from '#server/utils/adminAudit'
import { requirePermission } from '#server/utils/permissions'
import { buildApprovedExtension, getDefaultReviewDeadline } from '#server/utils/reviewerDeadlines'
import { getJournalById } from '#server/utils/submissions'
import { REVIEWER_STATUS } from '#shared/constants/reviewerStatus'

const bodySchema = z.object({
  reviewerId: z.string().uuid(),
  extensionDays: z.number().int().min(1).max(90).default(7)
})

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'reviewer', 'assign')
  const uuid = getRouterParam(event, 'uuid')
  const body = await readValidatedBody(event, payload => bodySchema.parse(payload))

  if (!uuid) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  const reviewer = await db.query.reviewers.findFirst({
    where: (table, { and, eq }) => and(eq(table.id, body.reviewerId), eq(table.journalId, journal.id))
  })

  if (!reviewer) {
    throw createError({ statusCode: 404, statusMessage: 'Reviewer assignment not found.' })
  }

  // F-H: previously unguarded — an editor could "approve an extension" for a reviewer
  // who already submitted or declined (extending a deadline that no longer means
  // anything), or for one who never actually requested one.
  assertReviewerStatus(reviewer.status, [REVIEWER_STATUS.IN_PROGRESS], 'extending this review')

  if (!reviewer.deadlineExtensionRequested) {
    throw createError({
      statusCode: 409,
      statusMessage: 'This reviewer has not requested a deadline extension.'
    })
  }

  const currentDeadline = reviewer.reviewDeadline
    ?? getDefaultReviewDeadline(reviewer.assignedAt ?? new Date())
  const extension = buildApprovedExtension(currentDeadline, body.extensionDays)

  await db.update(reviewers).set({
    ...extension,
    updatedAt: new Date()
  }).where(eq(reviewers.id, reviewer.id))

  // The reviewer asked for more time (request-extension.post.ts) and previously never
  // heard back at all once an editor approved it (F13c).
  const reviewerUser = await db.query.users.findFirst({
    where: (table, { eq: eqFn }) => eqFn(table.id, reviewer.userId),
    columns: { email: true, fullname: true }
  })

  if (reviewerUser) {
    const message = `Your review deadline for ${journal.title} was extended by ${body.extensionDays} day(s), to ${extension.reviewDeadline.toLocaleDateString()}.`

    await createNotification({
      userId: reviewer.userId,
      type: 'review-extension-approved',
      data: {
        title: 'Extension approved',
        journalId: journal.id,
        message,
        action_url: `/reviewer/journals/${journal.id}/review`
      }
    })

    await sendIfEmailAllowed(reviewer.userId, 'review_assignment', () =>
      sendJournalStatusChangeEmail(reviewerUser.email, reviewerUser.fullname, journal.title, message)
    ).catch(() => undefined)
  }

  await logAdminAction(event, {
    action: 'extension_approved',
    resourceType: 'reviewer',
    resourceId: reviewer.id,
    description: `Review deadline extended by ${body.extensionDays} day(s) for "${journal.title}"`,
    metadata: {
      journalId: journal.id,
      reviewerId: reviewer.id,
      extensionDays: body.extensionDays
    }
  })

  return { ok: true }
})
