import type { LatLng, OrderStatus, OrderTracking } from "@omino/shared";

const RIDERS = [
  {
    name: "Ramesh Kumar",
    phone: "+91 98450 11223",
    vehicle: "EV Scooter · KA-01-OM-4021",
    rating: "4.9",
  },
  {
    name: "Karthik N.",
    phone: "+91 99001 44556",
    vehicle: "EV Scooter · KA-03-OM-1189",
    rating: "4.8",
  },
  {
    name: "Suresh Babu",
    phone: "+91 97400 77889",
    vehicle: "EV Scooter · KA-05-OM-7734",
    rating: "5.0",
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
  _createdAt: Date,
  _now = new Date(),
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

  // Orders must never advance or complete merely because time has elapsed.
  // Admin/rider operations are the source of truth for every lifecycle change.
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
    progressPercent = 72;
    headline = `${rider.name} is on the way`;
    subtext = "Your order has been marked as picked up by the delivery partner.";
  } else if (status === "packing") {
    progressPercent = 40;
    headline = "Packing your OMINO crate";
    subtext = "The store is preparing your order.";
  } else {
    progressPercent = 14;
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
    riderLocationLive: overrideCoords?.lat != null && overrideCoords?.lng != null && status === "out_for_delivery",
    rider,
  };
}
