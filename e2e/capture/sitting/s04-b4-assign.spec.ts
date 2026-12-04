import { test, type Page } from '@playwright/test'
import { waitForEmail } from '../../helpers/mailtrap'
import { api, as, evidence, findKeys, loadState, msg, newUser, record, saveState, shot, type Who } from './lib'

const S = loadState()
const ids = (keys: string[]) => keys.map(k => S.users[k]!.id!)

async function assignUI(page: Page, journal: string, keys: string[]) {
  await page.goto(`/editor/journals/${journal}`)
  await page.waitForLoadState('networkidle')
  const missing: string[] = []
  for (const k of keys) {
    const label = page.locator('label').filter({ hasText: S.users[k]!.fullname }).first()
    if (await label.count()) await label.click()
    else missing.push(k)
  }
  if (missing.length) return { via: 'ui', ok: false, missing }
  await page.getByRole('button', { name: /Assign (selected )?reviewers/i }).click()
  const ok = await page.getByText('Reviewer assignments updated.', { exact: true }).isVisible({ timeout: 20_000 }).catch(() => false)
  return { via: 'ui', ok, missing }
}

test('B4-01 new ME assigns AE-1, AE-2, ER-1 to M1 and M2', async ({ browser }) => {
  test.setTimeout(300_000)
  if (S.b4assigned) { test.skip(true, 'done'); return }
  const notes: string[] = []
  let allOk = true
  await as(browser, newUser(S, 'me'), async (page) => {
    for (const m of ['m1', 'm2'] as const) {
      const r = await assignUI(page, S[m] as string, ['ae1', 'ae2', 'er1'])
      if (r.ok) notes.push(`${m}: assigned through the page (ticked the three new reviewers in suggestions)`)
      else {
        const a = await api(page, 'POST', `/api/editor/journals/${S[m]}/assign-reviewers`, { journalId: S[m], reviewerUserIds: ids(['ae1', 'ae2', 'er1']) })
        notes.push(`${m}: not in the page's suggestions (${r.missing.join(',')}); server call as the ME returned ${a.status} ${msg(a.body)}`)
        if (a.status >= 300) allOk = false
      }
      if (m === 'm1') { await page.goto(`/editor/journals/${S.m1}`); await shot(page, 'B4-01') }
    }
  })
  let authorNote = ''
  await as(browser, { label: 'new-author', email: S.users.author!.email, password: (await import('./lib')).pw(S.users.author!.username) }, async (page) => {
    const n = await api(page, 'GET', '/api/notifications?pageSize=50')
    authorNote = /review/i.test(JSON.stringify(n.body)) && JSON.stringify(n.body).includes('M1') ? 'author has an in-app notice mentioning review' : 'no author notice about reviewers found'
  })
  S.b4assigned = allOk
  saveState(S)
  record('B4-01', allOk ? 'pass' : 'fail', `${notes.join('; ')}. ${authorNote}.`)
})

test('B4-02 author list response', async ({ browser }) => {
  const lib = await import('./lib')
  await as(browser, { label: 'new-author', email: S.users.author!.email, password: lib.pw(S.users.author!.username) }, async (page) => {
    const r = await api(page, 'GET', '/api/author/submissions')
    const txt = JSON.stringify(r.body)
    const names = ['ae1', 'ae2', 'er1'].filter(k => txt.includes(S.users[k]!.fullname))
    const keys = findKeys(r.body, ['reviewers', 'reviewersRatings', 'journalUrl'])
    await page.goto('/author/submissions')
    await shot(page, 'B4-02')
    await evidence(page, 'B4-02-response', 'new author list response: reviewer names present?', { reviewerNamesFound: names.map(k => S.users[k]!.fullname), fieldHits: keys.slice(0, 10) })
    record('B4-02', names.length ? 'fail' : 'pass', `New author's /api/author/submissions contains reviewer full names: ${names.length ? names.map(k => S.users[k]!.fullname).join(', ') : 'none'}. ${names.length ? 'Confirms 03 J§5.1.' : ''} Evidence B4-02-response.png.`)
  })
})

