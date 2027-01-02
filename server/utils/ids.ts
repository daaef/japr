import { randomUUID } from 'node:crypto'

export function createId() {
  return randomUUID()
}

// Every id the database hands out is a standard UUID. A malformed one cannot match any row, and
// Postgres rejects it with an error (which became a 500). Check first and answer "not found".
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string) {
  return UUID_RE.test(value)
}

export function notFoundUnlessUuid(value: string, message: string) {
  if (!isUuid(value)) {
    throw createError({ statusCode: 404, statusMessage: message })
  }
}
