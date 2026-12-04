declare module '#app' {
  interface PageMeta {
    requiredRoles?: readonly string[]
    /** Any one of these `resource:action` permissions opens the page (staff pages). */
    requiredPermissions?: readonly string[]
  }
}

export {}
