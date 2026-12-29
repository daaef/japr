import { db } from '#server/db/client'
import { requirePermission } from '#server/utils/permissions'
import { isTestAccount } from '#server/utils/accountDeletion'
import { deleteUserAccount } from '#server/utils/deleteUserAccount'

// "Clean up test accounts": deletes every test account (never your own) with everything it owns.
// Accounts that can't go (e.g. the only administrator) are skipped and listed.
export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'user', 'delete')
  const rows = await db.query.users.findMany({ columns: { id: true, email: true, isTestAccount: true } })
  const targets = rows.filter(u => u.id !== session.user.id && isTestAccount(u))

  let deleted = 0
  const skipped: { email: string, reason: string }[] = []
  for (const t of targets) {
    try {
      await deleteUserAccount(event, session.user.id, t.id)
      deleted++
    } catch (error) {
      const reason = (error as { statusMessage?: string })?.statusMessage ?? 'Could not be deleted.'
      skipped.push({ email: t.email, reason })
    }
  }

  return { deleted, skipped }
})
