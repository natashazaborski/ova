import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap py-16 md:py-24">
      <h1 className="title-display">We couldn’t find that page</h1>
      <p className="mt-4 max-w-xl text-lg">The link may be old or mistyped. You can still find every method from here.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/birth-controls" className="btn btn-primary">
          Browse all methods
        </Link>
        <Link href="/search" className="btn btn-quiet">
          Search Ova
        </Link>
      </div>
    </div>
  );
}
