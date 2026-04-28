import { useState } from 'react';
import { imageThumb } from '@/lib/uxUtils';

/**
 * Shared shop image component with progressive blur-up loading.
 *
 * Behavior:
 *  - Renders nothing if there's no URL or the full image errors out.
 *    (Caller can show a fallback when this returns null via `onError`.)
 *  - Shows a tiny blurred thumbnail (~1 KB) while the full image streams in.
 *  - Replaces three duplicated <img> blocks across Home / Shops / ShopDetail.
 */
export function ShopImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  thumbWidth = 32,
  onError,
  loading = 'lazy',
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
  thumbWidth?: number;
  onError?: () => void;
  loading?: 'eager' | 'lazy';
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  if (!src || errored) return null;

  const thumb = imageThumb(src, thumbWidth);

  return (
    <>
      {/* Low-quality blurred placeholder — fades out once the real image loads */}
      {thumb && thumb !== src && !loaded && (
        <img
          src={thumb}
          alt=""
          aria-hidden="true"
          className={`${className} absolute inset-0 scale-110 blur-md transition-opacity duration-300`}
          style={{ opacity: loaded ? 0 : 1 }}
        />
      )}
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        className={`${className} transition-opacity duration-300`}
        style={{ opacity: loaded ? 1 : 0 }}
        onLoad={() => setLoaded(true)}
        onError={() => {
          setErrored(true);
          onError?.();
        }}
      />
    </>
  );
}
