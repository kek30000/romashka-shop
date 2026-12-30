import React from 'react';

interface OptimizedImageProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  className?: string;
  priority?: boolean;
}

const LOCAL_BOUQUET_RE = /^\/images\/(bouquet-[a-z0-9-]+)\.jpg$/i;

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  height,
  sizes = '(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 395px',
  className = '',
  priority = false,
}) => {
  const match = LOCAL_BOUQUET_RE.exec(src);
  const fetchPriorityAttr = priority ? ({ fetchPriority: 'high' } as Record<string, string>) : {};

  if (match) {
    const stem = match[1];
    return (
      <picture>
        <source
          type="image/webp"
          srcSet={`/images/${stem}-420.webp 420w, /images/${stem}.webp 640w`}
          sizes={sizes}
        />
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          className={className}
          {...fetchPriorityAttr}
        />
      </picture>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={className}
      {...fetchPriorityAttr}
    />
  );
};
