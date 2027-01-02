import { requirePermission } from '#server/utils/permissions'
import { deleteUserAccount } from '#server/utils/deleteUserAccount'
import { notFoundUnlessUuid } from '#server/utils/ids'

// Permanent delete (was: deactivate; no page called it). Suspending is the "Active" switch.
export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'user', 'delete')
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing user id.' })
  }
  notFoundUnlessUuid(id, 'This person no longer exists. Refresh the page.')

  const deleted = await deleteUserAccount(event, session.user.id, id)
  return { deleted }
})
