import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escapeHtml, wrapHtmlDocument } from '../server/services/docPreview'

test('a manuscript title cannot inject a script into the preview page', () => {
  const page = wrapHtmlDocument('<p>body</p>', '</title><script>alert(1)</script>')
  assert.equal(page.includes('<script>alert(1)</script>'), false)
  assert.ok(page.includes('&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;'))
})

test('escapeHtml covers the five special characters and keeps normal titles readable', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
  assert.equal(escapeHtml('Persian Lacquer Works: A Review'), 'Persian Lacquer Works: A Review')
})
