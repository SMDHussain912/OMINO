import Link from "next/link";

const sections = {
  privacy: {
    title: "Privacy Policy",
    intro: "This policy explains how OMINO handles information when you browse the store, create an account, place an order or contact our team.",
    items: [
      ["Information we collect", "We may process account details such as your name, email address and phone number; delivery details such as address and pincode; order items, order history and support messages; and technical information needed to secure and operate the service."],
      ["How we use information", "We use information to create and secure accounts, process orders, arrange delivery, provide customer support, prevent fraud, maintain service records and improve the store. We do not describe analytics or advertising uses here unless those features are actually enabled."],
      ["Payments", "At present, new orders are offered on a Cash on Delivery basis. Do not send card numbers, UPI PINs, passwords or OTPs to support staff. If payment options change, this policy should be updated to describe the payment provider and data it processes."],
      ["Sharing", "Information may be shared with delivery personnel and technology providers only as needed to operate the service, comply with law, protect users or resolve disputes. We do not sell personal information."],
      ["Retention and security", "We retain records for as long as needed for orders, support, legal obligations and security. We use access controls and reasonable safeguards, but no internet service can guarantee absolute security."],
      ["Your choices", "You may request access, correction or deletion of eligible personal information, subject to records we must retain by law or for legitimate business purposes. Contact us using the phone number shown on this page."],
      ["Children", "The service is intended for people able to place orders under applicable law. A parent or guardian should contact us if a child has submitted personal information."],
      ["Changes", "We may update this policy when the service changes. The latest version and effective date will be published on this page."]
    ]
  },
  terms: {
    title: "Terms & Conditions",
    intro: "By using OMINO or placing an order, you agree to these terms. If you do not agree, do not use the service.",
    items: [
      ["Service area and availability", "Products and delivery are available only in supported locations and while stock and delivery capacity last. A pincode check does not guarantee that every item is available."],
      ["Product information", "We aim to display accurate descriptions, images, prices and stock. Packaging, appearance and minor product details may vary. If a listing contains an obvious error, we may correct it and contact you before fulfilling the order."],
      ["Orders and acceptance", "An order request is not accepted until OMINO confirms it. We may reject or cancel an order for stock errors, incorrect pricing, service-area limitations, suspected misuse or operational reasons. We will communicate material changes where reasonably possible."],
      ["Pricing and payment", "Prices are shown in Indian rupees and may change before an order is placed. New orders currently support Cash on Delivery. The payable amount is shown at checkout and may include delivery or other disclosed charges."],
      ["Delivery", "Delivery estimates are indicative, not guaranteed. Please provide a complete address and reachable contact details. The customer should be available to receive the order."],
      ["Cancellations and returns", "Cancellation, damaged-item and refund requests are governed by the Refund & Cancellation Policy. Perishable, opened or hygiene-sensitive products may not be eligible for return except where required by law or where the item is defective or incorrectly supplied."],
      ["Acceptable use", "Do not misuse the service, interfere with its operation, submit false information, abuse delivery personnel or attempt unauthorized access."],
      ["Liability and law", "Nothing in these terms limits rights that cannot legally be excluded under Indian law. These terms are governed by the laws of India, subject to applicable consumer protection rules."],
      ["Updates and contact", "We may revise these terms as the service evolves. For help, use the contact number displayed below."]
    ]
  },
  refunds: {
    title: "Refund & Cancellation Policy",
    intro: "This policy describes how to request cancellation or report an issue with an OMINO order.",
    items: [
      ["Before dispatch", "You can request cancellation while an order is still in the placed stage. Contact OMINO promptly. Cancellation is not guaranteed after packing or dispatch has started."],
      ["After delivery", "If an item is missing, damaged, spoiled, expired or incorrect, report it as soon as possible after delivery. Include the order number and clear photos where relevant so the team can investigate."],
      ["Eligibility", "Approved remedies may include replacement, store credit or a refund, depending on the issue, product type and applicable law. Perishable goods and opened products are generally not returnable for a change of mind, but this does not affect statutory consumer rights."],
      ["Cash on Delivery orders", "For COD orders, an approved refund will be arranged through a method communicated by customer support. Do not share UPI PINs, passwords or OTPs to receive a refund."],
      ["Processing", "We will review requests and communicate the decision and expected processing steps. Processing times can depend on verification and the receiving payment provider or bank."],
      ["How to request help", "Call the OMINO contact number shown below and provide your order number, the affected item and a short description of the issue."]
    ]
  },
  shipping: {
    title: "Shipping & Delivery Policy",
    intro: "OMINO provides local delivery of groceries and everyday essentials in supported areas.",
    items: [
      ["Service locations", "Delivery is currently focused on Kakinada, Andhra Pradesh. Enter your pincode in the app or website to confirm whether your address is serviceable."],
      ["Delivery estimates", "Any delivery time shown is an estimate and may change due to demand, weather, traffic, stock availability or other operational conditions."],
      ["Delivery charges", "Applicable delivery and other charges are displayed before you confirm your order. Promotions may change the final charge where their terms allow."],
      ["Receiving an order", "Provide accurate delivery instructions and a reachable phone number. Ensure someone is available at the delivery address. If delivery cannot be completed, support may contact you to arrange the next step."],
      ["Issues", "If an order is delayed, incomplete or delivered to the wrong location, contact OMINO using the phone number below and share your order number."]
    ]
  },
  contact: {
    title: "Contact OMINO",
    intro: "For order assistance, delivery issues, product concerns, privacy requests or policy questions, contact the OMINO team.",
    items: [
      ["Phone", "Call +91 80 4568 0100."],
      ["Service location", "Kakinada, Andhra Pradesh, India."],
      ["Order support", "Keep your order number ready and explain the issue. For damaged or incorrect items, include photographs when possible."],
      ["Business details", "The legal operating entity name, registered address and applicable registration details should be added here before public launch. They have not been supplied in the current project configuration."]
    ]
  }
} as const;

type LegalKey = keyof typeof sections;

export function LegalPage({ page }: { page: LegalKey }) {
  const content = sections[page];
  return (
    <main className="min-h-screen bg-[#F8F9FA] px-4 py-10 text-[#1F1F1F]">
      <article className="mx-auto max-w-3xl rounded-3xl border border-[#E7ECF0] bg-white p-6 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-bold text-[#0C831F] hover:underline">← Back to OMINO</Link>
        <p className="mt-8 text-xs font-black uppercase tracking-[0.2em] text-[#0C831F]">OMINO · Policies</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">{content.title}</h1>
        <p className="mt-4 leading-7 text-[#525C6A]">{content.intro}</p>
        <p className="mt-2 text-xs text-zinc-400">Last updated: 16 December 2026</p>
        <div className="mt-8 space-y-7">
          {content.items.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="text-base font-extrabold">{heading}</h2>
              <p className="mt-2 text-sm leading-7 text-[#525C6A]">{body}</p>
            </section>
          ))}
        </div>
        <nav className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-zinc-100 pt-5 text-xs font-bold text-[#0C831F]">
          <Link href="/privacy-policy">Privacy</Link>
          <Link href="/terms-and-conditions">Terms</Link>
          <Link href="/refund-cancellation">Refunds</Link>
          <Link href="/shipping-delivery">Delivery</Link>
          <Link href="/contact">Contact</Link>
        </nav>
      </article>
    </main>
  );
}
