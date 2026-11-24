import type { ReactNode } from "react";
import Link from "next/link";
import { deriveProcessedImageVariants } from "@/services/media/formats";
import type { ResolvedPublicBanner } from "@/services/banners/types";

interface BannerPictureProps {
  banner: ResolvedPublicBanner;
  className?: string;
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
}

/**
 * Renders a resolved public banner image or animated GIF cleanly without stripping
 * animation frames, supporting explicit mobile overrides and responsive pre-optimised variants.
 */
export function BannerPicture({
  banner,
  className = "w-full h-full object-cover",
  loading = "eager",
  decoding = "async",
}: BannerPictureProps) {
  const desktopSrc = banner.desktopUrl;
  const mobileSrc = banner.mobileUrl;
  const desktopVariants = deriveProcessedImageVariants(desktopSrc);
  const mobileVariants = mobileSrc ? deriveProcessedImageVariants(mobileSrc) : null;

  if (mobileSrc && mobileSrc !== desktopSrc) {
    return (
      <picture className="block w-full h-full">
        <source
          media="(max-width: 767px)"
          srcSet={mobileVariants?.srcSet || mobileSrc}
          sizes="100vw"
        />
        <img
          src={desktopSrc}
          srcSet={desktopVariants.srcSet}
          sizes={desktopVariants.srcSet ? "100vw" : undefined}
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
      srcSet={desktopVariants.srcSet}
      sizes={desktopVariants.srcSet ? "100vw" : undefined}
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
