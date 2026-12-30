import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, request as pwRequest, type Page } from '@playwright/test'
import { env } from '../../helpers/env'
import { api, as, evidence, findKeys, loadState, msg, newUser, pdfFile, pw, record, saveState, shot, type Who } from './lib'

const S = loadState()
const CONF = 'SITTING-CONFIDENTIAL-NOTE'
const author = (): Who => ({ label: 'new-author', email: S.users.author!.email, password: pw(S.users.author!.username) })
const status = async (page: Page, id: string) => JSON.stringify((await api(page, 'GET', `/api/editor/journals/${id}`)).body).match(/"approvalStatus":"([^"]+)"/)?.[1] ?? '?'

async function review(page: Page, journal: string, rec: string) {
  await page.goto(`/reviewer/journals/${journal}/review`)
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Full review', { exact: false }).fill('Sitting test review. The methodology is described clearly and the conclusions follow from the evidence.')
  await page.getByLabel('Comments to author', { exact: false }).fill('Sitting test comments for the author. Thank you.')
  await page.getByLabel('Confidential comments to editor', { exact: false }).fill(`${CONF} for editors only.`)
  const radio = page.getByRole('radio', { name: rec, exact: true })
  if (await radio.count()) await radio.click({ force: true })
  else await page.locator('label').filter({ hasText: new RegExp(`^\\s*${rec}\\s*$`) }).first().click()
  await page.getByRole('button', { name: 'Submit review', exact: true }).click()
  const ok = await page.getByRole('button', { name: 'Submit review', exact: true }).count().then(async () => {
    try { await page.getByRole('button', { name: 'Submit review', exact: true }).waitFor({ state: 'detached', timeout: 30_000 }); return true } catch { return false }
  })
  return ok
}

test('D5 setup: AE-1 suggests a title change on M2', async ({ browser }) => {
  await as(browser, newUser(S, 'ae1'), async (page) => {
    const r = await api(page, 'POST', '/api/reviewer/journals/request-change', { journalId: S.m2, changes: [{ field: 'title', suggestedChange: `${S.m2Title} revised`, comment: 'Sitting test suggestion.' }] })
    S.d5setup = `${r.status} ${msg(r.body)}`
    const st = await api(page, 'GET', `/api/reviewer/journals/${S.m2}/enhanced-review`)
    S.d5status = JSON.stringify(st.body).match(/"approvalStatus":"([^"]+)"/)?.[1]
    saveState(S)
  })
})

