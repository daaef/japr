# Broken addresses answer "not found" — changelog (2027-01-02)

**Problem:** 31 server addresses (found by the probe) plus 7 more (found by the second reviewer) crashed (500, "Server Error") when the id in the address was malformed, because the id went straight to a Postgres uuid column. Downloading an earlier version by the article's web-address name crashed the same way.

**Fix:**
- `server/utils/ids.ts`: `isUuid` and `notFoundUnlessUuid(value, message)`, which answers 404 with the route's own not-found sentence.
- 34 routes call it after their "missing id" check, and after their sign-in and permission checks (settings and notification preferences: after the 403 guards).
- Routes that create something under a parent (subcategory, sub-subcategory, role permissions, a person's role) now also check the parent exists first (was a 500 from the database link rule).
- Version download finds the manuscript first (by id or web-address name), then the version by the manuscript's own id.

**Verified:** `e2e/capture/sitting/zz-bad-id-probe.spec.ts` on the local test site: 84 cases, 0 crashes (before: 31 of the first 69 crashed). Download by real web-address name returns the PDF; a made-up name, 404. `tests/ids.test.ts` 4 tests; suite 185/185; typecheck 0; lint 0. Second reviewer (Opus): 0 blocking; both should-fix items done.

**Not fixed (admin-only hand-made requests):** a well-formed role id or permission id that doesn't exist, sent in the form body of `users/[id]/roles.post` or `roles/[id]/permissions.post`, still gives 500.
**Left alone:** `server/utils/journal-resolve.ts` keeps its own stricter id rule; both answer "not found" for bad ids.
