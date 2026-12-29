import { db } from '#server/db/client'
import { requirePermission } from '#server/utils/permissions'
import { isTestAccount } from '#server/utils/accountDeletion'

// How many test accounts exist (drives the "Clean up test accounts" button).
export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'user', 'delete')
  const rows = await db.query.users.findMany({ columns: { id: true, email: true, isTestAccount: true } })
  const tests = rows.filter(u => u.id !== session.user.id && isTestAccount(u))
  return { count: tests.length }
})