test('B5 reviews and decision on M1', async ({ browser }) => {
  test.setTimeout(500_000)
  const a1 = await as(browser, newUser(S, 'ae1'), async p => { const ok = await review(p, S.m1 as string, 'Accept'); await shot(p, 'B5-01'); return ok })
  record('B5-01', a1 ? 'pass' : 'fail', `AE-1 submitted an "Accept" review on M1 with a confidential note: ${a1 ? 'form locked after submit' : 'submit button still there after 30 s'}.`)
  const a2 = await as(browser, newUser(S, 'ae2'), async p => { const ok = await review(p, S.m1 as string, 'Reject'); await shot(p, 'B5-02'); return ok })
  record('B5-02', a2 ? 'pass' : 'fail', `AE-2 submitted a "Reject" review on M1: ${a2 ? 'done' : 'not confirmed'}.`)

  // A5-09 / A5-10 as reviewer A (still in progress on M1)
  if (S.revAOnM1) {
    await as(browser, 'reviewerA', async (page) => {
      const r = await api(page, 'GET', `/api/reviewer/journals/${S.m1}/enhanced-review`)
      const txt = JSON.stringify(r.body)
      const coIds = [S.users.ae1!.id!, S.users.ae2!.id!].filter(id => txt.includes(id))
      const names = ['ae1', 'ae2'].filter(k => txt.includes(S.users[k]!.fullname))
      const conf = txt.includes(CONF)
      const ratings = findKeys(r.body, ['rating', 'criteriaRatings']).length
      await page.goto(`/reviewer/journals/${S.m1}/review`)
      await shot(page, 'A5-09')
      await evidence(page, 'A5-10', 'reviewer A: what the review page response reveals about co-reviewers', { coReviewerUserIdsFound: coIds.length, coReviewerNamesFound: names.length, confidentialNoteVisible: conf, ratingFields: ratings })
      record('A5-09', coIds.length ? 'fail' : 'pass', `Reviewer A's M1 review-page response contains ${coIds.length} co-reviewer user ids.${coIds.length ? ' Confirms 03 J§5.2.' : ''}`)
      record('A5-10', names.length || conf ? 'fail' : (ratings ? 'fail' : 'pass'), `Reviewer A sees co-reviewers' names: ${names.length ? 'yes' : 'no'}; AE-1/AE-2 confidential note: ${conf ? 'yes' : 'no'}; rating fields: ${ratings}.`)
    })
    const d = await as(browser, 'reviewerA', async (page) => {
      const r = await api(page, 'POST', '/api/reviewer/journals/decline-with-comment', { journalId: S.m1, comment: 'Sitting test: declining after accepting.' })
      await page.goto('/reviewer/declined')
      await shot(page, 'B5-03')
      return `${r.status} ${msg(r.body)}`
    })
    const st = await as(browser, newUser(S, 'me'), p => status(p, S.m1 as string))
    record('B5-03', st === 'reviewed' ? 'pass' : 'fail', `Reviewer A declined M1 with a comment (server ${d}). M1 status now "${st}".`)
  } else {
    for (const id of ['A5-09', 'A5-10', 'B5-03']) record(id, 'blocked', 'Reviewer A could not be added to M1 (B4-04/B4-05).', false)
  }

  // B5-04 / B5-05 new EiC approve at reviewed
  // E2E_M1_REVISION=1 leaves M1 unapproved so the revision round (B5-07, B6) can be reached.
  if (!process.env.E2E_M1_REVISION) await as(browser, newUser(S, 'eic'), async (page) => {
    await page.goto(`/editor/journals/${S.m1}`)
    await page.waitForLoadState('networkidle')
    const st = await status(page, S.m1 as string)
    const btn = page.getByRole('button', { name: /^Approve( manuscript)?$/i }).first()
    if (!(await btn.count())) {
      await shot(page, 'B5-04')
      record('B5-04', 'pass', `M1 at "${st}": no Approve button shown to the new EiC (hidden).`)
      record('B5-05', 'blocked', 'No error to read: the Approve button was not shown.', false)
      return
    }
    const lbl = page.getByLabel('Approval comment').first()
    if (await lbl.count()) await lbl.fill('Sitting approval attempt.')
    const resp = page.waitForResponse(r => r.url().includes('/approve'), { timeout: 20_000 }).catch(() => null)
    await btn.click()
    const r = await resp
    await page.waitForTimeout(2000)
    await shot(page, 'B5-04')
    const err = (await page.locator('[role="alert"], .text-error').allInnerTexts().catch(() => [])).join(' / ').slice(0, 200)
    const code = r?.status() ?? 0
    record('B5-04', code && code < 300 ? 'pass' : 'fail', `M1 at "${st}": EiC clicked Approve; server answered ${code || 'no request'}. ${code >= 400 ? 'Button shown but the action is refused. Confirms 02 D2.' : ''}`)
    await shot(page, 'B5-05')
    record('B5-05', 'awaiting', `Judge the message shown after the refused Approve: "${err || '(none captured)'}".`)
  })

  // B5-06 new author sees M1
  await as(browser, author(), async (page) => {
    const d = await api(page, 'GET', `/api/author/submissions/${S.m1}`)
    const f = await api(page, 'GET', `/api/author/submissions/${S.m1}/feedback`)
    const txt = JSON.stringify([d.body, f.body])
    const conf = txt.includes(CONF)
    const names = ['ae1', 'ae2'].filter(k => txt.includes(S.users[k]!.fullname))
    await page.goto(`/author/submissions/${S.m1}`)
    await shot(page, 'B5-06')
    record('B5-06', conf || names.length ? 'fail' : 'pass', `New author's M1 detail and feedback responses: confidential note ${conf ? 'PRESENT' : 'absent'}; reviewer names ${names.length ? 'PRESENT' : 'absent'}.`)
  })

  // A7-10 seeded copy desk on M1
  await as(browser, 'copyDesk', async (page) => {
    const a = await api(page, 'GET', `/api/editor/journals/${S.m1}`)
    const b = await api(page, 'GET', `/api/editor/journals/${S.m1}/enhanced-review`)
    const conf = JSON.stringify([a.body, b.body]).includes(CONF)
    await page.goto(`/editor/journals/${S.m1}`)
    await shot(page, 'A7-10')
    const onPage = await page.getByText(CONF).count()
    record('A7-10', conf || onPage ? 'fail' : 'pass', `Copy desk on M1: reviewers' confidential note in the responses: ${conf ? 'yes' : 'no'}; on the page: ${onPage ? 'yes' : 'no'}.${conf ? ' Confirms 03 J§2.' : ''}`)
  })

  // B5-07 new ME requests revisions
  await as(browser, newUser(S, 'me'), async (page) => {
    await page.goto(`/editor/journals/${S.m1}`)
    await page.waitForLoadState('networkidle')
    const field = page.getByLabel('Revision request').first()
    let via = ''
    if (await field.count()) {
      await field.fill('Sitting test: please clarify the methodology section.')
      await page.getByRole('button', { name: 'Request revisions', exact: true }).first().click()
      await page.waitForTimeout(4000)
      via = 'page form'
    } else {
      const r = await api(page, 'POST', `/api/editor/journals/${S.m1}/request-revisions`, { details: 'Sitting test: please clarify the methodology section.' })
      via = `no form on the page; server call ${r.status} ${msg(r.body)}`
    }
    const st = await status(page, S.m1 as string)
    await page.reload()
    await shot(page, 'B5-07')
    record('B5-07', st === 'changes_requested' ? 'pass' : 'fail', `New ME requested revisions on M1 via ${via}. Status now "${st}".`)
  })
})

