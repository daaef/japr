import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adminMaySetPassword } from '../server/utils/adminSetPassword'

test('off by default', () => {
  assert.equal(adminMaySetPassword({}), false)
})

test('on only with the exact setting, outside the live site', () => {
  assert.equal(adminMaySetPassword({ ALLOW_ADMIN_SET_PASSWORD: 'true' }), true)
  assert.equal(adminMaySetPassword({ ALLOW_ADMIN_SET_PASSWORD: 'TRUE' }), false)
  assert.equal(adminMaySetPassword({ ALLOW_ADMIN_SET_PASSWORD: '1' }), false)
})

test('never on the live site, even with the setting on', () => {
  assert.equal(adminMaySetPassword({ VERCEL_ENV: 'production', ALLOW_ADMIN_SET_PASSWORD: 'true' }), false)
})
