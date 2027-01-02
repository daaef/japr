import { readValidatedBody } from 'h3'
import { db } from '#server/db/client'
import { subCategories } from '#server/db/schema'
import { logAdminAction } from '#server/utils/adminAudit'
import { requirePermission } from '#server/utils/permissions'
import { slugify } from '#server/utils/slug'
import { subCategoryCreateSchema } from '#shared/validation/categories'
import { notFoundUnlessUuid } from '#server/utils/ids'

export default defineEventHandler(async (event) => {
  await requirePermission(event, 'category', 'manage')
  const id = getRouterParam(event, 'id')
  const body = await readValidatedBody(event, payload => subCategoryCreateSchema.parse(payload))

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing category id.' })
  }
  notFoundUnlessUuid(id, 'Category not found.')
  const parent = await db.query.categories.findFirst({ where: (table, { eq }) => eq(table.id, id), columns: { id: true } })
  if (!parent) {
    throw createError({ statusCode: 404, statusMessage: 'Category not found.' })
  }

  const inserted = await db.insert(subCategories).values({
    name: body.name,
    slug: slugify(body.name),
    categoryId: id
  }).returning()

  const subCategory = inserted[0]!

  await logAdminAction(event, {
    action: 'create',
    resourceType: 'sub_category',
    resourceId: subCategory.id,
    description: `Created subcategory ${subCategory.name}`,
    newValues: subCategory,
    metadata: { categoryId: id }
  })

  return { subCategory }
})
