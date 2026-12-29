# LUMIO email access

## Release gate

Do not enable VITE_EMAIL_OTP_READY until the project sends through Brevo, OTP length and templates match, and server limits are saved. This flag gates the UI only. Supabase remains authoritative for verification, account creation, expiry, reuse and throttling. A public Supabase project URL and publishable key allow direct requests outside this UI.

## Accounts and data

No new database migration. Keep the same Supabase project and auth UUID. Migration 001 associates profiles.id with auth.users.id and creates the profile on insert. Supabase may create an unconfirmed user before verification. Only a verified session grants access. Existing legacy tables use user_id. Migrations 006, 007 and 008 use owner_id. The new Library is accessed through the existing authenticated server, with direct client access denied. The account-specific Library route requires a cloud session. Guest Library and camera remain available. Existing username aliases and browser-only accounts stay separate. Never merge a local or synthetic identity by matching a display name. Preference and folder sync still respects the user's cloud sync setting.

## Brevo Free

1. In Brevo open Settings > Senders, Domains & Dedicated IPs > Domains. Add a domain you control. Use Authenticate automatically or publish Brevo's exact DNS records at your DNS host. Check the Brevo code, DKIM and DMARC results. Reconcile an existing DMARC policy with the domain owner instead of creating a duplicate.
2. Under Senders add LUMIO and an address on that domain. Complete any sender verification and confirm transactional sending is enabled. Avoid a personal mailbox as the production From address.
3. In Settings > SMTP & API > SMTP, copy the SMTP login and generate a dedicated SMTP key. Enter them directly in Supabase. Never use an API key, browser variable, repository, shell history or chat for these credentials.
4. Check the plan and daily usage under Brevo billing and Transactional > Logs. The Free plan typically permits 300 sends per day across the account. Reserve capacity for other mail. No automatic retries, fallback mailer or plan upgrades.

## Supabase Dashboard

1. Select the existing project. Open Authentication > Sign In / Providers > Email. Enable email, allow new users, keep email confirmation required, set Email OTP Length to 6 and Email OTP Expiration to 300 seconds. Save. Google is currently disabled.
2. Authentication > Emails > SMTP Settings. Enable custom SMTP. Set sender name LUMIO and the verified sender address. Host smtp-relay.brevo.com, port 587 with STARTTLS, username from Brevo SMTP login, password from the dedicated SMTP key. Set minimum interval to 60 seconds. Save.
3. Authentication > Emails > Templates. Set both Magic Link and Confirm signup to the contents of ../supabase/email-otp.html. Subject "Your LUMIO sign-in code". Keep {{ .Token }} intact. Do not change password recovery or invitations.
4. Authentication > Rate Limits. After connecting SMTP, start with 10 outgoing emails per hour on a dedicated free account. Keep the resend interval at 60 seconds. Review the shared sign-up, sign-in, recovery and resend limit separately from token verification limits. The dashboard does not show a separate email OTP send limit. Monitor Supabase Auth logs and Brevo transactional failures, bounces and quota errors. Record aggregate counts only. Avoid exporting recipients, request bodies, tokens or headers.
5. For abuse protection register a Cloudflare Turnstile widget for the actual app domains. Set the public site key in the build first. Then enable Turnstile under Authentication > Attack Protection and enter the secret there only. Verify all supported clients including legacy sign-in before enforcing. Turnstile may require a compatible origin for a future WebView.
6. Authentication > URL Configuration. Confirm the site URL matches the production domain and allow only required redirect URLs. Code entry uses no emailed redirect.

## App configuration

Keep VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY) in ignored .env.local and the matching Vercel environments. Set VITE_EMAIL_OTP_READY=true after configuration. VITE_TURNSTILE_SITE_KEY is optional until CAPTCHA is enabled. Restart Vite or rebuild Vercel when these change. Keep SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and LUMINOUS_LIBRARY_DB=true server-side. No Brevo secret belongs in either application environment. A native mobile wrapper should use platform secure session storage and forward foreground lifecycle events to the Supabase client.

## Release tests and rollback

- Confirm both new and existing inboxes receive six digits through Brevo. Compare returning account UUID, private profile, saved scan and folder before and after login. Use a disposable test account for changes.
- Check wrong, expired and reused codes against Supabase. Check resend cooldown and throttling, email changes, concurrent taps, browser refresh, offline reconnect, app restart, external tab return and sign-out. Verify a second account cannot access the first account's data.
- Test mail failure and throttling in a separate project without exhausting production quota. Confirm mobile widths, autofill and keyboard navigation on real Android and iOS and a deployed Vercel build.
- To roll back, disable the UI flag and rebuild, restore prior provider templates and rate settings from a secure backup if needed. Keep the same auth project and tables. Do not delete users or reactivate the former automatic confirmation endpoint.

## Rollout status

Supabase confirmed the provider change from 8 digits and 3600 seconds to 6 digits and 300 seconds. Custom Brevo SMTP is enabled with a verified sender and a project limit of 10 outgoing emails per hour. Both signup and magic-link templates were replaced with the code template. Check key expiry in Brevo and rotate before expiry. Brevo also expires keys after 90 days of inactivity.

Lint, production build and 196 automated tests passed. Chrome preview checks covered widths from 320 to 1280 pixels, invalid addresses, offline errors, code entry, paste, backspace, cooldown, changing addresses and refresh during a pending challenge. No new database migration is required.

Live checks with the local production preview reached Gmail via Brevo and opened the authenticated cloud library in another tab and after reload. The library loaded without a history warning once the local API was running. The latest signup message still included legacy link wording despite the corrected dashboard preview. Check fresh signup and returning-user delivery again before release. Existing-account data comparisons, negative verification scenarios, logout and re-login, mobile hardware and Vercel production checks remain pending. The OTP flag is enabled locally only.

## Implementation files

- App routing and identity — src/App.jsx, src/components/ProtectedRoute.jsx, src/context/AuthContext.jsx, src/services/authService.js, src/services/emailOtp.js
- Pages and styling — src/pages/AuthPage.jsx, src/pages/ProfilePage.jsx, src/pages/AccountNotice.jsx, src/styles/otp.css
- Legacy signup retirement — server/src/controllers/auth.controller.js, server/src/routes/auth.routes.js
- Tests — emailOtp.test.js, server/tests/accounts.test.js
- Configuration and delivery — .env.example, vercel.json, supabase/email-otp.html, docs/email-otp.md

## References

[Supabase OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless) / [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) / [Rate limits](https://supabase.com/docs/guides/auth/rate-limits) / [CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha) / [Brevo SMTP](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP) / [Domain authentication](https://help.brevo.com/hc/en-us/articles/12163873383186) / [Free plan](https://help.brevo.com/hc/en-us/articles/208580669)
