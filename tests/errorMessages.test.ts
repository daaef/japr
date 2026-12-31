import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { extractApiErrorMessage } from '../app/utils/extractApiErrorMessage'
import { manuscriptStageRefusal, reviewStageRefusal } from '../shared/constants/statusMessages'

const FALLBACK = 'Unable to decline this manuscript.'
const fetchError = (data: Record<string, unknown>) => Object.assign(new Error('[POST] /api/x: 400'), { data })
const zodList = (issues: unknown[]) => JSON.stringify(issues, null, 2)

describe('plain error messages', () => {
  it('turns a too-short field into a sentence with the form label', () => {
    const msg = extractApiErrorMessage(fetchError({ statusCode: 400, statusMessage: 'Validation Error', message: zodList([{ origin: 'string', code: 'too_small', minimum: 5, inclusive: true, path: ['reason'], message: 'Too small: expected string to have >=5 characters' }]) }), FALLBACK)
    assert.equal(msg, 'Reason is too short. Please write at least 5 characters.')
  })

  it('says a missing field is required', () => {
    const msg = extractApiErrorMessage(fetchError({ statusCode: 400, message: zodList([{ expected: 'string', code: 'invalid_type', path: ['details'], message: 'Invalid input: expected string, received undefined' }]) }), FALLBACK)
    assert.equal(msg, 'Revision request is required.')
  })

  it('never shows a server fault\'s own text', () => {
    const msg = extractApiErrorMessage(fetchError({ statusCode: 500, statusMessage: 'Server Error', message: 'Failed query: select "id" from "journals"' }), FALLBACK)
    assert.equal(msg, FALLBACK)
  })

  it('replaces internal phrases with what to do next', () => {
    assert.match(extractApiErrorMessage(fetchError({ statusCode: 400, message: 'Missing journal id.' }), FALLBACK), /link looks incomplete/)
    assert.match(extractApiErrorMessage(fetchError({ statusCode: 403, message: 'Forbidden.' }), FALLBACK), /contact the editorial office/)
  })

  it('keeps a message the server already wrote for readers', () => {
    const text = 'A reviewer raised a late concern about this manuscript. An editor must decide on it before it can be published.'
    assert.equal(extractApiErrorMessage(fetchError({ statusCode: 409, message: text }), FALLBACK), text)
  })

  it('keeps a message the form already wrote for readers', () => {
    const msg = extractApiErrorMessage(fetchError({ statusCode: 400, message: zodList([{ code: 'custom', path: ['biography'], message: 'Biography must be 500 words or fewer' }]) }), FALLBACK)
    assert.equal(msg, 'Biography must be 500 words or fewer')
  })

  it('never names an internal reference field', () => {
    const msg = extractApiErrorMessage(fetchError({ statusCode: 400, message: zodList([{ origin: 'array', code: 'too_small', minimum: 1, path: ['categoryIds'], message: 'Too small: expected array to have >=1 items' }]) }), FALLBACK)
    assert.doesNotMatch(msg, /\bids?\b/i)
  })

  it('says "at most" for a text limit', () => {
    const msg = extractApiErrorMessage(fetchError({ statusCode: 400, message: zodList([{ origin: 'string', code: 'too_big', maximum: 2000, path: ['details'], message: 'Too big: expected string to have <=2000 characters' }]) }), FALLBACK)
    assert.equal(msg, 'Revision request is too long. Please use at most 2000 characters.')
  })

  it('uses the fallback when there is no reply at all', () => {
    assert.equal(extractApiErrorMessage(new Error('Failed to fetch'), FALLBACK), FALLBACK)
  })
})

describe('stage refusals use plain words', () => {
  it('names the manuscript stage, not the stored value', () => {
    const msg = manuscriptStageRefusal('under_peer_review', 'publishing')
    assert.equal(msg, 'This manuscript is at the "Under Peer Review" stage, so publishing is not possible right now. Please refresh the page to see where it stands now.')
    assert.doesNotMatch(msg, /under_peer_review|_/)
  })

  it('explains a review that was already sent', () => {
    assert.match(reviewStageRefusal('reviewed', 'suggesting changes'), /^This review has already been sent, so suggesting changes is not possible\./)
  })

  it('stays readable for an unknown stage', () => {
    assert.doesNotMatch(manuscriptStageRefusal('weird_value', 'publishing'), /weird_value/)
  })
})
