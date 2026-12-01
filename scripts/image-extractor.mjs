/**
 * Shared RSS & Publisher Source Image Extractor
 *
 * 1. Extracts images directly from RSS XML (<media:content>, <enclosure>, <media:thumbnail>, <img>)
 *    with HTML-entity unescaping so encoded <img> tags inside <description> are never missed.
 * 2. Resolves Google News wrapper URLs (news.google.com/rss/articles/...) to real publisher URLs.
 * 3. Fetches og:image / twitter:image metadata from publisher pages when RSS lacks an image.
 */

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function decodeHtmlEntities(text) {
  if (!text) return '';
  return String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)));
}

export function isValidNewsImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;

  const lower = trimmed.toLowerCase();
  const invalidPatterns = [
    'unsplash.com',
    'news.google.com',
    'lh3.googleusercontent.com/j6_cofbogxhri9im',
    'gstatic.com',
    'google.com/images/branding',
    '1x1',
    'pixel.',
    '/pixel',
    'spacer.',
    'favicon',
    'apple-touch-icon',
    'default-logo',
    'site-logo',
    'placeholder',
    '.svg',
    '.mp3',
    '.mp4',
    'data:image'
  ];

  return !invalidPatterns.some((pat) => lower.includes(pat));
}

function resolveAbsoluteUrl(candidate, baseUrl) {
  if (!candidate) return null;
  let clean = decodeHtmlEntities(candidate).trim();
  if (!clean) return null;
  if (clean.startsWith('//')) clean = `https:${clean}`;
  try {
    const resolved = baseUrl ? new URL(clean, baseUrl).href : new URL(clean).href;
    return isValidNewsImageUrl(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

/**
 * Extract an image URL directly from an RSS <item> XML block.
 * Returns null if no genuine source image is present.
 */
export function extractRssImage(itemXml) {
  if (!itemXml) return null;

  // Decode entities twice to catch &lt;img src=&quot;...&quot;&gt; inside <description>
  const decodedXml = decodeHtmlEntities(decodeHtmlEntities(itemXml));

  const patterns = [
    /<media:content[^>]+url=["']([^"']+)["']/gi,
    /<media:thumbnail[^>]+url=["']([^"']+)["']/gi,
    /<enclosure[^>]+url=["']([^"']+)["']/gi,
    /<itunes:image[^>]+href=["']([^"']+)["']/gi,
    /<img[^>]+(?:src|data-src)=["']([^"']+)["']/gi
  ];

  for (const regex of patterns) {
    let match;
    while ((match = regex.exec(decodedXml)) !== null) {
      const candidate = resolveAbsoluteUrl(match[1]);
      if (candidate) return candidate;
    }
  }

  return null;
}

/**
 * Resolve a Google News RSS article link to its canonical publisher URL.
 */
export async function resolveGoogleNewsUrl(gnewsUrl) {
  if (!gnewsUrl || !gnewsUrl.includes('news.google.com/')) return null;

  try {
    const articleId = gnewsUrl.match(/\/articles\/([^?]+)/)?.[1];
    if (!articleId) return null;

    const pageRes = await fetch(gnewsUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(5000)
    });
    if (!pageRes.ok) return null;

    const html = await pageRes.text();
    const sig = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sig || !ts) return null;

    const rpcPayload = [
      [
        'Fbv4je',
        JSON.stringify([
          'garturlreq',
          [
            ['X', 'X', ['X', 'X'], null, null, 1, 1, 'IN:en', null, 1, null, null, null, null, null, 0, 1],
            'X',
            'X',
            1,
            [1, 1, 1],
            1,
            1,
            null,
            0,
            0,
            null,
            0
          ],
          articleId,
          Number(ts),
          sig
        ]),
        null,
        'generic'
      ]
    ];

    const rpcRes = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': USER_AGENT
      },
      body: 'f.req=' + encodeURIComponent(JSON.stringify([rpcPayload])),
      signal: AbortSignal.timeout(5000)
    });
    if (!rpcRes.ok) return null;

    const rpcText = await rpcRes.text();
    const urlMatch = rpcText.match(/garturlres\\",\\"(https?:[^\\"]+)/);
    if (!urlMatch?.[1]) return null;

    return urlMatch[1].replace(/\\u003d/g, '=').replace(/\\u0026/g, '&');
  } catch {
    return null;
  }
}

/**
 * Extract og:image / twitter:image from a publisher article page.
 */
export async function fetchOgImage(pageUrl) {
  if (!pageUrl || pageUrl.includes('news.google.com/')) return null;

  try {
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(5500)
    });
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) return null;

    // Read up to ~120KB (head + early body) to avoid downloading huge pages
    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder();
      while (html.length < 120000) {
        const { done, value } = await reader.read();
        if (done) break;
        html += decoder.decode(value, { stream: true });
        if (html.includes('</head>')) break;
      }
      reader.cancel().catch(() => {});
    } else {
      html = (await res.text()).slice(0, 120000);
    }

    const metaPatterns = [
      /<meta[^>]+(?:property|name)=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image:secure_url["']/i,
      /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i,
      /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']twitter:image(?::src)?["']/i,
      /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i
    ];

    for (const pattern of metaPatterns) {
      const m = html.match(pattern);
      if (m?.[1]) {
        const resolved = resolveAbsoluteUrl(m[1], res.url || pageUrl);
        if (resolved) return resolved;
      }
    }

    // Check JSON-LD image in <head>
    const ldMatch = html.match(/"image"\s*:\s*(?:\[\s*)?"(https?:\/\/[^"]+)"/i);
    if (ldMatch?.[1]) {
      const resolved = resolveAbsoluteUrl(ldMatch[1], res.url || pageUrl);
      if (resolved) return resolved;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Enrich a list of articles that currently lack a real source image
 * (or still point to Google News wrapper links).
 */
export async function enrichArticlesWithSourceImages(
  articles,
  { concurrency = 6, maxItems = 40, label = 'Images' } = {}
) {
  const seen = new Set();
  const candidates = [];
  for (const art of articles) {
    if (!art || seen.has(art)) continue;
    seen.add(art);
    const needsImage = !isValidNewsImageUrl(art.imageUrl);
    const needsUrlDecode = art.sourceUrl && art.sourceUrl.includes('news.google.com/');
    if (needsImage || needsUrlDecode) {
      candidates.push(art);
      if (candidates.length >= maxItems) break;
    }
  }

  if (candidates.length === 0) return { resolvedUrls: 0, extractedImages: 0 };

  let cursor = 0;
  let resolvedUrls = 0;
  let extractedImages = 0;

  async function worker() {
    while (cursor < candidates.length) {
      const art = candidates[cursor++];
      try {
        let targetUrl = art.sourceUrl;
        if (targetUrl && targetUrl.includes('news.google.com/')) {
          const decoded = await resolveGoogleNewsUrl(targetUrl);
          if (decoded) {
            art.sourceUrl = decoded;
            targetUrl = decoded;
            resolvedUrls++;
          }
        }

        if (!isValidNewsImageUrl(art.imageUrl) && targetUrl && !targetUrl.includes('news.google.com/')) {
          const ogImg = await fetchOgImage(targetUrl);
          if (ogImg) {
            art.imageUrl = ogImg;
            extractedImages++;
          }
        }
      } catch {
        // Keep existing fallback cleanly
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, candidates.length) }, worker));
  console.log(`🖼️ [${label}] Enriched ${candidates.length} stories -> ${resolvedUrls} source URLs decoded, ${extractedImages} real images extracted`);
  return { resolvedUrls, extractedImages };
}
