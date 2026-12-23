import Link from "next/link";

export default function Unavailable() {
  return (
    <main className="mx-auto max-w-lg space-y-5 p-10">
      <h1 className="text-3xl font-bold">Android download unavailable</h1>
      <p>We couldn’t find a current build. Try again later or continue shopping on the web.</p>
      <Link className="font-bold text-violet-700" href="/apps">Back to OMINO apps</Link>
    </main>
  );
}
