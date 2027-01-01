import Image from "next/image";
import Link from "next/link";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
};

export default function BrandLogo({
  className = "",
  priority = false,
}: BrandLogoProps) {
  return (
    <Link
      href="/"
      className={`brand-logo ${className}`.trim()}
      aria-label="CongoLingua Community - Accueil"
    >
      <Image
        src="/logo-congolingua.png"
        alt="Logo CongoLingua Community"
        width={280}
        height={128}
        priority={priority}
        className="brand-logo-image"
      />
    </Link>
  );
}
