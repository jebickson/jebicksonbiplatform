import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return <Link className="brand" href={href} aria-label="Jebickson BI home">
    <Image src="/brand.svg" alt="" width={34} height={34} priority />
    {!compact && <span>Jebickson <strong>BI</strong></span>}
  </Link>;
}
