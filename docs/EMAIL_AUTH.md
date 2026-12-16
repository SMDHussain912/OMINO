# Customer Email Authentication

## Configuration

Set these variables on the API server only:

- `GMAIL_CLIENT_ID`
- `GMAIL_CLIENT_SECRET`
- `GMAIL_REFRESH_TOKEN`
- `GMAIL_FROM_EMAIL`
- `WEB_APP_URL` (the public storefront origin; password reset links point to `/reset-password`)

Never add Gmail credentials to `NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`, web bundles, mobile bundles, or GitHub source.

## New customer flow

1. Register with email and a password of at least 10 characters.
2. Verify the emailed six-digit code (five-minute expiry).
3. The API creates a session and associates the guest cart.
4. Login requires a verified email and password.
5. Forgot-password sends a single-use reset link (15-minute expiry). Completing a reset revokes the account's existing sessions.

Development and test environments may return `devOtp` to make local verification possible. Production never returns the code in API responses.

## Existing customer migration

Existing phone-based user rows are not replaced. The migration flow authenticates the customer using the legacy phone OTP, then verifies an email address and sets a password on the same user row.

This preserves the existing user ID and all foreign-key relationships, including orders, wallet balance, addresses, notifications, reviews, and carts. An email already linked to a different user cannot be claimed.

Keep the legacy phone OTP request/verify endpoints available until existing customers have had a reasonable migration window. Do not delete old OTP/session data or merge customer rows as part of this rollout.

## Database

Migration `apps/api/drizzle/0008_email_password_auth.sql` adds nullable email/password fields and the email challenge and password-reset token tables. Phone remains nullable so newly registered email-only customers do not need a phone number.

## Rollout checklist

- Configure and test Gmail API OAuth credentials on the API service.
- Set `WEB_APP_URL` to the actual storefront URL.
- Apply the database migration before deploying the API code.
- Test registration, email verification, login, password reset, and legacy phone-to-email migration in staging.
- Verify existing order, wallet, address, and cart data remains attached to the same user ID.
- Keep the production release gated until the owner explicitly approves it.
