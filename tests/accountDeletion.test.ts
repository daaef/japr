import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deletionBlockReason, isTestAccount } from '../server/utils/accountDeletion'

const base = { isSelf: false, isTest: false, isLastAdmin: false, manuscripts: 0, reviews: 0, workOnRealManuscripts: 0 }

test('only the stored mark makes a test account, never the email', () => {
  assert.equal(isTestAccount({ isTestAccount: true }), true)
  assert.equal(isTestAccount({ isTestAccount: false }), false)
  assert.equal(isTestAccount({}), false)
})

test('a test account that worked on real manuscripts is not deleted', () => {
  assert.match(deletionBlockReason({ ...base, isTest: true, workOnRealManuscripts: 1 })!, /belong to real people/)
})

test('a real account with no work can be deleted', () => {
  assert.equal(deletionBlockReason(base), null)
})

test('a real account with manuscripts or reviews cannot be deleted', () => {
  assert.match(deletionBlockReason({ ...base, manuscripts: 1 })!, /Suspend it instead/)
  assert.match(deletionBlockReason({ ...base, reviews: 2 })!, /Suspend it instead/)
})

test('a test account is deleted whatever it owns', () => {
  assert.equal(deletionBlockReason({ ...base, isTest: true, manuscripts: 5, reviews: 3 }), null)
})

test('never yourself, never the last admin, even for test accounts', () => {
  assert.match(deletionBlockReason({ ...base, isTest: true, isSelf: true })!, /your own account/)
  assert.match(deletionBlockReason({ ...base, isTest: true, isLastAdmin: true })!, /only active administrator/)
})