test('B4-03 ER-1 declines M1', async ({ browser }) => {
  let mailNote = 'no invitation email found'
  try { const m = await waitForEmail({ to: S.users.er1!.email, subjectContains: 'invit', after: new Date(Date.now() - 6 * 3600_000), timeoutMs: 20_000 }); mailNote = `invitation email "${m.subject.slice(0, 60)}" arrived` } catch { /* none */ }
  await as(browser, newUser(S, 'er1'), async (page) => {
    await page.goto(`/reviewer/journals/${S.m1}/review`)
    await page.waitForLoadState('networkidle')
    let dialog = ''
    page.once('dialog', async d => { dialog = d.message(); await d.accept() })
    const btn = page.getByRole('button', { name: 'Decline invitation', exact: true })
    if (!(await btn.count())) { await shot(page, 'B4-03'); record('B4-03', 'fail', `${mailNote}. No "Decline invitation" button on the review page.`); return }
    await btn.click()
    await page.waitForTimeout(1500)
    const confirmUi = await page.getByRole('dialog').count()
    if (confirmUi) await shot(page, 'B4-03-confirm')
    if (confirmUi) await page.getByRole('dialog').getByRole('button', { name: /decline|confirm|yes/i }).first().click().catch(() => {})
    await page.waitForTimeout(3000)
    await shot(page, 'B4-03')
    const st = await api(page, 'GET', '/api/reviewer/journals/declined-invitations')
    const declined = JSON.stringify(st.body).includes(S.m1 as string) || JSON.stringify(st.body).includes(S.m1Title as string)
    record('B4-03', declined ? (dialog || confirmUi ? 'pass' : 'fail') : 'fail', `${mailNote}. Clicked "Decline invitation" on M1: ${dialog ? `browser confirm "${dialog}"` : confirmUi ? 'confirmation dialog shown' : 'no confirmation asked'}; M1 ${declined ? 'is' : 'is NOT'} in ER-1's declined invitations.`)
  })
})

async function assignState(page: Page) {
  await page.goto(`/editor/journals/${S.m1}`)
  await page.waitForLoadState('networkidle')
  const btn = page.getByRole('button', { name: /Assign (selected )?reviewers/i })
  const exists = await btn.count()
  const enabled = exists ? await btn.isEnabled() : false
  if (exists) await btn.hover({ force: true }).catch(() => {})
  await page.waitForTimeout(800)
  const tip = (await page.getByText(/Maximum of \d reviewers|can only be assigned|permission to assign/).first().innerText().catch(() => '')).trim()
  const alert = (await page.getByText(/replacement/i).first().innerText().catch(() => '')).trim()
  return { exists, enabled, tip, alert }
}

