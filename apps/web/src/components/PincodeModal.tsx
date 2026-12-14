"use client";

import { useEffect, useState } from "react";
import { useOmino } from "./OminoProvider";

const DEMO_PINCODES = [
  { code: "560034", area: "Koramangala", lat: 12.9352, lng: 77.6245 },
  { code: "560038", area: "Indiranagar", lat: 12.9784, lng: 77.6408 },
  { code: "560095", area: "Koramangala 4th", lat: 12.9304, lng: 77.6285 },
  { code: "560102", area: "HSR Layout", lat: 12.9121, lng: 77.6446 },
  { code: "560001", area: "MG Road", lat: 12.9716, lng: 77.5946 },
  { code: "110001", area: "Delhi (Test OOS)", lat: 28.6315, lng: 77.2167 },
];

export function PincodeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { pincode, serviceability, checkPincode } = useOmino();
  const [input, setInput] = useState(pincode);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [detectedCoords, setDetectedCoords] = useState<{
    lat: number;
    lng: number;
    label?: string;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activePinMeta =
    DEMO_PINCODES.find((p) => p.code === pincode) ?? DEMO_PINCODES[0];
  const mapCoords = detectedCoords ?? {
    lat: activePinMeta.lat,
    lng: activePinMeta.lng,
  };
  const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${
    mapCoords.lng - 0.014
  }%2C${mapCoords.lat - 0.01}%2C${mapCoords.lng + 0.014}%2C${
    mapCoords.lat + 0.01
  }&layer=mapnik&marker=${mapCoords.lat}%2C${mapCoords.lng}`;

  async function handleCheck(pin: string, closeOnSuccess = true) {
    setBusy(true);
    setErr(null);
    try {
      await checkPincode(pin);
      setInput(pin);
      if (closeOnSuccess) onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Enter a valid 6-digit pincode");
    } finally {
      setBusy(false);
    }
  }

  function nearestDemoPincode(lat: number, lng: number) {
    let nearest = DEMO_PINCODES[0];
    let bestDist = Infinity;
    for (const candidate of DEMO_PINCODES.slice(0, 5)) {
      const dist = (candidate.lat - lat) ** 2 + (candidate.lng - lng) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        nearest = candidate;
      }
    }
    return nearest;
  }

  function handleDetectGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErr("GPS geolocation is not supported in this browser.");
      return;
    }
    if (
      typeof window !== "undefined" &&
      !window.isSecureContext &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
    ) {
      setErr("Browser GPS requires HTTPS or localhost.");
      return;
    }

    setLocating(true);
    setErr(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let resolvedPin = nearestDemoPincode(latitude, longitude).code;
        let label = `${latitude.toFixed(4)}° N, ${longitude.toFixed(4)}° E`;

        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
          );
          if (geoRes.ok) {
            const geo = (await geoRes.json()) as {
              address?: {
                postcode?: string;
                suburb?: string;
                city?: string;
                town?: string;
              };
            };
            const rawPostcode = geo.address?.postcode?.replace(/\D/g, "") ?? "";
            if (/^\d{6}$/.test(rawPostcode)) {
              resolvedPin = rawPostcode;
            }
            const place =
              geo.address?.suburb || geo.address?.city || geo.address?.town;
            if (place) label = `${place} (${resolvedPin})`;
          }
        } catch {
          // Keep nearest demo pincode if reverse-geocoding is unreachable
        }

        setDetectedCoords({ lat: latitude, lng: longitude, label });
        setLocating(false);
        await handleCheck(resolvedPin, false);
      },
      (geoErr) => {
        setLocating(false);
        if (geoErr.code === 1) {
          setErr("Location permission denied. Allow location access or pick a pincode below.");
        } else if (geoErr.code === 2) {
          setErr("Location unavailable on this device. Pick a demo pincode below.");
        } else {
          setErr("Location lookup timed out. Try again or pick a demo pincode below.");
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 },
    );
  }

  return (
    <div className="omino-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div className="omino-modal-in w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#14181F]">
            Change delivery location
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm font-semibold text-zinc-500 hover:bg-zinc-100"
          >
            ✕
          </button>
        </div>

        <p className="mt-1 text-xs text-zinc-500">
          Detect your GPS location or enter a 6-digit pincode.
        </p>

        <button
          type="button"
          onClick={handleDetectGps}
          disabled={locating}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#0C831F] bg-[#ECFDF3] py-2.5 text-xs font-extrabold text-[#0C831F] transition hover:bg-[#0C831F] hover:text-white disabled:opacity-50"
        >
          <span>📍</span>
          <span>
            {locating ? "Detecting location..." : "Detect my location (GPS)"}
          </span>
        </button>

        {detectedCoords?.label && (
          <div className="mt-2 rounded-xl bg-zinc-100 px-3 py-1.5 text-[11px] font-semibold text-zinc-700">
            Detected: {detectedCoords.label}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDetectedCoords(null);
            handleCheck(input.trim());
          }}
          className="mt-3 flex gap-2"
        >
          <input
            type="text"
            maxLength={6}
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))}
            placeholder="e.g. 560034"
            className="flex-1 rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm font-medium text-zinc-900 focus:border-[#0C831F] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || input.length !== 6}
            className="rounded-xl bg-[#0C831F] px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#096B19] disabled:opacity-50"
          >
            {busy ? "Checking..." : "Check"}
          </button>
        </form>

        {err && <p className="mt-2 text-xs font-medium text-red-600">{err}</p>}

        {serviceability && (
          <div
            className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
              serviceability.serviceable
                ? "bg-emerald-50 text-emerald-800"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            {serviceability.pincode}: {serviceability.message}
          </div>
        )}

        <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200">
          <iframe
            title={`Map for ${pincode}`}
            src={mapUrl}
            className="h-32 w-full border-0"
            loading="lazy"
          />
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Quick test pincodes
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMO_PINCODES.map((p) => (
              <button
                key={p.code}
                type="button"
                onClick={() => {
                  setDetectedCoords(null);
                  handleCheck(p.code);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  pincode === p.code
                    ? "border-[#0C831F] bg-[#ECFDF3] text-[#0C831F]"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {p.code} · {p.area}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
