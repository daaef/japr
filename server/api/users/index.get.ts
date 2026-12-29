import { eq } from 'drizzle-orm'
import { db } from '#server/db/client'
import { roles, userRoles } from '#server/db/schema'
import { requireAnyPermission } from '#server/utils/permissions'

export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, [['user', 'create'], ['user', 'update'], ['user', 'delete']])

  const [userRows, roleRows] = await Promise.all([
    db.query.users.findMany({ columns: { passwordHash: false } }),
    db
      .select({
        userId: userRoles.userId,
        roleId: roles.id,
        roleName: roles.name
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
  ])

  return {
    users: userRows.map(user => ({
      ...user,
      assignments: roleRows.filter(role => role.userId === user.id)
    }))
  }
})
