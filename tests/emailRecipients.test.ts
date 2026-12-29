import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isDemoAddress, realRecipients } from '../server/utils/emailRecipients'

test('seeded demo addresses are recognised', () => {
  for (const a of ['admin@example.com', 'Nani@Example.com', 'x@mail.example.org', 'a@b.test', 'a@site.invalid']) {
    assert.equal(isDemoAddress(a), true, a)
  }
})

test('real addresses are kept', () => {
  for (const a of ['someone@gmail.com', 'prof@uni.edu', 'me@notexample.com', 'x@example.community']) {
    assert.equal(isDemoAddress(a), false, a)
  }
})

test('mixed lists keep only real people', () => {
  assert.deepEqual(realRecipients(['admin@example.com', 'real@gmail.com']), ['real@gmail.com'])
  assert.deepEqual(realRecipients('editor@example.com'), [])
})
