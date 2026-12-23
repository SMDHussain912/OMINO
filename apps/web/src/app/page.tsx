import AppsPage from "./apps/page";
import { OminoLoader } from "@/components/OminoLoader";
import { Suspense } from "react";
import { Storefront } from "@/components/Storefront";

export default function Home() {
  if (process.env.OMINO_CUSTOMER_WEB_URL) return <AppsPage />;
  return (
    <Suspense fallback={<OminoLoader />}>
      <Storefront />
    </Suspense>
  );
}
