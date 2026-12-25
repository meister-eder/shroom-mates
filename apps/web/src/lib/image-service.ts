import type { LocalImageService } from "astro";
import sharpService from "astro/assets/services/sharp";

/** Largest edge any page asks for (largest breakpoint in astro.config.mjs). */
const MAX_EDGE = 1600;
const FORMATS = ["webp", "png", "jpg", "jpeg"];

type Transform = {
  src: string;
  width?: number;
  height?: number;
  format?: string;
};

/** Shrinks oversized requests, keeping the aspect ratio. */
function limit(transform: Transform): Transform {
  const { width, height } = transform;
  if (!width && !height) return { ...transform, width: MAX_EDGE };
  const scale = Math.min(1, MAX_EDGE / Math.max(width ?? 0, height ?? 0));
  return {
    ...transform,
    ...(width && { width: Math.round(width * scale) }),
    ...(height && { height: Math.round(height * scale) }),
  };
}

/**
 * Astro's sharp service with limits for the public /_image endpoint: at most
 * MAX_EDGE pixels, no slow AVIF encodes, and no `f=svg`, which would return
 * the source unchecked (400 instead). Build-time images don't go through
 * parseURL.
 */
const service: LocalImageService = {
  ...sharpService,
  parseURL(url, config) {
    const transform = sharpService.parseURL(url, config) as
      | Transform
      | undefined;
    return transform && FORMATS.includes(transform.format ?? "")
      ? limit(transform)
      : undefined;
  },
};

export default service;