test('A3-04 / B4-04 / B4-05 replacement reviewer', async ({ browser }) => {
  test.setTimeout(300_000)
  await as(browser, 'me', async (page) => {
    const s = await assignState(page)
    await shot(page, 'A3-04')
    record('A3-04', s.enabled ? 'pass' : 'fail', `Seeded ME on M1 (3 reviewers, ER-1 declined): assign button ${s.exists ? (s.enabled ? 'enabled' : 'disabled') : 'absent'}${s.tip ? `, tooltip "${s.tip}"` : ''}${s.alert ? `, alert "${s.alert.slice(0, 80)}"` : ', no replacement alert'}.${s.enabled ? '' : ' Confirms 02 D3.'}`)
  })
  let assigned = false
  await as(browser, newUser(S, 'me'), async (page) => {
    const s = await assignState(page)
    await shot(page, 'B4-04')
    let server = ''
    if (s.enabled) {
      const label = page.locator('label').filter({ hasText: /./ })
      void label
    }
    const a = await api(page, 'POST', `/api/editor/journals/${S.m1}/assign-reviewers`, { journalId: S.m1, reviewerUserIds: [S.reviewerAId] })
    server = `server call as new ME to add reviewer A: ${a.status} ${msg(a.body)}`
    assigned = a.status < 300
    record('B4-04', s.enabled ? 'pass' : 'fail', `New ME on M1: assign button ${s.exists ? (s.enabled ? 'enabled' : 'disabled') : 'absent'}${s.tip ? ` ("${s.tip}")` : ''}. ${server}.${s.enabled ? '' : ' The page blocks the replacement (02 D3).'}`)
  })
  await as(browser, newUser(S, 'cde'), async (page) => {
    const s = await assignState(page)
    await shot(page, 'B4-05')
    let server = 'not tried (reviewer A already added in B4-04)'
    if (!assigned) {
      const a = await api(page, 'POST', `/api/editor/journals/${S.m1}/assign-reviewers`, { journalId: S.m1, reviewerUserIds: [S.reviewerAId] })
      server = `server call as new CDE: ${a.status} ${msg(a.body)}`
      assigned = a.status < 300
    } else {
      const probe = await api(page, 'POST', `/api/editor/journals/${S.m2}/assign-reviewers`, { journalId: S.m2, reviewerUserIds: ids(['er1']) })
      server += `; CDE re-sending the existing ER-1 invite on M2 (harmless probe of the permission): ${probe.status} ${msg(probe.body)}`
    }
    record('B4-05', s.exists ? 'pass' : 'fail', `New CDE on M1: assign control ${s.exists ? (s.enabled ? 'present and enabled' : 'present but disabled') : 'absent'}${s.tip ? ` ("${s.tip}")` : ''}. ${server}.`)
  })
  S.revAOnM1 = assigned
  saveState(S)
})

async function accept(browser: Parameters<typeof as>[0], who: Who, journal: string) {
  return as(browser, who, async (page) => {
    await page.goto(`/reviewer/journals/${journal}/review`)
    await page.waitForLoadState('networkidle')
    const b = page.getByRole('button', { name: 'Accept invitation', exact: true })
    if (!(await b.count())) return 'no accept button (already accepted?)'
    await b.click()
    const ok = await page.getByLabel('Full review', { exact: false }).isVisible({ timeout: 20_000 }).catch(() => false)
    return ok ? 'accepted' : 'clicked, review form did not appear'
  })
}

test('B4-06 accept invitations', async ({ browser }) => {
  test.setTimeout(400_000)
  const out: string[] = []
  for (const k of ['ae1', 'ae2']) out.push(`${k} M1: ${await accept(browser, newUser(S, k), S.m1 as string)}`)
  if (S.revAOnM1) out.push(`revA M1: ${await accept(browser, 'reviewerA', S.m1 as string)}`)
  for (const k of ['ae1', 'ae2', 'er1']) out.push(`${k} M2: ${await accept(browser, newUser(S, k), S.m2 as string)}`)
  let statuses = ''
  await as(browser, newUser(S, 'me'), async (page) => {
    const a = await api(page, 'GET', `/api/editor/journals/${S.m1}`)
    const b = await api(page, 'GET', `/api/editor/journals/${S.m2}`)
    const st = (x: unknown) => JSON.stringify(x).match(/"approvalStatus":"([^"]+)"/)?.[1]
    statuses = `M1=${st(a.body)}, M2=${st(b.body)}`
    await page.goto(`/editor/journals/${S.m2}`)
    await shot(page, 'B4-06')
  })
  const ok = out.every(x => x.includes('accepted'))
  record('B4-06', ok ? 'pass' : 'fail', `${out.join('; ')}. Status now ${statuses}.`)
})

test('setup for A6-09: ER-1 suggests a title change on M2', async ({ browser }) => {
  await as(browser, newUser(S, 'er1'), async (page) => {
    const r = await api(page, 'POST', '/api/reviewer/journals/request-change', { journalId: S.m2, changes: [{ field: 'title', suggestedChange: `${S.m2Title} (revised title)`, comment: 'Sitting test suggestion.' }] })
    S.er1ChangeOnM2 = `${r.status} ${msg(r.body)}`
    saveState(S)
  })
})
