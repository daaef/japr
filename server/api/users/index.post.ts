import { randomBytes, randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { readValidatedBody } from 'h3'
import { db } from '#server/db/client'
import { accounts, userRoles, users } from '#server/db/schema'
import { logAdminAction } from '#server/utils/adminAudit'
import { emailSiteUrl, sendAdminCreatedUserEmail } from '#server/utils/email'
import { adminMaySetPassword } from '#server/utils/adminSetPassword'
import { createWelcomeLink, WELCOME_LINK_DAYS } from '#server/utils/welcomeLink'
import { requirePermission } from '#server/utils/permissions'
import { assertAdminRule } from '#server/utils/adminGuard'
import { userCreateSchema } from '#shared/validation/users'
import { roleDisplayName } from '#shared/constants/roles'

export default defineEventHandler(async (event) => {
  const session = await requirePermission(event, 'user', 'create')
  const body = await readValidatedBody(event, payload => userCreateSchema.parse(payload))
  await assertAdminRule(event, session.user.id, { roleIds: body.roleIds })

  // Setting someone's password at creation is for automated tests only. On the live site it
  // would let anyone with user:create sign in as the new person (security review, 2026-12-09).
  if (body.password && !adminMaySetPassword(process.env)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'New people set their own password from their welcome email. Leave the password empty and we will email them a link.'
    })
  }

  // No password given: a random one nobody knows; the person sets theirs from the email link.
  const password = await hashPassword(body.password ?? randomBytes(32).toString('base64url'))

  // users/accounts/userRoles commit together (B7) — a crash mid-sequence must not leave a
  // user row with no credential row (unable to log in) or missing roles (unable to do
  // anything after logging in).
  const user = await db.transaction(async (tx) => {
    const inserted = await tx.insert(users).values({
      name: body.fullname,
      fullname: body.fullname,
      username: body.username,
      email: body.email,
      emailVerified: true,
      emailVerifiedAt: new Date(),
      passwordHash: password,
      country: body.country ?? null,
      institution: body.institution ?? null,
      isActive: true,
      isTestAccount: body.isTestAccount ?? false
    }).returning()

    const createdUser = inserted[0]!

    await tx.insert(accounts).values({
      id: randomUUID(),
      userId: createdUser.id,
      accountId: createdUser.id,
      providerId: 'credential',
      password
    })

    for (const roleId of body.roleIds) {
      await tx.insert(userRoles).values({
        userId: createdUser.id,
        roleId
      })
    }

    return createdUser
  })

  await logAdminAction(event, {
    action: 'create',
    resourceType: 'user',
    resourceId: user.id,
    description: `Created user ${user.email}`,
    newValues: {
      id: user.id,
      email: user.email,
      fullname: user.fullname,
      username: user.username,
      roleIds: body.roleIds
    }
  })

  let emailSent = false
  try {
    const assignedRoles = body.roleIds.length
      ? await db.query.roles.findMany({ where: (table, { inArray }) => inArray(table.id, body.roleIds), columns: { name: true } })
      : []
    const setPasswordUrl = await createWelcomeLink(user.id, emailSiteUrl())
    await sendAdminCreatedUserEmail(user.email, user.fullname, setPasswordUrl, assignedRoles.map(role => roleDisplayName(role.name)), WELCOME_LINK_DAYS)
    emailSent = true
  } catch (error) {
    console.error('Failed to send admin-created user email:', error)
  }

  // Never send the stored password hash to the browser.
  const { passwordHash: _passwordHash, ...safeUser } = user
  return { user: safeUser, emailSent }
})
