import { Listing, TransactionRef, WidgetRequiredField } from '../types/alirada';
import { getEmbeddableVideoUrl, normalizeMediaImageUrl, sanitizeExternalLink } from './mediaUtils';

export interface WidgetPreviewSnapshot {
  ref_code: string;
  widget_name?: string;
  description?: string;
  points_amount: number;
  payment_model: string;
  issuer_uid: string;
  trigger_type: string;
  linked_listing_code?: string;
  listing_type?: string;
  category?: string;
  image_url?: string;
  video_url?: string;
  location?: string;
  google_map_link?: string;
  project_name?: string;
}

function toBase64Url(str: string): string {
  try {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

function fromBase64Url(token: string): string {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

export function encodeWidgetPreview(
  ref: TransactionRef,
  linkedListing?: Listing,
  projectName?: string
): string {
  const rawVideo = linkedListing?.video_url
    ? getEmbeddableVideoUrl(linkedListing.video_url)
    : null;
  const rawMapLink = linkedListing?.google_map_link
    ? sanitizeExternalLink(linkedListing.google_map_link)
    : undefined;
  const payload: WidgetPreviewSnapshot = {
    ref_code: ref.ref_code,
    widget_name: linkedListing?.title || ref.widget_name || undefined,
    description: (linkedListing?.description || ref.description || '').slice(0, 260) || undefined,
    points_amount: linkedListing ? linkedListing.price_points : ref.points_amount,
    payment_model: linkedListing?.payment_model || ref.payment_model,
    issuer_uid: linkedListing?.owner_uid || ref.issuer_uid,
    trigger_type: ref.trigger_type,
    linked_listing_code: linkedListing?.listing_code || ref.linked_listing_code || undefined,
    listing_type: linkedListing?.listing_type || undefined,
    category: linkedListing?.category || undefined,
    image_url: linkedListing?.image_urls?.[0]
      ? normalizeMediaImageUrl(linkedListing.image_urls[0]).slice(0, 320) || undefined
      : undefined,
    video_url: rawVideo ? rawVideo.slice(0, 240) : undefined,
    location: linkedListing?.location || undefined,
    google_map_link: rawMapLink ? rawMapLink.slice(0, 240) : undefined,
    project_name: projectName || undefined,
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeWidgetPreviewFromSearch(search: string): WidgetPreviewSnapshot | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('wp');
    if (!raw) return null;
    const json = fromBase64Url(raw.trim());
    if (!json) return null;
    const parsed = JSON.parse(json) as Partial<WidgetPreviewSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !parsed.ref_code) return null;
    const safeVideo = parsed.video_url ? getEmbeddableVideoUrl(String(parsed.video_url)) : null;
    return {
      ref_code: String(parsed.ref_code).trim().toUpperCase(),
      widget_name: parsed.widget_name ? String(parsed.widget_name) : undefined,
      description: parsed.description ? String(parsed.description) : undefined,
      points_amount: Number(parsed.points_amount) || 0,
      payment_model: parsed.payment_model ? String(parsed.payment_model) : 'One-Time',
      issuer_uid: parsed.issuer_uid ? String(parsed.issuer_uid) : '',
      trigger_type: parsed.trigger_type ? String(parsed.trigger_type) : 'None',
      linked_listing_code: parsed.linked_listing_code ? String(parsed.linked_listing_code) : undefined,
      listing_type: parsed.listing_type ? String(parsed.listing_type) : undefined,
      category: parsed.category ? String(parsed.category) : undefined,
      image_url: parsed.image_url ? normalizeMediaImageUrl(String(parsed.image_url)) || undefined : undefined,
      video_url: safeVideo || undefined,
      location: parsed.location ? String(parsed.location) : undefined,
      google_map_link: parsed.google_map_link ? sanitizeExternalLink(String(parsed.google_map_link)) : undefined,
      project_name: parsed.project_name ? String(parsed.project_name) : undefined,
    };
  } catch {
    return null;
  }
}

export interface GeneralWidgetPreviewSnapshot {
  widget_code: string;
  owner_uid: string;
  title: string;
  description?: string;
  enabled_services: string[];
  allowed_platform_urls: string[];
  service_platform_map?: Record<string, string[]>;
  target_lock_mode: 'flexible' | 'locked_to_owner';
  trigger_type?: string;
  trigger_payload?: string;
  required_client_fields?: WidgetRequiredField[];
}

export function encodeGeneralWidgetPreview(cfg: {
  widget_code: string;
  owner_uid: string;
  title: string;
  description?: string;
  enabled_services: string[];
  allowed_platform_urls: string[];
  service_platform_map?: Record<string, string[]>;
  target_lock_mode: 'flexible' | 'locked_to_owner';
  trigger_type?: string;
  trigger_payload?: string;
  required_client_fields?: WidgetRequiredField[];
}): string {
  const payload: GeneralWidgetPreviewSnapshot = {
    widget_code: cfg.widget_code.trim().toUpperCase(),
    owner_uid: cfg.owner_uid.trim().toUpperCase(),
    title: cfg.title.slice(0, 140),
    description: cfg.description ? cfg.description.slice(0, 260) : undefined,
    enabled_services: cfg.enabled_services.slice(0, 8),
    allowed_platform_urls: cfg.allowed_platform_urls.slice(0, 20),
    service_platform_map: cfg.service_platform_map,
    target_lock_mode: cfg.target_lock_mode,
    trigger_type: cfg.trigger_type || 'None',
    trigger_payload: cfg.trigger_payload ? cfg.trigger_payload.slice(0, 320) : undefined,
    required_client_fields: cfg.required_client_fields?.slice(0, 15),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeGeneralWidgetPreviewFromSearch(
  search: string
): GeneralWidgetPreviewSnapshot | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('gwp');
    if (!raw) return null;
    const json = fromBase64Url(raw.trim());
    if (!json) return null;
    const parsed = JSON.parse(json) as Partial<GeneralWidgetPreviewSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !parsed.widget_code) return null;
    return {
      widget_code: String(parsed.widget_code).trim().toUpperCase(),
      owner_uid: String(parsed.owner_uid || '').trim().toUpperCase(),
      title: String(parsed.title || 'Alirada Quick Payment'),
      description: parsed.description ? String(parsed.description) : undefined,
      enabled_services: Array.isArray(parsed.enabled_services)
        ? parsed.enabled_services.map(String)
        : [],
      allowed_platform_urls: Array.isArray(parsed.allowed_platform_urls)
        ? parsed.allowed_platform_urls.map((u) => normalizePlatformUrlInput(String(u))).filter(Boolean)
        : [],
      service_platform_map:
        parsed.service_platform_map && typeof parsed.service_platform_map === 'object'
          ? (parsed.service_platform_map as Record<string, string[]>)
          : undefined,
      target_lock_mode:
        parsed.target_lock_mode === 'locked_to_owner' ? 'locked_to_owner' : 'flexible',
      trigger_type: parsed.trigger_type ? String(parsed.trigger_type) : 'None',
      trigger_payload: parsed.trigger_payload ? String(parsed.trigger_payload) : undefined,
      required_client_fields: Array.isArray(parsed.required_client_fields)
        ? parsed.required_client_fields
            .filter((f): f is WidgetRequiredField => Boolean(f && typeof f === 'object' && f.key && f.label))
            .slice(0, 15)
        : undefined,
    };
  } catch {
    return null;
  }
}

export function normalizePlatformUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    const path = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/+$/, '') : '';
    return `${u.origin.toLowerCase()}${path}`;
  } catch {
    return '';
  }
}

