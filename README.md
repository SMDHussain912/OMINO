# OMINO

Blinkit-like quick-commerce customer app: Expo mobile, Next.js web, Hono API, PostgreSQL.

## Run locally

```bash
export PATH="$HOME/.local/bin:$PATH"
pnpm install
pnpm dev:db
pnpm db:push
pnpm db:seed
pnpm dev:api
pnpm dev:web
pnpm dev:mobile
```

- API: http://127.0.0.1:4000
- Web: http://127.0.0.1:3000
- Demo pincodes: `560034`, `560038`, `560095`, `560102`
- Unserviceable example: `110001`
- OTP is printed in the API logs and returned as `devOtp` in development.

## Workspace

- `apps/api` Hono + Drizzle
- `apps/web` Next.js
- `apps/mobile` Expo
- `packages/shared` schemas, pricing, API client
