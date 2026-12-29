import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import { waitForEmail, extractActivationCode } from '../../helpers/mailtrap'
import { selectOption } from '../../helpers/navigation'
import { api, as, evidence, loadState, msg, newUser, pdfFile, pw, record, saveState, shot } from './lib'

const S = loadState()
const AUTHOR = () => {
  if (!S.users.author) {
    S.users.author = { email: `sitting-author-${S.stamp}@inbox.mailtrap.io`, username: `sitting_author_${S.stamp}`, fullname: `Sitting Author ${S.stamp}` }
    saveState(S)
  }
  return S.users.author
}
const TMP = mkdtempSync(join(tmpdir(), 'japr-sitting-'))

test('B2-01..03 register and activate', async ({ page }) => {
  test.setTimeout(300_000)
  const a = AUTHOR()
  if (S.authorActivated) { test.skip(true, 'done in earlier run'); return }
  if (!S.authorRegistered) {
  await page.goto('/auth/register')
  await page.waitForLoadState('networkidle')
  const roleField = await page.getByLabel(/role/i).count() + await page.getByText(/I am an|Register as|Choose (a|your) role/i).count()
  // B2-02 first: submit with a mistake (passwords that do not match, bad email)
  await page.getByLabel('Full Name', { exact: true }).fill(a.fullname)
  await page.getByLabel('Username', { exact: true }).fill(a.username)
  await page.getByLabel('Institution', { exact: true }).fill('Sitting University')
  await page.getByLabel('Email address', { exact: true }).fill('not-an-email')
  await selectOption(page, 'Country', 'Nigeria')
  const pwd = page.locator('input[type="password"]').nth(0)
  await pwd.click()
  await pwd.pressSequentially(pw(a.username), { delay: 20 })
  await page.getByLabel('Confirm Password', { exact: true }).click()
  await page.getByLabel('Confirm Password', { exact: true }).pressSequentially(pw(a.username) + 'x', { delay: 20 })
  await pwd.press('Tab')
  await shot(page, 'B2-01')
  record('B2-01', roleField ? 'pass' : 'fail', roleField ? 'A role field is present on the registration form.' : 'Form has Full Name, Username, Institution, Email, Country, Password, Confirm Password; no role choice offered. Confirms 02 U3.')
  await page.getByRole('button', { name: 'Sign up' }).click()
  await page.waitForTimeout(1500)
  await shot(page, 'B2-02')
  record('B2-02', 'awaiting', 'Submitted with an invalid email and mismatched passwords. Judge the error wording shown under the fields, then the corrected form went through.')
  await page.getByLabel('Email address', { exact: true }).fill(a.email)
  if (!(await pwd.inputValue())) { await pwd.click(); await pwd.pressSequentially(pw(a.username), { delay: 20 }) }
  await page.getByLabel('Confirm Password', { exact: true }).fill('')
  await page.getByLabel('Confirm Password', { exact: true }).pressSequentially(pw(a.username), { delay: 20 })
  await page.getByLabel('Confirm Password', { exact: true }).press('Tab')
  await page.getByRole('button', { name: 'Sign up' }).click()
  await page.waitForURL(/success-activation/, { timeout: 30_000 })
  S.authorRegistered = true
  saveState(S)
  }

  // Open the page and let it finish loading first; on a slow server a click before that
  // reloads the page instead of submitting. Then take the newest code (sign-in attempts resend one).
  await page.goto(`/auth/activate?email=${encodeURIComponent(a.email)}`)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled()
  const mail = await waitForEmail({ to: a.email, subjectContains: 'activat', after: new Date(Date.now() - 3 * 3600_000), timeoutMs: 90_000 })
  const code = extractActivationCode(mail.text)
  await page.locator('input[placeholder="000000"], input[maxlength="6"]').fill(code)
  await page.getByRole('button', { name: 'Activate account' }).click()
  await page.waitForURL(/\/auth\/login/, { timeout: 30_000 })
  await shot(page, 'B2-03')
  const ok = await page.getByText(/activated/i).first().isVisible().catch(() => false)
  record('B2-03', ok ? 'pass' : 'fail', ok ? 'Activation code from Mailtrap accepted; login page shows "Account activated".' : 'Activation finished on login page but no "activated" message.')
  S.authorActivated = true
  saveState(S)
})

