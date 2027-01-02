import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { describe, it } from 'node:test'
import { isUuid, notFoundUnlessUuid } from '../server/utils/ids'

// On the server, Nitro provides createError to every file; give the test the same shape.
Object.assign(globalThis, { createError: (e: object) => Object.assign(new Error('error'), e) })

describe('id check before the database', () => {
  it('accepts ids the database hands out', () => {
    assert.equal(isUuid(randomUUID()), true)
    assert.equal(isUuid(randomUUID().toUpperCase()), true)
  })

  it('refuses anything else', () => {
    for (const bad of ['', 'not-a-real-id', '123', `${randomUUID()}x`, ` ${randomUUID()}`, 'some-article-title', "1' or '1'='1"]) {
      assert.equal(isUuid(bad), false, bad)
    }
  })

  it('answers "not found" with the route\'s own message for a broken id', () => {
    assert.throws(() => notFoundUnlessUuid('not-a-real-id', 'Category not found.'), (e: { statusCode?: number, statusMessage?: string }) =>
      e.statusCode === 404 && e.statusMessage === 'Category not found.')
  })

  it('lets a real id through', () => {
    assert.doesNotThrow(() => notFoundUnlessUuid(randomUUID(), 'Category not found.'))
  })
})
