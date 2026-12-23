// Production API used by the Rider web and Android Capacitor app.
export const API_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "") ||
  "https://omino-api-prod.onrender.com";
