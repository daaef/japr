// Friendly, academic-facing labels for values the system stores in code form.
// Project rule (CLAUDE.md, "Audience"): users never see raw values like `under_review`.
// The stored value stays exact; only what is shown changes.

/** Turns `some_value` into "Some value" — the fallback for anything not listed below. */
export function humanize(value: string): string {
  const words = value.replaceAll(/[_-]/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// Values from server/db/schema/manuscriptVersions.ts (versionStatusEnum).
const VERSION_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected'
}

export function versionStatusLabel(status: string): string {
  return VERSION_STATUS_LABELS[status] ?? humanize(status)
}

// Every `resourceType` the server writes to the audit log (tests/displayLabels.test.ts checks this).
// In this codebase a "journal" record is a manuscript submission.
export const AUDIT_RESOURCE_LABELS: Record<string, string> = {
  journal: 'Manuscript',
  reviewer: 'Reviewer',
  user: 'User account',
  role: 'Role',
  user_role: 'User role',
  category: 'Subject category',
  sub_category: 'Subcategory',
  sub_sub_category: 'Sub-subcategory',
  editorial_board_member: 'Editorial board member',
  upload: 'Uploaded file',
  admin_audit_log: 'Activity log',
  system_email: 'System email'
}

export function auditResourceLabel(resourceType: string): string {
  return AUDIT_RESOURCE_LABELS[resourceType] ?? humanize(resourceType)
}

// Actions whose plain humanized form reads awkwardly; the rest (e.g. `manuscript_published`)
// already read well through humanize().
const AUDIT_ACTION_LABELS: Record<string, string> = {
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
  export: 'Log exported',
  cleanup: 'Old log entries cleared',
  role_assign: 'Role assigned',
  role_remove: 'Role removed',
  permission_sync: 'Permissions updated',
  email_sent: 'Email sent',
  ping_sent: 'Reminder sent',
  notice_sent: 'Notice sent'
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? humanize(action)
}

// Values from server/utils/adminAuditCore.ts (AdminAuditRiskLevel).
export function riskLevelLabel(riskLevel: string): string {
  return humanize(riskLevel)
}

// Role keys from shared/constants/roles.ts, as an academic would say them.
const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrator',
  editor_in_chief: 'Editor-in-Chief',
  managing_editor: 'Managing Editor',
  associate_editor: 'Associate Editor',
  book_review_editor: 'Book Review Editor',
  external_reviewer: 'External Reviewer',
  author: 'Author',
  copy_desk_editor: 'Copy Desk Editor',
  desk_editor: 'Desk Editor'
}

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? humanize(role)
}

// Reviewer recommendation values (server review submission schema).
const RECOMMENDATION_LABELS: Record<string, string> = {
  accept: 'Accept',
  minor_revision: 'Minor revision',
  major_revision: 'Major revision',
  reject: 'Reject'
}

export function recommendationLabel(value: string): string {
  return RECOMMENDATION_LABELS[value] ?? humanize(value)
}

// Names from shared/constants/permissions.ts, as an administrator reads them on the Roles page.
const PERMISSION_LABELS: Record<string, string> = {
  'superadmin': 'Full access',
  'create-users': 'Create accounts',
  'edit-users': 'Edit accounts',
  'delete-users': 'Suspend or delete accounts',
  'submit-manuscript': 'Submit manuscripts',
  'edit-own-manuscript': 'Edit own manuscripts',
  'upload-revision': 'Upload revisions',
  'assign-reviewers': 'Invite reviewers',
  'manage-review-process': 'Manage peer review',
  'request-revisions': 'Request revisions',
  'coordinate-reviews': 'Coordinate reviews',
  'review-manuscript': 'Review manuscripts',
  'provide-feedback': 'Give feedback to authors',
  'send-approval-notice': 'Send approval notices',
  'send-decline-notice': 'Send decline notices',
  'final-approve-manuscript': 'Give final approval',
  'final-reject-manuscript': 'Give final rejection',
  'publish-manuscript': 'Publish manuscripts',
  'copy-edit-manuscript': 'Copy-edit manuscripts',
  'final-edit-manuscript': 'Final editing',
  'prepare-for-publication': 'Prepare for publication',
  'read-public-journals': 'Read published articles',
  'read-notifications': 'Read notifications',
  'read-categories': 'See subject categories',
  'send-ping': 'Send reminders',
  'manage-editorial-board': 'Manage the editorial board',
  'view-manuscript-queues': 'See manuscript queues',
  'manage-roles': 'Manage roles',
  'manage-categories': 'Manage subject categories',
  'view-audit-log': 'View the activity log',
  'manage-site-settings': 'Manage site settings',
  'manage-manuscript-records': 'Manage all manuscript records'
}

export function permissionLabel(name: string): string {
  return PERMISSION_LABELS[name] ?? humanize(name)
}

/** "1 manuscript has" / "3 manuscripts have" — no "manuscript(s)". */
export function manuscriptCount(count: number, singularVerb: string, pluralVerb: string): string {
  return count === 1 ? `1 manuscript ${singularVerb}` : `${count} manuscripts ${pluralVerb}`
}
