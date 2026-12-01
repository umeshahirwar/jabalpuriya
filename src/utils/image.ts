const DEFAULT_FALLBACK_BASE = 'https://images.unsplash.com/photo-1545459720-aac8509eb02c';

export function getFallbackImageUrl(width = 640, base = DEFAULT_FALLBACK_BASE): string {
  return `${base}?auto=format&fit=crop&w=${width}&q=75&fm=webp`;
}

/**
 * Rewrites external news/article image URLs to lightweight, resized WebP images
 * via wsrv.nl (or native Unsplash query params) to dramatically cut payload size
 * and improve Core Web Vitals (LCP / page weight).
 */
export function getOptimizedImageUrl(
  rawUrl?: string,
  width = 640,
  height?: number
): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return getFallbackImageUrl(width);
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) return getFallbackImageUrl(width);
  if (trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.includes('wsrv.nl')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('images.unsplash.com')) {
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      parsed.searchParams.set('w', String(width));
      if (height) parsed.searchParams.set('h', String(height));
      parsed.searchParams.set('q', '75');
      parsed.searchParams.set('fm', 'webp');
      return parsed.toString();
    }

    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const params = new URLSearchParams({
        url: trimmed,
        w: String(width),
        output: 'webp',
        q: '75'
      });
      if (height) {
        params.set('h', String(height));
        params.set('fit', 'cover');
      }
      // &we = without enlargement (never upscale small thumbnails)
      return `https://wsrv.nl/?${params.toString()}&we`;
    }
  } catch {
    // Fall through to fallback
  }

  return getFallbackImageUrl(width);
}

/**
 * Two-stage resilient image error handler:
 * 1) If WebP proxy fails for a publisher origin, retry the raw source URL.
 * 2) If raw source URL also fails, fall back to lightweight thematic WebP.
 */
export function buildImgOnError(fallbackWidth = 640, fallbackBase = DEFAULT_FALLBACK_BASE): string {
  const fallback = getFallbackImageUrl(fallbackWidth, fallbackBase);
  return `if(!this.dataset.triedRaw&&this.dataset.rawSrc&&this.src!==this.dataset.rawSrc){this.dataset.triedRaw='1';this.src=this.dataset.rawSrc;}else{this.onerror=null;this.src='${fallback}';}`;
}
