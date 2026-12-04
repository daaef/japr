export type RoleLayout = 'editor' | 'reviewer' | 'author' | 'public'

// One staff dashboard (spec 4.2.1, sign-off fix 15): every staff role uses the 'editor'
// layout, whose menu shows only what that person's permissions allow.
export function resolveRoleLayout(roles: string[]): RoleLayout {
  if (roles.includes('admin') || roles.includes('copy_desk_editor')
    || roles.includes('editor_in_chief') || roles.includes('managing_editor')) {
    return 'editor'
  }

  if (roles.includes('associate_editor') || roles.includes('book_review_editor') || roles.includes('external_reviewer')) {
    return 'reviewer'
  }

  if (roles.includes('author')) {
    return 'author'
  }

  return 'public'
}

export function resolveWorkspacePath(roles: string[], options?: { hasInterests?: boolean }) {
  if (roles.includes('admin')) {
    return '/admin'
  }

  // The copy desk works like a managing editor, so it starts on the manuscript dashboard.
  if (roles.includes('copy_desk_editor') || roles.includes('editor_in_chief') || roles.includes('managing_editor')) {
    return '/editor'
  }

  if (roles.includes('associate_editor') || roles.includes('book_review_editor') || roles.includes('external_reviewer')) {
    return '/reviewer'
  }

  if (roles.includes('author')) {
    if (options?.hasInterests === false) {
      return '/author/interests'
    }
    return '/author'
  }

  return '/'
}
