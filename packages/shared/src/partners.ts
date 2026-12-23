import { partnerApplicationSchema } from "./schemas";

export type PartnerRole = "rider" | "merchant";
export type PartnerApplication = {
  id: string;
  role: PartnerRole;
  name: string;
  email: string;
  phone: string;
  details: string;
  createdAt: string;
};

export function partnerFields(role: PartnerRole) {
  return [
    ["name", role === "merchant" ? "Store name" : "Full name"],
    ["phone", "Mobile number (10 digits)"],
    ["email", "Email address"],
    ...(role === "merchant" ? [["address", "Full store address with PIN code"]] :
      [["vehicle", "Vehicle and registration number"], ["pincode", "Delivery PIN code"]]),
    ["password", "Password (10 or more characters)"],
  ];
}

export async function applyForPartnership(base: string, role: PartnerRole, fields: Record<string, string>) {
  const result = partnerApplicationSchema.safeParse({ ...fields, role });
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(`${issue.path.join(".")}: ${issue.message}`);
  }
  const response = await fetch(`${base}/partner-applications`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(result.data),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? "Could not submit your application. Please try again.");
  }
}
