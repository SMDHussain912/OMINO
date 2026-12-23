"use client";

import { useState } from "react";
import { applyForPartnership, partnerFields, type PartnerRole } from "@omino/shared";

export function PartnerForm({ role, base, expanded = false }: {
  role: PartnerRole; base: string; expanded?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  return (
    <details open={expanded} className="mt-5 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-slate-900">
      <summary className="cursor-pointer text-sm font-bold text-violet-800">
        {role === "merchant" ? "Register your store" : "Apply to deliver"}
      </summary>
      {submitted ? (
        <p role="status" className="mt-3 text-sm">Application received. You can sign in with your email and password after an OMINO admin approves your application.</p>
      ) : (
        <form className="mt-3 grid gap-3" onSubmit={async event => {
          event.preventDefault();
          if (busy) return;
          const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
          setBusy(true);
          setError("");
          try {
            await applyForPartnership(base, role, fields);
            setSubmitted(true);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to submit application.");
          } finally {
            setBusy(false);
          }
        }}>
          <p className="text-xs leading-5">An admin will review your details before you can sign in.</p>
          {partnerFields(role).map(([field, label]) => (
            <label key={field} className="grid gap-1 text-xs font-bold">
              {label}
              <input required name={field}
                type={field === "password" || field === "email" ? field : field === "phone" ? "tel" : "text"}
                autoComplete={field === "password" ? "new-password" : field === "email" ? "email" : "off"}
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-base font-normal" />
            </label>
          ))}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="rounded-xl bg-violet-700 p-3 text-sm font-bold text-white disabled:opacity-50">
            {busy ? "Sending…" : "Submit for approval"}
          </button>
        </form>
      )}
    </details>
  );
}
