import { useCurrentUser } from '~/composables/useCurrentUser'

// Page guard. Staff pages declare `requiredPermissions` (any one is enough), so what each
// person can open follows the Roles screen, not their role name (spec 4.2.1, sign-off
// fix 15). Author and reviewer pages still declare `requiredRoles`.
export default defineNuxtRouteMiddleware(async (to) => {
  const requiredRoles = Array.isArray(to.meta.requiredRoles) ? to.meta.requiredRoles : []
  const requiredPermissions = Array.isArray(to.meta.requiredPermissions) ? to.meta.requiredPermissions : []

  if (!requiredRoles.length && !requiredPermissions.length) {
    return
  }

  const { data: me, refresh } = await useCurrentUser()

  // Re-read permissions on each staff page change so a grant or revoke in the Roles
  // screen takes effect on the next click, not at the next sign-in.
  if (import.meta.client && requiredPermissions.length) {
    await refresh()
  }

  if (!me.value.authenticated) {
    return navigateTo({
      path: '/auth/login',
      query: { redirect: to.fullPath }
    })
  }

  const allowedByRole = requiredRoles.length > 0 && requiredRoles.some(role => me.value.roles.includes(role))
  const allowedByPermission = requiredPermissions.length > 0
    && requiredPermissions.some(permission => me.value.permissions.includes(permission))

  if (!allowedByRole && !allowedByPermission) {
    return navigateTo({
      path: '/',
      query: {
        accessDenied: '1',
        from: to.fullPath
      }
    })
  }
})
