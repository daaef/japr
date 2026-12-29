/**
 * Sign-off sitting helpers (2026-12-04 run).
 *
 * - Results go to e2e-results/sitting/sitting-results.json and are rendered into
 *   docs/signoff/SITTING-2026-12-04-progress.md after every record.
 * - New-user passwords are derived at runtime (HMAC of the username keyed by an existing
 *   env secret). They are never printed or written to any file.
 * - Screenshots mask every e-mail address before capture.
 */

import { createHmac } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Browser, BrowserContext, Page } from '@playwright/test'
import { env } from '../../helpers/env'
import { login, savedStatePath } from '../../helpers/auth'

export const ROOT = resolve(process.cwd())
// E2E_RUN=<name> keeps a run's screenshots, results and state apart (e.g. the MVP run-through);
// without it the paths are the 4 Dec sign-off sitting's, unchanged.
const RUN = process.env.E2E_RUN
export const SHOTS = RUN ? join(ROOT, `docs/signoff/runs/${RUN}/shots`) : join(ROOT, 'docs/signoff/shots')
const RESULTS = RUN ? join(ROOT, `e2e-results/runs/${RUN}/results.json`) : join(ROOT, 'e2e-results/sitting/sitting-results.json')
const STATE = RUN ? join(ROOT, `e2e-results/runs/${RUN}/state.json`) : join(ROOT, 'e2e-results/sitting/sitting-state.json')
const PROGRESS = RUN ? join(ROOT, `docs/signoff/runs/${RUN}/progress.md`) : join(ROOT, 'docs/signoff/SITTING-2026-12-04-progress.md')

mkdirSync(SHOTS, { recursive: true })
mkdirSync(dirname(RESULTS), { recursive: true })
mkdirSync(dirname(PROGRESS), { recursive: true })

export type Status = 'pass' | 'fail' | 'blocked' | 'held' | 'awaiting'
interface Row { id: string, status: Status, note: string, shot: boolean, at: string }

function readJson<T>(path: string, fallback: T): T {
  try { return JSON.parse(readFileSync(path, 'utf8')) as T } catch { return fallback }
}

// ---------------------------------------------------------------- state
export interface SittingState {
  stamp: string
  roles: Record<string, string>
  users: Record<string, { email: string, username: string, fullname: string, id?: string }>
  m1?: string
  m2?: string
  m1Title?: string
  m2Title?: string
  reviewerAId?: string
  [k: string]: unknown
}
export function loadState(): SittingState {
  const s = readJson<SittingState | null>(STATE, null)
  if (s) return s
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '').slice(4)
  const fresh: SittingState = { stamp, roles: {}, users: {} }
  saveState(fresh)
  return fresh
}
export function saveState(s: SittingState) { writeFileSync(STATE, JSON.stringify(s, null, 2)) }

// ---------------------------------------------------------------- passwords
export function pw(username: string): string {
  const key = env.accounts.admin.password
  return 'Sit-' + createHmac('sha256', key).update(username).digest('base64url').slice(0, 14) + '9a'
}

// ---------------------------------------------------------------- results
const ORDER = (id: string) => {
  const m = id.match(/^([AB])(\d)-(\d+)/)
  return m ? `${m[1]}${m[2]}-${m[3]!.padStart(3, '0')}` : id
}
export function record(id: string, status: Status, note: string, shot = true) {
  const rows = readJson<Row[]>(RESULTS, []).filter(r => r.id !== id)
  rows.push({ id, status, note: note.replace(/\|/g, '/').replace(/\n/g, ' '), shot, at: new Date().toISOString() })
  writeFileSync(RESULTS, JSON.stringify(rows, null, 2))
  render(rows)
}
function render(rows: Row[]) {
  const sorted = [...rows].sort((a, b) => ORDER(a.id).localeCompare(ORDER(b.id)))
  const count = (s: Status) => rows.filter(r => r.status === s).length
  const lines = [
    '# Sign-off sitting progress: 2026-12-04',
    '',
    `**Headline:** ${rows.length} steps recorded. Pass ${count('pass')}, fail ${count('fail')}, blocked ${count('blocked')}, held ${count('held')}, awaiting developer judgment ${count('awaiting')}.`,
    '',
    'Scope: all of Part B (fresh journey, M1 and M2) plus the Part A steps tagged with a security or blocker finding. Run against https://japr.vercel.app with Playwright (`e2e/capture/sitting/`). Screenshots are in `docs/signoff/shots/<step id>.png` with e-mail addresses masked.',
    '',
    'Status words: **pass** = matched the pass condition. **fail** = did not (what was seen is in the note). **blocked** = could not be done (why). **held** = not run, awaiting the developer\'s yes. **awaiting** = done and screenshotted, a person must judge it.',
    '',
    'New accounts are named "Sitting ..." with addresses at inbox.mailtrap.io. Their passwords exist only in the test run. Afe and Nani use the seeded login from `server/db/seeds/reviewers.ts`.',
    '',
    '| Step | Result | What was seen | Shot |',
    '|---|---|---|---|',
    ...sorted.map(r => `| ${r.id} | ${r.status} | ${r.note} | ${r.shot ? `[png](shots/${r.id}.png)` : '-'} |`)
  ]
  writeFileSync(PROGRESS, lines.join('\n') + '\n')
}

