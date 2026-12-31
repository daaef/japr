// Real-browser check of the preview's second layer (no app or database needed):
// does the "load nothing from outside" rule stop a picture that slipped past the cleaner,
// inside the same sandboxed frame the site uses? And what does a footnote click do?
// Run: npx playwright test -c playwright.capture.config.ts sitting/zz-preview-csp
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import { wrapHtmlDocument } from '../../../server/services/docPreview'

const attr = (html: string) => html.replaceAll('&', '&amp;').replaceAll('"', '&quot;')

test('outside picture is blocked by the preview rule; footnote link stays in the frame', async ({ page }) => {
  let hits = 0
  const server = createServer((_req, res) => { hits++; res.writeHead(200, { 'content-type': 'image/png' }); res.end() })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const pixel = `http://127.0.0.1:${(server.address() as AddressInfo).port}/pixel.png`
  const body = `<p>Claim<sup><a href="#fn1" id="ref1">[1]</a></sup></p><img src="${pixel}"><div style="height:3000px"></div><ol><li id="fn1">Source.</li></ol>`

  try {
    // Control: the same frame without the rule does load the outside picture.
    await page.setContent(`<iframe sandbox="" srcdoc="${attr(`<html><body>${body}</body></html>`)}"></iframe>`)
    await page.waitForTimeout(1500)
    const controlHits = hits
    console.log(`CSP control (no rule): outside requests = ${controlHits}`)

    hits = 0
    await page.setContent(`<iframe id="pv" sandbox="" srcdoc="${attr(wrapHtmlDocument(body, 'Probe'))}" style="width:800px;height:600px"></iframe>`)
    await page.waitForTimeout(1500)
    console.log(`CSP with the preview rule: outside requests = ${hits}`)
    expect(controlHits).toBeGreaterThan(0)
    expect(hits).toBe(0)

    const frame = page.frameLocator('#pv')
    await frame.getByRole('link', { name: '[1]' }).click()
    await page.waitForTimeout(1000)
    const stillThere = await frame.locator('#fn1').count()
    console.log(`CSP footnote click: frame still shows the manuscript = ${stillThere > 0}`)
  } finally {
    server.close()
  }
})
