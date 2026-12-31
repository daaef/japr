import { and, eq } from 'drizzle-orm'
import { isJournalUuid } from '#server/utils/journal-resolve'
import { getRouterParam } from 'h3'
import { db } from '#server/db/client'
import { reviewers } from '#server/db/schema'
import { getJournalById } from '#server/utils/submissions'
import { getCurrentUserContext } from '#server/utils/session'
import { isEditorRole } from '#server/utils/permissions'
import {
  convertDocToHtml,
  convertDocxBufferToHtml,
  injectWatermark,
  injectProtection,
  sanitizePreviewHtml,
  wrapHtmlDocument,
  getPreviewType
} from '#server/services/docPreview'
import { getStoredFileBuffer, isBlobStorage, resolveStoredFilePath } from '#server/utils/files'
import {
  assertManuscriptFileExists,
  getManuscriptFileExtension,
  resolveManuscriptPreviewFile
} from '#server/utils/manuscriptPreviewFile'

export default defineEventHandler(async (event) => {
  const context = await getCurrentUserContext(event)

  if (!context.authenticated || !context.user) {
    throw createError({ statusCode: 401, statusMessage: 'Authentication required.' })
  }

  const uuid = getRouterParam(event, 'uuid')
  const versionId = getRouterParam(event, 'versionId')

  if (!uuid || !versionId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing journal or version id.' })
  }

  // An address that isn't a valid id can't match a manuscript or version; stop it before
  // the database refuses it with a server error.
  if (!isJournalUuid(uuid) || !isJournalUuid(versionId)) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this version of the manuscript.' })
  }

  const [journal, version] = await Promise.all([
    getJournalById(uuid),
    db.query.manuscriptVersions.findFirst({
      where: (table, { and: andFn, eq: eqFn }) => andFn(
        eqFn(table.id, versionId),
        eqFn(table.journalId, uuid)
      )
    })
  ])

  if (!journal) {
    throw createError({ statusCode: 404, statusMessage: 'We could not find this manuscript.' })
  }

  if (!version) {
    throw createError({ statusCode: 404, statusMessage: 'Version not found.' })
  }

  if (!version.journalUrl) {
    throw createError({ statusCode: 404, statusMessage: 'Preview not available for this version.' })
  }

  const userId = context.session.user.id
  const userRoles = context.roles
  const userEmail = context.session.user.email
  const isOwner = journal.userId === userId
  const isEditor = userRoles.some(role => isEditorRole(role))

  let isAssignedReviewer = false
  if (!isOwner && !isEditor) {
    const assignedReview = await db.query.reviewers.findFirst({
      where: and(eq(reviewers.userId, userId), eq(reviewers.journalId, journal.id)),
      columns: { id: true }
    })
    isAssignedReviewer = !!assignedReview
  }

  if (!isOwner && !isEditor && !isAssignedReviewer) {
    throw createError({
      statusCode: 403,
      statusMessage: 'You do not have permission to view this document.'
    })
  }

  const resolved = resolveManuscriptPreviewFile(version.journalUrl)
  await assertManuscriptFileExists(resolved.storageKey)

  setResponseHeaders(event, {
    'X-Frame-Options': 'SAMEORIGIN',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
  })

  const previewType = resolved.previewType === 'unsupported'
    ? getPreviewType(version.journalUrl)
    : resolved.previewType

  if (previewType === 'pdf') {
    return {
      type: 'pdf',
      url: `/api/doc-preview/${journal.id}/versions/${versionId}/file`,
      title: version.title
    }
  }

  if (previewType === 'doc') {
    // Blob storage runs on Vercel where Pandoc/LibreOffice are unavailable. Mammoth converts
    // .docx (modern zipped-XML format) in pure JS; legacy binary .doc still has no
    // preview path there — same download-only fallback as before for that one case.
    if (isBlobStorage()) {
      if (getManuscriptFileExtension(resolved.storageKey) !== '.docx') {
        throw createError({
          statusCode: 415,
          statusMessage: 'In-browser preview is unavailable for legacy .doc files on this deployment. Please download the manuscript to view it.'
        })
      }

      try {
        const buffer = await getStoredFileBuffer(resolved.storageKey)
        let html = await convertDocxBufferToHtml(buffer)

        html = sanitizePreviewHtml(html)
        html = injectWatermark(html, userEmail || 'viewer')
        html = injectProtection(html)
        html = wrapHtmlDocument(html, version.title)

        return {
          type: 'html',
          html,
          title: version.title
        }
      } catch (error) {
        console.error('Document preview error:', error)
        throw createError({
          statusCode: 500,
          statusMessage: 'Failed to generate document preview'
        })
      }
    }

    try {
      const filePath = resolveStoredFilePath(resolved.storageKey)
      let html = await convertDocToHtml(filePath)

      html = sanitizePreviewHtml(html)
      html = injectWatermark(html, userEmail || 'viewer')
      html = injectProtection(html)
      html = wrapHtmlDocument(html, version.title)

      return {
        type: 'html',
        html,
        title: version.title
      }
    } catch (error) {
      console.error('Document preview error:', error)
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to generate document preview'
      })
    }
  }

  throw createError({
    statusCode: 400,
    statusMessage: 'Unsupported file format for preview'
  })
})
