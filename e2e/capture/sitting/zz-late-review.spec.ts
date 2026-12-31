// Click-through of the late-review rules (owner decisions 2026-12-31) on the local test site.
// Run: E2E_RUN=mvp-2026-12-29 E2E_BASE_URL=http://localhost:3100 E2E_SLOW=1 LR_J=<manuscript id>
//      npx playwright test -c playwright.capture.config.ts sitting/zz-late-review
import { expect, test, type Page } from '@playwright/test'
import { api, as, loadState, newUser, pw, shot, type Who } from './lib'

const S = loadState()
const J = process.env.LR_J ?? ''
const editor = (): Who => newUser(S, 'me')
const eic = (): Who => newUser(S, 'eic')
const copyDesk = (): Who => newUser(S, 'cde')
const SKIP1 = process.env.LR_SKIP1 === '1'
const SEND = process.env.LR_MODE === 'send'
const author = (): Who => ({ label: 'new-author', email: S.users.author!.email, password: pw(S.users.author!.username) })
const log = (step: string, ok: boolean, note: unknown) => console.log(`LR ${ok ? 'PASS' : 'FAIL'} ${step} :: ${typeof note === 'string' ? note : JSON.stringify(note).slice(0, 300)}`)
const statusOf = async (page: Page) => {
  const b = (await api(page, 'GET', `/api/editor/journals/${J}`)).body as Record<string, unknown>
  const s = JSON.stringify(b)
  return { status: s.match(/"approvalStatus":"([^"]+)"/)?.[1], late: s.match(/"lateReviewState":(null|"[^"]+")/)?.[1] }
}
function findReviewerId(obj: unknown): string | undefined {
  if (Array.isArray(obj)) { for (const x of obj) { const r = findReviewerId(x); if (r) return r } return }
  if (obj && typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    if (o.journalId === J && typeof o.id === 'string' && o.id !== J) return o.id
    for (const v of Object.values(o)) { const r = findReviewerId(v); if (r) return r }
  }
}
const review = (reviewerId: string) => ({
  reviewerId,
  review: 'Late review for the click-through test. The method section needs a clearer account of the sample.',
  comment: 'Please clarify how the sample was chosen and add the missing limitation paragraph.',
  rating: 3,
  criteriaRatings: { originality: 3, methodology: 2, significance: 3, clarity: 3, literatureReview: 3, dataAnalysis: 3 },
  recommendation: 'major_revision'
})

test.describe.configure({ mode: 'serial' })
test.setTimeout(600_000)

