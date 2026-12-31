// Turns a failed server call into words an academic can act on (project rule: no raw values,
// no "500", no developer terms; say what happened and what to do next).

// Field names the server reports, in the words the forms use. Anything not listed is
// spelled out from its name ("changesSummary" → "Changes summary").
const FIELD_LABELS: Record<string, string> = {
  reason: 'Reason',
  details: 'Revision request',
  note: 'Note',
  comment: 'Comment',
  review: 'Full review',
  confidentialComments: 'Confidential comments',
  changesSummary: 'Summary of changes',
  suggestedChange: 'Suggested change',
  abstract: 'Abstract',
  title: 'Title',
  content: 'Content',
  email: 'Email address',
  password: 'Password',
  fullname: 'Full name',
  username: 'Username'
}

function fieldLabel(key: string): string | null {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key]
  // Internal reference fields ("journalId", "categoryIds") have no words a reader would know.
  if (/Ids?$/.test(key) || key === 'id') return null
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

interface ZodIssueLike {
  code?: string
  message: string
  path?: unknown[]
  minimum?: number | bigint
  maximum?: number | bigint
  origin?: string
  format?: string
}

// The validation library's own wording ("Too small: expected string to have >=5 characters").
// Messages the site's forms define themselves ("Passwords do not match.") are already
// written for readers and are shown unchanged.
const LIBRARY_DEFAULT = /^(Invalid|Too small|Too big|Unrecognized key|Required$|Expected )/

/** One readable sentence for one validation problem. */
function describeIssue(issue: ZodIssueLike): string {
  if (!LIBRARY_DEFAULT.test(issue.message)) return issue.message
  const lastName = Array.isArray(issue.path) ? [...issue.path].reverse().find(part => typeof part === 'string') : undefined
  const field = typeof lastName === 'string' ? fieldLabel(lastName) : null
  if (!field) return 'Some of the information isn\'t complete or valid. Please check the form and try again.'
  const origin = issue.origin ?? 'string'
  switch (issue.code) {
    case 'too_small':
      if (origin === 'string') return Number(issue.minimum) <= 1 ? `${field} is required.` : `${field} is too short. Please write at least ${issue.minimum} characters.`
      if (origin === 'array' || origin === 'set') return `Please add at least ${issue.minimum} to ${field.toLowerCase()}.`
      return `${field} must be at least ${issue.minimum}.`
    case 'too_big':
      if (origin === 'string') return `${field} is too long. Please use at most ${issue.maximum} characters.`
      if (origin === 'array' || origin === 'set') return `${field} has too many entries. Please keep it to ${issue.maximum} or fewer.`
      return `${field} must be at most ${issue.maximum}.`
    case 'invalid_type':
      return /received undefined|required/i.test(issue.message) ? `${field} is required.` : `${field} isn't in the expected form. Please check it and try again.`
    case 'invalid_format':
    case 'invalid_string':
      return issue.format === 'email' || /email/i.test(issue.message) ? `${field} must be a valid email address.` : `${field} isn't in the expected form. Please check it and try again.`
    default:
      return `${field} isn't valid. Please check it and try again.`
  }
}

// The validation library reports problems as a JSON list inside `message`. Parse it into
// one sentence per problem instead of showing the list.
function parseValidationIssues(message: string): string[] | null {
  try {
    const issues = JSON.parse(message)
    if (!Array.isArray(issues) || !issues.length || !issues.every(issue => issue && typeof issue.message === 'string')) {
      return null
    }
    return [...new Set(issues.map(issue => describeIssue(issue as ZodIssueLike)))]
  } catch {
    return null
  }
}

// Short internal phrases some server checks still use, with what the reader should do instead.
const GENERIC_MESSAGES: Array<[RegExp, string]> = [
  [/^missing [\w\s-]+ (id|token)\.?$/i, 'This link looks incomplete. Please go back and open the page again.'],
  [/^(forbidden|access denied)\.?$/i, 'You don\'t have access to this. If you think you should, please contact the editorial office.'],
  [/^(authentication required|unauthorized|unauthenticated)\.?$/i, 'Please sign in to continue.'],
  [/^not found\.?$/i, 'We could not find what you were looking for. It may have been moved or removed.'],
  [/^invalid json body\.?$/i, ''],
  [/^(validation error|server error|internal server error|bad request)\.?$/i, '']
]

function humanise(text: string, fallback: string): string {
  for (const [pattern, replacement] of GENERIC_MESSAGES) {
    if (pattern.test(text.trim())) return replacement || fallback
  }
  return text
}

/** One message per distinct problem — use this when the UI can list them (e.g. a banner). */
export function extractApiErrorMessages(error: unknown, fallback: string): string[] {
  const failure = error as { statusCode?: number, status?: number, data?: { statusCode?: number, statusMessage?: string, message?: string } } | null
  const data = failure?.data
  const status = data?.statusCode ?? failure?.statusCode ?? failure?.status

  // Validation problems are worth listing whatever the status, so the reader can fix them.
  const issues = data?.message ? parseValidationIssues(data.message) : null
  if (issues) return issues

  // A server fault's own text is never meant for readers (it can even hold internal
  // details); the caller's message says what failed and what to do.
  if (typeof status === 'number' && status >= 500) return [fallback]

  if (data?.message) return [humanise(data.message, fallback)]
  if (data?.statusMessage) return [humanise(data.statusMessage, fallback)]
  // No reply from the server (network down, request blocked) or a fault in the page itself:
  // that text is technical, so the caller's message is shown instead.
  return [fallback]
}

/** Single-string form for simpler callers — same source, just joined. */
export function extractApiErrorMessage(error: unknown, fallback: string): string {
  return extractApiErrorMessages(error, fallback).join(' ')
}
