import Image from "next/image";

/** Horizontal brand lockup (matches the main site's navbar logo). */
export default function Logo({ className = "h-14", priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/logo-horizontal.png"
      alt="Prime Square Chess Academy"
      width={1618}
      height={409}
      priority={priority}
      sizes="(max-width: 768px) 200px, 280px"
      className={`w-auto ${className}`}
    />
  );
}