test('B2-04 login and interests', async ({ browser }) => {
  const a = AUTHOR()
  await as(browser, { label: 'new-author', email: a.email, password: pw(a.username) }, async (page, me) => {
    S.users.author!.id = me?.id
    saveState(S)
    await page.goto('/author')
    await page.waitForLoadState('networkidle')
    const landed = new URL(page.url()).pathname
    if (!landed.startsWith('/author/interests')) await page.goto('/author/interests')
    await page.waitForLoadState('networkidle')
    const cat = page.locator('button[aria-pressed]').first()
    if ((await cat.getAttribute('aria-pressed')) !== 'true') await cat.click()
    await page.getByRole('button', { name: 'Save interests' }).first().click()
    await page.waitForTimeout(3000)
    await shot(page, 'B2-04')
    const after = new URL(page.url()).pathname
    record('B2-04', landed.startsWith('/author/interests') ? 'pass' : 'fail', `First visit to /author landed on ${landed}; interests saved, then at ${after}.`)
  })
})

async function fillForm(page: Page, title: string) {
  const [catRes, ctyRes] = await Promise.all([page.request.get('/api/categories'), page.request.get('/api/countries?scope=africa')])
  const cats = (await catRes.json()) as { categories: Array<{ categoryName?: string, name: string, subCategories?: Array<{ name: string, subSubCategories?: Array<{ name: string }> }> }> }
  const ctys = (await ctyRes.json()) as { regions?: Array<{ countries: Array<{ name: string }> }> }
  const c = cats.categories[0]!
  await page.getByLabel('Manuscript title', { exact: true }).fill(title)
  await page.getByLabel('Authors (separate with commas)', { exact: true }).fill('Sitting Author')
  await page.getByLabel('Abstract', { exact: true }).fill('Sign-off sitting test manuscript. It is not a real submission and can be ignored. This text is long enough to pass validation.')
  await page.getByLabel('Institution/Affiliation', { exact: true }).fill('Sitting University')
  await page.getByLabel('Keywords (3-6 keywords, comma separated)', { exact: true }).fill('sitting, signoff, test')
  await selectOption(page, 'Country', ctys.regions?.[0]?.countries?.[0]?.name ?? 'Nigeria')
  await selectOption(page, 'Language', 'American English')
  await selectOption(page, 'Category', (c.categoryName || c.name))
  const sub = c.subCategories?.[0]
  if (sub) {
    await selectOption(page, 'Sub-Category', sub.name)
    if (sub.subSubCategories?.[0]) await selectOption(page, 'Sub-Subcategory', sub.subSubCategories[0].name)
  }
}

