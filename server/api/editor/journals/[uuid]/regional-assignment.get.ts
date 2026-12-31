import { db } from '#server/db/client'
import { requirePermission } from '#server/utils/permissions'
import { getJournalById } from '#server/utils/submissions'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'journal', 'read_queue')
  const uuid = getRouterParam(event, 'uuid')

  if (!uuid) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal id.' })
  }

  const journal = await getJournalById(uuid)
  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  const reviewerRoles = await db.query.roles.findMany({
    where: (table, { and, eq, inArray }) => and(inArray(table.name, ['associate_editor', 'book_review_editor', 'external_reviewer']), eq(table.isActive, true))
  })

  const reviewerRoleIds = reviewerRoles.map(role => role.id)
  const roleAssignments = await db.query.userRoles.findMany({
    where: (table, { inArray }) => inArray(table.roleId, reviewerRoleIds)
  })

  const reviewerUsers = await db.query.users.findMany({
    where: (table, { and, eq, inArray }) => and(inArray(table.id, roleAssignments.map(assignment => assignment.userId)), eq(table.isActive, true))
  })

  const suggestions = reviewerUsers
    .filter(user => user.availableForReview)
    .map(user => ({
      id: user.id,
      fullname: user.fullname,
      country: user.country,
      specialization: user.specialization,
      researchInterests: user.researchInterests,
      regionalExpertise: user.regionalExpertise,
      matchScore:
        (user.country && user.country === journal.country ? 2 : 0)
        + (user.researchInterests?.some(item => journal.metaKeywords?.includes(item)) ? 1 : 0)
    }))
    .sort((a, b) => b.matchScore - a.matchScore)

  return { suggestions }
})
