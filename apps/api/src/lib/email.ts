import { Buffer } from "node:buffer";

type GmailTokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

let cachedAccessToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Gmail API is not configured");
  }

  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.value;
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const payload = (await response.json()) as GmailTokenResponse;
  if (!response.ok || !payload.access_token) {
    cachedAccessToken = null;
    throw new Error("Unable to authenticate with Gmail API");
  }

  cachedAccessToken = {
    value: payload.access_token,
    expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000,
  };
  return payload.access_token;
}

function encodeHeader(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const from = process.env.GMAIL_FROM_EMAIL?.trim();
  if (!from) throw new Error("Gmail sender address is not configured");

  const safeTo = input.to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeTo)) {
    throw new Error("Invalid recipient email address");
  }

  const crlf = "\r\n";
  const boundary = `omino-${crypto.randomUUID()}`;
  const headers = [
    `From: ${from}`,
    `To: ${safeTo}`,
    `Subject: ${encodeHeader(input.subject)}`,
    "MIME-Version: 1.0",
    input.html ? `Content-Type: multipart/alternative; boundary="${boundary}"` : "Content-Type: text/plain; charset=UTF-8",
  ];

  const encodeMimePart = (value: string) =>
    Buffer.from(value, "utf8").toString("base64").match(/.{1,76}/g)?.join(crlf) ?? "";

  const body = input.html
    ? [
        `--${boundary}`,
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        encodeMimePart(input.text),
        `--${boundary}`,
        "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        encodeMimePart(input.html),
        `--${boundary}--`,
        "",
      ].join(crlf)
    : [
        "Content-Transfer-Encoding: base64",
        "",
        encodeMimePart(input.text),
      ].join(crlf);

  // RFC 5322 requires a real CRLF-CRLF separator between headers and body.
  const raw = encodeBase64Url(`${headers.join(crlf)}${crlf}${crlf}${body}`);
  const accessToken = await getAccessToken();
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
  });

  if (!response.ok) {
    const providerError = await response.text().catch(() => "");
    cachedAccessToken = null;
    // Keep provider diagnostics bounded and avoid logging message contents or credentials.
    const detail = providerError.slice(0, 500);
    throw new Error(`Gmail API send failed with status ${response.status}${detail ? `: ${detail}` : ""}`);
  }
}

export async function sendVerificationOtp(email: string, code: string): Promise<void> {
  await sendEmail({
    to: email,
    subject: "Verify your OMINO email",
    text: `Your OMINO verification code is ${code}. It expires in 5 minutes. If you did not request this, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>Verify your OMINO email</h2><p>Use this code to verify your email address:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 5 minutes. If you did not request it, you can ignore this email.</p></div>`,
  });
}

export async function sendPasswordReset(email: string, resetUrl: string): Promise<void> {
  const safeUrl = new URL(resetUrl);
  if (safeUrl.protocol !== "https:" && process.env.NODE_ENV === "production") {
    throw new Error("Password reset URL must use HTTPS");
  }
  await sendEmail({
    to: email,
    subject: "Reset your OMINO password",
    text: `Use this link to reset your OMINO password: ${safeUrl.toString()} . It expires in 15 minutes and can only be used once. If you did not request this, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px"><h2>Reset your OMINO password</h2><p>This link expires in 15 minutes and can only be used once.</p><p><a href="${safeUrl.toString()}" style="display:inline-block;padding:12px 20px;background:#166534;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p><p>If you did not request this, ignore this email.</p></div>`,
  });
}