test('B2-05..08 submit M1 and M2', async ({ browser }) => {
  test.setTimeout(600_000)
  const a = AUTHOR()
  await as(browser, { label: 'new-author', email: a.email, password: pw(a.username) }, async (page) => {
    for (const which of ['m1', 'm2'] as const) {
      if (S[which]) continue
      const title = `Sitting ${S.stamp} ${which === 'm1' ? 'M1 review and revision' : 'M2 approval and publication'}`
      await page.goto('/author/submit')
      await page.waitForLoadState('networkidle')
      if (which === 'm1') {
        // B2-05: policy checkbox before the policy is accepted
        const agree = page.getByLabel(/review policy/i).first()
        const st = (await agree.count()) ? `policy checkbox present, disabled=${await agree.isDisabled()}, checked=${await agree.isChecked().catch(() => '?')}` : 'no policy checkbox found by label'
        await shot(page, 'B2-05')
        record('B2-05', 'awaiting', `Submit form before accepting the policy: ${st}. Judge whether the path to read and accept the policy is clear.`)
        // B2-06 copyright
        const body = await page.locator('main').innerText().catch(() => '')
        const copyright = /copyright/i.test(body)
        await shot(page, 'B2-06')
        record('B2-06', copyright ? 'pass' : 'fail', copyright ? 'Copyright notice text found on the submit form.' : 'No copyright notice anywhere on the submit form. Confirms 02 S5.')
      }
      await fillForm(page, title)
      const input = page.locator('input[type="file"]').first()
      if (which === 'm1') {
        const accept = await input.getAttribute('accept')
        const doc = join(TMP, 'sitting.doc')
        writeFileSync(doc, 'Sitting test document')
        await input.setInputFiles(doc).catch(() => {})
        await page.waitForTimeout(2500)
        const docSelected = await page.locator('text=/Selected:.*\\.doc/').first().isVisible().catch(() => false)
        const err = (await page.locator('.text-error, [role="alert"]').allInnerTexts().catch(() => [])).join(' / ').slice(0, 150)
        await shot(page, 'B2-07-doc')
        await input.setInputFiles(pdfFile(TMP, title))
        await expect(page.locator('text=/Selected:/').first()).toBeVisible({ timeout: 20_000 })
        const prev = page.getByRole('button', { name: /preview/i }).first()
        let previewNote = 'no preview button'
        if (await prev.isVisible().catch(() => false)) {
          await prev.click().catch(() => {})
          await page.waitForTimeout(4000)
          previewNote = 'preview clicked'
        }
        await shot(page, 'B2-07')
        await page.keyboard.press('Escape').catch(() => {})
        record('B2-07', docSelected ? 'pass' : 'fail', `File input accept="${accept}". DOC file ${docSelected ? 'accepted' : 'not accepted'}${err ? ` (message: ${err})` : ''}. PDF accepted; ${previewNote}. See B2-07-doc.png too.`)
      } else {
        await input.setInputFiles(pdfFile(TMP, title))
        await expect(page.locator('text=/Selected:/').first()).toBeVisible({ timeout: 20_000 })
      }
      await page.getByLabel("I agree that I haven't published this article anywhere else", { exact: false }).check()
      const policyButton = page.locator('button:has-text("JAPR Review Policy")').first()
      if (await policyButton.isVisible({ timeout: 2_000 }).catch(() => false)) {
        await policyButton.click()
        await page.getByRole('button', { name: 'Accept', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Accept', exact: true })).toBeHidden()
      }
      // Copyright and licensing box (added to the form after the 4 Dec sitting).
      await page.getByLabel('I have read and accept the copyright and licensing terms above').check()
      await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeEnabled()
      if (which === 'm1') await shot(page, 'B2-08-form')
      await page.getByRole('button', { name: 'Submit', exact: true }).click()
      await page.waitForURL(/\/author\/submissions\/.+/, { timeout: 90_000 })
      S[which] = new URL(page.url()).pathname.split('/').pop()
      S[`${which}Title`] = title
      saveState(S)
    }
    // status of both
    const st: string[] = []
    for (const which of ['m1', 'm2'] as const) {
      const r = await api(page, 'GET', `/api/author/submissions/${S[which]}`)
      st.push(`${which}=${JSON.stringify(r.body).match(/"approvalStatus":"([^"]+)"/)?.[1] ?? r.status}`)
    }
    await page.goto(`/author/submissions/${S.m1}`)
    await shot(page, 'B2-08')
    let mailNote = ''
    try {
      const m = await waitForEmail({ to: a.email, subjectContains: 'receiv', after: new Date(Date.now() - 3600_000), timeoutMs: 45_000 })
      mailNote = `"${m.subject}" email arrived.`
    } catch { mailNote = 'No "received" email found in Mailtrap within 45s.' }
    record('B2-08', 'awaiting', `Both submitted. Status ${st.join(', ')}. ${mailNote} Judge whether the Submit button explained what was missing (B2-08-form.png).`)
  })
})

test('B2-09 M1 not public', async ({ page }) => {
  await page.goto(`/journals?search=${encodeURIComponent(S.m1Title as string)}`)
  await page.waitForLoadState('networkidle')
  const r = await api(page, 'GET', `/api/journals?search=${encodeURIComponent(S.m1Title as string)}`)
  const listed = JSON.stringify(r.body).includes(S.m1Title as string)
  await shot(page, 'B2-09')
  record('B2-09', listed ? 'fail' : 'pass', listed ? 'M1 (in progress) is listed publicly.' : 'Search for M1 title on /journals: not listed (API also returns no match).')
})

void msg; void evidence; void newUser