export function extractHostOriginFromBrowser(): {
  isFramed: boolean;
  isSameOrigin: boolean;
  detectedUrl: string;
  detectedOrigin: string;
} {
  if (typeof window === 'undefined') {
    return { isFramed: false, isSameOrigin: true, detectedUrl: '', detectedOrigin: '' };
  }
  const appOrigin = window.location.origin.toLowerCase();
  const isFramed = window.self !== window.top;
  if (!isFramed) {
    return {
      isFramed: false,
      isSameOrigin: true,
      detectedUrl: window.location.href,
      detectedOrigin: appOrigin,
    };
  }

  let detectedUrl = '';
  let detectedOrigin = '';

  const loc = window.location as Location & { ancestorOrigins?: DOMStringList };
  if (loc.ancestorOrigins && loc.ancestorOrigins.length > 0) {
    detectedOrigin = String(loc.ancestorOrigins[0] || '').toLowerCase();
    detectedUrl = detectedOrigin;
  }
  if (document.referrer) {
    try {
      const refUrl = new URL(document.referrer);
      if (refUrl.protocol === 'https:' || refUrl.protocol === 'http:') {
        detectedUrl = refUrl.href;
        if (!detectedOrigin) detectedOrigin = refUrl.origin.toLowerCase();
      }
    } catch {
      // ignore invalid referrer
    }
  }

  const isSameOrigin = Boolean(detectedOrigin && detectedOrigin === appOrigin);
  return { isFramed, isSameOrigin, detectedUrl, detectedOrigin };
}

export function doesOriginMatchPlatformList(
  hostUrlOrOrigin: string,
  allowedUrls: string[]
): boolean {
  if (!hostUrlOrOrigin || allowedUrls.length === 0) return false;
  try {
    const actual = new URL(
      /^https?:\/\//i.test(hostUrlOrOrigin) ? hostUrlOrOrigin : `https://${hostUrlOrOrigin}`
    );
    const actualHost = actual.hostname.toLowerCase().replace(/^www\./, '');
    const actualPath = actual.pathname.replace(/\/+$/, '');

    return allowedUrls.some((rawAllowed) => {
      const norm = normalizePlatformUrlInput(rawAllowed);
      if (!norm) return false;
      const allowed = new URL(norm);
      const allowedHost = allowed.hostname.toLowerCase().replace(/^www\./, '');
      const allowedPath = allowed.pathname.replace(/\/+$/, '');

      const hostMatches =
        actualHost === allowedHost || actualHost.endsWith(`.${allowedHost}`);
      if (!hostMatches) return false;
      if (allowed.port && actual.port !== allowed.port) return false;
      if (allowedPath && actualPath && !actualPath.startsWith(allowedPath)) return false;
      return true;
    });
  } catch {
    return false;
  }
}
