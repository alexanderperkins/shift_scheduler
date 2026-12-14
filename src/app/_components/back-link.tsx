import Link from "next/link";

/** The "← Parent" link at the top left of a page, one level up the page hierarchy. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="self-start text-sm font-medium text-[#0f766e] hover:underline">
      {`← ${label}`}
    </Link>
  );
}
