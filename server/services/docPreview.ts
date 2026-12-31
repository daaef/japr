import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import { extname } from 'node:path'
import mammoth from 'mammoth'
import sanitizeHtml from 'sanitize-html'

// Text we put into the preview page (manuscript title, viewer email) is escaped so it
// can never become HTML or a script (security fix, 2026-12-29).
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\'', '&#39;')
}

const execAsync = promisify(exec)

/**
 * Convert .docx to HTML in pure JS (no native binary) — the only preview path available on
 * Vercel, which has neither Pandoc nor LibreOffice. Mammoth only understands the modern
 * zipped-XML .docx format; legacy binary .doc still has no in-browser preview there.
 */
export async function convertDocxBufferToHtml(buffer: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml({ buffer })
  return result.value
}

/**
 * Convert DOC/DOCX to HTML using Pandoc
 */
export async function convertDocToHtml(filePath: string): Promise<string> {
  const ext = extname(filePath).toLowerCase()

  if (ext === '.pdf') {
    throw new Error('Use direct PDF embed for PDF files')
  }

  if (!['.doc', '.docx'].includes(ext)) {
    throw new Error(`Unsupported file format: ${ext}`)
  }

  try {
    const { stdout } = await execAsync(`pandoc "${filePath}" -t html --extract-media=/tmp/pandoc-media`)
    return stdout
  } catch (error) {
    console.error('Pandoc conversion failed:', error)
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to convert document'
    })
  }
}

/**
 * Inject watermark into HTML content
 */
export function injectWatermark(html: string, userEmail: string): string {
  const watermarkHtml = `
    <div style="
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-45deg);
      font-size: 48px;
      color: rgba(200, 200, 200, 0.3);
      pointer-events: none;
      z-index: 1000;
      white-space: nowrap;
      font-family: Arial, sans-serif;
    ">
      ${escapeHtml(userEmail)} - ${new Date().toISOString().split('T')[0]}
    </div>
  `

  // Insert watermark before closing body tag or at end
  if (html.includes('</body>')) {
    return html.replace('</body>', `${watermarkHtml}</body>`)
  }

  return html + watermarkHtml
}

/**
 * Inject copy/print protection into HTML
 */
export function injectProtection(html: string): string {
  const protectionStyles = `
    <style>
      /* Prevent text selection */
      body {
        -webkit-user-select: none !important;
        -moz-user-select: none !important;
        -ms-user-select: none !important;
        user-select: none !important;
      }
      /* Prevent print */
      @media print {
        body { display: none !important; }
      }
    </style>
  `

  if (html.includes('</head>')) {
    return html.replace('</head>', `${protectionStyles}</head>`)
  }

  if (html.includes('<body')) {
    return html.replace('<body', `${protectionStyles}<body`)
  }

  return protectionStyles + html
}

/**
 * Wrap HTML in a proper document structure
 */
export function wrapHtmlDocument(html: string, title: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <!-- Load nothing from outside this document: only embedded pictures and the page's own
       styling (security fix, 2026-12-31). Scripts are already blocked by the sandboxed frame. -->
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    body {
      font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.6;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
      color: #333;
      background: #fff;
    }
    h1, h2, h3 { color: #c74e07; }
    img { max-width: 100%; height: auto; }
    table { border-collapse: collapse; width: 100%; }
    td, th { border: 1px solid #ddd; padding: 8px; }
    th { background: #f5f5f5; }
  </style>
</head>
<body>
  ${html}
</body>
</html>`
}

// Allow-list cleaning for the Word preview (security fix, 2026-12-31). Only ordinary
// manuscript formatting is kept; every other tag, attribute and link is dropped. The old
// version removed a list of known-bad things, which is easy to slip past. Pictures are kept
// only when embedded in the file itself (data: addresses), so opening a preview never makes
// the reader's browser contact another website (which could reveal a reviewer to an author).
const PREVIEW_ALLOWED_TAGS = [
  'p', 'br', 'hr', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'small', 'blockquote', 'pre', 'code',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'figure', 'figcaption', 'img', 'a'
]

const EMBEDDED_IMAGE = /^data:image\/(png|jpe?g|gif|webp|bmp|tiff?|x-emf|x-wmf);base64,[a-z0-9+/=\s]+$/i

export function sanitizePreviewHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: PREVIEW_ALLOWED_TAGS,
    allowedAttributes: {
      // `id` lets footnote links jump to their note inside the preview.
      '*': ['id'],
      a: ['href'],
      img: ['src', 'alt'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan', 'scope'],
      col: ['span'],
      colgroup: ['span'],
      ol: ['start', 'type']
    },
    allowedSchemes: [],
    allowedSchemesByTag: { img: ['data'] },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    transformTags: {
      // Links may only jump within the document (footnotes); any other address is removed.
      a: (tagName, attribs) => {
        const kept: sanitizeHtml.Attributes = {}
        if (attribs.href?.startsWith('#')) kept.href = attribs.href
        if (attribs.id) kept.id = attribs.id
        return { tagName, attribs: kept }
      },
      img: (tagName, attribs) => {
        const kept: sanitizeHtml.Attributes = {}
        if (attribs.src && EMBEDDED_IMAGE.test(attribs.src)) {
          kept.src = attribs.src
          if (attribs.alt) kept.alt = attribs.alt
        }
        return { tagName, attribs: kept }
      }
    },
    // A picture whose address was removed shows nothing useful.
    exclusiveFilter: frame => frame.tag === 'img' && !frame.attribs.src
  })
}

/**
 * Check if file type is supported for preview
 */
export function isPreviewSupported(filePath: string): boolean {
  const ext = extname(filePath).toLowerCase()
  return ['.doc', '.docx', '.pdf'].includes(ext)
}

/**
 * Get file type for preview handling
 */
export function getPreviewType(filePath: string): 'doc' | 'pdf' | 'unsupported' {
  const ext = extname(filePath).toLowerCase()
  if (['.doc', '.docx'].includes(ext)) return 'doc'
  if (ext === '.pdf') return 'pdf'
  return 'unsupported'
}
