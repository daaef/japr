# Set-password messages — changelog (2026-12-31)

**Problem:** a new staff member's "Set your password" email link opened a page titled "Set a new password", then "Your password has been changed", then a sign-in page with no word about what just happened. An expired or used link showed the sign-in system's raw "Invalid token"; an incomplete link jumped silently to "Forgot password".

**Fix (screens only; links, tokens and sign-in unchanged):**
- `auth/reset-password.vue`: "Choose your password" / "Save password"; expired or used link → "This link has expired or has already been used. Please ask for a new one below." with a "Send me a new link" button; too short/long password explained; incomplete link → forgot-password with a note.
- `auth/success-reset.vue`: "Password saved … Sign in with your email address and this password to reach your dashboard."; the button opens sign-in with a notice.
- `auth/login.vue`: "Your password is saved. Sign in with your email address and new password."
- `auth/forgot-password.vue`: "That password link was incomplete. Enter your email address and we'll send you a new one."

**Verified:** click-through on the local test site (`e2e/capture/sitting/zz-set-password.spec.ts`, 7 of 7): incomplete link explained; expired link message + button; welcome link → choose → saved → sign-in notice → author dashboard. 157 tests, typecheck 0, lint 0 errors.
