"use client";

import { useEffect, useRef, useState } from "react";

type Point = { lat: number; lng: number };

declare global {
  interface Window { google?: any; }
}

let mapsLoader: Promise<any> | null = null;

async function loadGoogleMaps() {
  if (window.google?.maps) return window.google.maps;
  if (!mapsLoader) {
    mapsLoader = (async () => {
      const response = await fetch("/api/maps/config", { cache: "no-store" });
      if (!response.ok) throw new Error("Google Maps key is not configured.");
      const config = await response.json();
      if (!config.apiKey) throw new Error("GOOGLE_MAPS_API_KEY is missing in Vercel.");
      await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>('script[data-omino-google-maps]');
        if (existing) {
          existing.addEventListener("load", () => resolve(), { once: true });
          existing.addEventListener("error", () => reject(new Error("Google Maps failed to load.")), { once: true });
          return;
        }
        const script = document.createElement("script");
        script.dataset.ominoGoogleMaps = "true";
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(config.apiKey)}&v=weekly`;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Google Maps failed to load."));
        document.head.appendChild(script);
      });
      return window.google!.maps;
    })();
  }
  return mapsLoader;
}

export function GoogleDeliveryMap({ origin, destination, live }: {
  origin: Point | null | undefined;
  destination: Point | null | undefined;
  live: boolean;
}) {
  const mapElement = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapElement.current || !origin || !destination) return;
    let cancelled = false;
    let map: any;
    let riderMarker: any;
    let destinationMarker: any;
    let directionsRenderer: any;

    void loadGoogleMaps().then((maps) => {
      if (cancelled || !mapElement.current) return;
      map = new maps.Map(mapElement.current, {
        center: { lat: (origin.lat + destination.lat) / 2, lng: (origin.lng + destination.lng) / 2 },
        zoom: 15,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        clickableIcons: false,
        gestureHandling: "cooperative",
        styles: [
          { featureType: "poi", elementType: "all", stylers: [{ visibility: "off" }] },
          { featureType: "transit", elementType: "all", stylers: [{ visibility: "off" }] },
          { featureType: "administrative", elementType: "labels", stylers: [{ visibility: "off" }] },
          { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
          { featureType: "landscape", elementType: "labels", stylers: [{ visibility: "off" }] },
        ],
      });
      riderMarker = new maps.Marker({
        map, position: origin, title: live ? "Delivery rider" : "Store",
        label: { text: live ? "🛵" : "S", fontSize: "18px" },
        zIndex: 2,
      });
      destinationMarker = new maps.Marker({
        map, position: destination, title: "Delivery destination",
        label: { text: "📍", fontSize: "18px" }, zIndex: 3,
      });
      directionsRenderer = new maps.DirectionsRenderer({
        map, suppressMarkers: true, preserveViewport: false,
        polylineOptions: { strokeColor: "#16A34A", strokeOpacity: 0.9, strokeWeight: 5 },
      });
      new maps.DirectionsService().route({
        origin, destination, travelMode: maps.TravelMode.DRIVING,
      }, (result: any, status: string) => {
        if (cancelled) return;
        if (status === "OK" && result) directionsRenderer.setDirections(result);
        else {
          const bounds = new maps.LatLngBounds();
          bounds.extend(origin); bounds.extend(destination); map.fitBounds(bounds);
        }
      });
      setError(null);
    }).catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load map.");
    });

    return () => {
      cancelled = true;
      if (riderMarker) riderMarker.setMap(null);
      if (destinationMarker) destinationMarker.setMap(null);
      if (directionsRenderer) directionsRenderer.setMap(null);
    };
  }, [origin?.lat, origin?.lng, destination?.lat, destination?.lng, live]);

  if (!origin || !destination) {
    return <div className="flex h-60 items-center justify-center bg-[#EEF2F3] px-5 text-center text-xs text-[#64706B]">Accurate delivery coordinates are not available yet.</div>;
  }

  return (
    <div className="relative">
      <div ref={mapElement} className="h-60 w-full bg-[#EEF2F3]" aria-label="Delivery route map" />
      {error && <div className="absolute inset-0 flex items-center justify-center bg-white/90 px-4 text-center text-xs font-semibold text-red-700">{error}</div>}
    </div>
  );
}
