// Server-only credentials are never returned to browsers.
export function GET() {
  return Response.json({ enabled: Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) });
}
