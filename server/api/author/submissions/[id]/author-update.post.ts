import { eq } from 'drizzle-orm'
import { readValidatedBody } from 'h3'
import { z } from 'zod'
import { db } from '#server/db/client'
import { journals } from '#server/db/schema'
import { notifyEditorsChangesResolved } from '#server/utils/editorNotifications'
import { logAdminAction } from '#server/utils/adminAudit'
import { requireSession } from '#server/utils/session'
import { getJournalById } from '#server/utils/submissions'
import { MANUSCRIPT_STATUS, TERMINAL_MANUSCRIPT_STATUSES } from '#shared/constants/manuscriptStatus'

const bodySchema = z.object({
  updates: z.record(z.string(), z.string())
})

export default defineEventHandler(async (event) => {
  const session = await requireSession(event)
  const id = getRouterParam(event, 'id')
  const body = await readValidatedBody(event, payload => bodySchema.parse(payload))

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing submission id.' })
  }

  const journal = await getJournalById(id)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  if (journal.userId !== session.appUser.id) {
    throw createError({ statusCode: 403, statusMessage: 'You can only update your own submissions.' })
  }

  // Sign-off fix 4: once a final decision exists (approved, published, declined) the author
  // can no longer edit the manuscript through change requests.
  if (TERMINAL_MANUSCRIPT_STATUSES.some(status => status === journal.approvalStatus)) {
    throw createError({
      statusCode: 409,
      statusMessage: 'This manuscript already has a final decision, so it can no longer be changed. Please contact the editorial office if something needs correcting.'
    })
  }

  const changeRequests = Array.isArray(journal.changeRequests) ? [...journal.changeRequests] : []
  const patch: Partial<typeof journal> & { updatedAt: Date } = { updatedAt: new Date() }

  for (const entry of changeRequests) {
    const field = String(entry.field ?? '')
    const status = String(entry.status ?? 'pending')

    if (!field || status !== 'pending') {
      continue
    }

    const updatedValue = body.updates[field]
    if (updatedValue === undefined) {
      continue
    }

    // Any author-submitted value for the field resolves the request (F8) — requiring an
    // exact match against the reviewer/editor's suggested text left it stuck forever the
    // moment the author reworded instead of copy-pasting the suggestion verbatim.
    entry.author_update = updatedValue
    entry.status = 'resolved'
    entry.resolved_at = new Date().toISOString()
    if (field === 'title') patch.title = updatedValue
    if (field === 'abstract') patch.abstract = updatedValue
    if (field === 'description') patch.description = updatedValue
  }

  patch.changeRequests = changeRequests

  // 'dismissed' = an editor set a late suggestion aside (late-review.post.ts); nothing to do.
  const allResolved = changeRequests.length > 0 && changeRequests.every(item => item.status === 'resolved' || item.status === 'dismissed')
  // Only an editor's "changes requested" goes back to review automatically; the author can
  // never move the manuscript out of any other status (sign-off fix 4).
  if (allResolved && journal.approvalStatus === MANUSCRIPT_STATUS.CHANGES_REQUESTED) {
    patch.approvalStatus = MANUSCRIPT_STATUS.IN_PROGRESS
  }

  await db.update(journals).set(patch).where(eq(journals.id, journal.id))

  // The actor here is the author; the people who need to hear about it are the editors
  // who raised the change requests, not the author telling themselves (F13a).
  await notifyEditorsChangesResolved(journal.id)

  await logAdminAction(event, {
    action: 'manuscript_updated',
    resourceType: 'journal',
    resourceId: journal.id,
    description: `Author updated submission "${journal.title}"`,
    metadata: { allResolved }
  })

  return { ok: true, journalId: journal.id }
})
