// Probe: what error text does the site return for common mistakes? Prints status + the fields the page shows.
// Run: E2E_RUN=mvp-2026-12-29 E2E_BASE_URL=http://localhost:3100 E2E_SLOW=1 npx playwright test -c playwright.capture.config.ts sitting/zz-error-probe
import { test } from '@playwright/test'
import { api, as, loadState, newUser } from './lib'

const S = loadState()
const DECLINED = S.m1 ?? ''
const PUBLISHED = S.m2 ?? ''
const NOPE = '00000000-0000-4000-8000-000000000000'

test.setTimeout(300_000)

test('error probe', async ({ browser }) => {
  const show = (label: string, r: { status: number, body: unknown }) => {
    const b = (r.body ?? {}) as { statusMessage?: string, message?: string }
    console.log(`EP ${label} :: ${r.status} | statusMessage=${JSON.stringify(b.statusMessage)} | message=${JSON.stringify(String(b.message ?? '').slice(0, 220))}`)
  }
  await as(browser, newUser(S, 'eic'), async (page) => {
    show('decline, reason too short (raw parse)', await api(page, 'POST', `/api/editor/journals/${DECLINED}/decline`, { reason: 'no' }))
    show('approve a declined manuscript (status check)', await api(page, 'POST', `/api/editor/journals/${DECLINED}/approve`, {}))
    show('request revisions, empty (validated)', await api(page, 'POST', `/api/editor/journals/${PUBLISHED}/request-revisions`, {}))
    show('manuscript that does not exist', await api(page, 'GET', `/api/editor/journals/${NOPE}`))
    show('not a valid id', await api(page, 'GET', '/api/editor/journals/not-an-id'))
  })
  await as(browser, newUser(S, 'author'), async (page) => {
    show('author opens editor page data (no permission)', await api(page, 'GET', `/api/editor/journals/${PUBLISHED}`))
    show('author revision on a published manuscript', await api(page, 'POST', `/api/author/submissions/${PUBLISHED}/revision`, { changesSummary: 'Trying a revision now.' }))
  })
})
