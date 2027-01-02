// Probe: send a broken id to every server address that takes one, and list which ones crash (status 500).
// Broken ids can't match any row, so nothing real is changed even for delete routes.
// Run: E2E_RUN=mvp-2026-12-29 E2E_BASE_URL=http://localhost:3100 E2E_SLOW=1 npx playwright test -c playwright.capture.config.ts sitting/zz-bad-id-probe
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from '@playwright/test'
import { as, loadState } from './lib'

const S = loadState()
const REAL = S.m2 ?? '' // a real manuscript, for routes with a second id
const BAD = 'not-a-real-id'
const SKIP = ['auth/[...all]', 'dev/mail/']

function routes(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) routes(p, out)
    else if (p.includes('[') && p.endsWith('.ts')) out.push(relative('server/api', p))
  }
  return out
}

test.setTimeout(600_000)

test('bad id probe', async ({ browser }) => {
  const list = routes('server/api').filter(r => !SKIP.some(s => r.includes(s))).sort()
  await as(browser, 'admin', async (page) => {
    for (const file of list) {
      const m = file.match(/\.(get|post|patch|delete)\.ts$/)
      if (!m) continue
      const method = m[1].toUpperCase()
      const path = file.replace(/\.(get|post|patch|delete)\.ts$/, '').replace(/\/index$/, '')
      const params = [...path.matchAll(/\[[^\]]+\]/g)].length
      // Every id broken; and, for two-id routes, a real first id with a broken second one.
      const urls = [path.replace(/\[[^\]]+\]/g, BAD)]
      if (params > 1 && REAL) { let i = 0; urls.push(path.replace(/\[[^\]]+\]/g, () => (i++ === 0 ? REAL : BAD))) }
      for (const u of urls) {
        const r = await page.request.fetch(`/api/${u}`, { method, data: method === 'GET' || method === 'DELETE' ? undefined : {}, failOnStatusCode: false, maxRedirects: 0, timeout: 120_000 })
        let text = ''
        try { const b = await r.json() as { statusMessage?: string, message?: string }; text = String(b.statusMessage ?? b.message ?? '').slice(0, 90) } catch { text = '(not JSON)' }
        console.log(`BID ${r.status() >= 500 ? 'CRASH' : 'ok   '} ${r.status()} ${method} /api/${u.replace(REAL, '<real>')} :: ${text}`)
      }
    }
  })
})

test('download by web-address name', async ({ browser }) => {
  await as(browser, 'admin', async (page) => {
    const list = await (await page.request.get('/api/journals?limit=1', { timeout: 120_000 })).json() as { journals?: { slug?: string }[] }
    const slug = list.journals?.[0]?.slug ?? ''
    if (!slug) throw new Error('no published article to test with')
    for (const [label, u] of [['real name', slug], ['made-up name', 'no-such-article-name']] as const) {
      const r = await page.request.get(`/api/journals/${u}/download`, { failOnStatusCode: false, maxRedirects: 0, timeout: 120_000 })
      console.log(`DL ${label} ${r.status()} ${r.headers()['content-type'] ?? ''}`)
    }
  })
})

// Routes that read the form before the id: send a valid form so the id is what gets tested.
// NOPE is well-formed but matches nothing, so nothing is written.
test('bad id with a valid form', async ({ browser }) => {
  const { defaultNotificationPreferences } = await import('../../../shared/validation/notifications')
  const NOPE = '00000000-0000-4000-8000-000000000000'
  await as(browser, 'admin', async (page) => {
    const list = await (await page.request.get('/api/journals?limit=1', { timeout: 120_000 })).json() as { journals?: { slug?: string }[] }
    const slug = list.journals?.[0]?.slug ?? ''
    if (!slug) throw new Error('no published article to test with')
    const cases: [string, string, unknown][] = []
    for (const id of [BAD, NOPE]) {
      cases.push(
        ['POST', `/api/categories/${id}/subcategories`, { name: 'Probe only' }],
        ['POST', `/api/subcategories/${id}/sub-subcategories`, { name: 'Probe only' }],
        ['POST', `/api/roles/${id}/permissions`, { permissionIds: [] }],
        ['POST', `/api/users/${id}/roles`, { roleId: NOPE }],
        ['POST', `/api/journals/${id}/versions/compare`, { leftVersionId: NOPE, rightVersionId: NOPE }],
        ['POST', `/api/journals/${id}/versions/revert`, { versionId: NOPE }],
        ['PATCH', `/api/users/${id}/notification-preferences`, defaultNotificationPreferences],
      )
    }
    cases.push(['GET', `/api/journals/${slug}/versions/${NOPE}/download`, undefined])
    for (const [method, url, data] of cases) {
      const r = await page.request.fetch(url, { method, data, failOnStatusCode: false, maxRedirects: 0, timeout: 120_000 })
      let text = ''
      try { const b = await r.json() as { statusMessage?: string }; text = String(b.statusMessage ?? '').slice(0, 80) } catch { text = '(not JSON)' }
      console.log(`VF ${r.status() >= 500 ? 'CRASH' : 'ok   '} ${r.status()} ${method} ${url.replace(slug, '<name>').replace(NOPE, '<no-match>')} :: ${text}`)
    }
  })
})
