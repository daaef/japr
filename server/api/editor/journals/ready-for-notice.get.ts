import { getValidatedQuery } from 'h3'
import { listJournalsByStatus } from '#server/utils/journalQueue'
import { requirePermission } from '#server/utils/permissions'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'
import { paginationSchema } from '#shared/validation/common'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'read_queue')
  const query = await getValidatedQuery(event, value => paginationSchema.parse(value))
  return listJournalsByStatus(query, MANUSCRIPT_STATUS.READY_FOR_MANAGING_EDITOR_NOTICE, 'updatedAt')
})
