function resolveApiUrl(value: string | undefined): string {
  const configured = value?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("NEXT_PUBLIC_API_URL is required for production OMINO builds.");
    }
    return "http://127.0.0.1:4000";
  }

  const url = new URL(configured);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Production OMINO API must use HTTPS.");
  }
  if (process.env.NODE_ENV === "production" && /^(localhost|127\.0\.0\.1)$/i.test(url.hostname)) {
    throw new Error("Production OMINO API cannot point to localhost.");
  }

  url.pathname = url.pathname.replace(/\/+$/, "").replace(/\/api$/i, "");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

export const API_URL = resolveApiUrl(process.env.NEXT_PUBLIC_API_URL);