// ---------------------------------------------------------------- screenshots
export async function shot(page: Page, id: string, fullPage = true) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.evaluate(() => {
    const re = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const nodes: Text[] = []
    while (walker.nextNode()) nodes.push(walker.currentNode as Text)
    for (const n of nodes) n.data = n.data.replace(re, 'user@example.org')
    document.querySelectorAll('input, textarea').forEach((el) => {
      const f = el as HTMLInputElement
      if (f.value && /@/.test(f.value)) f.value = f.value.replace(re, 'user@example.org')
    })
  }).catch(() => {})
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(SHOTS, `${id}.png`), fullPage })
}

/** Render a small evidence page (for API-only checks) and screenshot it. */
export async function evidence(page: Page, id: string, title: string, body: unknown) {
  const text = typeof body === 'string' ? body : JSON.stringify(body, null, 2)
  const masked = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'user@example.org').slice(0, 6000)
  await page.setContent(`<html><body style="font-family:sans-serif;padding:24px"><h2>${id}: ${title.replace(/</g, '&lt;')}</h2><pre style="white-space:pre-wrap;font-size:12px">${masked.replace(/</g, '&lt;')}</pre></body></html>`)
  await page.screenshot({ path: join(SHOTS, `${id}.png`), fullPage: true })
}

// ---------------------------------------------------------------- sessions
export type Who = keyof typeof env.accounts | { label: string, email: string, password: string }

export async function openAs(browser: Browser, who: Who) {
  const label = typeof who === 'string' ? `sit-${who}` : `sit-${who.label}`
  const email = typeof who === 'string' ? env.accounts[who].email : who.email
  const password = typeof who === 'string' ? env.accounts[who].password : who.password
  const stored = savedStatePath(label)
  const ctx: BrowserContext = await browser.newContext({ baseURL: env.baseUrl, viewport: { width: 1440, height: 900 }, storageState: stored })
  const page = await ctx.newPage()
  // Local dev server against a remote database is slow; give pages room (E2E_SLOW=1).
  if (process.env.E2E_SLOW) { page.setDefaultNavigationTimeout(120_000); page.setDefaultTimeout(45_000) }
  const me = async () => {
    const r = await page.request.get('/api/me').catch(() => null)
    return r && r.ok() ? (await r.json()) as { authenticated?: boolean, user?: { id: string, name?: string }, roles?: string[] } : null
  }
  let m = stored ? await me() : null
  if (!m?.authenticated) {
    await login(page, email, password, label)
    m = await me()
  }
  return { ctx, page, me: m }
}

export async function as<T>(browser: Browser, who: Who, fn: (page: Page, me: { id: string, name?: string } | undefined) => Promise<T>): Promise<T> {
  const { ctx, page, me } = await openAs(browser, who)
  try { return await fn(page, me?.user) } finally { await ctx.close() }
}

export function newUser(s: SittingState, key: string) {
  const u = s.users[key]
  if (!u) throw new Error(`new user ${key} not created`)
  return { label: `new-${key}`, email: u.email, password: pw(u.username) }
}

// ---------------------------------------------------------------- JSON inspection
export function findKeys(obj: unknown, keys: string[], path = '$', out: string[] = []): string[] {
  if (Array.isArray(obj)) obj.forEach((v, i) => findKeys(v, keys, `${path}[${i}]`, out))
  else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (keys.includes(k) && v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)) out.push(`${path}.${k}`)
      findKeys(v, keys, `${path}.${k}`, out)
    }
  }
  return out
}
export function hasText(obj: unknown, needle: string) { return JSON.stringify(obj ?? '').includes(needle) }

export async function api(page: Page, method: 'GET' | 'POST' | 'PATCH', url: string, data?: unknown) {
  const r = method === 'GET' ? await page.request.get(url) : method === 'POST' ? await page.request.post(url, { data }) : await page.request.patch(url, { data })
  let body: unknown = null
  try { body = await r.json() } catch { body = (await r.text().catch(() => '')).slice(0, 300) }
  return { status: r.status(), body }
}
export function msg(body: unknown) {
  const b = body as Record<string, unknown> | null
  return String(b?.statusMessage ?? b?.message ?? '').slice(0, 200)
}

// ---------------------------------------------------------------- pdf
export function pdfFile(dir: string, title: string): string {
  const esc = (s: string) => s.replace(/[\\()]/g, '\\$&')
  const stream = `BT /F1 16 Tf 72 720 Td (${esc(title)}) Tj 0 -28 Td (Sign-off sitting test manuscript. Ignore.) Tj ET`
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ]
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  mkdirSync(dir, { recursive: true })
  const p = join(dir, `${title.replace(/\W+/g, '-').slice(0, 40)}.pdf`)
  writeFileSync(p, out)
  return p
}
