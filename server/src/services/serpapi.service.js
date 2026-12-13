import { config } from '../config/env.js';

const SERPAPI_SEARCH_URL = 'https://serpapi.com/search.json';
const SERPAPI_IMAGE_URL = 'https://serpapi.com/image';
const DEFAULT_TIMEOUT_MS = 12000;

function isSafeHttpUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

export function isInrCurrency(currency, formattedPrice) {
  const token = `${currency || ''} ${formattedPrice || ''}`.trim();
  return /₹|\bINR\b|\bRs\.?/i.test(token);
}

function normalizeVisualMatch(item) {
  if (!item || !isSafeHttpUrl(item.link)) return null;
  const title = String(item.title || '').trim();
  const store = String(item.source || '').trim();
  if (!title || !store) return null;

  const rawPrice = item.price || {};
  const numericPrice = Number(rawPrice.extracted_value);
  const priceValue = Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : null;
  const currency = typeof rawPrice.currency === 'string' ? rawPrice.currency.trim() : '';
  const formattedPrice = typeof rawPrice.value === 'string' ? rawPrice.value.trim() : '';

  return {
    position: Number(item.position) || 0,
    title: title.slice(0, 180),
    store: store.slice(0, 80),
    url: item.link.trim(),
    thumbnail: isSafeHttpUrl(item.thumbnail) ? item.thumbnail.trim() : null,
    sourceIcon: isSafeHttpUrl(item.source_icon) ? item.source_icon.trim() : null,
    inStock: typeof item.in_stock === 'boolean' ? item.in_stock : null,
    price: priceValue,
    currency,
    formattedPrice,
    isInr: priceValue !== null && isInrCurrency(currency, formattedPrice),
  };
}

async function uploadImageToSerpApi({ imageBuffer, mimeType, filename, apiKey, signal, fetchImpl }) {
  const form = new FormData();
  form.append('api_key', apiKey);
  form.append(
    'file',
    new Blob([imageBuffer], { type: mimeType || 'image/jpeg' }),
    filename || 'scan.jpg',
  );

  const response = await fetchImpl(SERPAPI_IMAGE_URL, {
    method: 'POST',
    body: form,
    signal,
  });

  if (!response.ok) {
    throw new Error(`SerpApi image upload failed (${response.status})`);
  }
  const payload = await response.json();
  if (!payload?.image_id) {
    throw new Error('SerpApi image upload did not return image_id');
  }
  return payload.image_id;
}

class SerpApiGoogleLensService {
  async search({
    imageUrl,
    imageBuffer,
    mimeType,
    filename,
    query,
    country = 'in',
    hl = 'en',
    type = 'all',
    apiKey = config.SERPAPI_API_KEY,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    fetchImpl = fetch,
  } = {}) {
    if (!apiKey) return { enabled: false, visualMatches: [], knowledgeGraph: [] };

    const hasPublicUrl = typeof imageUrl === 'string' && /^https:\/\//i.test(imageUrl.trim());
    if (!hasPublicUrl && !imageBuffer) {
      return { enabled: true, visualMatches: [], knowledgeGraph: [] };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const params = new URLSearchParams({
        engine: 'google_lens',
        type,
        country,
        hl,
        api_key: apiKey,
      });

      if (hasPublicUrl) {
        params.set('url', imageUrl.trim());
      } else {
        const imageId = await uploadImageToSerpApi({
          imageBuffer,
          mimeType,
          filename,
          apiKey,
          signal: controller.signal,
          fetchImpl,
        });
        params.set('image_id', imageId);
      }

      if (typeof query === 'string' && query.trim().length >= 2) {
        params.set('q', query.trim().slice(0, 120));
      }

      const response = await fetchImpl(`${SERPAPI_SEARCH_URL}?${params.toString()}`, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`SerpApi Google Lens request failed (${response.status})`);
      }

      const data = await response.json();
      if (data?.error) {
        throw new Error(String(data.error));
      }

      const rawMatches = [
        ...(Array.isArray(data?.exact_matches) ? data.exact_matches : []),
        ...(Array.isArray(data?.visual_matches) ? data.visual_matches : []),
      ];

      const seenUrls = new Set();
      const visualMatches = [];
      for (const item of rawMatches) {
        const normalized = normalizeVisualMatch(item);
        if (!normalized || seenUrls.has(normalized.url)) continue;
        seenUrls.add(normalized.url);
        visualMatches.push(normalized);
        if (visualMatches.length >= 10) break;
      }

      const knowledgeGraph = Array.isArray(data?.knowledge_graph)
        ? data.knowledge_graph
            .filter((k) => k?.title)
            .slice(0, 3)
            .map((k) => ({
              title: String(k.title).slice(0, 120),
              subtitle: k.subtitle ? String(k.subtitle).slice(0, 120) : '',
              link: isSafeHttpUrl(k.link) ? k.link.trim() : null,
            }))
        : [];

      return {
        enabled: true,
        visualMatches,
        knowledgeGraph,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

let activeSerpApiService = new SerpApiGoogleLensService();

export function getSerpApiService() {
  return activeSerpApiService;
}

export function setSerpApiService(customService) {
  activeSerpApiService = customService || new SerpApiGoogleLensService();
}

export { SerpApiGoogleLensService };
