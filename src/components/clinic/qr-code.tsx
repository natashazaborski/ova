import { encode } from "uqr";

/** Drawn here, on this device. No service is asked to make it. */
export function QrCode({ url, className = "" }: { url: string; className?: string }) {
  const { data, size } = encode(url, { ecc: "M", border: 4 });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`QR code for ${url}`} shapeRendering="crispEdges" className={className} data-qr>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
