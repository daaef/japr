import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adminGuardViolation } from '../server/utils/adminRule'

test('admin may do anything', () => {
  assert.equal(adminGuardViolation({ actorIsAdmin: true, targetIsAdmin: true, touchesAdminRole: true }), null)
})

test('non-admin cannot change an admin account', () => {
  assert.match(adminGuardViolation({ actorIsAdmin: false, targetIsAdmin: true })!, /administrator account/)
})

test('non-admin cannot grant or remove the admin role', () => {
  assert.match(adminGuardViolation({ actorIsAdmin: false, touchesAdminRole: true })!, /administrator role/)
})

test('non-admin may manage ordinary accounts and roles', () => {
  assert.equal(adminGuardViolation({ actorIsAdmin: false, targetIsAdmin: false, touchesAdminRole: false }), null)
})