test('late review: hold, keep approved, send to author, corrected version', async ({ browser }) => {
  expect(J).not.toBe('')

  // 1. Third reviewer accepts late and sends a "major revision" review on the approved manuscript.
  if (!SKIP1) await as(browser, 'reviewerA', async (page) => {
    const acc = await api(page, 'POST', '/api/reviewer/journals/accept', { journalId: J })
    log('1a reviewer accepts invitation', acc.status < 300, acc)
    const list = await api(page, 'GET', '/api/reviewer/journals/in-progress')
    const rid = findReviewerId(list.body)
    log('1b reviewer assignment found', !!rid, rid ?? list)
    const sub = await api(page, 'POST', '/api/reviewer/journals/submit-review', review(rid!))
    log('1c late review submitted', sub.status < 300, sub)
  })

  // 2. Copy desk cannot publish while held; editor-in-chief sees the hold.
  await as(browser, copyDesk(), async (page) => {
    const pub = await api(page, 'POST', `/api/editor/journals/${J}/approve-for-publication`, {})
    log('2c copy desk: sending to publication is refused while held', pub.status === 409, pub)
    const q = await api(page, 'GET', '/api/editor/journals/copy-desk')
    log('2d held manuscript not in the copy desk queue', !JSON.stringify(q.body).includes(J), `status=${q.status}`)
  })
  await as(browser, eic(), async (page) => {
    page.on('dialog', d => d.accept())
    log('2a state after late review', true, await statusOf(page))
    await page.goto(`/editor/journals/${J}`)
    await page.waitForLoadState('networkidle')
    const panel = await page.getByText('Late review waiting for your decision').count()
    log('2b editor sees "Late review waiting for your decision"', panel > 0, `count=${panel}`)
    await shot(page, 'LR-02-editor-hold')

    // 3. Editor keeps it approved.
    if (SEND) return
    await page.getByRole('button', { name: 'Keep approved' }).click()
    await page.getByText('The manuscript stays approved').first().waitFor({ timeout: 60_000 }).catch(() => {})
    await page.waitForLoadState('networkidle')
    const after = await statusOf(page)
    log('3a keep approved clears the hold', after.late === 'null' && (after.status ?? '').startsWith('approved'), after)
    log('3b panel gone', (await page.getByText('Late review waiting for your decision').count()) === 0, '')
    await shot(page, 'LR-03-kept-approved')
  })

  // 4. Reviewer raises a change suggestion; the author must not see it while the editor decides.
  if (!SEND) await as(browser, 'reviewerA', async (page) => {
    const rc = await api(page, 'POST', '/api/reviewer/journals/request-change', {
      journalId: J,
      changes: [{ field: 'abstract', suggestedChange: 'Late suggestion: state the sample size in the abstract.', comment: 'Click-through test' }]
    })
    log('4a late change suggestion sent', rc.status < 300, rc)
  })
  if (!SEND) await as(browser, author(), async (page) => {
    const a = await api(page, 'GET', `/api/author/submissions/${J}`)
    const leaked = JSON.stringify(a.body).includes('Late suggestion: state the sample size')
    log('4b author cannot see the late suggestion yet', a.status < 300 && !leaked, `status=${a.status} leaked=${leaked}`)
  })

  // 5. Editor sends it to the author.
  await as(browser, editor(), async (page) => {
    page.on('dialog', d => d.accept())
    log('5a held again', true, await statusOf(page))
    await page.goto(`/editor/journals/${J}`)
    await page.waitForLoadState('networkidle')
    await page.locator('div.border-warning-200 textarea').first().fill('Please add the sample size to the abstract, as the late reviewer suggests.')
    await shot(page, 'LR-05-before-send')
    await page.getByRole('button', { name: 'Send to the author for revision' }).click()
    await page.getByText('The author has been asked to revise').first().waitFor({ timeout: 60_000 }).catch(() => {})
    const after = await statusOf(page)
    log('5b sent to author', after.status === 'changes_requested' && after.late === '"with_author"', after)
    await shot(page, 'LR-05-sent')
  })

  // 6. Author sends the corrected version.
  await as(browser, author(), async (page) => {
    const rv = await api(page, 'POST', `/api/author/submissions/${J}/revision`, {
      changesSummary: 'Added the sample size to the abstract as requested.',
      content: 'Corrected version for the click-through test.'
    })
    log('6a corrected version sent', rv.status < 300, rv)
  })

  // 7. Editor sees "Corrected version received" and approves directly; nothing approved it automatically.
  await as(browser, eic(), async (page) => {
    page.on('dialog', d => d.accept())
    const before = await statusOf(page)
    log('7a not approved automatically', before.status === 'in-progress', before)
    await page.goto(`/editor/journals/${J}`)
    await page.waitForLoadState('networkidle')
    const info = await page.getByText('Corrected version received').count()
    log('7b editor sees "Corrected version received"', info > 0, `count=${info}`)
    await shot(page, 'LR-07-corrected')
    await page.getByRole('button', { name: 'Approve manuscript' }).click()
    await page.waitForTimeout(5000)
    await page.waitForLoadState('networkidle')
    const after = await statusOf(page)
    log('7c editor approves the corrected version', (after.status ?? '').startsWith('approved') && after.late === 'null', after)
    await shot(page, 'LR-07-approved')
  })
})
