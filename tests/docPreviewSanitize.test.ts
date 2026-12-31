import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { sanitizePreviewHtml, wrapHtmlDocument } from '../server/services/docPreview'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

describe('Word preview cleaning keeps manuscript formatting', () => {
  it('keeps headings, paragraphs, emphasis, lists and tables', () => {
    const html = '<h1>Title</h1><p>Text with <strong>bold</strong>, <em>italic</em>, H<sub>2</sub>O and x<sup>2</sup>.</p><ul><li>One</li></ul><ol start="3"><li>Three</li></ol><table><tr><th scope="col">A</th></tr><tr><td colspan="2">B</td></tr></table>'
    const out = sanitizePreviewHtml(html)
    for (const part of ['<h1>Title</h1>', '<strong>bold</strong>', '<em>italic</em>', '<sub>2</sub>', '<sup>2</sup>', '<li>One</li>', '<ol start="3">', '<th scope="col">', '<td colspan="2">']) {
      assert.ok(out.includes(part), `missing ${part}`)
    }
  })

  it('keeps pictures embedded in the file and footnote links', () => {
    const out = sanitizePreviewHtml(`<p><img src="${PNG}" alt="Figure 1"></p><p>Claim<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup></p><ol><li id="footnote-1">Source.</li></ol>`)
    assert.ok(out.includes(`<img src="${PNG}" alt="Figure 1" />`) || out.includes(`<img src="${PNG}" alt="Figure 1">`))
    assert.ok(out.includes('<a href="#footnote-1" id="footnote-ref-1">'))
    assert.ok(out.includes('<li id="footnote-1">'))
  })
})

describe('Word preview cleaning removes anything that could act or reach outside', () => {
  const cases: Array<[string, string, RegExp]> = [
    ['script tag', '<p>a</p><script>alert(1)</script>', /<script|alert/i],
    ['event handler', '<p onclick="alert(1)">a</p><img src=x onerror=alert(1)>', /onclick|onerror|alert/i],
    ['javascript link', '<a href="javascript:alert(1)">x</a><a href="JaVaScRiPt:alert(1)">y</a>', /javascript/i],
    ['outside picture (tracking pixel)', '<img src="https://tracker.example/p.png"><img src="//tracker.example/p.png">', /tracker\.example|<img/i],
    ['outside link', '<a href="https://example.org/page">x</a>', /example\.org/],
    ['svg picture with script', '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">', /svg|<img/i],
    ['inline style that loads a file', '<p style="background:url(https://tracker.example/x)">a</p>', /tracker\.example|style=/i],
    ['style sheet', '<style>@import url(https://tracker.example/x.css)</style><p>a</p>', /tracker\.example|<style/i],
    ['frames and objects', '<iframe src="https://example.org"></iframe><object data="x"></object><embed src="x">', /<iframe|<object|<embed/i],
    ['forms', '<form action="https://example.org"><input name="q"><button>Go</button></form>', /<form|<input|<button/i],
    ['base and meta refresh', '<base href="https://example.org/"><meta http-equiv="refresh" content="0;url=https://example.org">', /<base|<meta|example\.org/i],
    ['tag split to dodge a filter', '<scr<script>ipt>alert(1)</script>', /<script/i],
    ['srcset on a picture', `<img src="${PNG}" srcset="https://tracker.example/x.png 2x">`, /srcset|tracker\.example/i],
    // Disguised addresses: the cleaner decodes entities before checking.
    ['entity-encoded svg picture', '<img src="&#100;ata:image/svg+xml;base64,PHN2Zz4=">', /<img|svg/i],
    ['entity-encoded javascript link', '<a href="&#106;avascript:alert(1)">x</a>', /href|javascript/i],
    ['quote smuggled into a footnote link', '<a href="#&quot;onmouseover=alert(1)">x</a>', /"\s*onmouseover|\sonmouseover=/i],
    // Content trying to end the page early so later parts land outside the protected body.
    ['early end of head/body', '<p>a</p></head></body><body onload="alert(1)"><p>b</p>', /<\/head>|<\/body>|<body|onload/i],
    ['hidden-content tags', '<noscript><img src="https://tracker.example/x"></noscript><textarea>t</textarea>', /noscript|textarea|tracker\.example/i],
    ['svg and maths markup', '<svg><image href="https://tracker.example/x"/></svg><math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', /<svg|<math|<style|onerror|tracker\.example/i],
    ['table background and style', '<table background="https://tracker.example/x" style="color:red"><tr><td background="https://tracker.example/y">a</td></tr></table>', /background|style=|tracker\.example/i]
  ]
  for (const [name, input, banned] of cases) {
    it(name, () => {
      const out = sanitizePreviewHtml(input)
      assert.doesNotMatch(out, banned, `left behind: ${out}`)
    })
  }
})

describe('preview page forbids loading anything from outside', () => {
  it('carries a rule allowing only embedded pictures and the page\'s own styling', () => {
    const page = wrapHtmlDocument('<p>body</p>', 'Title')
    const rule = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)?.[1] ?? ''
    assert.match(rule, /default-src 'none'/)
    assert.match(rule, /img-src data:/)
    assert.doesNotMatch(rule, /script-src|https?:/)
    // The rule must sit in the head, before any manuscript content.
    assert.ok(page.indexOf('Content-Security-Policy') < page.indexOf('<body>'))
  })

  it('keeps the watermark and copy protection inside the page even if content tries to end it early', () => {
    const cleaned = sanitizePreviewHtml('<p>a</p></body></html><p>b</p>')
    assert.ok(!cleaned.includes('</body>'))
  })
})
