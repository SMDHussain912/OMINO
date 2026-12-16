export type OtpChannel = "sms" | "test";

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

export async function dispatchOtp(
  rawPhone: string,
  code: string,
): Promise<OtpDispatchResult> {
  if (process.env.NODE_ENV === "test") {
    return { delivered: true, channel: "test" };
  }

  const to = normalizeIndianPhone(rawPhone);
  try {
    if (await sendViaGenericSmsGateway(to, code)) {
      return { delivered: true, channel: "sms" };
    }
  } catch {
    // No generic SMS provider accepted this OTP.
  }

  return {
    delivered: false,
    channel: "unconfigured",
    error: "No generic SMS OTP gateway configured",
  };
}
