import { readValidatedBody } from 'h3'
import { z } from 'zod'
import { requirePermission } from '#server/utils/permissions'
import { getJournalById } from '#server/utils/submissions'
import { requestRevisionsFromAuthor } from '#server/utils/revisionRequest'
import { logAdminAction } from '#server/utils/adminAudit'
import { assertManuscriptStatus } from '#server/utils/journalWorkflow'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'

const bodySchema = z.object({
  details: z.string().trim().min(10).max(2000)
})

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'request_revisions')
  const uuid = getRouterParam(event, 'uuid')
  const body = await readValidatedBody(event, payload => bodySchema.parse(payload))

  if (!uuid) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  assertManuscriptStatus(
    journal.approvalStatus,
    [
      MANUSCRIPT_STATUS.IN_PROGRESS,
      MANUSCRIPT_STATUS.UNDER_PEER_REVIEW,
      MANUSCRIPT_STATUS.READY_FOR_MANAGING_EDITOR_NOTICE,
      MANUSCRIPT_STATUS.REVIEWED
    ],
    'requesting revisions'
  )

  // A normal revision request ends any earlier late-review episode: the next version goes
  // through the usual review rules again.
  await requestRevisionsFromAuthor(journal, body.details, { lateReviewState: null })

  await logAdminAction(event, {
    action: 'manuscript_revisions_requested',
    resourceType: 'journal',
    resourceId: journal.id,
    description: `Requested revisions for "${journal.title}"`,
    metadata: { status: MANUSCRIPT_STATUS.CHANGES_REQUESTED }
  })

  return { ok: true }
})
