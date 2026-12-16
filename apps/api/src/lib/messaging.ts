export type OtpChannel = "test";

export type OtpDispatchResult = {
  delivered: boolean;
  channel: OtpChannel | "unconfigured";
  error?: string;
};

/**
 * OMINO no longer sends OTPs through SMS or WhatsApp providers.
 * Customer authentication uses email/password and email verification.
 * Phone-based OTP flows must not be used until a different delivery method
 * is intentionally implemented.
 */
export async function dispatchOtp(
  _rawPhone: string,
  _code: string,
): Promise<OtpDispatchResult> {
  if (process.env.NODE_ENV === "test") {
    return { delivered: true, channel: "test" };
  }

  return {
    delivered: false,
    channel: "unconfigured",
    error: "Phone OTP delivery is disabled; use email authentication",
  };
}
