/**
 * May the person creating an account also choose its password? Only for local automated
 * tests (ALLOW_ADMIN_SET_PASSWORD=true), and never on the live site, whatever the setting says.
 * Otherwise anyone allowed to create accounts could sign in as the new person.
 */
export function adminMaySetPassword(env: Record<string, string | undefined>) {
  if (env.VERCEL_ENV === 'production') return false
  return env.ALLOW_ADMIN_SET_PASSWORD === 'true'
}
