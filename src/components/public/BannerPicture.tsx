import type { ReactNode } from "react";
import Link from "next/link";
import type { ResolvedPublicBanner } from "@/services/banners/types";

interface BannerPictureProps {
  banner: ResolvedPublicBanner;
  className?: string;
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
}

/**
 * Renders a resolved public banner image or animated GIF cleanly without stripping
 * animation frames, supporting optional separate mobile imagery via native <picture>.
 */
export function BannerPicture({
  banner,
  className = "w-full h-full object-cover",
  loading = "eager",
  decoding = "async",
}: BannerPictureProps) {
  const desktopSrc = banner.desktopUrl;
  const mobileSrc = banner.mobileUrl;

  if (mobileSrc && mobileSrc !== desktopSrc) {
    return (
      <picture className="block w-full h-full">
        <source media="(max-width: 767px)" srcSet={mobileSrc} />
        <img
          src={desktopSrc}
          alt={banner.altText}
          className={className}
          loading={loading}
          decoding={decoding}
        />
      </picture>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={desktopSrc}
      alt={banner.altText}
      className={className}
      loading={loading}
      decoding={decoding}
    />
  );
}

export function BannerActionLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const isExternal = href.startsWith("http://") || href.startsWith("https://");
  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
