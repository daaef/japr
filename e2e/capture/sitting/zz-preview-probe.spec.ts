// Probe: the Word preview through the local test site, after the allow-list cleaner.
import { test } from '@playwright/test'
import { api, as, loadState, newUser, shot } from './lib'
const S = loadState()
test.setTimeout(300_000)
test('word preview probe', async ({ browser }) => {
  await as(browser, newUser(S, 'eic'), async (page) => {
    for (const id of (process.env.PV_IDS ?? '').split(',')) {
      const r = await api(page, 'GET', `/api/doc-preview/${id}`)
      const b = r.body as { type?: string, html?: string, statusMessage?: string }
      const html = b.html ?? ''
      console.log(`PV ${id.slice(0, 8)} :: ${r.status} type=${b.type} len=${html.length} csp=${html.includes('Content-Security-Policy')} paragraphs=${(html.match(/<p>/g) ?? []).length} imgs=${(html.match(/<img /g) ?? []).length} ${b.statusMessage ?? ''}`)
    }
    const first = (process.env.PV_IDS ?? '').split(',')[0]
    await page.goto(`/journals/${first}`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(4000)
    await shot(page, 'PV-01-word-preview')
  })
})
