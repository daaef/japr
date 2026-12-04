import { test, request as pwRequest } from '@playwright/test'
import { env } from '../../helpers/env'
import { waitForEmail } from '../../helpers/mailtrap'
import { api, as, evidence, findKeys, loadState, newUser, record, saveState, shot } from './lib'

const S = loadState()
type J = { id: string, slug?: string, title: string, approvalStatus?: string }
function journalsIn(body: unknown): J[] {
  const out: J[] = []
  const walk = (o: unknown) => {
    if (Array.isArray(o)) o.forEach(walk)
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>
      if (typeof r.id === 'string' && typeof r.title === 'string') out.push(r as unknown as J)
      else Object.values(r).forEach(walk)
    }
  }
  walk(body)
  return out
}

test('A0-05 / A0-07 public list and detail', async ({ page }) => {
  const list = await api(page, 'GET', '/api/journals?pageSize=100')
  const js = journalsIn(list.body)
  const statuses: Record<string, number> = {}
  for (const j of js) statuses[j.approvalStatus ?? 'unknown'] = (statuses[j.approvalStatus ?? 'unknown'] ?? 0) + 1
  await page.goto('/journals')
  await shot(page, 'A0-05')
  const nonPub = js.filter(j => j.approvalStatus && j.approvalStatus !== 'published')
  record('A0-05', nonPub.length ? 'fail' : 'pass', `Public list returns ${js.length} manuscripts; statuses ${JSON.stringify(statuses)}. ${nonPub.length ? `${nonPub.length} are not published (e.g. "${nonPub[0]!.title.slice(0, 60)}" = ${nonPub[0]!.approvalStatus}). Confirms 02 W4b / 03 J§6.` : 'Only published listed.'}`)
  S.publicApproved = nonPub.find(j => j.approvalStatus === 'approved')?.id
  const pub = js.find(j => j.approvalStatus === 'published') ?? js[0]
  S.publicPublished = pub?.id
  saveState(S)

  if (!pub) { record('A0-07', 'blocked', 'No public manuscript to open.', false); return }
  const seen: Record<string, unknown> = {}
  page.on('response', async (r) => {
    const u = new URL(r.url())
    if (u.pathname.startsWith('/api/journals/') && r.request().method() === 'GET') {
      try { seen[u.pathname] = await r.json() } catch { /* not json */ }
    }
  })
  await page.goto(`/journals/${pub.slug ?? pub.id}`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
  const dl = await page.getByRole('link', { name: /download/i }).count() + await page.getByRole('button', { name: /download/i }).count()
  const detail = await api(page, 'GET', `/api/journals/${pub.id}`)
  const comments = await api(page, 'GET', `/api/journals/${pub.id}/comments`)
  const bad = ['changeRequests', 'approvalComments', 'managingEditorNotice', 'userId', 'copyEditStatus', 'editorDecisionComment', 'createdBy']
  const hitsD = findKeys(detail.body, bad)
  const hitsC = findKeys(comments.body, bad)
  const pageHits = Object.entries(seen).flatMap(([k, v]) => findKeys(v, bad).map(h => `${k}:${h}`))
  await shot(page, 'A0-07')
  const hits = [...new Set([...hitsD.map(h => 'detail ' + h), ...hitsC.map(h => 'comments ' + h)])]
  record('A0-07', hits.length || dl ? 'fail' : 'pass', `Logged-out view of published "${pub.title.slice(0, 50)}". Download control on page: ${dl ? 'yes' : 'no'}. Fields in the responses: ${hits.length ? hits.slice(0, 12).join(', ') : 'none of the listed fields'}. Page loaded ${Object.keys(seen).length} journal API responses${pageHits.length ? ` (with ${pageHits.length} hits)` : ''}. Editor names in comments: check screenshot.`)
})

test('A6-05 / A6-06 / A6-10 / A6-11 author1', async ({ browser }) => {
  await as(browser, 'author1', async (page) => {
    const list = await api(page, 'GET', '/api/author/submissions')
    const keys = ['reviewers', 'reviewersRatings', 'journalUrl', 'approvalComments', 'managingEditorNotice']
    const hits = findKeys(list.body, keys)
    const byKey = Object.fromEntries(keys.map(k => [k, hits.filter(h => h.endsWith('.' + k)).length]))
    const revSample = JSON.stringify(list.body).match(/"reviewers":\[(\{[^\]]{0,300})/)?.[1] ?? ''
    const names = /"(fullname|name|email|userId)":/.test(revSample)
    await page.goto('/author/submissions')
    await shot(page, 'A6-05')
    await evidence(page, 'A6-05-response', 'author1 /api/author/submissions: leak fields found', { counts: byKey, firstReviewerEntryHasIdentity: names, sample: revSample.replace(/"(email)":"[^"]*"/g, '"$1":"hidden"').slice(0, 300) })
    record('A6-05', hits.length ? 'fail' : 'pass', `List response field counts: ${JSON.stringify(byKey)}. First reviewer entry carries identity fields: ${names}. ${hits.length ? 'Confirms 03 J§5.1.' : ''} Evidence: A6-05-response.png.`)

    const js = journalsIn(list.body)
    const withRev = js.find(j => /"reviewers":\[\{/.test(JSON.stringify(j))) ?? js[0]
    if (withRev) {
      const d = await api(page, 'GET', `/api/author/submissions/${withRev.id}`)
      const fb = await api(page, 'GET', `/api/author/submissions/${withRev.id}/feedback`)
      const h = [...findKeys(d.body, ['confidentialComments', 'fullname', 'email', 'userId']), ...findKeys(fb.body, ['confidentialComments', 'fullname', 'email', 'userId']).map(x => 'feedback' + x.slice(1))]
      await page.goto(`/author/submissions/${withRev.id}`)
      await shot(page, 'A6-06')
      const conf = h.filter(x => x.includes('confidential'))
      record('A6-06', conf.length ? 'fail' : 'pass', `Detail of "${withRev.title.slice(0, 40)}" (${withRev.approvalStatus}). Confidential comment fields: ${conf.length ? conf.slice(0, 4).join(', ') : 'none'}. Identity-type fields: ${h.filter(x => !x.includes('confidential')).slice(0, 6).join(', ') || 'none'} (may be the author's own).`)
      S.author1Own = withRev.id
      const own = JSON.stringify(list.body).match(/"journalUrl":"([^"]+)"/)?.[1]
      S.author1OwnUrl = own
    }

    // A6-10 another author's approved manuscript
    if (S.publicApproved) {
      const r = await page.request.get(`/api/journals/${S.publicApproved}/download`)
      await page.goto(`/journals/${S.publicApproved}`)
      await shot(page, 'A6-10')
      record('A6-10', r.status() === 200 ? 'fail' : 'pass', `author1 GET download of another author's approved (not published) manuscript: HTTP ${r.status()}${r.status() === 200 ? `, ${r.headers()['content-type']} file returned. Confirms 03 J§3.1.` : '.'}`)
    } else record('A6-10', 'blocked', 'No approved-but-unpublished manuscript found in the public list to test with. Covered again by B7-03.', false)
  })

  // A6-11: own storage address, logged out
  const url = S.author1OwnUrl as string | undefined
  const anon = await pwRequest.newContext({ baseURL: env.baseUrl })
  if (!url) {
    record('A6-11', 'blocked', 'author1 list response had no file address to try.', false)
  } else {
    const target = /^https?:/.test(url) ? url : `/api/files/${url}`
    const r = await anon.get(target).catch(() => null)
    const st = r?.status() ?? 0
    const host = /^https?:/.test(url) ? new URL(url).host.replace(/^[^.]+/, '<store>') : 'storage key (not a URL)'
    await as(browser, 'admin', async (page) => { await evidence(page, 'A6-11', 'author1 own file address fetched logged out', `address kind: ${host}\nHTTP status logged out: ${st}\ncontent-type: ${r?.headers()['content-type'] ?? '-'}`) })
    if (!/^https?:/.test(url)) { record('A6-11', 'blocked', `The list response exposes a storage key, not a web address, so there was nothing to open logged out (tried ${target}: HTTP ${st}).`); return }
    record('A6-11', st === 200 ? 'fail' : 'pass', `Own file address from the list response (${host}) fetched without login: HTTP ${st}${st === 200 ? ' file returned. Confirms 03 J§3.2.' : '.'}`)
  }
  await anon.dispose()
  saveState(S)
})

test('B3 desk receives M1', async ({ browser }) => {
  test.setTimeout(300_000)
  const title = S.m1Title as string
  const check = async (key: string, step: string) => {
    await as(browser, newUser(S, key), async (page) => {
      const n = await api(page, 'GET', '/api/notifications?pageSize=50')
      const inApp = JSON.stringify(n.body).includes(title)
      let mail = 'no'
      try { const m = await waitForEmail({ to: S.users[key]!.email, subjectContains: 'M1 review', after: new Date(Date.now() - 6 * 3600_000), timeoutMs: 20_000 }); mail = `yes ("${m.subject.slice(0, 70)}")` } catch { /* none */ }
      await page.goto(key === 'cde' ? '/copy-desk/notifications' : '/editor/notifications')
      await page.waitForLoadState('networkidle')
      if (new URL(page.url()).pathname.includes('404') || (await page.getByText(/not found/i).count())) await page.goto('/notifications')
      await shot(page, step)
      if (step !== 'B3-03') record(step, inApp || mail.startsWith('yes') ? 'pass' : 'fail', `In-app notification about M1: ${inApp ? 'yes' : 'no'}. Email: ${mail}.`)
      if (step === 'B3-03') {
        await page.goto('/copy-desk')
        await page.waitForLoadState('networkidle')
        const links = await page.locator('nav a, aside a').allInnerTexts()
        const m1Visible = await page.getByText(title).count()
        await shot(page, 'B3-03')
        record('B3-03', m1Visible ? 'pass' : 'fail', `Copy desk: in-app notification ${inApp ? 'yes' : 'no'}, email ${mail}. Sidebar links: ${links.map(x => x.trim()).filter(Boolean).join(', ')}. M1 visible from the copy desk queue: ${m1Visible ? 'yes' : 'no'}. Confirms 02 W1 if no.`)
      }
    })
  }
  await check('me', 'B3-01')
  await check('eic', 'B3-02')
  await check('cde', 'B3-03')

  await as(browser, newUser(S, 'me'), async (page) => {
    const where: string[] = []
    for (const p of ['/editor/submissions', '/editor/in-progress']) {
      await page.goto(p)
      await page.waitForLoadState('networkidle')
      if (await page.getByText(title).count()) where.push(p)
      if (p === '/editor/in-progress') await shot(page, 'B3-04')
    }
    record('B3-04', where.length ? 'pass' : 'fail', `M1 listed in: ${where.join(', ') || 'neither Pending Review nor In Progress'}. Shot shows In Progress tab.`)
  })
  await as(browser, newUser(S, 'eic'), async (page) => {
    await page.goto(`/editor/journals/${S.m1}`)
    await page.waitForLoadState('networkidle')
    const assign = page.getByRole('button', { name: /Assign (selected )?reviewers/i })
    const n = await assign.count()
    const sug = await page.getByText('Reviewer suggestions', { exact: true }).count()
    await shot(page, 'B3-05')
    record('B3-05', n ? 'pass' : 'fail', `New editor-in-chief on M1: assign reviewers button ${n ? 'present' : 'absent'}, reviewer suggestions panel ${sug ? 'shown' : 'not shown'}.${n ? '' : ' Confirms 01 M5.'}`)
  })
})
