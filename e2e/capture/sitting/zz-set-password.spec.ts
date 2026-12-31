// Click-through of the set-password screens on the local test site.
// Run: SP_TOKEN=<welcome token> E2E_RUN=mvp-2026-12-29 E2E_BASE_URL=http://localhost:3100 E2E_SLOW=1
//      npx playwright test -c playwright.capture.config.ts sitting/zz-set-password
import { test } from '@playwright/test'
import { loadState, pw, shot } from './lib'

const S = loadState()
const log = (step: string, ok: boolean, note = '') => console.log(`SP ${ok ? 'PASS' : 'FAIL'} ${step}${note ? ` :: ${note}` : ''}`)

test.setTimeout(300_000)

test('set-password screens', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.setDefaultNavigationTimeout(120_000); page.setDefaultTimeout(45_000)
  const author = S.users.author!
  const base = process.env.E2E_BASE_URL!

  // 1. Incomplete link → forgot-password explains why.
  await page.goto(`${base}/auth/reset-password`)
  await page.waitForLoadState('networkidle')
  await page.waitForURL(/forgot-password/)
  const incomplete = await page.getByText('That password link was incomplete').count()
  log('1 incomplete link explained on the forgot-password page', incomplete > 0)
  await shot(page, 'SP-01-incomplete')

  // 2. Expired / used link → plain message and a way to get a new one.
  await page.goto(`${base}/auth/reset-password?token=not-a-real-token`)
  await page.waitForLoadState('networkidle')
  await page.getByLabel('New password').fill(pw(author.username))
  await page.getByRole('button', { name: 'Save password' }).click()
  await page.getByText('This link has expired or has already been used').waitFor().catch(() => {})
  const expired = await page.getByText('This link has expired or has already been used').count()
  const newLink = await page.getByRole('link', { name: 'Send me a new link' }).count()
  log('2 expired link: plain message + "Send me a new link"', expired > 0 && newLink > 0, `message=${expired} button=${newLink}`)
  await shot(page, 'SP-02-expired')

  // 3. Staff welcome link (made like createWelcomeLink; token passed in SP_TOKEN) → choose
  //    password → saved → sign-in page says so → dashboard.
  log('3a welcome link available', !!process.env.SP_TOKEN)
  await page.goto(`${base}/auth/reset-password?token=${encodeURIComponent(process.env.SP_TOKEN ?? '')}`)
  await page.waitForLoadState('networkidle')
  const heading = await page.getByRole('heading', { name: 'Choose your password' }).count()
  log('3b page heading "Choose your password"', heading > 0)
  await shot(page, 'SP-03-choose')
  await page.getByLabel('New password').fill(pw(author.username))
  await page.getByRole('button', { name: 'Save password' }).click()
  await page.waitForURL(/success-reset/)
  const saved = await page.getByText('Your password is saved').count()
  log('3c success page says the password is saved', saved > 0)
  await shot(page, 'SP-03-saved')
  await page.waitForLoadState('networkidle')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.waitForURL(/auth\/login\?password=saved/)
  await page.waitForLoadState('networkidle')
  const notice = await page.getByText('Your password is saved. Sign in with your email address and new password.').count()
  log('3d sign-in page shows the saved notice', notice > 0)
  await shot(page, 'SP-03-login')
  await page.getByLabel(/email/i).fill(author.email)
  await page.getByLabel(/^password/i).fill(pw(author.username))
  await page.getByRole('button', { name: /sign in/i }).last().click()
  await page.waitForURL(url => !url.pathname.startsWith('/auth/'), { timeout: 90_000 }).catch(() => {})
  log('3e signing in with the new password reaches the dashboard', !page.url().includes('/auth/'), new URL(page.url()).pathname)
  await ctx.close()
})
