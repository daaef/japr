import { randomBytes } from 'node:crypto'
import { auth } from '~~/auth'

/** How long a new account's "set your password" link stays valid. */
export const WELCOME_LINK_DAYS = 7

/**
 * Creates a one-time "set your password" link for an account an administrator just created.
 * It reuses better-auth's own password-reset token (identifier `reset-password:<token>`,
 * value = user id), so the existing /auth/reset-password page and its checks handle it:
 * the token works once and expires after WELCOME_LINK_DAYS.
 */
export async function createWelcomeLink(userId: string, siteUrl: string) {
  // A relative link would not open from an email (security review, 2026-12-09).
  if (!/^https?:\/\//.test(siteUrl)) {
    throw new Error('Site address is not set (NUXT_PUBLIC_SITE_URL); cannot build the welcome link.')
  }
  const token = randomBytes(24).toString('base64url')
  const ctx = await auth.$context
  await ctx.internalAdapter.createVerificationValue({
    identifier: `reset-password:${token}`,
    value: userId,
    expiresAt: new Date(Date.now() + WELCOME_LINK_DAYS * 24 * 60 * 60 * 1000)
  })
  return `${siteUrl}/auth/reset-password?token=${encodeURIComponent(token)}`
}
