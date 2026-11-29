import { deriveProcessedImageVariants } from "@/services/media/formats";

export interface ResponsiveMediaImageProps {
  src: string;
  alt: string;
  className?: string;
  variantRole?: "hero" | "card" | "thumbnail" | "avatar";
  sizes?: string;
  width?: number | null;
  height?: number | null;
  thumbnailUrl?: string | null;
  mobileUrl?: string | null;
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
  onClick?: () => void;
  onError?: () => void;
}

const DEFAULT_SIZES: Record<NonNullable<ResponsiveMediaImageProps["variantRole"]>, string> = {
  hero: "100vw",
  card: "(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 420px",
  thumbnail: "180px",
  avatar: "96px",
};

/**
 * Renders public and admin media safely using pre-generated `-sm.webp` / `-thumb.webp`
 * variants when available (`-opt.*` URLs or explicit metadata), while leaving legacy
 * Framer, `/api/websitepic/*`, and pre-existing Supabase URLs completely untouched.
 */
export function ResponsiveMediaImage({
  src,
  alt,
  className,
  variantRole = "card",
  sizes,
  width,
  height,
  thumbnailUrl,
  mobileUrl,
  loading = "lazy",
  decoding = "async",
  onClick,
  onError,
}: ResponsiveMediaImageProps) {
  const derived = deriveProcessedImageVariants(src);
  const resolvedThumb = thumbnailUrl || derived.thumbnailUrl;
  const resolvedMobile = mobileUrl || derived.mobileUrl;

  const isThumbRole = variantRole === "thumbnail" || variantRole === "avatar";
  const effectiveSrc =
    isThumbRole && resolvedThumb && resolvedThumb !== src ? resolvedThumb : src;

  const hasVariants =
    (resolvedThumb && resolvedThumb !== src) || (resolvedMobile && resolvedMobile !== src);

  const srcSet = hasVariants
    ? [
        resolvedThumb && resolvedThumb !== src ? `${resolvedThumb} 360w` : null,
        resolvedMobile && resolvedMobile !== src && resolvedMobile !== resolvedThumb
          ? `${resolvedMobile} 760w`
          : null,
        `${src} 1800w`,
      ]
        .filter(Boolean)
        .join(", ")
    : undefined;

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={effectiveSrc}
      srcSet={srcSet}
      sizes={srcSet ? sizes || DEFAULT_SIZES[variantRole] : undefined}
      alt={alt}
      width={width ?? undefined}
      height={height ?? undefined}
      loading={loading}
      decoding={decoding}
      className={className}
      onClick={onClick}
      onError={onError}
    />
  );
}
