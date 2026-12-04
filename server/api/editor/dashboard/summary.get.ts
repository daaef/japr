import { db } from '#server/db/client'
import { journals } from '#server/db/schema'
import { buildEditorDashboardSummary } from '#server/utils/dashboardSummary'
import { requirePermission } from '#server/utils/permissions'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'read_queue')

  const rows = await db
    .select({ approvalStatus: journals.approvalStatus, copyEditStatus: journals.copyEditStatus })
    .from(journals)

  return {
    summary: buildEditorDashboardSummary(rows)
  }
})
