# Reviewer access · #17

## Provisioning on an isolated development project

Only the database owner should provision access. Do not run the disposable bootstrap on
Supabase. Apply migrations in order. Keep both `legation` and `legation_auth` outside the
Data API's exposed schemas. Expose only the public schema with explicit grants. Confirm
the project supplies auth.sessions, session_id, is_anonymous, aal and auth.uid().
Keep the raw bucket private. No reviewer gains direct table or bucket access.

1. Set the exact canonical NEXT_PUBLIC_SITE_URL (HTTPS in production), the project URL
   and a publishable or anon key. No privileged key is needed for reviewer login.
   Keep public polling and auto-publication disabled. Require HTTPS for hosted sign-in.
   Apply provider rate limits and ingress request-size limits. Never log form bodies,
   cookies, tokens or request headers. Do not cache admin responses in a CDN.
2. Use the project's trusted invitation process for a verified, individual owner account.
   Disable public signup for this pilot. Require a unique password and verified TOTP
   enrollment through a trusted Supabase Auth enrollment flow before granting access.
   This app supports an already enrolled factor only. Confirm enrollment and recovery
   on development before any rollout. Do not send a factor secret to a reviewer via chat.
3. Confirm the user UUID independently in Auth. As migration owner use a parameterized
   statement with that UUID bound to $1. Never use an email or editable profile role.

   ```sql
   insert into legation_auth.reviewers(user_id) values ($1);
   ```

4. Start a new session at /admin/login. Only a verified password, enrolled authenticator
   code and active grant can produce an authorized response from /api/admin/session.
   A new login is required after 15 minutes. No refresh token is stored in the browser.
   Sign out via the form. A failed remote logout clears the browser cookie but requires
   administrator follow-up. Review actions are deferred to #18. Every future operation
   must repeat the server check and enforce the same user inside its database transaction.
5. For loss, compromise or departure, remove the grant first, revoke all sessions via
   trusted Auth administration, check the restricted audit trail and follow identity
   recovery out of band. Reset credentials and replace compromised factors. Re-grant
   only after identity and MFA are independently verified, then require fresh sign-in.

   ```sql
   delete from legation_auth.reviewers where user_id = $1;
   ```

The restricted audit table retains the account subject, time and grant, revoke or access
event. It has no document identifiers or credentials. General application logs should
retain no subject. Review retention with Ethan before deployment.

## Checks and limitations

Run pnpm test, the disposable tests/run.sql suite, and pnpm dev with matching site origin.
Visit /admin anonymously and confirm redirect to login and a 403 from the session API.
Repeat with an ordinary signed-in account, then a provisioned reviewer, then revoke access.
Verify direct Data API and storage denials separately on development. No local test proves
hosted policy parity, invitation delivery, factor enrollment or account recovery.

Official guidance consulted 2026-12-30 UTC: [Next.js authentication](https://nextjs.org/docs/app/guides/authentication),
[password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword),
[MFA](https://supabase.com/docs/reference/javascript/auth-mfa-challengeandverify),
[session checks](https://supabase.com/docs/guides/auth/sessions),
[getUser](https://supabase.com/docs/reference/javascript/auth-getuser),
[sign-out](https://supabase.com/docs/reference/javascript/auth-signout) and
[database functions](https://supabase.com/docs/guides/database/functions).
