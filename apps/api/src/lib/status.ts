import type { LatLng, OrderStatus, OrderTracking } from "@omino/shared";

const RIDERS = [
  {
    name: "Ramesh Kumar",
    phone: "+91 98450 11223",
    vehicle: "EV Scooter · KA-01-OM-4021",
    rating: "4.9 ★",
  },
  {
    name: "Karthik N.",
    phone: "+91 99001 44556",
    vehicle: "EV Scooter · KA-03-OM-1189",
    rating: "4.8 ★",
  },
  {
    name: "Suresh Babu",
    phone: "+91 97400 77889",
    vehicle: "EV Scooter · KA-05-OM-7734",
    rating: "5.0 ★",
  },
];

const PINCODE_COORDS: Record<string, LatLng> = {
  "560001": { lat: 12.9716, lng: 77.5946 },
  "560034": { lat: 12.9352, lng: 77.6245 },
  "560038": { lat: 12.9784, lng: 77.6408 },
  "560095": { lat: 12.9304, lng: 77.6285 },
  "560102": { lat: 12.9121, lng: 77.6446 },
};

function lerp(a: number, b: number, t: number): number {
  return Number((a + (b - a) * t).toFixed(6));
}

export function statusFromAge(
  createdAt: Date,
  now = new Date(),
  cancelledAt?: Date | null,
  statusOverride?: string | null,
): OrderStatus {
  if (cancelledAt) return "cancelled";
  if (
    statusOverride === "placed" ||
    statusOverride === "packing" ||
    statusOverride === "out_for_delivery" ||
    statusOverride === "delivered" ||
    statusOverride === "cancelled"
  ) {
    return statusOverride;
  }
  const ageMs = now.getTime() - createdAt.getTime();
  if (ageMs >= 90_000) return "delivered";
  if (ageMs >= 50_000) return "out_for_delivery";
  if (ageMs >= 20_000) return "packing";
  return "placed";
}

export function remainingEta(
  createdAt: Date,
  etaMinutes: number,
  now = new Date(),
): number {
  const elapsed = Math.floor((now.getTime() - createdAt.getTime()) / 60_000);
  return Math.max(1, etaMinutes - elapsed);
}

export function trackingFromOrder(
  orderId: string,
  city: string,
  pincode: string,
  createdAt: Date,
  now = new Date(),
  cancelledAt?: Date | null,
  statusOverride?: string | null,
  overrideCoords?: { lat: number | null; lng: number | null },
  overrideRider?: { name: string; phone: string; vehicle: string; rating: string } | null,
): OrderTracking {
  const ageMs = Math.max(0, now.getTime() - createdAt.getTime());
  const status = statusFromAge(createdAt, now, cancelledAt, statusOverride);
  const riderIdx =
    orderId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    RIDERS.length;
  const rider = overrideRider ?? RIDERS[riderIdx];

  const customerCoords = PINCODE_COORDS[pincode] ?? { lat: 12.9352, lng: 77.6245 };
  const storeCoords: LatLng = {
    lat: Number((customerCoords.lat - 0.0115).toFixed(6)),
    lng: Number((customerCoords.lng - 0.0105).toFixed(6)),
  };

  let progressPercent = 18;
  let headline = "Order received at OMINO store";
  let subtext = "Assigning a nearby EV delivery partner.";

  if (status === "cancelled") {
    progressPercent = 0;
    headline = "Order cancelled";
    subtext = "Any online payment has been refunded to your OMINO Wallet.";
  } else if (status === "delivered") {
    progressPercent = 100;
    headline = "Delivered at your doorstep";
    subtext = "Your OMINO crate has been handed over. Enjoy!";
  } else if (status === "out_for_delivery") {
    progressPercent = Math.min(
      96,
      Math.round(62 + ((ageMs - 50_000) / 40_000) * 34),
    );
    headline = `${rider.name} is on the way`;
    subtext = "Picked up your crate and heading to your location.";
  } else if (status === "packing") {
    progressPercent = Math.min(
      58,
      Math.round(32 + ((ageMs - 20_000) / 30_000) * 26),
    );
    headline = "Packing your OMINO crate";
    subtext = "Checking freshness & sealing cold-chain items.";
  } else {
    progressPercent = Math.min(28, Math.round(14 + (ageMs / 20_000) * 14));
  }

  const routeRatio =
    status === "delivered"
      ? 1
      : status === "out_for_delivery"
        ? (progressPercent - 55) / 45
        : 0.05;

  const riderCoords: LatLng =
    overrideCoords?.lat != null &&
    overrideCoords?.lng != null &&
    status !== "delivered" &&
    status !== "cancelled"
      ? { lat: overrideCoords.lat, lng: overrideCoords.lng }
      : {
          lat: lerp(storeCoords.lat, customerCoords.lat, Math.max(0, Math.min(1, routeRatio))),
          lng: lerp(storeCoords.lng, customerCoords.lng, Math.max(0, Math.min(1, routeRatio))),
        };

  return {
    progressPercent,
    headline,
    subtext,
    storeName: `OMINO Dark Store · ${city}`,
    storeCoords,
    customerCoords,
    riderCoords,
    rider,
  };
}
