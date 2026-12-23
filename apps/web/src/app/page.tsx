import { Suspense } from "react";
import { Storefront } from "@/components/Storefront";

export default function Home() {
  return (
    <Suspense fallback={<p role="status" className="p-8 text-center">Loading OMINO…</p>}>
      <Storefront />
    </Suspense>
  );
}
