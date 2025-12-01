import { useState, useEffect, ImgHTMLAttributes } from "react";
import { imageCache } from "../../lib/imageCache";
import { cn } from "../../lib/utils";

interface CachedImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src?: string | null;
  alt: string;
  /**
   * Whether to preload the image immediately
   * @default true
   */
  preload?: boolean;
  /**
   * Fallback content to show while loading or on error
   */
  fallback?: React.ReactNode;
}

export function CachedImage({
  src,
  alt,
  preload = true,
  fallback,
  className,
  onLoad,
  onError,
  ...props
}: CachedImageProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | undefined>(src || undefined);
  const [isCached, setIsCached] = useState(false);

  useEffect(() => {
    if (!src) {
      setIsLoading(false);
      setHasError(true);
      setImageSrc(undefined);
      setIsCached(false);
      return;
    }

    // Check if already cached
    const cached = imageCache.isCached(src);
    setIsCached(cached);

    // Always set src immediately so browser can start loading
    setImageSrc(src);

    if (cached) {
      // If cached, be optimistic - show immediately but still listen for load event
      setIsLoading(false);
      setHasError(false);
      // Refresh cache entry by preloading again (ensures it's still valid)
      imageCache.preload(src).catch(() => {
        // Silently handle - image should still work from browser cache
      });
      return;
    }

    // Check if there was a previous error
    if (imageCache.hasError(src)) {
      setIsLoading(false);
      setHasError(true);
      setIsCached(false);
      return;
    }

    // Preload if requested
    if (preload) {
      setIsLoading(true);
      imageCache
        .preload(src)
        .then(() => {
          setIsLoading(false);
          setHasError(false);
          setIsCached(true);
        })
        .catch(() => {
          setIsLoading(false);
          setHasError(true);
          setIsCached(false);
        });
    } else {
      // If not preloading, assume it will load normally
      setIsLoading(false);
    }
  }, [src, preload]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    setIsLoading(false);
    setHasError(false);
    setIsCached(true);
    // Update cache on successful load
    if (src) {
      imageCache.preload(src).catch(() => {
        // Silently handle
      });
    }
    onLoad?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setIsLoading(false);
    setHasError(true);
    setIsCached(false);
    onError?.(e);
  };

  if (!src) {
    return fallback ? <>{fallback}</> : null;
  }

  if (hasError && fallback) {
    return <>{fallback}</>;
  }

  // Use eager loading for cached images, lazy for others
  const loadingAttr = isCached ? "eager" : "lazy";

  // If cached, show immediately (no opacity-0), otherwise wait for load
  const shouldShow = !isLoading || isCached;

  return (
    <img
      src={imageSrc}
      alt={alt}
      className={cn(
        !shouldShow && "opacity-0",
        shouldShow && !hasError && "opacity-100 transition-opacity duration-200",
        className
      )}
      onLoad={handleLoad}
      onError={handleError}
      loading={loadingAttr}
      decoding="async"
      {...props}
    />
  );
}

