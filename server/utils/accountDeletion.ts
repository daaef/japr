// Only the stored mark counts (set when the account is created, or by migration 0024 for
// seeded/Mailtrap accounts). Never decided by email: people can change their own email, so
// an email rule would let a real account become deletable (security review, 2026-12-29).
export function isTestAccount(user: { isTestAccount?: boolean | null }): boolean {
  return user.isTestAccount === true
}

export interface DeletionFacts {
  isSelf: boolean
  isTest: boolean
  isLastAdmin: boolean
  manuscripts: number
  reviews: number
  // Work this account did on manuscripts that belong to real (non-test) people.
  workOnRealManuscripts: number
}

// Returns why this account can't be deleted (plain words for the admin), or null if it can.
export function deletionBlockReason(f: DeletionFacts): string | null {
  if (f.isSelf) return 'You can\'t delete your own account. Ask another administrator.'
  if (f.isLastAdmin) return 'This is the only active administrator. Make someone else an administrator first.'
  if (f.isTest) {
    return f.workOnRealManuscripts > 0
      ? 'This test account reviewed or edited manuscripts that belong to real people, so deleting it would remove part of their record. Suspend it instead (switch off "Active").'
      : null
  }
  if (f.manuscripts > 0 || f.reviews > 0) {
    return 'This person has manuscripts or reviews on record, so their account can\'t be deleted. Suspend it instead (switch off "Active").'
  }
  return null
}
