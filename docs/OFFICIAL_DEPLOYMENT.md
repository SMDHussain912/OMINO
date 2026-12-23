# Deploy OMINO under the official account

Import the same GitHub main commit four times in Vercel. Use the Next.js preset and pnpm workspace lockfile. Include source files outside each root so the shared package resolves. Use the actual HTTPS origins without trailing slashes. Redeploy after changing build variables.

| Project | Root directory | Production environment |
| --- | --- | --- |
| Main OMINO | apps/web | BACKEND_URL, OMINO_CUSTOMER_WEB_URL, OMINO_RIDER_WEB_URL, OMINO_MERCHANT_WEB_URL |
| Client OMINO | apps/web | BACKEND_URL, OMINO_RIDER_WEB_URL, OMINO_MERCHANT_WEB_URL, NEXT_PUBLIC_GOOGLE_MAPS_API_KEY if using Google Maps |
| Rider OMINO | apps/rider | NEXT_PUBLIC_API_URL |
| Merchant OMINO | apps/merchant | NEXT_PUBLIC_API_URL |

- Set OMINO_CUSTOMER_WEB_URL only on Main. It switches the homepage to the app directory and links to Client. Both builds also serve /apps. Link the other two web URLs to Rider and Merchant.
- Set BACKEND_URL to the HTTPS API origin on both web projects. Leave NEXT_PUBLIC_API_URL unset there to use /api. Set NEXT_PUBLIC_API_URL to that same API origin for Rider and Merchant. Restrict the Maps browser key to the intended websites and APIs.
- Keep the Admin interface separate. Use the existing Admin app or a restricted apps/admin deployment with NEXT_PUBLIC_API_URL. Never put secrets in NEXT_PUBLIC_* variables.

## Before retiring any service

1. Verify the production PostgreSQL database and a recent restore into a separate test database. Configure the Actions secrets in [DATABASE_BACKUPS.md](DATABASE_BACKUPS.md) on the repository running backups. Confirm a fresh successful backup and restore before cutover.
2. Keep the API running separately. Preserve database access, media, authentication, email, push and payment configuration. Set WEB_APP_URL to Client for reset links and add the exact web origins to ALLOWED_ORIGINS, comma-separated, keeping current origins through rollback. Verify the API health endpoint and /home against production data.
3. Check the current APKs and previously deployed web clients. Existing Expo binaries use the API origin embedded at build time. Keep that endpoint serving requests until those clients are migrated. Before changing API domains, update apps/mobile/eas.json, the mobile defaults, CI assertions and build workflows together. Prefer a stable API domain controlled by OMINO.
4. Test registration, email verification, reset links, partner approval, a test checkout, assignment, tracking and delivery using test accounts. Verify application links, APK downloads and backups. Switch traffic only when these pass. Retain the old deployments and previous environment settings for rollback.