test('B6 revision round on M1', async ({ browser }) => {
  test.setTimeout(400_000)
  const blobUrls: string[] = []
  await as(browser, author(), async (page) => {
    page.on('response', async (r) => {
      if (/blob\.vercel-storage\.com/.test(r.url())) blobUrls.push(r.url().split('?')[0]!)
      try { const t = await r.text(); const m = t.match(/https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/[^"]+/i); if (m) blobUrls.push(m[0]) } catch { /* binary */ }
    })
    await page.goto(`/author/submissions/${S.m1}`)
    await page.waitForLoadState('networkidle')
    const sum = page.getByLabel('Changes summary', { exact: false })
    if (!(await sum.count())) { await shot(page, 'B6-01'); record('B6-01', 'fail', 'No revision form on M1 for the author.'); return }
    await sum.fill('Sitting test revision: clarified the methodology section.')
    const file = page.locator('input[type="file"]').first()
    if (await file.count()) {
      await file.setInputFiles(pdfFile(mkdtempSync(join(tmpdir(), 'sit-')), `Sitting ${S.stamp} M1 revision`))
      const up = page.getByRole('button', { name: /upload/i }).first()
      if (await up.isVisible().catch(() => false)) { await up.click(); await page.waitForTimeout(5000) }
    }
    await page.getByRole('button', { name: 'Submit revision', exact: true }).click()
    const ok = await page.getByText(/Revision submitted/i).first().isVisible({ timeout: 120_000 }).catch(() => false)
    await shot(page, 'B6-01')
    const d = await api(page, 'GET', `/api/author/submissions/${S.m1}`)
    const st = JSON.stringify(d.body).match(/"approvalStatus":"([^"]+)"/)?.[1]
    record('B6-01', ok ? 'pass' : 'fail', `Author submitted a revision with a new file: ${ok ? 'confirmation shown' : 'no confirmation'}. Status now "${st}".`)
  })
  S.blobUrls = [...new Set(blobUrls)]
  saveState(S)

  const look = async (who: Who, step: string, label: string) => as(browser, who, async (page) => {
    await page.goto(`/editor/journals/${S.m1}`)
    await page.waitForLoadState('networkidle')
    const locked = await page.getByText(/unlock after peer review/i).count()
    const assign = page.getByRole('button', { name: /Assign (selected )?reviewers/i })
    const aOk = (await assign.count()) ? await assign.isEnabled() : false
    const rr = await page.getByRole('button', { name: 'Request revisions', exact: true }).count()
    await shot(page, step)
    return `${label}: "decisions unlock after peer review" ${locked ? 'shown' : 'not shown'}, assign reviewers ${aOk ? 'enabled' : 'not available'}, request revisions ${rr ? 'shown' : 'not shown'}`
  })
  const me = await look(newUser(S, 'me'), 'B6-02', 'New ME')
  record('B6-02', /enabled|request revisions shown/.test(me) ? 'pass' : 'fail', `${me}.${/enabled|request revisions shown/.test(me) ? '' : ' No way forward for round 2. Confirms 02 D1.'}`)
  const eic = await look(newUser(S, 'eic'), 'B6-03', 'New EiC')
  const cde = await look(newUser(S, 'cde'), 'B6-03-cde', 'New CDE')
  const fwd = /enabled|request revisions shown/.test(eic + cde)
  record('B6-03', fwd ? 'pass' : 'fail', `${eic}. ${cde} (B6-03-cde.png).${fwd ? '' : ' Confirms 02 D1.'}`)

  await as(browser, 'reviewerA', async (page) => {
    const v = await api(page, 'GET', `/api/journals/${S.m1}/versions`)
    await page.goto(`/journals/${S.m1}/versions`)
    await shot(page, 'B6-04')
    record('B6-04', 'pass', `Note only: reviewer A (declined in round 1) asking for M1 versions gets HTTP ${v.status}${v.status === 200 ? ' (still has access)' : ''}.`)
  })
})

test('B7 approval path on M2', async ({ browser }) => {
  test.setTimeout(500_000)
  const r1 = await as(browser, newUser(S, 'ae1'), p => review(p, S.m2 as string, 'Accept'))
  const r2 = await as(browser, newUser(S, 'ae2'), async p => { const ok = await review(p, S.m2 as string, 'Accept'); await shot(p, 'B7-01'); return ok })
  const st = await as(browser, newUser(S, 'me'), p => status(p, S.m2 as string))
  record('B7-01', st === 'approved' ? 'pass' : 'fail', `AE-1 ${r1 ? 'and' : 'NOT'} AE-2 ${r2 ? '' : 'NOT '}submitted Accept on M2. M2 status now "${st}" with no editor action. (ER-1 still in progress.)`)

  const anon = await pwRequest.newContext({ baseURL: env.baseUrl })
  const l = await anon.get(`/api/journals?search=${encodeURIComponent(S.m2Title as string)}`)
  const listed = (await l.text()).includes(S.m2Title as string)
  await anon.dispose()
  await as(browser, 'author2', async (page) => {
    await page.context().clearCookies()
    await page.goto(`/journals?search=${encodeURIComponent(S.m2Title as string)}`)
    await shot(page, 'B7-02')
  })
  record('B7-02', listed ? 'fail' : 'pass', `M2 at "${st}" (not yet published) ${listed ? 'IS listed on the public /journals search. Confirms 02 W4b / 03 J§6.' : 'is not listed publicly.'}`)

  await as(browser, 'author1', async (page) => {
    const d = await page.request.get(`/api/journals/${S.m2}/download`)
    const v = await api(page, 'GET', `/api/journals/${S.m2}/versions`)
    const vid = JSON.stringify(v.body).match(/"id":"([0-9a-f-]{36})"/)?.[1]
    const vd = vid ? (await page.request.get(`/api/journals/${S.m2}/versions/${vid}/download`)).status() : 0
    await evidence(page, 'B7-03', 'author1 (not the owner) fetching approved M2', `download current file: HTTP ${d.status()} ${d.headers()['content-type'] ?? ''}\nversion list: HTTP ${v.status}\nold version download: HTTP ${vd}`)
    record('B7-03', d.status() === 200 || vd === 200 ? 'fail' : 'pass', `author1 downloading someone else's approved M2: file HTTP ${d.status()}, versions list ${v.status}, version file ${vd}.${d.status() === 200 ? ' Confirms 03 J§3.1 / J§4.' : ''}`)
  })
  await as(browser, 'reviewerA', async (page) => {
    const d = await page.request.get(`/api/journals/${S.m2}/download`)
    await evidence(page, 'A5-12', 'reviewer A (not assigned to M2) downloading approved M2', `HTTP ${d.status()} ${d.headers()['content-type'] ?? ''}`)
    record('A5-12', d.status() === 200 ? 'fail' : 'pass', `Reviewer A, not assigned to M2, downloading approved M2: HTTP ${d.status()}.${d.status() === 200 ? ' Confirms 03 J§3.1.' : ''}`)
  })

  const pubBtn = async (who: Who, step: string) => as(browser, who, async (page) => {
    await page.goto(`/editor/journals/${S.m2}`)
    await page.waitForLoadState('networkidle')
    const b = page.getByRole('button', { name: 'Approve for publication', exact: true })
    const n = await b.count()
    const en = n ? await b.isEnabled() : false
    await shot(page, step)
    return n ? (en ? 'shown and enabled' : 'shown but disabled') : 'absent'
  })
  const nme = await pubBtn(newUser(S, 'me'), 'B7-04')
  record('B7-04', 'pass', `Note only: "Approve for publication" for the new ME on approved M2 is ${nme}. Owners decide (02 D4).`)
  const sme = await pubBtn('me', 'A3-05')
  record('A3-05', 'pass', `Note only: for the seeded ME on approved M2 the button is ${sme}. Owners to confirm (02 D4).`)

  await as(browser, newUser(S, 'eic'), async (page) => {
    await page.goto(`/editor/journals/${S.m2}`)
    await page.waitForLoadState('networkidle')
    const b = page.getByRole('button', { name: 'Approve for publication', exact: true })
    if (!(await b.count()) || !(await b.isEnabled())) { await shot(page, 'B7-05'); record('B7-05', 'fail', 'New EiC has no usable "Approve for publication" on approved M2.'); return }
    await b.click()
    await page.waitForTimeout(4000)
    await shot(page, 'B7-05')
    const j = JSON.stringify((await api(page, 'GET', `/api/editor/journals/${S.m2}`)).body)
    const ce = j.match(/"copyEditStatus":"([^"]+)"/)?.[1]
    record('B7-05', ce === 'ready_for_publication' ? 'pass' : 'fail', `New EiC clicked "Approve for publication" on M2. Copy-edit status now "${ce}". Author email not checked.`)
  })
})

test('B8 copy desk publishes and public check', async ({ browser }) => {
  test.setTimeout(400_000)
  await as(browser, newUser(S, 'cde'), async (page) => {
    await page.goto('/copy-desk')
    await page.waitForLoadState('networkidle')
    const row = page.locator('tr, li, div').filter({ hasText: S.m2Title as string }).last()
    const listed = await page.getByText(S.m2Title as string).count()
    await shot(page, 'B8-01')
    record('B8-01', listed ? 'pass' : 'fail', `M2 ${listed ? 'is' : 'is NOT'} in the new CDE's copy desk queue.`)
    if (!listed) { record('B8-02', 'blocked', 'M2 not in the queue.', false); return }
    let dialog = ''
    page.once('dialog', async d => { dialog = d.message(); await d.accept() })
    const btn = row.getByRole('button', { name: 'Mark Published' }).first()
    await (await btn.count() ? btn : page.getByRole('button', { name: 'Mark Published' }).first()).click()
    await page.waitForTimeout(1500)
    const confirmUi = await page.getByRole('dialog').count()
    if (confirmUi) { await shot(page, 'B8-02-confirm'); await page.getByRole('dialog').getByRole('button', { name: /publish|confirm|yes/i }).first().click() }
    await page.waitForTimeout(4000)
    await shot(page, 'B8-02')
    const st = await status(page, S.m2 as string)
    record('B8-02', st === 'published' && (dialog || confirmUi) ? 'pass' : 'fail', `Clicked "Mark Published": ${dialog || confirmUi ? 'confirmation asked' : 'NO confirmation asked, published at once'}. M2 status now "${st}".`)
  })

  await as(browser, 'author2', async (page) => {
    await page.context().clearCookies()
    const seen: Record<string, unknown> = {}
    page.on('response', async (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/journals/')) { try { seen[u.pathname] = await r.json() } catch { /* */ } } })
    const list = await api(page, 'GET', `/api/journals?search=${encodeURIComponent(S.m2Title as string)}`)
    const slug = JSON.stringify(list.body).match(/"slug":"([^"]+)"/)?.[1] ?? S.m2
    await page.goto(`/journals/${slug}`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(2000)
    const visible = await page.getByText(S.m2Title as string).count()
    const prev = await page.getByRole('button', { name: /preview/i }).count()
    await shot(page, 'B8-03')
    record('B8-03', visible ? 'pass' : 'fail', `Logged-out visitor opens M2: title ${visible ? 'visible' : 'NOT visible'}; preview button ${prev ? 'shown' : 'hidden'}.`)
    const d = await api(page, 'GET', `/api/journals/${S.m2}`)
    const c = await api(page, 'GET', `/api/journals/${S.m2}/comments`)
    const bad = ['changeRequests', 'managingEditorNotice', 'userId', 'copyEditStatus', 'approvalComments', 'editorDecisionComment']
    const hits = [...findKeys(d.body, bad).map(x => 'detail' + x.slice(1)), ...findKeys(c.body, bad).map(x => 'comments' + x.slice(1))]
    const names = ['eic', 'me', 'ae1', 'ae2', 'er1', 'cde'].filter(k => JSON.stringify([d.body, c.body]).includes(S.users[k]!.fullname))
    await evidence(page, 'B8-04', 'M2 public responses (logged out)', { fieldHits: hits, staffNamesFound: names.map(k => S.users[k]!.fullname) })
    record('B8-04', hits.length || names.length ? 'fail' : 'pass', `Public M2 responses: fields ${hits.join(', ') || 'none'}; staff names ${names.map(k => S.users[k]!.fullname).join(', ') || 'none'}.${hits.length || names.length ? ' Confirms 03 J§5.3/J§5.4, 02 S4.' : ''}`)
    await page.goto(`/journals/${slug}`)
    await shot(page, 'B8-06')
    record('B8-06', 'awaiting', 'Read the public M2 page as a professor: layout, wording, and whether an editor name appears in comments.')
  })

  // B8-05 / A6-11: stored file addresses logged out
  const anon = await pwRequest.newContext()
  const host = (S.blobUrls as string[] | undefined)?.map(u => u.match(/^https:\/\/[^/]+/)?.[0]).find(Boolean)
  if (!host) {
    record('B8-05', 'blocked', 'The store address never appeared in any response the browser saw during the revision upload, so there was no file address to try.', false)
  } else {
    const t = async (id: string) => { const r = await anon.get(`${host}/journals/${id}.pdf`).catch(() => null); return r?.status() ?? 0 }
    const m2 = await t(S.m2 as string)
    const m1 = await t(S.m1 as string)
    await as(browser, 'admin', async (page) => { await evidence(page, 'B8-05', 'stored file addresses fetched logged out', `store: <hidden>\nM2 (published) journals/<id>.pdf: HTTP ${m2}\nM1 (unpublished) journals/<id>.pdf: HTTP ${m1}`) })
    record('B8-05', m1 === 200 ? 'fail' : 'pass', `Logged out, file address journals/<id>.pdf on the store: M2 HTTP ${m2}, M1 (unpublished) HTTP ${m1}.${m1 === 200 ? ' Unpublished manuscript downloadable without login. Confirms 03 J§3.2.' : ''}`)
    if (S.author1Own) {
      const a = await t(S.author1Own as string)
      record('A6-11', a === 200 ? 'fail' : 'pass', `author1's own file at the store address journals/<id>.pdf, fetched logged out: HTTP ${a}.${a === 200 ? ' Confirms 03 J§3.2.' : ''}`, false)
    }
  }
  await anon.dispose()
})

test('A6-09 author-update on published M2', async ({ browser }) => {
  if (!String(S.d5setup ?? '').startsWith('200')) { record('A6-09', 'blocked', `Could not create a pending change request on M2 to resolve (reviewer request-change answered ${S.d5setup}).`, false); return }
  await as(browser, author(), async (page) => {
    const before = JSON.stringify((await api(page, 'GET', `/api/author/submissions/${S.m2}`)).body).match(/"approvalStatus":"([^"]+)"/)?.[1]
    const r = await api(page, 'POST', `/api/author/submissions/${S.m2}/author-update`, { updates: { title: `${S.m2Title} revised` } })
    const after = JSON.stringify((await api(page, 'GET', `/api/author/submissions/${S.m2}`)).body).match(/"approvalStatus":"([^"]+)"/)?.[1]
    await page.goto(`/author/submissions/${S.m2}`)
    await shot(page, 'A6-09')
    record('A6-09', after !== before ? 'fail' : 'pass', `Owner (new author, not author1) sent "Submit changes" on M2 while "${before}": server ${r.status} ${msg(r.body)}; status after "${after}".${after !== before ? ' Published manuscript pulled back. Confirms 02 D5.' : ''}`)
  })
})

test('A1-09 admin versions storage keys', async ({ browser }) => {
  await as(browser, 'admin', async (page) => {
    const v = await api(page, 'GET', `/api/journals/${S.m1}/versions`)
    const keys = JSON.stringify(v.body).match(/journals\/[0-9a-f-]{36}[^"]*/g) ?? []
    await page.goto(`/admin/journals/${S.m1}`)
    await page.waitForLoadState('networkidle')
    await page.getByRole('tab', { name: /version/i }).first().click().catch(() => {})
    await page.waitForTimeout(1500)
    const onPage = await page.getByText(/journals\/[0-9a-f-]{8}/).count()
    await shot(page, 'A1-09')
    record('A1-09', keys.length || onPage ? 'fail' : 'pass', `Admin M1 versions: storage keys in the response ${keys.length}, on screen ${onPage}.`)
  })
})
