// Click-through of the Decline fix (7768e7c): Decline works once 2 reviews are in while a third is still out.
// Run: E2E_RUN=mvp-2026-12-29 E2E_BASE_URL=http://localhost:3100 E2E_SLOW=1
//      npx playwright test -c playwright.capture.config.ts sitting/zz-decline-two
import { expect, test, type Page } from '@playwright/test'
import { api, as, loadState, newUser, shot, type Who } from './lib'

const S = loadState()
const J = S.m1 ?? ''
const who = (k: string): Who => newUser(S, k)
const log = (step: string, ok: boolean, note: unknown) => console.log(`DC ${ok ? 'PASS' : 'FAIL'} ${step} :: ${typeof note === 'string' ? note : JSON.stringify(note).slice(0, 300)}`)
const statusOf = async (page: Page) => JSON.stringify((await api(page, 'GET', `/api/editor/journals/${J}`)).body).match(/"approvalStatus":"([^"]+)"/)?.[1]
function findReviewerId(obj: unknown): string | undefined {
  if (Array.isArray(obj)) { for (const x of obj) { const r = findReviewerId(x); if (r) return r } return }
  if (obj && typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    if (o.journalId === J && typeof o.id === 'string' && o.id !== J) return o.id
    for (const v of Object.values(o)) { const r = findReviewerId(v); if (r) return r }
  }
}
const review = (reviewerId: string, recommendation: string) => ({
  reviewerId,
  review: 'Decline click-through review. The argument is not yet supported by the evidence presented.',
  comment: 'Thank you for the submission. The analysis needs substantial further work before it can be considered.',
  rating: 2,
  criteriaRatings: { originality: 2, methodology: 2, significance: 2, clarity: 2, literatureReview: 2, dataAnalysis: 2 },
  recommendation
})

test.setTimeout(600_000)

test('decline at two reviews while a third is out', async ({ browser }) => {
  expect(J).not.toBe('')
  const ids = ['ae1', 'ae2', 'er1'].map(k => S.users[k]!.id!)

  await as(browser, who('me'), async (page) => {
    log('0 starting status', true, await statusOf(page))
    const a = await api(page, 'POST', `/api/editor/journals/${J}/assign-reviewers`, { journalId: J, reviewerUserIds: ids })
    log('1 three reviewers assigned', a.status < 300, a)
  })

  for (const [k, rec] of [['ae1', 'reject'], ['ae2', 'major_revision']] as const) {
    await as(browser, who(k), async (page) => {
      const acc = await api(page, 'POST', '/api/reviewer/journals/accept', { journalId: J })
      const rid = findReviewerId((await api(page, 'GET', '/api/reviewer/journals/in-progress')).body)
      const sub = await api(page, 'POST', '/api/reviewer/journals/submit-review', review(rid!, rec))
      log(`2 ${k} accepted and reviewed (${rec})`, acc.status < 300 && sub.status < 300, { acc: acc.status, sub })
    })
  }

  await as(browser, who('eic'), async (page) => {
    page.on('dialog', d => d.accept())
    const st = await statusOf(page)
    log('3 status with 2 of 3 reviews in', st === 'under_peer_review', st)
    await page.goto(`/editor/journals/${J}`)
    await page.waitForLoadState('networkidle')
    const field = page.getByLabel('Decline reason')
    await field.fill('Both completed reviews find the evidence insufficient for publication.')
    await shot(page, 'DC-03-before-decline')
    await page.getByRole('button', { name: 'Decline manuscript' }).click()
    await page.waitForTimeout(5000)
    await page.waitForLoadState('networkidle')
    const after = await statusOf(page)
    log('4 editor-in-chief declines from the page', after === 'declined', after)
    await shot(page, 'DC-04-declined')
  })
})
