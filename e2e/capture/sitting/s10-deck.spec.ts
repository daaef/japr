import { test } from '@playwright/test'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { openAs, ROOT, type Who } from './lib'

const OUT = join(ROOT, 'docs/signoff/deck-shots')
const notes: string[] = []

async function snap(page: Page, name: string, full = false) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(1200)
  await page.evaluate(() => {
    const re = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const ns: Text[] = []
    while (w.nextNode()) ns.push(w.currentNode as Text)
    for (const n of ns) n.data = n.data.replace(re, 'user@example.org')
    document.querySelectorAll('input, textarea').forEach((el) => {
      const f = el as HTMLInputElement
      if (f.value && /@/.test(f.value)) f.value = f.value.replace(re, 'user@example.org')
    })
  }).catch(() => {})
  const body = (await page.locator('body').innerText().catch(() => '')) || ''
  const raw = body.match(/\b[a-z]+_[a-z_]+\b|\b[A-Z]{2,}_[A-Z_]+\b/g)
  if (raw) notes.push(`${name}: raw-looking values ${[...new Set(raw)].slice(0, 6).join(', ')}`)
  if (/error|something went wrong|not found|500/i.test(body.slice(0, 3000))) notes.push(`${name}: page text mentions error/not found`)
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full })
  notes.push(`${name}: saved at ${page.url().replace(/^https?:\/\/[^/]+/, '')}`)
}

async function firstHref(page: Page, re: RegExp) {
  const hrefs = await page.locator('a[href]').evaluateAll(as => as.map(a => (a as HTMLAnchorElement).getAttribute('href') || ''))
  return hrefs.find(h => re.test(h))
}

async function withRole(browser: any, who: Who, fn: (p: Page) => Promise<void>) {
  const { ctx, page } = await openAs(browser, who)
  try { await fn(page) } catch (e) { notes.push(`${String(who)}: ERROR ${(e as Error).message.split('\n')[0]}`) } finally { await ctx.close() }
}

test('deck-fixups', async ({ browser }) => {
  test.setTimeout(15 * 60_000)
  const go = { waitUntil: 'domcontentloaded' as const, timeout: 90_000 }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  await p.goto('/journals', go); await p.waitForLoadState('networkidle').catch(() => {})
  await p.getByText(/Read Article/i).first().click()
  await p.waitForURL(u => !/\/journals\/?$/.test(u.pathname), { timeout: 60_000 }).catch(() => {})
  await snap(p, '03-article')
  await ctx.close()
  await withRole(browser, 'copyDesk', async (pg) => {
    await pg.goto('/editor', go); await snap(pg, '12-copydesk-dashboard')
    await pg.goto('/copy-desk', go); await snap(pg, '13-copydesk-publish')
  })
  await withRole(browser, 'admin', async (pg) => {
    await pg.goto('/admin/users', go); await pg.waitForLoadState('networkidle').catch(() => {})
    await pg.getByRole('button', { name: 'Edit' }).nth(2).click().catch(() => pg.getByText('Edit', { exact: true }).nth(2).click())
    await pg.waitForTimeout(2500)
    await snap(pg, '17-admin-user-detail')
  })
  console.log('NOTES\n' + notes.join('\n'))
})
