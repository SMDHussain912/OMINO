import type { Address, LatLng } from "./types";

type Destination = Pick<Address, "line1" | "city" | "pincode"> &
  Partial<Pick<Address, "line2" | "landmark">>;

export function validPoint(point?: LatLng | null): point is LatLng {
  return !!point && Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

// Leave origin unset for riders so Maps can use their current location.
export function deliveryDirections(address: Destination, pin?: LatLng | null, origin?: LatLng) {
  const destination = validPoint(pin)
    ? `${pin.lat},${pin.lng}`
    : [address.line1, address.line2, address.landmark, address.city, address.pincode, "India"]
        .map(part => part?.trim()).filter(Boolean).join(", ");
  const start = validPoint(origin) ? `&origin=${origin.lat},${origin.lng}` : "";
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(destination)}${start}`;
}
