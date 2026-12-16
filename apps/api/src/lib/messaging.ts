export type OtpChannel = "sms" | "whatsapp" | "test";

export type OtpDispatchResult = {
  delivered: boolean;
  channel: OtpChannel | "unconfigured";
  error?: string;
};

function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("91") && digits.length === 12
    ? `+${digits}`
    : `+91${digits.slice(-10)}`;
}

async function sendViaTwilioSms(to: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_SMS_FROM;
  if (!sid || !token || !from) return false;

  const body = new URLSearchParams({
    To: to,
    From: from,
    Body: `Your OMINO verification code is ${code}. Valid for 5 minutes. Do not share it with anyone.`,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    },
  );
  return res.ok;
}

async function sendViaGenericSmsGateway(
  to: string,
  code: string,
): Promise<boolean> {
  const url = process.env.SMS_GATEWAY_URL;
  const apiKey = process.env.SMS_API_KEY;
  if (!url || !apiKey) return false;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      to,
      message: `Your OMINO verification code is ${code}. Valid for 5 minutes.`,
      otp: code,
    }),
  });
  return res.ok;
}

async function sendViaWhatsAppCloud(to: string, code: string): Promise<boolean> {
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const template = process.env.WHATSAPP_OTP_TEMPLATE?.trim() || "omino_otp";
  if (!phoneId || !accessToken) return false;

  const waNumber = to.replace(/\D/g, "");
  const res = await fetch(
    `https://graph.facebook.com/v20.0/${phoneId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: waNumber,
        type: "template",
        template: {
          name: template,
          language: { code: "en" },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: code }],
            },
          ],
        },
      }),
    },
  );
  return res.ok;
}

async function sendViaTwilioWhatsApp(to: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;
  if (!sid || !token || !from) return false;

  const body = new URLSearchParams({
    To: `whatsapp:${to}`,
    From: from.startsWith("whatsapp:") ? from : `whatsapp:${from}`,
    Body: `Your OMINO verification code is ${code}. Valid for 5 minutes.`,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    },
  );
  return res.ok;
}

export async function dispatchOtp(
  rawPhone: string,
  code: string,
): Promise<OtpDispatchResult> {
  if (process.env.NODE_ENV === "test") {
    return { delivered: true, channel: "test" };
  }

  const to = normalizeIndianPhone(rawPhone);

  // WhatsApp is the primary OMINO OTP channel.
  try {
    if (
      (await sendViaWhatsAppCloud(to, code)) ||
      (await sendViaTwilioWhatsApp(to, code))
    ) {
      return { delivered: true, channel: "whatsapp" };
    }
  } catch {
    // Try the configured SMS provider only when WhatsApp is unavailable.
  }

  // SMS is a delivery fallback; the response always reports the actual channel.
  try {
    if (
      (await sendViaTwilioSms(to, code)) ||
      (await sendViaGenericSmsGateway(to, code))
    ) {
      return { delivered: true, channel: "sms" };
    }
  } catch {
    // No provider accepted this OTP.
  }
  return {
    delivered: false,
    channel: "unconfigured",
    error: "No SMS or WhatsApp OTP gateway configured",
  };
}
